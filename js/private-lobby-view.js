import { h, ICON, copyText } from './ui.js';
import { createPrivateRoomAudio } from './private-room-audio.js';
import { mountPrivateTable } from './private-table-view.js';
const allowedCode=/^[A-HJ-NP-Z2-9]{8}$/;
const gameTitle={jasees:'الجاسوس',estmish:'استيميشن'};
export function privateRoomApi(origin, getToken){
 const base=new URL(origin);
 if(base.protocol!=='https:'||base.username||base.password)throw Error('INVALID_ROOM_ORIGIN');
 // المسار جزء من العنوان: الدالة بتتنده على /functions/v1/room، والـorigin لوحده بيرمي المسار
 const root=base.origin+base.pathname.replace(/\/+$/,'');
 const headers=async()=>({Authorization:'Bearer '+await getToken()});
 const request=async(path,data,signal)=>{
  const hd=new Headers(await headers());
  if(data)hd.set('Content-Type','application/json');
  const res=await fetch(root+path,{headers:hd,method:data?'POST':'GET',body:data?JSON.stringify(data):undefined,redirect:'error',cache:'no-store',signal});
  const out=await res.json();
  if(!res.ok)throw Error(out.error||'ROOM_UNAVAILABLE');return out;
 };
 return {origin:root,headers, request,
  create:(gameId,name,length,extra)=>request('/private-lobby',{gameId,name,...(length?{length}:{}),...(extra&&extra.bots?{bots:extra.bots}:{})}),
  fill:(code,count)=>request('/private-lobby/'+String(code).trim().toUpperCase()+'/fill',{count}),
  join:(code,name)=>{const clean=String(code).trim().toUpperCase();if(!allowedCode.test(clean))throw Error('BAD_CODE');return request('/private-lobby/'+clean+'/join',{name});}};
}
export function showPrivateLobby({api, lobby, onExit, onError=()=>{}, audioEnabled=false, getIce}) {
 let state=lobby, alive=true, monitor=null,chatWatch=null,stopTable=null,gen=0;
 const aborted=new AbortController();
 const endpoint='/private-lobby/'+state.code;
 const root=h('div',{class:'roomview'});
 const name=h('div',{class:'rg-t',text:gameTitle[state.gameId]||'غرفة'});
 const code=h('button',{class:'rg-chip',type:'button',text:'#'+state.code,title:'انسخ كود الغرفة',onclick:()=>copyText(state.code)});
 const chatBtn=h('button',{class:'rg-ic',html:ICON.chats,type:'button',title:'دردشة الغرفة','aria-expanded':'false',onclick:()=>toggleChat()});
 root.append(h('div',{class:'rg-hdr'},h('button',{class:'rg-ic',html:ICON.back,title:'رجوع',onclick:onExit}),h('div',{class:'rg-hdr-mid'},name,code),chatBtn));
 const wait=h('div',{class:'rg-area'});
 const table=h('div',{class:'rg-area'});
 const list=h('div',{class:'roomchat-list'});
 const input=h('input',{type:'text',placeholder:'اكتب رسالة',maxlength:200,autocomplete:'off'});
 const chat=h('div',{class:'roomchat hidden'},list,h('form', { class:'ra-chat-compose', onsubmit:async e=>{
  e.preventDefault();const text=input.value.trim();if(!text)return;
  try{const r=await api.request('/private-chat/'+state.code,{text},aborted.signal);if(input.value.trim()===text)input.value='';drawChat(r);}
  catch(err){if(alive)onError(err);}
 } }, input,h('button',{class:'btn sm',text:'إرسال',type:'submit'})));
 root.append(wait,table,chat);
 let audio=null;
 if(audioEnabled&&typeof getIce==='function'){
  audio=createPrivateRoomAudio({endpoint:api.origin+'/private-audio/'+state.code,headers:api.headers,getIce:()=>getIce(state.code)});
  root.insertBefore(audio,wait);
 }
 function drawChat(out){
  const items=out.messages||[];
  list.replaceChildren(...items.map(m=>h('div',{class:'rcm'+(m.seat===state.seat?' me':'')},h('b',{text:m.name+': '}),h('span',{text:m.text}))));
  list.scrollTop=list.scrollHeight;
 }
 async function pollChat(){
  if(!alive||chat.classList.contains('hidden'))return;
  try{drawChat(await api.request('/private-chat/'+state.code,null,aborted.signal));}
  catch(e){if(alive)onError(e);}
  if(alive&&!chat.classList.contains('hidden'))chatWatch=setTimeout(pollChat,3000);
 }
 function toggleChat(){
  const open=chat.classList.toggle('hidden')===false;
  chatBtn.setAttribute('aria-expanded',String(open));clearTimeout(chatWatch);
  if(open)pollChat();
 }
 function paint(){
  if(state.ready){
   wait.classList.add('hidden');
   if(!stopTable)stopTable=mountPrivateTable({endpoint:api.origin+'/private-table/'+state.code,headers:api.headers,area:table,onError,waitForChanges:true});
   return;
  }
  const rows=[h('div',{class:'sn-info',text:state.names.length+' / '+state.maxPlayers+' لاعبين'}),
   h('div',{class:'sn-info',text:state.names.join(' · ')})];
  // البوتات اختيار الهوست: هو اللي يحدد كام بوت، ومفيش بوت يدخل لوحده
  const free=state.maxPlayers-state.names.length;
  if(state.host&&state.botsAvailable&&free>0&&api.fill){
   const num=h('input',{type:'number',min:'1',max:String(free),value:'1',inputmode:'numeric',dir:'ltr',style:'max-width:96px','aria-label':'عدد البوتات'});
   const go=h('button',{class:'btn line wide',text:'ضيف بوتات',onclick:async()=>{
    const n=Math.max(1,Math.min(free,parseInt(num.value,10)||1));
    go.disabled=true;clearTimeout(monitor);gen++;
    try{
     const fresh=await api.fill(state.code,n);
     if(!alive)return;
     state=fresh;
     if(stopTable){stopTable();stopTable=null;}
     paint();
     if(!state.ready)monitor=setTimeout(next,2300);
    }catch(err){go.disabled=false;if(alive)onError(err);}
   }});
   rows.push(h('div',{class:'sn-info',text:'فاضي '+free+' كراسي · تقدر تكمّل ببوتات'}),h('div',{class:'field'},h('label',{text:'عدد البوتات'}),num),go);
  }
  rows.push(h('button',{class:'btn wide',text:'انسخ كود الغرفة',onclick:()=>copyText(state.code)}));
  wait.replaceChildren(...rows);
 }
 async function next(){
  if(!alive||state.ready)return;
  const g=gen;
  try{
   const fresh=await api.request(endpoint,null,aborted.signal);
   // a fill already moved the room on: drop this stale lobby answer
   if(!alive||g!==gen)return;
   state=fresh;paint();
  }catch(e){if(alive&&g===gen)onError(e);}
  if(alive&&!state.ready&&g===gen)monitor=setTimeout(next,2300);
 }
 root.__stop=()=>{alive=false;aborted.abort();clearTimeout(monitor);clearTimeout(chatWatch);stopTable?.();audio?.__leave();};
 paint(); if(!state.ready)monitor=setTimeout(next,2300);
 return root;
}
