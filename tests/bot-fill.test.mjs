import test from 'node:test';
import assert from 'node:assert/strict';
import { newRoom, joinRoom, fillWithBots, lobbyView } from '../server/private-lobby.mjs';
import { advanceBots, privateTableResponse, privateTableAct } from '../server/private-table.mjs';

const T0 = Date.now();

function room(gameId, hosts) {
  let made = newRoom({ gameId, name: hosts[0].name, uid: hosts[0].uid, now: T0, length: 10 });
  const rec = made.record;
  for (const h of hosts.slice(1)) {
    const j = joinRoom({ table: rec, name: h.name, uid: h.uid, code: 'JKLM2345', now: T0 });
    assert.equal(j.status, 200, 'human joins before the fill');
  }
  return rec;
}

test('one human plus a fill makes a four-seat استيميشن table with three bots', () => {
  const rec = room('estmish', [{ uid: 'a', name: 'Hosam' }]);
  assert.equal(rec.room, null, 'waiting while friends could still join');
  const filled = fillWithBots({ table: rec, uid: 'a', now: T0, count: 3 });
  assert.equal(filled.status, 200);
  assert.deepEqual(rec.players.map(p => p.name), ['Hosam', 'بوت 1', 'بوت 2', 'بوت 3']);
  assert.deepEqual(rec.room.botSeats, [1, 2, 3]);
});

test('two humans plus a fill makes two bots, three humans one bot', () => {
  const two = room('estmish', [{ uid: 'a', name: 'A' }, { uid: 'b', name: 'B' }]);
  fillWithBots({ table: two, uid: 'a', now: T0, count: 2 });
  assert.deepEqual(two.room.botSeats, [2, 3]);
  assert.equal(two.room.seats.length, 4);

  const three = room('estmish', [{ uid: 'a', name: 'A' }, { uid: 'b', name: 'B' }, { uid: 'c', name: 'C' }]);
  fillWithBots({ table: three, uid: 'a', now: T0, count: 1 });
  assert.deepEqual(three.room.botSeats, [3]);
  assert.equal(three.room.seats.length, 4);
});

test('four humans fill the table with nobody a bot, and a fill is refused', () => {
  const rec = room('estmish', [{ uid: 'a', name: 'A' }, { uid: 'b', name: 'B' }, { uid: 'c', name: 'C' }, { uid: 'd', name: 'D' }]);
  assert.ok(rec.room, 'the fourth human starts the table');
  assert.deepEqual(rec.room.botSeats, []);
  const after = fillWithBots({ table: rec, uid: 'a', now: T0, count: 3 });
  assert.equal(after.error, 'ROOM_ALREADY_STARTED');
});

test('only the host can fill, and a full room cannot be filled twice', () => {
  const rec = room('estmish', [{ uid: 'a', name: 'A' }, { uid: 'b', name: 'B' }]);
  assert.equal(fillWithBots({ table: rec, uid: 'b', now: T0, count: 2 }).error, 'HOST_ONLY');
  assert.equal(fillWithBots({ table: rec, uid: 'a', now: T0, count: 3 }).status, 200);
  assert.equal(fillWithBots({ table: rec, uid: 'a', now: T0, count: 3 }).error, 'ROOM_ALREADY_STARTED');
});

test('the lobby tells the host and marks the bot seats', () => {
  const rec = room('estmish', [{ uid: 'a', name: 'A' }, { uid: 'b', name: 'B' }]);
  fillWithBots({ table: rec, uid: 'a', now: T0, count: 3 });
  const host = lobbyView({ table: rec, uid: 'a', code: 'JKLM2345' }).body;
  const guest = lobbyView({ table: rec, uid: 'b', code: 'JKLM2345' }).body;
  assert.equal(host.host, true);
  assert.equal(guest.host, false);
  assert.deepEqual(host.bots, [false, false, true, true]);
  assert.equal(host.ready, true);
});

// the humans answer their own turns so the table keeps moving
function humanMove(table, uid, now) {
  const seat = table.seats.indexOf(uid);
  const s = table.state;
  const tries = s.phase === 'dash' ? [{ t: 'dash', take: false }]
    : s.phase === 'bid' ? [{ t: 'pass' }]
    : s.phase === 'est' ? [{ t: 'est', n: 0 }, { t: 'est', n: 1 }, { t: 'est', n: 2 }, { t: 'est', n: 3 }]
    : s.phase === 'play' ? (s.hands[seat] || []).map(c => ({ t: 'play', card: { r: c.r, s: c.s } }))
    : [];
  for (const action of tries) {
    try { return privateTableAct(table, uid, table.version, action, now).record; } catch (e) {}
  }
  return null;
}

test('استيميشن bots take their own turns and never see anyone else\'s hand', () => {
  const rec = room('estmish', [{ uid: 'a', name: 'A' }, { uid: 'b', name: 'B' }]);
  fillWithBots({ table: rec, uid: 'a', now: T0, count: 2 });
  let table = rec.room;
  const seen = new Set();
  for (let i = 0; i < 300 && table.state.phase !== 'play'; i++) {
    let moved = advanceBots(table, T0 + i * 300);
    if (!moved) {
      const uid = table.seats[table.state.turn];
      moved = humanMove(table, uid, T0 + i * 300);
    }
    if (!moved) break;
    table = moved;
    seen.add(table.state.phase);
  }
  assert.ok(seen.has('bid') || seen.has('dash'), 'bots took part in the auction');
  assert.equal(table.state.phase, 'play', 'the auction completed');

  // the human's view carries only their own hand
  const view = privateTableResponse(table, 'a');
  assert.ok(Array.isArray(view.own.hand));
  assert.equal(view.publicState.hands, undefined, 'no other hand is exposed');
  assert.equal(JSON.stringify(view).includes('"hands"'), false);
});

test('a bot plays the same card when the other hands are different', () => {
  const rec = room('estmish', [{ uid: 'a', name: 'A' }, { uid: 'b', name: 'B' }]);
  fillWithBots({ table: rec, uid: 'a', now: T0, count: 3 });
  let table = rec.room;
  for (let i = 0; i < 200 && table.state.phase !== 'play'; i++) {
    const moved = advanceBots(table, T0 + i * 300);
    if (!moved) break;
    table = moved;
  }
  // find a state where a bot is on turn during play
  let guard = 0;
  while (table.state.phase === 'play' && !table.botSeats.includes(table.state.turn) && guard++ < 60) {
    const moved = advanceBots(table, T0 + 100000 + guard);
    if (!moved) { table = { ...table, state: { ...table.state, turn: table.botSeats[0] } }; break; }
    table = moved;
  }
  const botSeat = table.botSeats.find(s => s !== table.state.turn) ?? table.botSeats[0];
  const base = { ...table, state: { ...table.state, turn: botSeat } };
  const otherSeats = [0, 1, 2, 3].filter(s => s !== botSeat);
  const shuffled = { ...base, state: { ...base.state, hands: base.state.hands.map((h, i) => i === botSeat ? h : base.state.hands[otherSeats[(otherSeats.indexOf(i) + 1) % otherSeats.length]]) } };
  const one = advanceBots(structuredClone(base), T0 + 500000);
  const two = advanceBots(structuredClone(shuffled), T0 + 500000);
  assert.ok(one && two, 'the bot moved in both worlds');
  assert.deepEqual(one.state.last, two.state.last, 'the same card, so no hidden information was used');
});
