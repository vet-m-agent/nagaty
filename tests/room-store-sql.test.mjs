import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sqlRoomStore, expireRoomIfStale, ROOM_SCHEMA } from '../server/room-store-sql.mjs';

// Minimal stand-in for Postgres: one table, revision counter, CAS on update.
function fakeDb(){
 const rows=new Map();
 const calls=[];
 const sql=async(text,params=[])=>{
  calls.push([text.replace(/\s+/g,' ').trim(),params]);
  if(text.startsWith('select state')) { const r=rows.get(params[0]); return r?[{state:structuredClone(r.state),revision:r.revision}]:[]; }
  if(text.startsWith('update private_rooms set state')) {
   const r=rows.get(params[0]);
   if(!r||r.revision!==params[2])return [];
   r.state=JSON.parse(params[1]);r.revision+=1;r.last_active=Date.now();
   return [{revision:r.revision}];
  }
  if(text.startsWith('insert into private_rooms')) {
   if(rows.has(params[0]))return [];
   rows.set(params[0],{state:JSON.parse(params[1]),revision:0,created_at:Date.now(),last_active:Date.now()});
   return [{code:params[0]}];
  }
  if(text.startsWith('select last_active')) { const r=rows.get(params[0]); return r?[{last_active:new Date(r.last_active).toISOString(),created_at:new Date(r.created_at).toISOString()}]:[]; }
  if(text.startsWith('delete from private_rooms')) { const had=rows.delete(params[0]); return had?[{code:params[0]}]:[]; }
  throw new Error('unexpected sql: '+text);
 };
 return {sql,calls,rows};
}

test('a room is created once and later writes compare-and-set on the revision',async()=>{
 const db=fakeDb();
 const store=sqlRoomStore({sql:db.sql,code:'ABCD2345'});
 const created=await store.transaction('ABCD2345',current=>{
  assert.equal(current,null);
  return {record:{players:['a'],version:0},out:'created'};
 });
 assert.equal(created,'created');
 assert.equal((await store.read()).players.length,1);
 const joined=await store.transaction('ABCD2345',current=>{
  assert.deepEqual(current.players,['a']);
  return {record:{players:['a','b'],version:1},out:'joined'};
 });
 assert.equal(joined,'joined');
 assert.deepEqual((await store.read()).players,['a','b']);
});

test('a concurrent writer wins the race and the transition is retried, not lost',async()=>{
 const db=fakeDb();
 const store=sqlRoomStore({sql:db.sql,code:'ABCD2345'});
 await store.transaction('ABCD2345',()=>({record:{version:0,turns:0},out:null}));
 let interfered=false;
 const out=await store.transaction('ABCD2345',current=>{
  if(!interfered){interfered=true;db.rows.get('ABCD2345').state={version:0,turns:9};db.rows.get('ABCD2345').revision+=1;}
  return {record:{version:current.version,turns:current.turns+1},out:'moved'};
 });
 assert.equal(out,'moved');
 assert.equal((await store.read()).turns,10,'the retry saw the other writer');
});

test('a stuck room reports ROOM_BUSY instead of silently dropping a move',async()=>{
 const db=fakeDb();
 const store=sqlRoomStore({sql:db.sql,code:'ABCD2345',retries:2});
 await store.transaction('ABCD2345',()=>({record:{v:0},out:null}));
 let n=0;
 await assert.rejects(()=>store.transaction('ABCD2345',()=>{
  n++;db.rows.get('ABCD2345').revision+=1; // every attempt loses the race
  return {record:{v:n},out:null};
 }),/ROOM_BUSY/);
 assert.equal(n,2,'it retried exactly the allowed number of times');
});

test('stale rooms are deleted on first use and fresh ones are kept',async()=>{
 const db=fakeDb();
 const store=sqlRoomStore({sql:db.sql,code:'ABCD2345'});
 await store.transaction('ABCD2345',()=>({record:{v:1},out:null}));
 assert.equal(await expireRoomIfStale({sql:db.sql,code:'ABCD2345',ttlMs:60_000}),'live');
 db.rows.get('ABCD2345').last_active=Date.now()-120_000;
 assert.equal(await expireRoomIfStale({sql:db.sql,code:'ABCD2345',ttlMs:60_000}),'expired');
 assert.equal(db.rows.has('ABCD2345'),false);
 assert.equal(await expireRoomIfStale({sql:db.sql,code:'ZZZZ2345',ttlMs:60_000}),'missing');
});

test('a transition can refuse to write without losing the read',async()=>{
 const db=fakeDb();
 const store=sqlRoomStore({sql:db.sql,code:'ABCD2345'});
 await store.transaction('ABCD2345',()=>({record:{v:1},out:'first'}));
 const refused=await store.transaction('ABCD2345',()=>({abort:'CODE_TAKEN'}));
 assert.deepEqual(refused,{aborted:'CODE_TAKEN'});
 assert.equal((await store.read()).v,1,'nothing was written');
});

test('the schema is a single table with a revision column',()=>{
 assert.match(ROOM_SCHEMA,/create table if not exists private_rooms/);
 assert.match(ROOM_SCHEMA,/revision integer not null default 0/);
 assert.match(ROOM_SCHEMA,/state jsonb not null/);
});
