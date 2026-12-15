import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {generateKeyPair, SignJWT, importPKCS8} from 'jose';
import {firebaseAuthenticator} from './firebase-auth.mjs';
import {createMeteredLeaseIssuer,readyRoomIce,usableLease} from './relay-pool.mjs';

test('Firebase adapter verifies signature, project, expiry, and auth time without trusting request identity',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'qa-firebase-auth-'));
 let cert,key;
 try{
  execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-keyout',join(dir,'key.pem'),'-out',join(dir,'cert.pem'),'-subj','/CN=offline-test-fixture','-days','1'],{stdio:'ignore'});
  cert=readFileSync(join(dir,'cert.pem'),'utf8');key=await importPKCS8(readFileSync(join(dir,'key.pem'),'utf8'),'RS256');
 }finally{rmSync(dir,{recursive:true,force:true});}
 const {privateKey:forger}=await generateKeyPair('RS256');
 const seconds=Math.floor(Date.now()/1000);
 const token=(change={},signer=key,kid='fixture')=>new SignJWT({aud:'demo-hamlagaa',iss:'https://securetoken.google.com/demo-hamlagaa',sub:'verified-user',iat:seconds-1,auth_time:seconds-5,exp:seconds+60,...change}).setProtectedHeader({alg:'RS256',kid}).sign(signer);
 let fetches=0;
 const auth=firebaseAuthenticator({projectId:'demo-hamlagaa',fetchKeys:async()=>{fetches++;return Response.json({fixture:cert},{headers:{'Cache-Control':'public, max-age=120'}});}});
 const req=t=>new Request('https://local.test/private-table/ABCDE',{headers:{Authorization:'Bearer '+t,'X-User-Id':'spoofed-user'}});
 assert.equal(await auth(req(await token())),'verified-user');
 assert.equal(await auth(req(await token({auth_time:seconds+1}))),null);
 const forged=await token({},forger);
 await assert.rejects(()=>auth(req(forged)));
 const wrongAudience=await token({aud:'demo-other'});
 await assert.rejects(()=>auth(req(wrongAudience)));
 const expired=await token({exp:seconds-1});
 await assert.rejects(()=>auth(req(expired)));
 assert.equal(await auth(req(await token({},key,'untrusted-kid'))),null);
 assert.equal(fetches,1);
});

test('relay is issued only by offline mock provider and served only when warmed to an authorized player',async()=>{
 let t=1000000, calls=0;
 assert.throws(()=>createMeteredLeaseIssuer({hostname:'example.invalid',secretKey:'local-test-only'}),/CONFIG_REQUIRED/);
 const issue=createMeteredLeaseIssuer({hostname:'demo.metered.live',secretKey:'local-test-only',clock:()=>t,fetchProvider:async(url,opts)=>{
  calls++;assert.equal(url.host,'demo.metered.live');assert.equal(opts.redirect,'error');assert.equal(JSON.parse(opts.body).expiryInSeconds,3600);
  return Response.json({username:'sample-local',password:'sample-local-only'});
 }});
 const lease=await issue();
 const args={roomId:'test-room',uid:'user-1',authorize:async(room,uid)=>room==='test-room'&&uid==='user-1',readPool:async()=>[lease],clock:()=>t};
 assert.equal(usableLease(lease,t),false);
 assert.deepEqual(await readyRoomIce(args),[]);
 await assert.rejects(()=>readyRoomIce({...args,uid:'outsider'}),/NOT_AN_AUDIO_PARTICIPANT/);
 t+=120001;
 assert.equal((await readyRoomIce(args)).length,1);
 t=lease.expiresAt-1;
 assert.deepEqual(await readyRoomIce(args),[]);
 assert.equal(calls,1);
});
