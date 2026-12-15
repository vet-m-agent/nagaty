// Standalone disposable preview entry. It never accepts production Firebase auth
// or contacts Firestore. The temporary fixture issuer's private key stays local.
import { decodeProtectedHeader, importJWK, jwtVerify } from 'jose';
import { buildRoomWorker, PrivateRoomObject } from './room-worker.mjs';
export { PrivateRoomObject };
const ISSUER='hamlagaa-synthetic-preview';
export function pilotAuth({audience,publicJwk,expiresAt,now=Date.now}){
 if(typeof audience!=='string'||!/^hamlagaa-qa-[a-z0-9]{12,45}$/.test(audience))throw Error('INVALID_PILOT_AUDIENCE');
 if(!Number.isSafeInteger(expiresAt)||expiresAt<=now()||expiresAt-now()>3600_000)throw Error('INVALID_PILOT_EXPIRY');
 const jwk=JSON.parse(publicJwk);
 if(jwk.kty!=='EC'||jwk.crv!=='P-256'||!jwk.x||!jwk.y||jwk.d)throw Error('INVALID_PILOT_PUBLIC_KEY');
 const verify=importJWK(jwk,'ES256');
 return async (request)=>{
  if(now()>=expiresAt)return null;
  const token=/^Bearer ([A-Za-z0-9_.-]{1,2300})$/.exec(request.headers.get('Authorization')||'')?.[1];
  if(!token||decodeProtectedHeader(token).alg!=='ES256')return null;
  const {payload}=await jwtVerify(token,await verify,{algorithms:['ES256'],issuer:ISSUER,audience,currentDate:new Date(now()),requiredClaims:['sub','iat','exp'],maxTokenAge:'1h'});
  if(!/^fixture-[0-5]$/.test(payload.sub)||!Number.isInteger(payload.exp)||payload.exp*1000>expiresAt)return null;
  return payload.sub;
 };
}
let config;
export default {async fetch(req,env){
 try{
  const expiry=Number(env.PILOT_EXPIRES_AT);
  if(env.REQUIRE_PILOT_ALLOWLIST!=='1'||!env.PILOT_UIDS||Date.now()>=expiry)return new Response('Preview unavailable',{status:503,headers:{'Cache-Control':'no-store'}});
  if(!config) config=buildRoomWorker({authenticate:pilotAuth({audience:env.PILOT_AUDIENCE,publicJwk:env.PILOT_PUBLIC_JWK,expiresAt:expiry})});
  return config.fetch(req,env);
 }catch{return new Response('Preview unavailable',{status:503,headers:{'Cache-Control':'no-store'}});}
}};
