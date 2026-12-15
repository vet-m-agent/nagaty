import { test } from 'node:test';
import assert from 'node:assert/strict';
import ludo, { DONE, init, legalTokens } from '../js/ludo.js';

const expecting = (mode, seat, tokens, dice=1) => Object.assign(init({players:4,mode}), {turn:seat, awaiting:true, dice, tokens});
const yard = () => [-1,-1,-1,-1];
test('four-player turn order is clockwise', () => {
  let s = init(4);
  for (const seat of [0,2,1,3]) {
    assert.equal(s.turn, seat);
    s.seed = 2; // deterministic non-six
    s = ludo.apply(s,{t:'roll'},seat).state;
    assert.equal(s.awaiting,undefined);
  }
  assert.equal(s.turn,0);
});
test('only team mode leaves the opposite teammate safe from capture', () => {
  for (const mode of ['teams','solo']) {
    const s = expecting(mode,0,[[28,-1,-1,-1],[3,-1,-1,-1],yard(),yard()]);
    const next = ludo.move(s,{token:0},0).state;
    assert.equal(next.tokens[1][0],mode === 'teams' ? 3 : -1);
    assert.equal(next.turn,mode === 'teams' ? 2 : 0);
  }
});
test('team victory waits for both partners and carries mode into rematch', () => {
  const s = expecting('teams',0,[[DONE-1,DONE,DONE,DONE],[DONE-1,DONE,DONE,DONE],yard(),yard()]);
  const next = ludo.move(s,{token:0},0).state;
  assert.equal(next.result,null);
  const final = ludo.move({...next, turn:1, awaiting:true}, {token:0},1).state;
  assert.equal(final.result.team,0);
  assert.deepEqual(final.wins,[1,1,0,0]);
  const rematch = ludo.apply(final,{t:'rematch'},0).state;
  assert.equal(rematch.mode,'teams');
  assert.equal(rematch.players,4);
});
test('solo ends when the first player finishes all their pieces', () => {
  const s = expecting('solo',0,[[DONE-1,DONE,DONE,DONE],yard(),yard(),yard()]);
  assert.equal(ludo.move(s,{token:0},0).state.result.winner,0);
});
test('cannot reroll or select an unplayable token', () => {
  const s = expecting('teams',0,[[DONE-1,DONE,-1,-1],yard(),yard(),yard()]);
  assert.deepEqual(legalTokens(s,0),[0]);
  assert.ok(ludo.apply(s,{t:'roll'},0).error);
  assert.ok(ludo.move(s,{token:2},0).error);
});
