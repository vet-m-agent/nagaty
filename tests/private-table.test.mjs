import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startPrivateTable, privateTableResponse, privateTableAct } from '../server/private-table.mjs';
const players = n => Array.from({length:n},(_,i)=>({uid:'test-'+i,name:'لاعب '+i}));
const now=100000;
const uid=seat=>'test-'+seat;
const act=(r,i,a,at=now)=>privateTableAct(r,uid(i),r.version,a,at).record;

test('Spy membership and fields: spy cannot receive the word, ordinary player cannot receive spy identity',()=>{
 const room=startPrivateTable('jasees',players(6),now);
 assert.throws(()=>privateTableResponse(room,'outside'),/NOT_A_PLAYER/);
 assert.throws(()=>privateTableAct(room,'outside',0,{t:'next'}),/NOT_A_PLAYER/);
 const spy=room.state.spy;
 for (let i=0;i<6;i++) {
  const r=privateTableResponse(room,uid(i));
  assert.equal(r.seat,i); assert.equal(Object.hasOwn(r.own,'word'),i!==spy);
  assert.deepEqual(Object.keys(r.publicState).sort(),['lastRound','n','phase','result','round','roundStart','scores','voted'].sort());
  assert.equal(r.own.spy,i===spy);
 }
});
test('Spy 6-member flow demands valid, independent votes and reveals only after all six',()=>{
 let r=startPrivateTable('jasees',players(6),now);
 const voteAt=now+90000;
 assert.throws(()=>act(r,0,{t:'startvote',now:voteAt},now),/DISCUSSION_NOT_OVER/);
 r=act(r,0,{t:'startvote'},voteAt);
 const spy=r.state.spy;
 for(let i=0;i<6;i++){
  const target=i===spy ? (spy+1)%6 : spy;
  assert.throws(()=>act(r,i,{t:'vote',target:i}),/INVALID_VOTE/);
  r=act(r,i,{t:'vote',target,actor:uid((i+1)%6)});
  if (i<5) {
    assert.equal(privateTableResponse(r,uid(i)).publicState.lastRound,null);
    assert.ok(!Object.hasOwn(privateTableResponse(r,uid(i)).publicState,'votes'));
    assert.throws(()=>act(r,i,{t:'vote',target}),/ALREADY_VOTED/);
  }
 }
 assert.equal(r.state.phase,'result');
 assert.equal(privateTableResponse(r,uid(spy)).publicState.lastRound.spy,spy);
 assert.equal(r.state.scores.crew,1);
 assert.throws(()=>privateTableAct(r,uid(0),0,{t:'next'}),/OUTDATED_ACTION/);
 r=act(r,0,{t:'next'},voteAt+100);
 assert.equal(r.state.round,2); assert.equal(r.state.scores.crew,1);
 assert.equal(privateTableResponse(r,uid(1)).publicState.lastRound,null);
});
test('Estimation responses never contain seed, opponents’ hands, or mutable server references',()=>{
 const r=startPrivateTable('estmish',players(4),now);
 for (let i=0;i<4;i++) {
  const p=privateTableResponse(r,uid(i));
  assert.deepEqual(p.own.hand,r.state.hands[i]);
  assert.deepEqual(p.publicState.remaining,[13,13,13,13]);
  assert.ok(!Object.hasOwn(p.publicState,'hands')&&!Object.hasOwn(p.publicState,'seed'));
  p.own.hand.length=0;
 }
 assert.throws(()=>privateTableResponse(r,'outside'),/NOT_A_PLAYER/);
 assert.equal(r.state.hands.flat().length,52);
 assert.throws(()=>act(r,(r.state.turn+1)%4,{t:'dash',take:false,seat:r.state.turn}),/مش دورك/);
});
