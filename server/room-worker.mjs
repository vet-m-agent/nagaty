// Deployment candidate, not configured or deployed. The Worker authenticates the
// caller; a per-code Durable Object is the only writer and never returns raw state.
import { firebaseAuthenticator } from './firebase-auth.mjs';
import { privateTableHandler } from './private-table-http.mjs';
import { startPrivateTable, privateGames } from './private-table.mjs';
import { audioAction, audioView } from './room-audio-state.mjs';
const CODE=/^[A-HJ-NP-Z2-9]{8}$/;
const HEADERS={'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const reply=(j,status=200)=>new Response(JSON.stringify(j),{status,headers:HEADERS});
const error=(code,status)=>reply({error:code},status);
const roomName = name => typeof name==='string' ? name.trim().slice(0,36) : '';
const roomCount = gameId => gameId==='jasees'?6:4;
const lobbyProjection=(data,uid,code)=>({gameId:data.gameId,code,maxPlayers:roomCount(data.gameId),
  names:data.players.map(p=>p.name),seat:data.players.findIndex(p=>p.uid===uid),ready:!!data.room});
const code=()=>Array.from(crypto.getRandomValues(new Uint8Array(8)),v=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[v&31]).join('');
const ROUTE=/^\/(private-table|private-lobby|private-audio|private-chat)\/([A-HJ-NP-Z2-9]{8})(\/join)?$/;

const DEFAULT_ROOM_TTL_MS=6*60*60*1000;
export class PrivateRoomObject {
 constructor(state,env){this.storage=state.storage;this.env=env||{};this.waiters=new Set();this.signalEpoch=0;}
 roomTtlMs(){const ttl=Number(this.env?.ROOM_TTL_MS);return Number.isFinite(ttl)&&ttl>=1000?ttl:DEFAULT_ROOM_TTL_MS;}
 // Rooms expire after a period with no member action. Reads never extend the life of a room,
 // so an abandoned room cannot be kept alive by polling, and the storage is removed on first touch.
 async expireIfStale(){
  const table=await this.storage.get('table');
  if(!table)return 'missing';
  const last=Number(table.lastActive??table.createdAt??0);
  if(last&&Date.now()-last>this.roomTtlMs()){
   await this.storage.deleteAll();
   return 'expired';
  }
  return 'live';
 }
 async touchRoom(){
  const table=await this.storage.get('table');
  if(!table)return;
  const now=Date.now();
  if(now-Number(table.lastActive??0)<60000)return;
  await this.storage.transaction(async tx=>{
   const current=await tx.get('table');
   if(!current)return;
   await tx.put('table',{...current,lastActive:now});
  });
 }
 wakeRoomReaders(){this.signalEpoch++;for(const notify of [...this.waiters])notify();}
 async waitForRoomRevision(req,uid){
  const query=new URL(req.url).searchParams;
  const after=query.get('after');
  const ms=Math.min(10000, Number(query.get('wait')||0));
  if(after===null||!/^\d+$/.test(after)||!Number.isInteger(ms)||ms<1||this.waiters.size>=24)return;
  const observed=this.signalEpoch;
  const record=(await this.storage.get('table'))?.room;
  if(req.signal.aborted||!record?.seats.includes(uid)||record.version!==Number(after)||observed!==this.signalEpoch)return;
  await new Promise(resolve=>{
   let timer;
   const done=()=>{clearTimeout(timer);this.waiters.delete(done);req.signal.removeEventListener('abort',done);resolve();};
   this.waiters.add(done);
   req.signal.addEventListener('abort',done,{once:true});
   timer=setTimeout(done,ms);
  });
 }
 async fetch(req){
  const uid=req.headers.get('X-Internal-Verified-Uid');
  const roomCode=req.headers.get('X-Internal-Room');
  if(!uid||!CODE.test(roomCode||''))return error('NOT_FOUND',404);
  const url=new URL(req.url);
  const state=await this.expireIfStale();
  if(state==='expired')return error('ROOM_EXPIRED',404);
  if(url.pathname==='/create'){
   const input=await req.json().catch(()=>null);
   if(!privateGames.has(input?.gameId)||!roomName(input.name))return error('INVALID_ROOM',400);
   return this.storage.transaction(async tx=>{
    if(await tx.get('table'))return error('CODE_TAKEN',409);
    const now=Date.now();
    const data={gameId:input.gameId,players:[{uid,name:roomName(input.name)}],room:null,createdAt:now,lastActive:now};
    await tx.put('table',data);
    return reply(lobbyProjection(data,uid,roomCode),201);
   });
  }
  if(url.pathname==='/join'){
   const data=await req.json().catch(()=>null);
   if(!roomName(data?.name))return error('NAME_REQUIRED',400);
   return this.storage.transaction(async tx=>{
    const table=await tx.get('table');
    if(!table)return error('NOT_FOUND',404);
    table.lastActive=Date.now();
    const known=table.players.some(p=>p.uid===uid);
    if(known)return reply(lobbyProjection(table,uid,roomCode));
    if(table.room||table.players.length>=roomCount(table.gameId))return error('ROOM_UNAVAILABLE',409);
    table.players.push({uid,name:roomName(data.name)});
    if(table.players.length===roomCount(table.gameId))table.room=startPrivateTable(table.gameId,table.players);
    await tx.put('table',table);
    return reply(lobbyProjection(table,uid,roomCode));
   });
  }
  if(url.pathname==='/lobby'){
   const table=await this.storage.get('table');
   if(!table?.players.some(p=>p.uid===uid))return error('NOT_FOUND',404);
   return reply(lobbyProjection(table,uid,roomCode));
  }
  if(url.pathname==='/chat'){
   const table=await this.storage.get('table');
   const seat=table?.players.findIndex(p=>p.uid===uid)??-1;
   if(seat<0)return error('NOT_FOUND',404);
   if(req.method==='GET')return reply({messages:(await this.storage.get('chat'))||[]});
   const input=await req.json().catch(()=>null);
   const text=typeof input?.text==='string'?input.text.trim():'';
   if(!text||Array.from(text).length>200)return error('INVALID_CHAT',422);
   return this.storage.transaction(async tx=>{
    const messages=(await tx.get('chat'))||[];
    const now=Date.now();
    if(messages.filter(m=>m.seat===seat&&now-m.at<10000).length>=6)return error('CHAT_RATE_LIMIT',429);
    const updated=messages.concat({seat,name:table.players[seat].name,text,at:now}).slice(-30);
    await tx.put('chat',updated);
    return reply({messages:updated},201);
   });
  }
  if(url.pathname==='/audio'){
   const after=Number(url.searchParams.get('after')||0);
   try{
    if(req.method==='GET')return reply(audioView(await this.storage.get('table'),await this.storage.get('audio'),uid,Number.isSafeInteger(after)&&after>=0?after:0));
    const input=await req.json().catch(()=>null);
    return await this.storage.transaction(async tx=>{
      const out=audioAction(await tx.get('table'),await tx.get('audio'),uid,input);
      await tx.put('audio',out.state);
      return reply(out.response);
    });
   }catch(e){
    if(e.message==='AUDIO_ROOM_NOT_FOUND')return error('NOT_FOUND',404);
    if(e.message==='AUDIO_JOIN_REQUIRED'||e.message==='AUDIO_TARGET_NOT_FOUND')return error(e.message,409);
    if(e.message==='AUDIO_RATE_LIMIT')return error(e.message,429);
    return error('INVALID_AUDIO_ACTION',422);
   }
  }
  // Forward only the verified internal UID; the caller cannot choose a seat.
  const roomHandler=privateTableHandler({authenticate:()=>uid,store:{
    read:async()=> (await this.storage.get('table'))?.room,
    transaction:async(_,fn)=>this.storage.transaction(async tx=>{
      const table=await tx.get('table');
      const outcome=fn(table?.room);
      await tx.put('table',{...table,room:outcome.record});
      return outcome.out;
    })
  }});
  if(req.method==='GET')await this.waitForRoomRevision(req,uid);
  const response=await roomHandler(req);
  if(req.method==='POST'&&response.ok){this.wakeRoomReaders();await this.touchRoom();}
  return response;
 }
}

function cors(response,origin){
 if(!origin)return response;
 const out=new Response(response.body,response);
 out.headers.set('Access-Control-Allow-Origin',origin);
 out.headers.append('Vary','Origin');
 return out;
}
async function readJson(req,max=2048){
 if(req.headers.get('Content-Type')?.split(';')[0].trim()!=='application/json')throw new Error('INVALID_CONTENT_TYPE');
 const decoder=new TextDecoder(); const reader=req.body?.getReader();
 if(!reader)throw new Error('INVALID_JSON');
 let size=0, text='';
 while(true){
   const {done,value}=await reader.read();if(done)break;
   size+=value.byteLength;
   if(size>max){await reader.cancel();throw new Error('BODY_TOO_LARGE');}
   text+=decoder.decode(value,{stream:true});
 }
 return JSON.parse(text+decoder.decode());
}
export function buildRoomWorker({authenticate,randomCode=code}){
 return {async fetch(req,env){
   const allowed=new Set(String(env.APP_ORIGINS||'').split(',').map(x=>x.trim()).filter(Boolean));
   const origin=req.headers.get('Origin');
   if(origin&&!allowed.has(origin))return error('ORIGIN_NOT_ALLOWED',403);
   if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':origin||'','Vary':'Origin','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'authorization, content-type','Access-Control-Max-Age':'600'}});
   let uid;
   try{uid=await authenticate(req);}catch{}
   if(!uid)return cors(error('SIGN_IN_REQUIRED',401),origin);
   if(env.REQUIRE_PILOT_ALLOWLIST==='1'){
    const pilotUsers=new Set(String(env.PILOT_UIDS||'').split(',').map(x=>x.trim()).filter(Boolean));
    if(!pilotUsers.has(uid))return cors(error('PILOT_NOT_AVAILABLE',403),origin);
   }
   const path=new URL(req.url).pathname;
   const forward=(id,sub,body)=>env.PRIVATE_ROOMS.get(env.PRIVATE_ROOMS.idFromName(id)).fetch(new Request('https://private.internal'+sub,{method:req.method,headers:{'X-Internal-Verified-Uid':uid,'X-Internal-Room':id,...(body!==undefined?{'Content-Type':'application/json'}:{})},body:body===undefined?undefined:JSON.stringify(body)}));
   const route=async()=>{
    if(path==='/private-lobby'&&req.method==='POST'){
     const input=await readJson(req);
     if(!privateGames.has(input?.gameId)||!roomName(input?.name))return error('INVALID_ROOM',400);
     for(let i=0;i<4;i++){
      const id=randomCode();const response=await forward(id,'/create',{gameId:input.gameId,name:roomName(input.name)});
      if(response.status!==409)return response;
     }
     return error('NO_ROOM_AVAILABLE',503);
    }
    const m=ROUTE.exec(path);
    if(!m)return error('NOT_FOUND',404);
    if(m[1]==='private-lobby'){
     if(m[3]&&req.method==='POST'){
      const body=await readJson(req);return forward(m[2],'/join',{name:roomName(body?.name)});
     }
     if(!m[3]&&req.method==='GET')return forward(m[2],'/lobby');
     return error('METHOD_NOT_ALLOWED',405);
    }
    if(m[3])return error('NOT_FOUND',404);
    if(m[1]==='private-chat'){
     if(req.method==='GET')return forward(m[2],'/chat');
     if(req.method==='POST')return forward(m[2],'/chat',await readJson(req));
     return error('METHOD_NOT_ALLOWED',405);
    }
    if(m[1]==='private-audio'){
     if(req.method==='GET')return forward(m[2],'/audio'+new URL(req.url).search);
     if(req.method==='POST')return forward(m[2],'/audio',await readJson(req,67000));
     return error('METHOD_NOT_ALLOWED',405);
    }
    if(req.method==='GET')return forward(m[2],path+new URL(req.url).search);
    if(req.method==='POST')return forward(m[2],path,await readJson(req));
    return error('METHOD_NOT_ALLOWED',405);
   };
   try{return cors(await route(),origin);}
   catch(e){return cors(error(e.message==='BODY_TOO_LARGE'?'ACTION_TOO_LARGE':'ROOM_REQUEST_FAILED',e.message==='BODY_TOO_LARGE'?413:400),origin);}
 }};
}
let firebase, project;
export default {fetch(req,env){
 if(!firebase||project!==env.FIREBASE_PROJECT){project=env.FIREBASE_PROJECT;firebase=firebaseAuthenticator({projectId:project});}
 return buildRoomWorker({authenticate:firebase}).fetch(req,env);
}};
