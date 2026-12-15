// Deno entry: room API + pilot page on PostgREST, so no database password is
// needed. Uses the service-role key the Supabase runtime already injects.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { buildEdgeRoomWorker } from './edge-room-entry.mjs';
import { restRoomStore, restExpireRoomIfStale, ROOM_TABLE } from './room-store-rest.mjs';
import { pilotAuthenticator, pilotIssuer } from './pilot-auth.mjs';
import { firebaseIdTokenAuthenticator } from './firebase-auth.mjs';

const supabase = createClient(Deno.env.get('SUPABASE_URL'), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'), {auth: {persistSession: false}});
const db = {
  read: async code => {
    const {data, error} = await supabase.from(ROOM_TABLE).select('state, revision, last_active').eq('code', code).maybeSingle();
    if (error) throw new Error('ROOM_READ_FAILED:' + (error.message || error.code || 'unknown'));
    return data ?? null;
  },
  insert: async (code, state) => {
    const {data, error} = await supabase.from(ROOM_TABLE).insert({code, state}).select('code');
    if (error) return false;
    return !!data?.length;
  },
  cas: async (code, revision, state) => {
    const {data, error} = await supabase.from(ROOM_TABLE).update({state, revision: revision + 1, last_active: new Date().toISOString()}).eq('code', code).eq('revision', revision).select('code');
    if (error) return false;
    return !!data?.length;
  },
  touch: async code => { await supabase.from(ROOM_TABLE).update({last_active: new Date().toISOString()}).eq('code', code); },
  remove: async code => { await supabase.from(ROOM_TABLE).delete().eq('code', code); }
};

const pilotAuth = pilotAuthenticator({publicJwk: Deno.env.get('PILOT_PUBLIC_JWK'), audience: Deno.env.get('PILOT_AUDIENCE')});
const firebaseAuth = firebaseIdTokenAuthenticator({projectId: Deno.env.get('FIREBASE_PROJECT_ID') || 'hamlagaa'});
const ttlMs = 6 * 60 * 60 * 1000;
const worker = buildEdgeRoomWorker({
  authenticate: async req => (await pilotAuth(req).catch(() => null)) ?? (await firebaseAuth(req).catch(() => null)),
  issueToken: pilotIssuer({privateJwk: Deno.env.get('PILOT_PRIVATE_JWK'), audience: Deno.env.get('PILOT_AUDIENCE')}),
  openStore: code => restRoomStore({db, code}),
  expire: ({code}) => restExpireRoomIfStale({db, code, ttlMs}),
  origins: (Deno.env.get('APP_ORIGINS') || '').split(',').map(s => s.trim()).filter(Boolean)
});

Deno.serve(worker.fetch);
