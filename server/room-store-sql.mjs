// Host-neutral room store for the final app: one row per room, compare-and-set
// on a revision counter, so the room authority keeps working without a Durable
// Object. Written against a `sql(text, params)` function that returns rows, so
// it runs on Postgres, on Supabase Edge Functions, or against a fake in tests.
//
// Schema (Postgres):
//   create table private_rooms (
//     code text primary key,
//     state jsonb not null,
//     revision integer not null default 0,
//     created_at timestamptz not null default now(),
//     last_active timestamptz not null default now()
//   );
export const ROOM_SCHEMA = `create table if not exists private_rooms (
  code text primary key,
  state jsonb not null,
  revision integer not null default 0,
  created_at timestamptz not null default now(),
  last_active timestamptz not null default now()
);`;

const SELECT = 'select state, revision from private_rooms where code = $1';
const UPDATE = 'update private_rooms set state = $2, revision = revision + 1, last_active = now() where code = $1 and revision = $3 returning revision';
const INSERT = 'insert into private_rooms (code, state) values ($1, $2) on conflict (code) do nothing returning code';
const TOUCH = 'update private_rooms set last_active = now() where code = $1';

export function sqlRoomStore({sql, code, retries = 5, now = () => Date.now()}) {
  if (typeof sql !== 'function') throw new Error('SQL_FUNCTION_REQUIRED');
  if (typeof code !== 'string' || !code) throw new Error('ROOM_CODE_REQUIRED');
  if (!Number.isInteger(retries) || retries < 1) throw new Error('INVALID_RETRIES');
  return {
    // The caller (private-table-http) only ever sees the projected record.
    read: async () => {
      const rows = await sql(SELECT, [code]);
      return rows?.[0]?.state ?? null;
    },
    // Runs the caller's state transition against a consistent snapshot and
    // retries the whole transition when another writer wins the race.
    transaction: async (_code, fn) => {
      for (let attempt = 0; attempt < retries; attempt++) {
        const rows = await sql(SELECT, [code]);
        const row = rows?.[0] ?? null;
        const outcome = fn(row?.state ?? null);
        // A transition may refuse to write (for example a taken room code) and
        // still need to see the current record, so it can abort explicitly.
        if (outcome && typeof outcome === 'object' && typeof outcome.abort === 'string') return {aborted: outcome.abort};
        if (!outcome || typeof outcome !== 'object' || !('record' in outcome)) throw new Error('INVALID_TRANSITION');
        if (row) {
          const updated = await sql(UPDATE, [code, JSON.stringify(outcome.record), row.revision]);
          if (updated?.length) return outcome.out;
        } else {
          const inserted = await sql(INSERT, [code, JSON.stringify(outcome.record)]);
          if (inserted?.length) return outcome.out;
        }
      }
      throw new Error('ROOM_BUSY');
    },
    touch: async () => { await sql(TOUCH, [code]); },
    now
  };
}

// Lazy expiry mirrors the Durable Object behaviour: a room untouched for longer
// than ttlMs is deleted on first use and reported as expired.
export async function expireRoomIfStale({sql, code, ttlMs, now = Date.now}) {
  const rows = await sql('select last_active, created_at from private_rooms where code = $1', [code]);
  const row = rows?.[0];
  if (!row) return 'missing';
  const last = new Date(row.last_active ?? row.created_at).getTime();
  if (Number.isFinite(last) && now() - last > ttlMs) {
    await sql('delete from private_rooms where code = $1', [code]);
    return 'expired';
  }
  return 'live';
}
