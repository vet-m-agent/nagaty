import { test } from 'node:test';
import assert from 'node:assert/strict';
import game, { EROUNDS } from '../js/estmish.js';
const start = () => game.init({seed:42,dealer:0});
const act = (s,a) => {
  const out = game.apply(s,a,s.turn ?? 0);
  assert.ok(out.state,out.error);
  return out.state;
};
const bidPhase = (s, take = () => false) => {
  while (s.phase === 'dash') s = act(s,{t:'dash',take:take(s.turn)});
  return s;
};
test('bid order and suit priority, dash players bypass auction and estimation',()=>{
  let s = bidPhase(start(),p=>p===2);
  assert.equal(s.turn,1);
  s = act(s,{t:'bid',n:4,trump:0});
  assert.equal(s.turn,3);
  assert.ok(game.apply(s,{t:'bid',n:4,trump:0},3).error);
  s = act(s,{t:'bid',n:4,trump:1});
  s = act(s,{t:'pass'});
  s = act(s,{t:'pass'});
  assert.equal(s.phase,'est');
  assert.deepEqual(s.call,{seat:3,n:4,trump:1});
  assert.deepEqual(s.estimates,[null,null,0,4]);
  assert.ok(game.apply(s,{t:'est',n:5},0).error);
  s = act(s,{t:'est',n:3});
  assert.equal(s.turn,1);
  s = act(s,{t:'est',n:2});
  assert.equal(s.turn,3);
  assert.equal(s.phase,'play');
});
test('three all-pass redeals use a different deck then fixed no-trump',()=>{
  let s = start(); const original = JSON.stringify(s.hands);
  for(let i=1;i<=3;i++) {
    s = bidPhase(s);
    while(s.phase==='bid') s=act(s,{t:'pass'});
    assert.equal(s.redeals,i);
    assert.equal(s.round,1);
    assert.notEqual(JSON.stringify(s.hands),original);
  }
  assert.equal(s.phase,'est');
  assert.equal(s.trump,-1);
});
test('12 complete deals: 624 cards played, score and rematch',()=>{
  let s=start(); let plays=0;
  for (let round=1;round<=EROUNDS;round++) {
    assert.equal(s.round,round);
    assert.equal(s.dealer,(round-1)%4);
    s=bidPhase(s);
    s=act(s,{t:'bid',n:4,trump:round%4});
    while(s.phase==='bid') s=act(s,{t:'pass'});
    while(s.phase==='est') s=act(s,{t:'est',n:2});
    while(s.phase==='play') {
      const hand=s.hands[s.turn];
      const lead=s.trick[0]?.card.s;
      const card=hand.find(c=>c.s===lead) || hand[0];
      s=act(s,{t:'play',card}); ++plays;
    }
    assert.equal(s.tricks.reduce((sum,n)=>sum+n,0),13);
    assert.ok(s.scores.every(Number.isInteger));
    if(round<EROUNDS) s=act(s,{t:'next'});
  }
  assert.equal(plays,624);
  assert.ok(s.result.winners.length);
  assert.equal(act(s,{t:'rematch'}).round,1);
});
