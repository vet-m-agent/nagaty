// Server prep only. Never call this during APK/build generation. Configuration,
// budget and durable pool ownership are supplied by a separately authorized deploy.
const LEASE_TTL=3600;
const PROPAGATION_MARGIN=120000;
const MIN_REMAINING=600000;
export const usableLease=(lease,now=Date.now())=>!!lease&&lease.readyAt<=now&&lease.expiresAt-now>=MIN_REMAINING;
export function createMeteredLeaseIssuer({hostname,secretKey,fetchProvider=globalThis.fetch,clock=Date.now}){
 if(!/^[a-z0-9-]+\.metered\.live$/.test(hostname||'')||typeof secretKey!=='string'||!secretKey)throw new Error('RELAY_PROVIDER_CONFIG_REQUIRED');
 return async function issue(){
   const endpoint=new URL('https://'+hostname+'/api/v1/turn/credential');
   endpoint.searchParams.set('secretKey',secretKey);
   let r;
   try{r=await fetchProvider(endpoint,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({expiryInSeconds:LEASE_TTL,label:'hamlagaa short-lived relay'})});}
   catch{throw new Error('RELAY_ISSUER_UNAVAILABLE');}
   if(!r.ok)throw new Error('RELAY_ISSUER_UNAVAILABLE');
   let item;
   try{item=await r.json();}catch{throw new Error('RELAY_ISSUER_UNAVAILABLE');}
   if(typeof item.username!=='string'||!item.username||typeof item.password!=='string'||!item.password)throw new Error('INVALID_RELAY_RESPONSE');
   const now=clock();
   return {readyAt:now+PROPAGATION_MARGIN,expiresAt:now+LEASE_TTL*1000,
    iceServers:[{urls:['turn:global.relay.metered.ca:443?transport=tcp','turns:global.relay.metered.ca:443?transport=tcp'],username:item.username,credential:item.password}]};
 };
}
export async function readyRoomIce({roomId,uid,authorize,readPool,clock=Date.now}){
 if(typeof authorize!=='function'||!(await authorize(roomId,uid)))throw new Error('NOT_AN_AUDIO_PARTICIPANT');
 const lease=(await readPool(roomId)).filter(l=>usableLease(l,clock())).sort((a,b)=>b.expiresAt-a.expiresAt)[0];
 // Client can try direct ICE if a pre-warmed lease isn't available. Never fall
 // back to the old bundled key or mint a new credential on each caller request.
 return lease?structuredClone(lease.iceServers):[];
}
