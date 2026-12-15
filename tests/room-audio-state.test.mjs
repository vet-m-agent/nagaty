import {test} from 'node:test';
import assert from 'node:assert/strict';
import { audioView,audioAction } from '../server/room-audio-state.mjs';
const table={players:[0,1,2,3,4,5].map(i=>({uid:'u'+i}))};
const now=100000;
const auth=(old,i,request,at=now)=>audioAction(table,old,'u'+i,request,at,()=> 'peer'+i);
test('six seats can opt in, but outsiders and room members who did not join cannot read signals',()=>{
 let s;
 assert.throws(()=>auth(s,6,{t:'join'}),/AUDIO_ROOM_NOT_FOUND/);
 s=auth(s,0,{t:'join'}).state;
 assert.throws(()=>audioView(table,s,'u1',0,now),/AUDIO_JOIN_REQUIRED/);
 for(let i=1;i<6;i++)s=auth(s,i,{t:'join'}).state;
 const msg={t:'signal',to:'peer3',from:'peer2',signal:{sdp:{type:'offer',sdp:'local-fixture'}}};
 s=auth(s,0,msg).state;
 for(let i=0;i<6;i++){
  const v=audioView(table,s,'u'+i,0,now);assert.equal(v.members.length,6);
  assert.ok(v.members.every(m=>!Object.hasOwn(m,'uid')));
  assert.equal(v.signals.length,i===3?1:0);
  if(i===3)assert.equal(v.signals[0].from,'peer0');
 }
 assert.equal(audioView(table,s,'u3',1,now).signals.length,0);
 s=auth(s,0,{t:'leave'}).state;
 assert.equal(audioView(table,s,'u3',0,now).signals.length,0);
});
test('idle voice sessions expire and stale signals are not delivered',()=>{
 let s=auth(null,0,{t:'join'}).state;s=auth(s,1,{t:'join'}).state;
 s=auth(s,0,{t:'signal',to:'peer1',signal:{ice:{candidate:'local-fixture'}}}).state;
 assert.equal(audioView(table,s,'u1',0,now+31000).signals.length,0);
 assert.throws(()=>audioView(table,s,'u1',0,now+91000),/AUDIO_JOIN_REQUIRED/);
});
