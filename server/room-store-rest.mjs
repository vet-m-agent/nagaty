// Room store over PostgREST (the Supabase client), so the Edge Function needs no
// database password: it uses the service-role key the runtime already injects.
// Compare-and-set is a conditional update on the revision column.
export const ROOM_TABLE = 'private_rooms';
export const ROOM_SQL = `create table if not exists private_rooms (
  code text primary key,
  state jsonb not null,
  revision integer not null default 0,
  created_at timestamptz not null default now(),
  last_active timestamptz not null default now()
);`;

export function restRoomStore({db, code, retries = 5}) {
  if (!db || typeof db.read !== 'function' || typeof db.cas !== 'function' || typeof db.insert !== 'function') throw new Error('REST_ROOM_ADAPTER_REQUIRED');
  if (typeof code !== 'string' || !code) throw new Error('ROOM_CODE_REQUIRED');
  return {
    read: async () => (await db.read(code))?.state ?? null,
    transaction: async (_code, fn) => {
      for (let attempt = 0; attempt < retries; attempt++) {
        const row = await db.read(code);
        const outcome = fn(row?.state ?? null);
        if (outcome && typeof outcome === 'object' && typeof outcome.abort === 'string') return {aborted: outcome.abort};
        if (!outcome || typeof outcome !== 'object' || !('record' in outcome)) throw new Error('INVALID_TRANSITION');
        const written = row ? await db.cas(code, row.revision, outcome.record) : await db.insert(code, outcome.record);
        if (written) return outcome.out;
      }
      throw new Error('ROOM_BUSY');
    },
    touch: async () => { await db.touch(code); }
  };
}

export async function restExpireRoomIfStale({db, code, ttlMs, now = Date.now}) {
  const row = await db.read(code);
  if (!row) return 'missing';
  const last = new Date(row.last_active ?? row.created_at).getTime();
  if (Number.isFinite(last) && now() - last > ttlMs) {
    await db.remove(code);
    return 'expired';
  }
  return 'live';
}
