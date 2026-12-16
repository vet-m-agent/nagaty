// Server-side route adapter. No default identity source: a deployment must supply
// verified identity and a transaction-capable store. Never expose raw room records.
import { privateTableResponse, privateTableAct, advanceBots } from './private-table.mjs';
const json = (data,status=200) => Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
const actionErrors=new Set(['DISCUSSION_NOT_OVER','INVALID_VOTE','ALREADY_VOTED','ROUND_NOT_OVER','MATCH_NOT_OVER','INVALID_ACTION','OUTDATED_ACTION']);
export function privateTableHandler({ authenticate, store, now=Date.now }) {
  if(typeof authenticate!=='function'||!store?.read||!store?.transaction) throw new Error('PRIVATE_TABLE_ADAPTER_REQUIRED');
  return async (req) => {
    const path=new URL(req.url).pathname;
    const match=/^\/private-table\/([A-Z2-9]{5,16})$/.exec(path);
    if(!match) return json({error:'NOT_FOUND'},404);
    if (!['GET','POST'].includes(req.method)) return json({error:'METHOD_NOT_ALLOWED'},405);
    let uid;
    try { uid=await authenticate(req); }
    catch { return json({error:'SIGN_IN_REQUIRED'},401); }
    if(typeof uid!=='string'||!uid) return json({error:'SIGN_IN_REQUIRED'},401);
    const code=match[1];
    try {
      if(req.method==='GET') {
        let r=await store.read(code);
        if(!r) return json({error:'NOT_FOUND'},404);
        // Solo rooms: a poll is also the moment the bots take their turn, so a
        // single player's board keeps moving with nobody else online.
        if(advanceBots(r,now())) {
          await store.transaction(code, current=>{
            if(!current) throw new Error('NOT_FOUND');
            const next=advanceBots(current,now());
            return {record:next||current, out:null};
          });
          r=await store.read(code);
        }
        return json({...privateTableResponse(r,uid),serverNow:now()});
      }
      const type=req.headers.get('Content-Type')?.split(';')[0].trim();
      if(type!=='application/json') return json({error:'INVALID_CONTENT_TYPE'},415);
      const reader=req.body?.getReader();
      const decoder = new TextDecoder();
      let size=0, raw='';
      if(!reader) return json({error:'INVALID_ACTION'},400);
      while(true){
        const {done,value}=await reader.read();
        if(done)break;
        size+=value.byteLength;
        if(size>2048){await reader.cancel();return json({error:'ACTION_TOO_LARGE'},413);}
        raw+=decoder.decode(value,{stream:true});
      }
      raw+=decoder.decode();
      let input;
      try{input=JSON.parse(raw);}catch{return json({error:'INVALID_ACTION'},400);}
      if(!Number.isInteger(input?.version)||input.version<0||typeof input.action!=='object'||!input.action) return json({error:'INVALID_ACTION'},400);
      const projected=await store.transaction(code, current=>{
        if(!current) throw new Error('NOT_FOUND');
        const next=privateTableAct(current,uid,input.version,input.action,now());
        const after=advanceBots(next.record,now());
        const record=after||next.record;
        return {record,out:privateTableResponse(record,uid)};
      });
      return json({...projected,serverNow:now()});
    } catch(e) {
      if(e.message==='NOT_FOUND'||e.message==='NOT_A_PLAYER') return json({error:'NOT_FOUND'},404);
      if(actionErrors.has(e.message)) return json({error:e.message},409);
      return json({error:'MOVE_REJECTED'},422);
    }
  };
}
