import assert from 'node:assert/strict';
import {test} from 'node:test';
import {generateKeyPair,SignJWT,exportJWK} from 'jose';
import {pilotAuth} from './temporary-pilot.mjs';

test('temporary pilot accepts only signed synthetic tokens before expiration, not production-shaped identities',async()=>{
 const {privateKey,publicKey}=await generateKeyPair('ES256',{extractable:true});
 const sec=Math.floor(Date.now()/1000);let time=sec*1000;
 const aud='hamlagaa-qa-abcd1234ef56';
 const opts={audience:aud,publicJwk:JSON.stringify(await exportJWK(publicKey)),expiresAt:(sec+600)*1000,now:()=>time};
 const auth=pilotAuth(opts);
 const token=(patch={})=>new SignJWT({sub:'fixture-0',aud,iss:'hamlagaa-synthetic-preview',exp:sec+500,iat:sec,...patch}).setProtectedHeader({alg:'ES256'}).sign(privateKey);
 const request=(token)=>new Request('http://fixture.invalid/private-lobby',{headers:token?{Authorization:'Bearer '+token}:{}});
 assert.equal(await auth(request()),null);
 assert.equal(await auth(request(await token())),'fixture-0');
 assert.equal(await auth(request(await token({sub:'production-example-uid'}))),null);
 assert.equal(await auth(request(await token({exp:sec+900}))),null);
 const wrong=await token({iss:'https://securetoken.google.com/hamlagaa'});await assert.rejects(()=>auth(request(wrong)));
 time=(sec+601)*1000;assert.equal(await auth(request(await token())),null);
});
