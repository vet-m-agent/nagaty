// Offline pilot client. The authenticated endpoint and lobby are supplied by the caller.
import { h } from './ui.js';
import { jaseesBoard } from './jaseesboard.js';
import { estmishBoard } from './estmishboard.js';
import { categoriesBoard } from './categoriesboard.js';
export function mountPrivateTable({endpoint, headers, area, onError=()=>{}, pollInterval=1400, waitForChanges=false}) {
  let view=null, timeout=null, stopped=false, acting=false, polling=false;
  const signal=new AbortController();
  const render = (latest) => {
    if (view && latest.version < view.version) return;
    const changed = view?.version!==latest.version || (view?.publicState.phase==='discuss' && Math.abs(latest.serverNow - (view?.serverNow||0)) > 2000);
    view=latest;
    area.dataset.version = latest.version;
    if(!changed)return;
    const p=latest.publicState;
    const state={...p,serverNow:latest.serverNow};
    if(latest.gameId==='categories') area.replaceChildren(categoriesBoard(state,latest.own,latest.names,act));
    else if(latest.gameId==='jasees') area.replaceChildren(jaseesBoard(state,latest.seat,latest.names,act,latest.own));
    else if(latest.gameId==='estmish') {
      const hands = Array(state.n).fill(null);
      hands[latest.seat]=latest.own.hand;
      area.replaceChildren(estmishBoard({...state,hands},latest.seat,state.turn===latest.seat,latest.names,act));
      if (state.result) area.append(h('button',{class:'btn wide',text:'ماتش جديد',onclick:()=>act({t:'rematch'})}));
    }
  };
  async function request(action, holdForUpdate=false) {
    const requestHeaders = new Headers(await headers());
    if(action) requestHeaders.set('Content-Type','application/json');
    const opts={headers:requestHeaders,signal:signal.signal,redirect:'error',cache:'no-store',method:action?'POST':'GET'};
    if(action) opts.body=JSON.stringify({version:view.version,action});
    const url=new URL(endpoint,location.origin);
    if(!action&&holdForUpdate&&waitForChanges&&view){
      url.searchParams.set('after',String(view.version));
      url.searchParams.set('wait','8500');
    }
    const res=await fetch(url,opts);
    const body=await res.json();
    if(!res.ok) throw new Error(body.error||'ROOM_UNAVAILABLE');
    if(!stopped) render(body);
  }
  async function act(action) {
    if(acting||stopped||!view)return;
    acting=true;
    try { await request(action); }
    catch(e) {
      if(!stopped && e.message!=='OUTDATED_ACTION') onError(e);
      if(!stopped && e.message==='OUTDATED_ACTION') {
        try {await request();} catch(err){if(!stopped)onError(err);}
      }
    } finally {acting=false;}
  }
  async function poll(){
    if(stopped)return;
    if(!acting&&!polling){
      polling=true;
      try { await request(null,true); }
      catch(e) { if(!stopped)onError(e); }
      finally { polling=false; }
    }
    if(!stopped)timeout=setTimeout(poll,waitForChanges ? 200 : Math.max(100,pollInterval));
  }
  poll();
  return () => {stopped=true;clearTimeout(timeout);signal.abort();area.replaceChildren();};
}
