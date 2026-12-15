import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildEdgeRoomWorker } from '../server/edge-room-entry.mjs';
import { sqlRoomStore } from '../server/room-store-sql.mjs';

function fakeDb(){
 const rows=new Map();
 const sql=async(text,params=[])=>{
  const t=text.replace(/\s+/g,' ').trim();
  if(t.startsWith('select state')){const r=rows.get(params[0]);return r?[{state:structuredClone(r.state),revision:r.revision}]:[];}
  if(t.startsWith('update private_rooms set state')){const r=rows.get(params[0]);if(!r||r.revision!==params[2])return [];r.state=JSON.parse(params[1]);r.revision+=1;r.last_active=Date.now();return [{revision:r.revision}];}
  if(t.startsWith('insert into private_rooms')){if(rows.has(params[0]))return [];rows.set(params[0],{state:JSON.parse(params[1]),revision:0,created_at:Date.now(),last_active:Date.now()});return [{code:params[0]}];}
  if(t.startsWith('select last_active')){const r=rows.get(params[0]);return r?[{last_active:new Date(r.last_active).toISOString(),created_at:new Date(r.created_at).toISOString()}]:[];}
  if(t.startsWith('delete from private_rooms')){rows.delete(params[0]);return [{code:params[0]}];}
  throw new Error('unexpected sql: '+t);
 };
 return {sql,rows};
}

function harness({codes=['ABCD2345'], allowlist=null, origins=['https://app.test']}={}){
 const db=fakeDb();let n=0;
 const worker=buildEdgeRoomWorker({
  authenticate: async req=>req.headers.get('Authorization')?.match(/^Bearer user-(\d)$/)?.[1] ?? null,
  openStore: code=>Object.assign(sqlRoomStore({sql:db.sql,code}),{sql:db.sql}),
  allowlist, origins, randomRoomCode:()=>codes[Math.min(n++,codes.length-1)]
 });
 const call=(actor,path,body,origin='https://app.test')=>worker.fetch(new Request('https://edge.test'+path,{method:body?'POST':'GET',headers:{...(origin?{Origin:origin}:{}),...(actor!==null?{Authorization:'Bearer user-'+actor}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined}));
 return {call,db};
}

test('sign-in, origin and allowlist are enforced before any room work',async()=>{
 const {call}=harness({allowlist:['0','1','2','3']});
 assert.equal((await call(null,'/private-lobby',{gameId:'estmish',name:'Host'})).status,401);
 assert.equal((await call(0,'/private-lobby',{gameId:'estmish',name:'Host'},'https://evil.test')).status,403);
 assert.equal((await call(9,'/private-lobby',{gameId:'estmish',name:'Host'})).status,403);
 const ok=await call(0,'/private-lobby',{gameId:'estmish',name:'Host'});
 assert.equal(ok.status,201);
 assert.equal((await ok.json()).code,'ABCD2345');
});

test('four seats create, join and see only their own hand over SQL',async()=>{
 const {call}=harness();
 const host=await call(0,'/private-lobby',{gameId:'estmish',name:'لاعب 1'});
 assert.equal(host.status,201);
 const code=(await host.json()).code;
 for(const i of [1,2,3])assert.equal((await call(i,'/private-lobby/'+code+'/join',{name:'لاعب '+(i+1)})).status,200);
 assert.equal((await call(4,'/private-lobby/'+code+'/join',{name:'خامس'})).status,409);
 const table=await call(0,'/private-table/'+code);
 assert.equal(table.status,200);
 const view=await table.json();
 assert.equal(view.own.hand.length,13);
 assert.ok(!Object.hasOwn(view.publicState,'hands'));
 assert.equal((await call(4,'/private-table/'+code)).status,404);
});

test('a legal move advances the revision and a stale one is refused',async()=>{
 const {call}=harness();
 const {code}=await call(0,'/private-lobby',{gameId:'estmish',name:'Host'}).then(r=>r.json());
 for(const i of [1,2,3])await call(i,'/private-lobby/'+code+'/join',{name:'P'+i});
 const before=await call(0,'/private-table/'+code).then(r=>r.json());
 const move=await call(before.publicState.turn,'/private-table/'+code,{version:before.version,action:{t:'dash',take:false}});
 assert.equal(move.status,200);
 const after=await call(0,'/private-table/'+code).then(r=>r.json());
 assert.equal(after.version,before.version+1);
 const stale=await call(before.publicState.turn,'/private-table/'+code,{version:before.version,action:{t:'dash',take:false}});
 assert.ok(stale.status>=400&&stale.status<500);
});

test('chat is member-only and rate limited',async()=>{
 const {call}=harness();
 const {code}=await call(0,'/private-lobby',{gameId:'estmish',name:'Host'}).then(r=>r.json());
 for(const i of [1,2,3])await call(i,'/private-lobby/'+code+'/join',{name:'P'+i});
 assert.equal((await call(0,'/private-chat/'+code,{text:'أهلا'})).status,201);
 const seen=await call(1,'/private-chat/'+code).then(r=>r.json());
 assert.equal(seen.messages.at(-1).text,'أهلا');
 assert.equal((await call(4,'/private-chat/'+code)).status,404);
 const codes=[];
 for(let i=0;i<7;i++)codes.push((await call(2,'/private-chat/'+code,{text:'رسالة '+i})).status);
 assert.ok(codes.includes(429),'rate limit engages: '+codes.join(','));
});

test('a taken room code is retried, and an expired room is gone',async()=>{
 const {call,db}=harness({codes:['ABCD2345','ABCD2345','EFGH2345']});
 const first=await call(0,'/private-lobby',{gameId:'estmish',name:'Host'});
 assert.equal(first.status,201);
 const second=await call(0,'/private-lobby',{gameId:'estmish',name:'Host'});
 assert.equal(second.status,201);
 assert.equal((await second.json()).code,'EFGH2345','the taken code was retried');
 db.rows.get('ABCD2345').last_active=Date.now()-48*60*60*1000;
 const gone=await call(0,'/private-lobby/ABCD2345');
 assert.equal(gone.status,404);
 assert.equal((await gone.json()).error,'ROOM_EXPIRED');
});
