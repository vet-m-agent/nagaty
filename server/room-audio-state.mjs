// Room signaling only; audio itself never touches the database or this server.
// The Worker supplies the verified UID and the authoritative room-seat record.
const PRESENCE_MS=90000;
const SIGNAL_MS=30000;
const presence = (old,now)=>Object.assign(Object.create(null),Object.fromEntries(Object.entries(old?.members||{}).filter(([,p])=>p.until>now)));
const validSignal = input => {
 const d=input?.sdp,c=input?.ice;
 if(d&&!c&&['offer','answer'].includes(d.type)&&typeof d.sdp==='string'&&d.sdp.length<=64000)return {sdp:{type:d.type,sdp:d.sdp}};
 if(c&&!d&&typeof c.candidate==='string'&&c.candidate.length<=4096)return {ice:{candidate:c.candidate,sdpMid:typeof c.sdpMid==='string'?c.sdpMid.slice(0,70):null,sdpMLineIndex:Number.isInteger(c.sdpMLineIndex)?c.sdpMLineIndex:null,usernameFragment:typeof c.usernameFragment==='string'?c.usernameFragment.slice(0,128):undefined}};
 throw new Error('INVALID_AUDIO_SIGNAL');
};
function assertSeat(table,uid) {
 const player=table?.players?.findIndex(p=>p.uid===uid)??-1;
 if(player<0)throw new Error('AUDIO_ROOM_NOT_FOUND');
 return player;
}
function summary(members){return Object.values(members).map(({id,seat})=>({id,seat}));}
export function audioView(table, state, uid, after=0, now=Date.now()) {
 assertSeat(table,uid);
 const members=presence(state,now), me=members[uid];
 if(!me)throw new Error('AUDIO_JOIN_REQUIRED');
 const signals=(state?.inbox?.[me.id]||[]).filter(s=>s.seq>after&&s.until>now&&Object.values(members).some(p=>p.id===s.from)).map(s=>({seq:s.seq,from:s.from,signal:s.signal}));
 return {id:me.id,members:summary(members),signals};
}
export function audioAction(table,state,uid,input,now=Date.now(),newId=()=>crypto.randomUUID()){
 const seat=assertSeat(table,uid);
 const members=presence(state,now), inbox=Object.fromEntries(Object.entries(state?.inbox||{}).filter(([id])=>Object.values(members).some(p=>p.id===id)).map(([id,items])=>[id,items.filter(s=>s.until>now)]));
 const next={members,inbox,seq:state?.seq??0};
 if(input?.t==='join'){
  if(!members[uid])members[uid]={id:newId(),seat,until:now+PRESENCE_MS,windowAt:now,sent:0};
  else members[uid]={...members[uid],until:now+PRESENCE_MS};
  return {state:next,response:audioView(table,next,uid,0,now)};
 }
 const me=members[uid];
 if(!me)throw new Error('AUDIO_JOIN_REQUIRED');
 if(input.t==='leave'){
  delete inbox[me.id];delete members[uid];
  return {state:next,response:{left:true}};
 }
 if(input.t==='renew'){
   members[uid]={...me,until:now+PRESENCE_MS};return {state:next,response:{ok:true}};
 }
 if(input.t!=='signal'||typeof input.to!=='string'||input.to===me.id)throw new Error('INVALID_AUDIO_SIGNAL');
 const to=Object.values(members).find(x=>x.id===input.to);
 if(!to)throw new Error('AUDIO_TARGET_NOT_FOUND');
 const windowAt=now-me.windowAt>=5000?now:me.windowAt;
 const sent=windowAt!==me.windowAt?0:me.sent;
 if(sent>=32)throw new Error('AUDIO_RATE_LIMIT');
 members[uid]={...me,windowAt,sent:sent+1};
 const signal=validSignal(input.signal);
 const list=inbox[to.id]||[];
 inbox[to.id]=list.concat({seq:++next.seq,from:me.id,signal,until:now+SIGNAL_MS}).slice(-64);
 return {state:next,response:{ok:true}};
}
