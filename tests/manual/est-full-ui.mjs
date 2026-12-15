// Manual end-to-end QA: a full 12-deal Estimation match in four real browser
// clients against the local SQLite Durable Object emulator. Not part of the
// automated suite because it drives a browser for about 90 seconds.
//
// Needs: a built worker bundle at /tmp/hworker/bundle.mjs (esbuild of
// fixture-worker.mjs), puppeteer-core plus a Chrome binary, and miniflare.
// Run: node tests/manual/est-full-ui.mjs
// It writes /tmp/est-full.log, /tmp/est-final-screen.txt and a final screenshot.
import http from 'node:http';
import fs from 'node:fs/promises';
import {appendFileSync, writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const puppeteer = (await import(process.env.PUPPETEER_CORE || '/tmp/pt/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js')).default;
const { Miniflare } = await import(process.env.MINIFLARE_PATH || '/tmp/hworker/node_modules/miniflare/dist/src/index.js');
const mf=new Miniflare({scriptPath:'/tmp/hworker/bundle.mjs',modulesRoot:'/tmp/hworker',modules:true,compatibilityDate:'2026-07-30',bindings:{APP_ORIGINS:''},durableObjects:{PRIVATE_ROOMS:{className:'PrivateRoomObject',useSQLite:true}}});
const staticPage=`<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/css/fonts.css"><link rel="stylesheet" href="/css/app.css"><main class="roomview"><div class="rg-hdr"><div class="rg-t">استميش</div></div><div class="rg-area" id="ta"></div></main><script type="module">import {mountPrivateTable} from '/js/private-table-view.js';window.est=(token,code)=>mountPrivateTable({endpoint:'/private-table/'+code,headers:()=>({Authorization:'Bearer '+token}),area:document.getElementById('ta'),pollInterval:100,onError:e=>window.dispatchEvent(new CustomEvent('testerror',{detail:e.message}))});</script></html>`;
const server=http.createServer(async(req,res)=>{
 try {
  if(req.url.startsWith('/private-table/')||req.url.startsWith('/private-lobby')){
   let body; if(req.method==='POST'){const chunks=[];for await(const c of req)chunks.push(c);body=Buffer.concat(chunks);}
   const rr=await mf.dispatchFetch('http://localhost:8787'+req.url,{method:req.method,headers:{Authorization:req.headers.authorization||'','Content-Type':'application/json'},body});
   res.writeHead(rr.status,Object.fromEntries(rr.headers));res.end(Buffer.from(await rr.arrayBuffer()));return;
  }
  if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end(staticPage);return;}
  if(!/^\/(css|js|fonts)\/[A-Za-z\d._-]+\.(js|css|woff2)$/.test(req.url)){res.writeHead(404);res.end();return;}
  const bytes=await fs.readFile('/tmp/nagaty'+req.url);
  res.writeHead(200,{'Content-Type':req.url.endsWith('.js')?'text/javascript':req.url.endsWith('.css')?'text/css':'font/woff2'});res.end(bytes);
 }catch{res.writeHead(500);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const token=i=>'local-fixture-'+i;
const call=(path,i,body)=>fetch(base+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token(i),'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
try{
 const host=await call('/private-lobby',0,{gameId:'estmish',name:'لاعب 1'});assert.equal(host.status,201);
 const {code}=await host.json();
 for(let i=1;i<4;i++)assert.equal((await call('/private-lobby/'+code+'/join',i,{name:'لاعب '+(i+1)})).status,200);
 const path='/private-table/'+code;
 const pages=await Promise.all(Array.from({length:4},(_,i)=>[i,token(i)]).map(async([i,t])=>{
  const ctx=await b.createBrowserContext();const p=await ctx.newPage();
  p.on('pageerror',e=>console.error('page',i,e.message));
  await p.setViewport({width:360,height:640,deviceScaleFactor:1,isMobile:true,hasTouch:true});
  await p.goto(base);await p.waitForFunction(()=>!!window.est);
  await p.evaluate((t,id)=>window.est(t,id),t,code);await p.waitForSelector('.es-wrap');
  assert.equal((await p.$$('.es-hand .ecard')).length,13);
  assert.ok(await p.$$eval('.es-hand .ecard',cs=>cs.every(c=>{const r=c.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.width>=44&&r.bottom<innerHeight;})));
  return p;
 }));
 const go=async(view,select,text)=>{
  const p=pages[view.publicState.turn];
  await p.waitForFunction(v=>Number(document.querySelector('#ta')?.dataset.version)===v,{},view.version);
  if(text)await p.evaluate((s,t)=>[...document.querySelectorAll(s)].find(b=>b.textContent.trim()===t).click(),select,text);
  else await p.click(select);
  await p.waitForFunction(v=>Number(document.querySelector('#ta')?.dataset.version)>v,{},view.version);
 };
 const log=(m)=>{console.log(m);appendFileSync('/tmp/est-full.log',m+'\n');};
 const status=()=>call(path,0).then(r=>r.json());
 for(let deal=1; deal<=12; deal++){
  let view=await status();
  if(deal>1){
   await pages[0].waitForSelector('.es-wrap button');
   await pages[0].evaluate(()=>{const b=[...document.querySelectorAll('.es-wrap button')].find(x=>x.textContent.trim()==='الجولة اللي بعدها'); if(b)b.click();});
   await pages[0].waitForFunction(d=>document.querySelector('.es-strip')?.innerText.includes(d+' / 12'),{},String(deal));
   view=await status();
  }
  assert.equal(view.publicState.round,deal,'round '+deal);
  assert.equal(view.publicState.phase,'dash','deal '+deal+' starts with dash');
  for(let i=0;i<4;i++)await go(await status(),'.es-est button','عدّي');
  const bid=await status();
  assert.equal(bid.publicState.phase,'bid','deal '+deal+' reaches bidding');
  await pages[bid.publicState.turn].waitForSelector('.es-est select');
  await go(bid,'.es-est button','زايد');
  for(let i=0;i<3;i++)await go(await status(),'.es-est button','باس');
  for(let i=0;i<3;i++)await go(await status(),'.es-est button','2');
  const play=await status();
  assert.equal(play.publicState.phase,'play','deal '+deal+' reaches play');
  for(let i=0;i<52;i++)await go(await status(),'.es-hand .ecard.playable');
  const scored=await status();
  assert.ok(deal===12?['score','done'].includes(scored.publicState.phase):scored.publicState.phase==='score','deal '+deal+' scored');
  assert.equal(scored.publicState.tricks.reduce((a,b)=>a+b,0),13,'deal '+deal+' 13 tricks');
  log('deal '+deal+' complete: tricks '+JSON.stringify(scored.publicState.tricks));
  if(deal===12){
   await pages[0].waitForSelector('.es-score');
   await pages[0].screenshot({path:'/downloads/shots/local-est-final.png',fullPage:true});
  }
 }
 const finalState=await status();
 assert.equal(finalState.publicState.round,12);
 assert.ok(['score','done'].includes(finalState.publicState.phase),'final phase '+finalState.publicState.phase);
 log('final publicState '+JSON.stringify(finalState.publicState).slice(0,600));
 await pages[0].screenshot({path:'/downloads/shots/local-est-final.png',fullPage:true});
 const scores=finalState.publicState.scores??finalState.publicState.score??null;
 log('FINAL round='+finalState.publicState.round+' scores='+JSON.stringify(scores)+' tricksTotal='+finalState.publicState.tricks.reduce((a,b)=>a+b,0));
 const finalText=await pages[0].evaluate(()=>document.querySelector('.es-wrap')?.innerText||'');
 writeFileSync('/tmp/est-final-screen.txt',finalText);
 log('PASS full 12-deal Estimation match through final scoring in four browser clients');
}catch(e){appendFileSync('/tmp/est-full.log','FAIL '+e.message+'\n'+String(e.stack||'').split('\n').slice(0,6).join('\n')+'\n');console.error(e);process.exitCode=1;}
finally{await b.close();server.close();await mf.dispose();}
