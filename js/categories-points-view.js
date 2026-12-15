// Offline prototype for the confirmed point rules. A trusted caller owns room
// authorization, deadline policy, and category judging; none is decided by this UI.
import { h } from './ui.js';
const ar=new Intl.NumberFormat('ar-EG',{useGrouping:false});
export function categoriesPointsView(initial,{act,onError=()=>{}}){
 let view=initial, pending=false, draft='';
 const wrap=h('div',{class:'ab-wrap ab-points-view'});
 const header=h('div',{class:'ab-head'});
 const timer=h('span',{class:'ab-clock',role:'timer','aria-label':'الوقت المتبقي',dir:'ltr'});
 const count=h('b',{class:'ab-round'});
 const submit=h('button',{type:'button',class:'btn sm ab-submit',text:'سلّم الإجابة',onclick:()=>run({t:'submit',answer:input.value})});
 const question=h('label',{class:'ab-prompt',for:'category-points-answer'});
 const input=h('input',{id:'category-points-answer',type:'text',class:'ab-inp',dir:'rtl',autocomplete:'off',spellcheck:'false',enterkeyhint:'done',maxlength:60,placeholder:'اكتب إجابتك'});
 const helper=h('p',{class:'ab-wait sn-info','aria-live':'polite'});
 const values=h('div',{class:'ab-nav',role:'group','aria-label':'اختيار نقاط الإجابة'});
 const summary=h('div',{class:'ab-points-summary'});
 const scrollHint=h('p',{class:'ab-values-hint',text:'اسحب جوّه الأرقام عشان تشوف باقي الاختيارات'});
 const selectors=[];
 header.append(timer,count,submit);
 const panel=h('div',{class:'ab-question'},question,input);
 wrap.append(header,panel,values,scrollHint,helper,summary);
 function disabled(){return pending||view.phase!=='answer'||view.own.answer!==null;}
 function buildChoices(n){
  values.replaceChildren(); selectors.length=0;
  for(let k=1;k<=n;k++){
   const b=h('button',{class:'ab-index',type:'button',text:ar.format(k),onclick:()=>run({t:'pick',points:k})});
   selectors.push(b); values.append(b);
  }
 }
 function fillChoices(){
  if(selectors.length!==view.length) buildChoices(view.length);
  selectors.forEach((b,i)=>{
   const points=i+1,chosen=view.own.points===points,spent=view.own.used.includes(points);
   b.classList.toggle('current',chosen); b.classList.toggle('spent',spent&&!chosen); b.disabled=disabled()||view.own.points!==null||spent;
   b.setAttribute('aria-label',ar.format(points)+' نقاط'+(chosen?'، اخترتها للسؤال ده':spent?'، مستخدم في الماتش':''));
   b.setAttribute('aria-pressed',String(chosen));
  });
 }
 function render(){
  count.textContent='سؤال '+ar.format(view.question)+' من '+ar.format(view.length);
  question.textContent=view.prompt.category+' بحرف ('+view.prompt.letter+')';
  input.disabled=disabled(); submit.disabled=disabled()||view.own.points===null||!input.value.trim();
  submit.hidden=view.phase!=='answer';
  const scored=view.last!==null;
  panel.hidden=scored; values.hidden=scored; scrollHint.hidden=scored||view.length<15;
  wrap.classList.toggle('scored',scored);
  if (scored) count.textContent='نتيجة سؤال '+ar.format(view.question)+' من '+ar.format(view.length);
  if(scored)helper.textContent=view.prompt.category+' بحرف ('+view.prompt.letter+')';
  else if(view.phase==='review')helper.textContent='الإجابات بتتراجع';
  else if(view.own.answer!==null)helper.textContent='إجابتك اتسلّمت';
  else helper.textContent=view.own.points===null?'اختار رقم. كل رقم بيتستخدم مرة واحدة في الماتش.':'اخترت '+ar.format(view.own.points)+' نقاط للسؤال ده.';
  fillChoices();
  summary.replaceChildren();
  if(view.last){
   const list=h('ul',{class:'ab-results'});
   view.last.results.forEach(r=>list.append(h('li',{text:(view.names?.[r.seat]||('لاعب '+ar.format(r.seat+1)))+': '+(r.answer||'بدون إجابة')+' · '+ar.format(r.awarded)+(r.duplicate?' · إجابة مكررة':'')})));
   summary.append(list);
  }
 }
 async function run(action){
  if(disabled())return;
  const focused=document.activeElement===input;
  pending=true;
  try {const latest=await act(action); if(latest)wrap.update(latest); }
  catch(e){onError(e);}
  finally {pending=false;render();if(focused&&!input.disabled)input.focus({preventScroll:true});}
 }
 function tick(){
  const time=Number.isFinite(view.endsAt)&&view.phase==='answer'?Math.max(0,Math.ceil((view.endsAt-Date.now())/1000)):null;
  timer.hidden=time===null;
  if(time!==null){timer.textContent=Math.floor(time/60)+':'+String(time%60).padStart(2,'0');timer.classList.toggle('warn',time<=10);}
 }
 input.addEventListener('input',()=>{draft=input.value;submit.disabled=disabled()||view.own.points===null||!draft.trim();});
 input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();if(!submit.disabled)submit.click();}});
 values.addEventListener('pointerdown',e=>{if(document.activeElement===input&&e.target.closest('.ab-index'))e.preventDefault();});
 wrap.update=latest=>{
  const newQuestion=latest.question!==view.question||latest.length!==view.length;
  view=latest;
  if(newQuestion){draft='';input.value=latest.own.answer||'';}
  else if(latest.own.answer!==null)input.value=latest.own.answer;
  render();tick();
 };
 if(view.own.answer!==null)input.value=view.own.answer;
 render();tick();
 requestAnimationFrame(()=>{
  if(!wrap.isConnected)return;
  const viewport=window.visualViewport;
  const setHeight=()=>wrap.style.setProperty('--ab-visible-height',(viewport?.height||window.innerHeight)+'px');
  setHeight(); viewport?.addEventListener('resize',setHeight);
  const job=setInterval(()=>{if(wrap.isConnected)tick();else{clearInterval(job);viewport?.removeEventListener('resize',setHeight);}},250);
 });
 return wrap;
}
