import { decodeProtectedHeader, importX509, jwtVerify } from 'jose';
const KEY_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
// A valid Firebase user token is identity only, not room membership or a moderator grant.
export function firebaseAuthenticator({projectId, fetchKeys=globalThis.fetch, clock=Date.now}){
 if(typeof projectId!=='string'||!/^[a-z][a-z0-9-]{4,39}$/.test(projectId))throw new Error('INVALID_FIREBASE_PROJECT');
 let cache, refresh;
 async function keys(){
  if(cache&&clock()<cache.until)return cache.keys;
  if(!refresh)refresh=(async()=>{
   const res=await fetchKeys(KEY_URL,{method:'GET',redirect:'error'});
   if(!res.ok)throw new Error('PUBLIC_KEYS_UNAVAILABLE');
   const cc=res.headers.get('Cache-Control')||'';
   const ttl=Math.min(86400,Number(cc.match(/(?:^|,\s*)max-age=(\d+)/i)?.[1]||0));
   const certs=Object.entries(await res.json());
   if(!certs.length||certs.length>30)throw new Error('PUBLIC_KEYS_UNAVAILABLE');
   const imported=new Map(await Promise.all(certs.map(async([id,cert])=>[id,await importX509(cert,'RS256')])));
   cache={keys:imported,until:clock()+ttl*1000};
   return imported;
  })().finally(()=>{refresh=null;});
  return refresh;
 }
 return async req=>{
  const header=req.headers.get('Authorization')||'';
  const m=/^Bearer ([A-Za-z0-9_.-]{1,8192})$/.exec(header);
  if(!m)return null;
  const token=m[1];
  const {alg,kid}=decodeProtectedHeader(token);
  if(alg!=='RS256'||typeof kid!=='string'||!kid||kid.length>128)return null;
  const key=(await keys()).get(kid);
  if(!key)return null;
  const now=clock();
  const {payload:p}=await jwtVerify(token,key,{algorithms:['RS256'],issuer:'https://securetoken.google.com/'+projectId,audience:projectId,
   requiredClaims:['sub','iat','exp','auth_time'],currentDate:new Date(now)});
  const seconds=Math.floor(now/1000);
  if(p.aud!==projectId||typeof p.sub!=='string'||!p.sub||p.sub.length>128||!Number.isInteger(p.iat)||p.iat>seconds||!Number.isInteger(p.auth_time)||p.auth_time>p.iat||p.auth_time<0)return null;
  return p.sub;
 };
}
