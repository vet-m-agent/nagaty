import { test } from 'node:test';
import assert from 'node:assert/strict';
import { privateTableHandler } from '../server/private-table-http.mjs';
import { startPrivateTable } from '../server/private-table.mjs';
const code='ABCD2';
const setup=()=>{
 const clock={now:100000};
 const players=Array.from({length:6},(_,i)=>({uid:'seat'+i,name:'لاعب '+i}));
 const rooms=new Map([[code,startPrivateTable('jasees',players,clock.now)]]);
 let turn=Promise.resolve();
 const tokenUid=new Map(players.map((p,i)=>['local-test-token-'+i,p.uid]));
 tokenUid.set('local-outsider','someoneElse');
 const handler=privateTableHandler({now:()=>clock.now,authenticate:async(req)=>tokenUid.get(req.headers.get('Authorization')?.replace(/^Bearer /,'')),store:{read:async(c)=>rooms.get(c),transaction(c,f){const pending=turn.then(()=>{const r=f(rooms.get(c));rooms.set(c,r.record);return r.out;});turn=pending.catch(()=>{});return pending;}}});
 const req=(seat,post,opts={})=>{
  const token=seat===null?null:seat===-1?'local-outsider':'local-test-token-'+seat;
  return handler(new Request('http://local.test/private-table/'+code,{method:post?'POST':'GET',headers:{...(token?{Authorization:'Bearer '+token}:{}),...(post?{'Content-Type':'application/json'}:{}),...opts},body:post?JSON.stringify(post):undefined}));
 };
 return {clock,req};
};
test('HTTP projections enforce membership and cannot impersonate another seat',async()=>{
 const {req}=setup();
 assert.equal((await req(null)).status,401);
 assert.equal((await req(-1)).status,404);
 assert.equal((await req(-1,{version:0,action:{t:'rematch'},uid:'seat0'})).status,404);
 const r=await req(2);assert.equal(r.headers.get('cache-control'),'private, no-store');
 const v=await r.json();assert.equal(v.seat,2);assert.equal(v.publicState.lastRound,null);
 assert.ok(!Object.hasOwn(v.publicState,'spy')&&!Object.hasOwn(v.publicState,'word'));
});
test('HTTP exactly one same-revision action succeeds and only reveals the last completed round',async()=>{
 const {req,clock}=setup();
 const projected=await Promise.all(Array.from({length:6},(_,i)=>req(i).then(r=>r.json())));
 const spy=projected.find(v=>v.own.spy).seat;
 assert.equal(projected.filter(v=>Object.hasOwn(v.own,'word')).length,5);
 assert.equal((await req(0,{version:0,action:{t:'startvote',now:200000}})).status,409);
 clock.now+=90001;
 assert.equal((await req(0,{version:0,action:{t:'startvote'}})).status,200);
 const [x,y]=await Promise.all([req(0,{version:1,action:{t:'vote',target:1}}),req(1,{version:1,action:{t:'vote',target:0}})]);
 assert.deepEqual([x.status,y.status].sort(),[200,409]);
 const first= x.status===200 ? 0 : 1;
 let version=2;
 for(let i=0;i<6;i++){
  if(i===first)continue;
  const res=await req(i,{version:version++,action:{t:'vote',target:i===spy?(i+1)%6:spy}});
  assert.equal(res.status,200);
  const body=await res.json();assert.equal(body.publicState.lastRound!==null,version===7);
 }
 for(let i=0;i<6;i++){
  const view=await req(i).then(r=>r.json());
  assert.equal(view.publicState.lastRound.spy,spy);
 }
 const next=await req(0,{version,action:{t:'next'}}).then(r=>r.json());
 assert.equal(next.publicState.lastRound,null);assert.equal(next.publicState.round,2);
});
