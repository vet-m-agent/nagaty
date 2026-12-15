import assert from 'node:assert/strict';
import {test} from 'node:test';
import {buildRoomWorker,PrivateRoomObject} from './room-worker.mjs';
const allowed='https://local.test';
function fixture(extraEnv={}){
 const map=new Map();
 const namespace={idFromName:id=>id,get:id=>{
  if(map.has(id))return map.get(id);
  const kv=new Map();let queue=Promise.resolve();
  const store={get:async k=>structuredClone(kv.get(k)),put:async(k,v)=>kv.set(k,structuredClone(v)),transaction(cb){const r=queue.then(()=>cb(store));queue=r.catch(()=>{});return r;}};
  const stub=new PrivateRoomObject({storage:store});map.set(id,stub);return stub;
 }};
 const env={APP_ORIGINS:allowed,PRIVATE_ROOMS:namespace,...extraEnv};
 const wk=buildRoomWorker({authenticate:async req=>req.headers.get('Authorization')?.match(/^Bearer test-(\d)$/)?.[1],randomCode:()=> 'ABC22222'});
 const request=(actor,path,body,origin=allowed)=>wk.fetch(new Request(allowed+path,{method:body?'POST':'GET',headers:{Origin:origin,...(actor!==null?{Authorization:'Bearer test-'+actor}:{}),...(body?{'Content-Type':'application/json'}:{}),'X-Internal-Verified-Uid':'0'},body:body?JSON.stringify(body):undefined}),env);
 return request;
}
test('private lobby supports six authenticated seats without exposing in-progress roster or role data to others',async()=>{
 const req=fixture(), root='/private-lobby';
 assert.equal((await req(null,root,{gameId:'jasees',name:'Host'})).status,401);
 assert.equal((await req(0,root,{gameId:'jasees',name:'Host'},'https://wrong.test')).status,403);
 const reqHost=await req(0,root,{gameId:'jasees',name:'Host'});assert.equal(reqHost.status,201);
 const lobby=await reqHost.json();assert.equal(lobby.seat,0);assert.equal(lobby.ready,false);
 const code=lobby.code;
 assert.equal((await req(6,root+'/'+code)).status,404);
 assert.equal((await req(0,'/private-table/'+code)).status,404);
 const joined=await Promise.all(Array.from({length:5},(_,i)=>req(i+1,root+'/'+code+'/join',{name:'Player '+(i+1),uid:'0'})));
 assert.ok(joined.every(r=>r.status===200));
 assert.equal((await req(6,root+'/'+code+'/join',{name:'Extra'})).status,409);
 const members=await Promise.all(Array.from({length:6},(_,i)=>req(i,'/private-table/'+code).then(r=>r.json())));
 assert.equal(members.length,6);assert.equal(members.filter(v=>v.own.spy).length,1);
 assert.equal(members.filter(v=>Object.hasOwn(v.own,'word')).length,5);
 for(const v of members){assert.equal(v.publicState.lastRound,null);assert.ok(!Object.hasOwn(v.publicState,'spy'));}
 assert.equal((await req(6,'/private-table/'+code)).status,404);
});

test('offline Estimation worker requires four players and returns only one hand per client',async()=>{
 const req=fixture(), root='/private-lobby';
 const {code}=await req(0,root,{gameId:'estmish',name:'Host'}).then(r=>r.json());
 for(let i=1;i<=3;i++)assert.equal((await req(i,root+'/'+code+'/join',{name:'Player '+i})).status,200);
 const state=await Promise.all(Array.from({length:4},(_,i)=>req(i,'/private-table/'+code).then(r=>r.json())));
 assert.deepEqual(state[0].publicState.remaining,[13,13,13,13]);
 assert.equal(new Set(state.flatMap(v=>v.own.hand.map(c=>c.s+':'+c.r))).size,52);
 assert.ok(state.every(v=>!Object.hasOwn(v.publicState,'seed')&&!Object.hasOwn(v.publicState,'hands')));
 const wrong=(state[0].publicState.turn+1)%4;
 assert.equal((await req(wrong,'/private-table/'+code,{version:0,action:{t:'dash',take:false},actor:state[0].publicState.turn})).status,422);
});

test('private chat is room scoped and derives author seat from verified identity',async()=>{
 const req=fixture(), root='/private-lobby';
 const {code}=await req(0,root,{gameId:'jasees',name:'المضيف'}).then(r=>r.json());
 const chat='/private-chat/'+code;
 assert.equal((await req(2,chat)).status,404);
 assert.equal((await req(1,root+'/'+code+'/join',{name:'اختبار'})).status,200);
 const posted=await req(1,chat,{text:'رسالة اختبار',seat:0,name:'المضيف'});
 assert.equal(posted.status,201);
 const {messages}=await req(0,chat).then(r=>r.json());
 assert.equal(messages[0].seat,1);
 assert.equal(messages[0].name,'اختبار');
 assert.equal(messages[0].text,'رسالة اختبار');
 assert.equal((await req(2,chat)).status,404);
});


test('optional staging gate denies a correctly signed-in account unless it is an enrolled synthetic tester',async()=>{
 const request=fixture({REQUIRE_PILOT_ALLOWLIST:'1',PILOT_UIDS:'1,2'});
 assert.equal((await request(0,'/private-lobby',{gameId:'jasees',name:'Not enrolled'})).status,403);
 assert.equal((await request(1,'/private-lobby',{gameId:'jasees',name:'Test player'})).status,201);
 const closed=fixture({REQUIRE_PILOT_ALLOWLIST:'1',PILOT_UIDS:''});
 assert.equal((await closed(1,'/private-lobby',{gameId:'jasees',name:'Test player'})).status,403);
});

test('held safe read waits for its known revision, releases on an atomic action, and rejects outsiders',async()=>{
 const req=fixture(),root='/private-lobby';
 const {code}=await req(0,root,{gameId:'estmish',name:'Host'}).then(r=>r.json());
 for(let i=1;i<4;i++)await req(i,root+'/'+code+'/join',{name:'Player '+i});
 const path='/private-table/'+code;
 const own=await req(0,path).then(r=>r.json());
 let ready=false;
 const waiting=req(0,path+'?after=0&wait=2000').then(async r=>{ready=true;return r.json();});
 await new Promise(resolve=>setTimeout(resolve,20));
 assert.equal(ready,false);
 assert.equal((await req(9,path+'?after=0&wait=2000')).status,404);
 assert.equal((await req(own.publicState.turn,path,{version:0,action:{t:'dash',take:false}})).status,200);
 const latest=await waiting;
 assert.equal(latest.version,1);
 assert.ok(latest.own.hand.length===13&&!Object.hasOwn(latest.publicState,'hands'));
});

function expiringFixture(ttlMs){
 const kv=new Map();let queue=Promise.resolve();
 const store={get:async k=>structuredClone(kv.get(k)),put:async(k,v)=>kv.set(k,structuredClone(v)),deleteAll:async()=>kv.clear(),transaction(cb){const r=queue.then(()=>cb(store));queue=r.catch(()=>{});return r;}};
 const stub=new PrivateRoomObject({storage:store},{ROOM_TTL_MS:ttlMs});
 const env={APP_ORIGINS:'https://local.test',PRIVATE_ROOMS:{idFromName:id=>id,get:()=>stub}};
 const wk=buildRoomWorker({authenticate:async req=>req.headers.get('Authorization')?.match(/^Bearer test-(\d)$/)?.[1],randomCode:()=>'ABC22222'});
 const request=(actor,path,body)=>wk.fetch(new Request('https://local.test'+path,{method:body?'POST':'GET',headers:{Origin:'https://local.test',Authorization:'Bearer test-'+actor,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined}),env);
 return {request,kv};
}

test('an abandoned room expires and its private state is removed, while reads do not keep it alive',async()=>{
 const {request,kv}=expiringFixture(60_000);
 const {code}=await request(0,'/private-lobby',{gameId:'estmish',name:'Host'}).then(r=>r.json());
 for(let i=1;i<=3;i++)await request(i,'/private-lobby/'+code+'/join',{name:'P'+i});
 const created=kv.get('table').lastActive;
 assert.ok(Number.isInteger(created));
 await request(0,'/private-table/'+code);
 await request(1,'/private-table/'+code);
 assert.equal(kv.get('table').lastActive,created,'reads must not extend room life');
 const stale=structuredClone(kv.get('table'));
 stale.lastActive=Date.now()-120_000;
 kv.set('table',stale);
 const after=await request(0,'/private-table/'+code);
 assert.equal(after.status,404);
 assert.equal((await after.json()).error,'ROOM_EXPIRED');
 assert.equal(kv.has('table'),false,'expired room state is removed');
 assert.equal((await request(0,'/private-lobby/'+code+'/join',{name:'Host'})).status,404);
 const recreated=await request(0,'/private-lobby',{gameId:'estmish',name:'Host'});
 assert.equal(recreated.status,201,'the freed code can be created again');
});

test('a live room stays usable inside its window',async()=>{
 const {request,kv}=expiringFixture(60_000);
 const {code}=await request(0,'/private-lobby',{gameId:'estmish',name:'Host'}).then(r=>r.json());
 const fresh=structuredClone(kv.get('table'));
 fresh.lastActive=Date.now()-30_000;
 kv.set('table',fresh);
 assert.equal((await request(0,'/private-lobby/'+code)).status,200);
 assert.ok(kv.has('table'));
});
