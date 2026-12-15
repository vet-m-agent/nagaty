import { test } from 'node:test';
import assert from 'node:assert/strict';
import { firebaseIdTokenAuthenticator } from '../server/firebase-auth.mjs';

const b64u = bytes => Buffer.from(bytes).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const enc = s => new TextEncoder().encode(s);

async function signer() {
  const pair = await crypto.subtle.generateKey({name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256'}, true, ['sign', 'verify']);
  const pub = await crypto.subtle.exportKey('jwk', pair.publicKey);
  const mint = async (claims, kid = 'k1') => {
    const head = b64u(enc(JSON.stringify({alg: 'RS256', kid, typ: 'JWT'})));
    const body = b64u(enc(JSON.stringify(claims)));
    const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, enc(head + '.' + body));
    return head + '.' + body + '.' + b64u(new Uint8Array(sig));
  };
  const jwks = {keys: [{kty: 'RSA', kid: 'k1', n: pub.n, e: pub.e, alg: 'RS256', use: 'sig'}]};
  return {mint, jwks};
}

const req = token => new Request('https://edge.test/', {headers: {Authorization: 'Bearer ' + token}});
const base = now => ({iss: 'https://securetoken.google.com/hamlagaa', aud: 'hamlagaa', sub: 'uid123', user_id: 'uid123', iat: now - 5, exp: now + 3000});

test('a real Firebase-shaped token is accepted and returns the uid', async () => {
  const {mint, jwks} = await signer();
  const now = () => 1_700_000_000_000;
  const auth = firebaseIdTokenAuthenticator({projectId: 'hamlagaa', now, fetchJwks: async () => jwks});
  assert.equal(await auth(req(await mint(base(Math.floor(now() / 1000))))), 'uid123');
});

test('wrong audience, wrong issuer, expired, tampered and foreign keys are refused', async () => {
  const {mint, jwks} = await signer();
  const now = () => 1_700_000_000_000;
  const secs = Math.floor(now() / 1000);
  const auth = firebaseIdTokenAuthenticator({projectId: 'hamlagaa', now, fetchJwks: async () => jwks});
  assert.equal(await auth(req(await mint({...base(secs), aud: 'other'}))), null);
  assert.equal(await auth(req(await mint({...base(secs), iss: 'https://securetoken.google.com/other'}))), null);
  assert.equal(await auth(req(await mint({...base(secs), exp: secs - 10}))), null);
  assert.equal(await auth(req(await mint({...base(secs), sub: 'a', user_id: 'b'}))), null);
  const good = await mint(base(secs));
  const tampered = good.split('.');
  tampered[1] = b64u(enc(JSON.stringify({...base(secs), sub: 'attacker', user_id: 'attacker'})));
  assert.equal(await auth(req(tampered.join('.'))), null);
  assert.equal(await auth(req(await mint(base(secs), 'unknown-kid'))), null);
  const foreign = await signer();
  assert.equal(await auth(req(await foreign.mint(base(secs)))), null);
  assert.equal(await auth(req('not-a-token')), null);
});
