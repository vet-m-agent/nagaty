import { RoomAudioMesh } from './room-audio-mesh.js';
import { h } from './ui.js';
// Offline pilot integration for the private-room server. It sends no signaling
// until a player explicitly joins voice. A production transport should use push.
export function createPrivateRoomAudio({endpoint, headers, getIce=async()=>[], pollInterval=1500}){
 let mesh=null, generation=0, connecting=false, cursor=0, pollJob=null, renewal=null,mic=null;
 const sounds=new Map(), connections=new Map();
 const status=h('div',{class:'sn-info',role:'status'});
 const button=h('button',{type:'button',class:'btn sm ra-join',text:'انضم لصوت الغرفة',onclick:()=>join()});
 const mute=h('button',{type:'button',class:'btn line sm ra-mute',text:'اكتم المايك',onclick:()=>toggleMute()});
 const leave=h('button',{type:'button',class:'btn line sm ra-leave',text:'سيب الصوت',onclick:()=>exit()});
 const panel=h('div',{class:'private-voice'},h('div',{class:'ra-controls'},button,mute,leave),status);
 let muted=false;
 function show(){
  button.hidden=!!mesh;button.disabled=connecting;
  mute.hidden=!mesh;leave.hidden=!mesh;
  mute.textContent=muted?'افتح المايك':'اكتم المايك';
  if(mesh)status.textContent='صوت الغرفة · متصل مع '+connections.size+' من '+mesh.members.size;
 }
 function remote(peer,stream){
   const old=sounds.get(peer);
   if(!stream){old?.remove();sounds.delete(peer);return;}
   const audio=old||h('audio',{autoplay:'',playsinline:''});
   audio.srcObject=stream;
   if(!old){sounds.set(peer,audio);panel.append(audio);}
   audio.play().catch(()=>{status.textContent='الصوت محتاج ضغطة تشغيل';audio.controls=true;});
 }
 async function send(payload){
  const hds=new Headers(await headers());
  const options={headers:hds,redirect:'error',cache:'no-store',method:payload?'POST':'GET'};
  if(payload){hds.set('Content-Type','application/json');options.body=JSON.stringify(payload);}
  const res=await fetch(endpoint+(payload?'':'?after='+cursor),options);
  const out=await res.json();if(!res.ok)throw Error(out.error||'AUDIO_UNAVAILABLE');return out;
 }
 async function refresh(run= generation){
  if(!mesh||run!==generation)return;
  try {
   const data=await send();
   if(!mesh||run!==generation)return;
   mesh.setMembers(data.members.map(p=>p.id));
   for(const msg of data.signals){cursor=Math.max(cursor,msg.seq);await mesh?.receive(msg.from,msg.signal);}
   show();
  }catch(e){
   if(e.message==='AUDIO_JOIN_REQUIRED') {await exit(false);status.textContent='صوت الغرفة فصل. انضم تاني لو حابب.';return;}
   status.textContent='اتصال صوت الغرفة ضعيف';
  }
  if(mesh&&run===generation)pollJob=setTimeout(()=>refresh(run),Math.max(150,pollInterval));
 }
 async function join(){
  if(connecting||mesh)return;
  const run=++generation;connecting=true;show();status.textContent='بنفتح مايك الغرفة…';
  let joined=false;
  try {
   mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:false});
   if(run!==generation){mic.getTracks().forEach(t=>t.stop());return;}
   const data=await send({t:'join'});joined=true;
   if(run!==generation){await send({t:'leave'}).catch(()=>{});return;}
   const iceServers=await getIce().catch(()=>[]);
   if(run!==generation)return;
   mesh=new RoomAudioMesh({id:data.id,iceServers,send:(to,signal)=>send({t:'signal',to,signal}),onTrack:remote,
    onState:(peer,state)=>{if(state==='connected')connections.set(peer,true);else connections.delete(peer);show();}});
   await mesh.join(mic);
   if(run!==generation)return;
   mesh.setMembers(data.members.map(p=>p.id));
   cursor=0;
   renewal=setInterval(()=>{if(mesh)send({t:'renew'}).catch(()=>{});},35000);
   refresh(run);
  }catch{
   if(joined)await send({t:'leave'}).catch(()=>{});
   mic?.getTracks().forEach(t=>t.stop());mic=null;
   mesh?.leave();mesh=null;
   status.textContent='مش قادر أبدأ صوت الغرفة. راجع إذن المايك.';
  }finally{connecting=false;show();}
 }
 function toggleMute(){if(mesh){muted=!muted;mesh.mute(muted);show();}}
 async function exit(notify=true){
  ++generation;clearTimeout(pollJob);clearInterval(renewal);
  const shouldSend=!!mesh||connecting;
  mesh?.leave();mesh=null;
  mic?.getTracks().forEach(t=>t.stop());mic=null;
  sounds.forEach(e=>e.remove());sounds.clear();connections.clear();muted=false;cursor=0;
  if(notify&&shouldSend)await send({t:'leave'}).catch(()=>{});
  status.textContent='';show();
 }
 show();panel.__leave=exit;
 return panel;
}
