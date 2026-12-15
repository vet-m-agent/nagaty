import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newRoom, joinRoom, lobbyView } from '../server/private-lobby.mjs';
import { privateTableAct, privateTableResponse } from '../server/private-table.mjs';

const uids = ['u1', 'u2', 'u3', 'u4'];
const players = uids.map((uid, i) => ({uid, name: 'لاعب ' + (i + 1)}));

function started(length = 10) {
  const made = newRoom({gameId: 'categories', name: 'لاعب 1', uid: uids[0], now: 1000, length});
  assert.equal(made.status, 201);
  let table = made.record;
  for (let i = 1; i < 4; i++) {
    const joined = joinRoom({table, name: players[i].name, uid: uids[i], code: 'ABCD2345', now: 1000});
    assert.equal(joined.status, 200);
    table = joined.record;
  }
  assert.ok(table.room, 'the table starts when the fourth seat joins');
  return table.room;
}

function view(room, uid) {
  return privateTableResponse(room, uid);
}

test('a categories room refuses a length that is not 10, 15 or 20, and starts with the chosen one', () => {
  assert.equal(newRoom({gameId: 'categories', name: 'A', uid: 'u1', now: 1, length: 12}).error, 'INVALID_LENGTH');
  const room = started(15);
  const v = view(room, uids[0]);
  assert.equal(v.publicState.length, 15);
  assert.equal(v.publicState.question, 1);
  assert.equal(v.publicState.phase, 'answer');
  assert.equal(v.publicState.prompt.category.length > 0, true);
  assert.equal(Array.from(v.publicState.prompt.letter).length, 1);
  assert.equal(v.own.isHost, true, 'the first seat is the host');
  assert.equal(view(room, uids[1]).own.isHost, false);
});

test('each seat picks a number once and answers; duplicates score zero and only the host judges unknowns', () => {
  let room = started(10);
  const cat = view(room, uids[0]).publicState.prompt.category;
  const letter = view(room, uids[0]).publicState.prompt.letter;
  const answers = ['إجابة أولى', 'إجابة تانية', 'إجابة تالتة', 'إجابة رابعة'];
  // seat 0 and seat 1 submit the same answer, so both are duplicates
  answers[1] = answers[0];
  for (let seat = 0; seat < 4; seat++) {
    const v = view(room, uids[seat]);
    const points = seat + 1;
    let out = privateTableAct(room, uids[seat], room.version, {t: 'pickAndSubmit', points, answer: answers[seat]});
    room = out.record;
  }
  const review = view(room, uids[0]);
  assert.equal(review.publicState.phase, 'review');
  const rows = review.publicState.review;
  assert.equal(rows.length, 4);
  assert.equal(rows[0].duplicate, true, 'identical answers are duplicates');
  assert.equal(rows[1].duplicate, true);
  assert.equal(rows[2].duplicate, false);
  assert.equal(rows[2].starts, false, 'an answer that does not start with the letter scores nothing');
  // a seat that is not the host cannot resolve
  assert.throws(() => privateTableAct(room, uids[1], room.version, {t: 'resolve', judgments: [false, false, false, false]}), /NOT_THE_HOST/);
  const resolved = privateTableAct(room, uids[0], room.version, {t: 'resolve', judgments: [false, false, false, true]});
  room = resolved.record;
  const after = view(room, uids[0]);
  assert.equal(after.publicState.phase, 'result');
  assert.deepEqual(after.publicState.scores, [0, 0, 0, 0], 'no answer started with the letter, so nothing was awarded');
  assert.equal(after.publicState.last.results.length, 4);
});

test('the match runs to its chosen length and then reports winners', () => {
  let room = started(10);
  for (let q = 1; q <= 10; q++) {
    const v0 = view(room, uids[0]);
    assert.equal(v0.publicState.question, q);
    for (let seat = 0; seat < 4; seat++) {
      const points = (q - 1) % 10 + 1;
      room = privateTableAct(room, uids[seat], room.version, {t: 'pickAndSubmit', points, answer: 'x' + seat + q}).record;
    }
    room = privateTableAct(room, uids[0], room.version, {t: 'resolve', judgments: [true, false, false, false]}).record;
    const after = view(room, uids[0]);
    if (q < 10) {
      assert.equal(after.publicState.phase, 'result');
      room = privateTableAct(room, uids[0], room.version, {t: 'next'}).record;
    } else {
      assert.equal(after.publicState.phase, 'done');
      assert.ok(Array.isArray(after.publicState.result.winners));
    }
  }
});

test('the clock closes the round at 60 seconds: unanswered seats score nothing and keep their number used', () => {
  const made = newRoom({gameId: 'categories', name: 'لاعب 1', uid: uids[0], now: 5000, length: 10});
  let table = made.record;
  for (let i = 1; i < 4; i++) table = joinRoom({table, name: players[i].name, uid: uids[i], code: 'ABCD2345', now: 5000}).record;
  let room = table.room;
  const started = view(room, uids[0]).publicState.questionStart;
  assert.equal(typeof started, 'number');
  // two seats answer, two do not
  room = privateTableAct(room, uids[0], room.version, {t: 'pickAndSubmit', points: 3, answer: 'قمر'}).record;
  room = privateTableAct(room, uids[1], room.version, {t: 'pick', points: 5}).record;
  assert.throws(() => privateTableAct(room, uids[1], room.version, {t: 'close'}, started + 1000), /TIME_LEFT/);
  room = privateTableAct(room, uids[1], room.version, {t: 'close'}, started + 60000).record;
  const after = view(room, uids[0]);
  assert.equal(after.publicState.phase, 'review');
  assert.deepEqual(after.publicState.submitted, [true, true, true, true], 'every seat counts as submitted after the clock');
  assert.equal(view(room, uids[1]).own.used.includes(5), true, 'the picked number stays used up');
  room = privateTableAct(room, uids[0], room.version, {t: 'resolve', judgments: [true, false, false, false]}, started + 61000).record;
  const scored = view(room, uids[0]).publicState;
  assert.equal(scored.phase, 'result');
  assert.equal(scored.scores[0] >= 0, true);
  assert.equal(scored.scores[2], 0, 'a seat that never answered scores nothing');
  assert.equal(scored.scores[3], 0);
  room = privateTableAct(room, uids[0], room.version, {t: 'next'}, started + 62000).record;
  assert.equal(view(room, uids[0]).publicState.question, 2);
  assert.equal(view(room, uids[0]).publicState.questionStart, started + 62000, 'the next question restamps the clock');
});
