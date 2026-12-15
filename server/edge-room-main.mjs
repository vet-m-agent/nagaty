// Deno entry for the room API. NOT yet executed anywhere: the Node suite covers
// edge-room-entry.mjs, but this wiring needs a Deno runtime and a real database.
// It is kept here so a deploy is a copy of reviewed code, not a rewrite.
//
// Required environment (Edge Function secrets, never in the client):
//   DATABASE_URL      Postgres connection string for the project
//   FIREBASE_PROJECT  e.g. hamlagaa
//   APP_ORIGINS       comma-separated allowed web origins
//   PILOT_UIDS        optional comma-separated allowlist for a pilot
import postgres from 'npm:postgres@3';
import { buildEdgeRoomWorker } from './edge-room-entry.mjs';
import { firebaseAuthenticator } from './firebase-auth.mjs';
import { ROOM_SCHEMA, sqlRoomStore } from './room-store-sql.mjs';

const sql = postgres(Deno.env.get('DATABASE_URL'), {max: 5, prepare: false});
const run = (text, params) => sql.unsafe(text, params);
await sql.unsafe(ROOM_SCHEMA);

const allow = (Deno.env.get('PILOT_UIDS') || '').split(',').map(s => s.trim()).filter(Boolean);
const worker = buildEdgeRoomWorker({
  authenticate: firebaseAuthenticator({projectId: Deno.env.get('FIREBASE_PROJECT')}),
  openStore: code => Object.assign(sqlRoomStore({sql: run, code}), {sql: run}),
  origins: (Deno.env.get('APP_ORIGINS') || '').split(',').map(s => s.trim()).filter(Boolean),
  allowlist: allow.length ? allow : null
});

Deno.serve(worker.fetch);
