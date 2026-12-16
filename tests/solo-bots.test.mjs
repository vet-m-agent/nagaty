import test from 'node:test';
import assert from 'node:assert/strict';
import { newRoom, joinRoom } from '../server/private-lobby.mjs';
import { advanceBots, privateTableAct, BOT_VOTE_GAP_MS } from '../server/private-table.mjs';
import { DISCUSS_MS } from '../js/jasees.js';

const T0 = Date.now();
const solo = (gameId = 'jasees', bots = 5, t = T0) =>
  newRoom({ gameId, name: 'Hosam', uid: 'human', now: t, length: 10, bots }).record;

test('a solo room fills the empty seats with bots and starts at once', () => {
  const r = solo();
  assert.equal(r.players.length, 6);
  assert.deepEqual(r.players.map(p => !!p.bot), [false, true, true, true, true, true]);
  assert.ok(r.room, 'the table starts without waiting for other people');
  assert.deepEqual(r.room.botSeats, [1, 2, 3, 4, 5]);
  assert.equal(r.room.state.phase, 'discuss');
  assert.equal(r.room.seats[0], 'human');
});

test('bots hold the discussion until its time is up, then open the vote', () => {
  const r = solo();
  assert.equal(advanceBots(r.room, T0 + DISCUSS_MS - 1000), null);
  const open = advanceBots(r.room, T0 + DISCUSS_MS);
  assert.equal(open.state.phase, 'vote');
  assert.equal(open.version, r.room.version + 1);
  assert.equal(open.state.voteStart, T0 + DISCUSS_MS);
});

test('bots vote one at a time and wait for the solo player', () => {
  const open = advanceBots(solo().room, T0 + DISCUSS_MS);
  let s = advanceBots(open, T0 + DISCUSS_MS + BOT_VOTE_GAP_MS);
  assert.equal(s.state.votes.filter(v => v !== null).length, 1, 'one bot after one gap');
  s = advanceBots(s, T0 + DISCUSS_MS + BOT_VOTE_GAP_MS * 5);
  assert.equal(s.state.votes.filter(v => v !== null).length, 5);
  assert.equal(s.state.phase, 'vote', 'the human vote is still missing');
  assert.equal(s.state.votes[0], null);
  assert.equal(advanceBots(s, T0 + DISCUSS_MS + 60000), null, 'nothing left for the bots to do');
});

test('a bot never votes for itself', () => {
  for (let k = 0; k < 25; k++) {
    const r = solo();
    const open = advanceBots(r.room, T0 + DISCUSS_MS);
    const done = advanceBots(open, T0 + DISCUSS_MS + BOT_VOTE_GAP_MS * 5);
    for (const seat of r.room.botSeats) {
      assert.notEqual(done.state.votes[seat], seat);
      assert.ok(done.state.votes[seat] >= 0 && done.state.votes[seat] < 6);
    }
  }
});

test('the human vote closes the round, scores it and the next round starts', () => {
  const open = advanceBots(solo().room, T0 + DISCUSS_MS);
  const s = advanceBots(open, T0 + DISCUSS_MS + BOT_VOTE_GAP_MS * 5);
  const target = s.state.spy === 0 ? 1 : s.state.spy;
  const res = privateTableAct(s, 'human', s.version, { t: 'vote', target }, T0 + DISCUSS_MS + 10000);
  assert.equal(res.record.state.phase, 'result');
  const lr = res.record.state.lastRound;
  assert.equal(lr.spy, s.state.spy, 'the round records the real spy');
  assert.equal(lr.caught, lr.out === lr.spy, 'caught follows the vote count, not the human pick');
  assert.equal(res.record.state.scores.crew + res.record.state.scores.spy, 1);
  assert.equal(res.response.publicState.round, 1);
  const next = privateTableAct(res.record, 'human', res.record.version, { t: 'next' }, T0 + DISCUSS_MS + 20000);
  assert.equal(next.record.state.phase, 'discuss');
  assert.equal(next.record.state.round, 2);
  assert.deepEqual(next.record.botSeats, [1, 2, 3, 4, 5], 'bots stay in their seats for the next round');
});

test('a solo room cannot be joined by anyone else', () => {
  const r = solo();
  const joined = joinRoom({ table: r, name: 'Mona', uid: 'other', code: 'ABCDEFGH', now: T0 + 1000 });
  assert.equal(joined.error, 'ROOM_UNAVAILABLE');
});

test('friend rooms are untouched: no bots, no bot moves', () => {
  const made = newRoom({ gameId: 'jasees', name: 'Hosam', uid: 'human', now: T0 });
  assert.equal(made.record.room, null);
  assert.equal(made.record.players.length, 1);
  assert.equal(advanceBots({ gameId: 'jasees', seats: ['a'], names: ['a'], state: {}, version: 0 }, T0 + 999999), null);
});

test('bots need the whole table: a partial bot count does not start the room', () => {
  const r = newRoom({ gameId: 'jasees', name: 'Hosam', uid: 'human', now: T0, bots: 2 }).record;
  assert.equal(r.players.length, 3);
  assert.equal(r.room, null);
});

test('full solo round over the real worker: create, discuss, bots vote, human votes, result', async () => {
  const { buildEdgeRoomWorker } = await import('../server/edge-room-entry.mjs');
  const { sqlRoomStore } = await import('../server/room-store-sql.mjs');
  const rows = new Map();
  const clock = { t: T0 };
  const sql = async (text, params = []) => {
    const t = text.replace(/\s+/g, ' ').trim();
    if (t.startsWith('select state')) { const r = rows.get(params[0]); return r ? [{ state: structuredClone(r.state), revision: r.revision }] : []; }
    if (t.startsWith('update private_rooms set state')) { const r = rows.get(params[0]); if (!r || r.revision !== params[2]) return []; r.state = JSON.parse(params[1]); r.revision += 1; r.last_active = clock.t; return [{ revision: r.revision }]; }
    if (t.startsWith('insert into private_rooms')) { if (rows.has(params[0])) return []; rows.set(params[0], { state: JSON.parse(params[1]), revision: 0, created_at: clock.t, last_active: clock.t }); return [{ code: params[0] }]; }
    if (t.startsWith('select last_active')) { const r = rows.get(params[0]); return r ? [{ last_active: new Date(r.last_active).toISOString(), created_at: new Date(r.created_at).toISOString() }] : []; }
    if (t.startsWith('delete from private_rooms')) { rows.delete(params[0]); return [{ code: params[0] }]; }
    throw new Error('unexpected sql: ' + t);
  };
  const worker = buildEdgeRoomWorker({
    authenticate: async req => req.headers.get('Authorization')?.match(/^Bearer user-(\d)$/)?.[1] ?? null,
    openStore: code => Object.assign(sqlRoomStore({ sql, code }), { sql }),
    origins: ['https://app.test'], randomRoomCode: () => 'JKLM2345', now: () => clock.t
  });
  const call = (actor, path, body) => worker.fetch(new Request('https://edge.test' + path, {
    method: body ? 'POST' : 'GET',
    headers: { Origin: 'https://app.test', ...(actor !== null ? { Authorization: 'Bearer user-' + actor } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined
  }));

  const made = await call(0, '/private-lobby', { gameId: 'jasees', name: 'Hosam', bots: 5 });
  assert.equal(made.status, 201);
  const lobby = await made.json();
  assert.equal(lobby.code, 'JKLM2345');
  assert.equal(lobby.ready, true, 'the room is playing, not waiting');
  assert.equal(lobby.names.length, 6);
  assert.deepEqual(lobby.bots, [false, true, true, true, true, true]);

  const first = await (await call(0, '/private-table/JKLM2345')).json();
  assert.equal(first.publicState.phase, 'discuss');
  assert.equal(first.seat, 0);

  clock.t += DISCUSS_MS;
  const voting = await (await call(0, '/private-table/JKLM2345')).json();
  assert.equal(voting.publicState.phase, 'vote');

  clock.t += BOT_VOTE_GAP_MS * 5;
  const voted = await (await call(0, '/private-table/JKLM2345')).json();
  assert.deepEqual(voted.publicState.voted, [false, true, true, true, true, true]);
  assert.equal(voted.publicState.phase, 'vote');

  const mine = await (await call(0, '/private-table/JKLM2345', { version: voted.version, action: { t: 'vote', target: 1 } })).json();
  assert.ok(mine.publicState.lastRound, 'the round is scored once the human votes');
  assert.ok(['result', 'done'].includes(mine.publicState.phase));
  assert.equal(typeof mine.publicState.lastRound.spy, 'number');

  const again = await (await call(0, '/private-table/JKLM2345', { version: mine.version, action: { t: 'next' } })).json();
  assert.equal(again.publicState.round, 2);
  assert.equal(again.publicState.phase, 'discuss');
});
