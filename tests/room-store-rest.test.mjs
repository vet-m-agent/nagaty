import { test } from 'node:test';
import assert from 'node:assert/strict';
import { restRoomStore, restExpireRoomIfStale, ROOM_SQL } from '../server/room-store-rest.mjs';

function fakeRest(){
 const rows=new Map();
 return {
  rows,
  read: async code => { const r=rows.get(code); return r?{state:structuredClone(r.state),revision:r.revision,last_active:r.last_active}:null; },
  insert: async (code,state) => { if(rows.has(code))return false; rows.set(code,{state:structuredClone(state),revision:0,last_active:Date.now()}); return true; },
  cas: async (code,revision,state) => { const r=rows.get(code); if(!r||r.revision!==revision)return false; r.state=structuredClone(state); r.revision+=1; r.last_active=Date.now(); return true; },
  touch: async code => { const r=rows.get(code); if(r)r.last_active=Date.now(); },
  remove: async code => { rows.delete(code); }
 };
}

test('create then compare-and-set, with a losing writer retried',async()=>{
 const db=fakeRest();
 const store=restRoomStore({db,code:'ABCD2345'});
 assert.equal(await store.transaction('ABCD2345',()=>({record:{v:1},out:'created'})),'created');
 assert.equal((await store.read()).v,1);
 let meddled=false;
 const out=await store.transaction('ABCD2345',current=>{
  if(!meddled){meddled=true;db.rows.get('ABCD2345').state={v:9};db.rows.get('ABCD2345').revision+=1;}
  return {record:{v:current.v+1},out:'moved'};
 });
 assert.equal(out,'moved');
 assert.equal((await store.read()).v,10);
});

test('an abort writes nothing and a stuck room reports ROOM_BUSY',async()=>{
 const db=fakeRest();
 const store=restRoomStore({db,code:'ABCD2345',retries:2});
 await store.transaction('ABCD2345',()=>({record:{v:1},out:null}));
 assert.deepEqual(await store.transaction('ABCD2345',()=>({abort:'CODE_TAKEN'})),{aborted:'CODE_TAKEN'});
 assert.equal((await store.read()).v,1);
 await assert.rejects(()=>store.transaction('ABCD2345',()=>{db.rows.get('ABCD2345').revision+=1;return {record:{v:2},out:null};}),/ROOM_BUSY/);
});

test('stale rooms are removed on first use',async()=>{
 const db=fakeRest();
 const store=restRoomStore({db,code:'ABCD2345'});
 await store.transaction('ABCD2345',()=>({record:{v:1},out:null}));
 assert.equal(await restExpireRoomIfStale({db,code:'ABCD2345',ttlMs:60_000}),'live');
 db.rows.get('ABCD2345').last_active=Date.now()-120_000;
 assert.equal(await restExpireRoomIfStale({db,code:'ABCD2345',ttlMs:60_000}),'expired');
 assert.equal(db.rows.has('ABCD2345'),false);
});

test('the table definition carries the revision column',()=>{
 assert.match(ROOM_SQL,/revision integer not null default 0/);
 assert.match(ROOM_SQL,/state jsonb not null/);
});
