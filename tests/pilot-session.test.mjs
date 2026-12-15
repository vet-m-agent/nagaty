import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildEdgeRoomWorker } from '../server/edge-room-entry.mjs';
import { pilotAuthenticator, pilotIssuer } from '../server/pilot-auth.mjs';
import { sqlRoomStore } from '../server/room-store-sql.mjs';

async function keys() {
  const pair = await crypto.subtle.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, true, ['sign', 'verify']);
  return {priv: await crypto.subtle.exportKey('jwk', pair.privateKey), pub: await crypto.subtle.exportKey('jwk', pair.publicKey)};
}

function fakeDb() {
  const rows = new Map();
  const sql = async (text, params = []) => {
    const t = text.replace(/\s+/g, ' ').trim();
    if (t.startsWith('select state')) { const r = rows.get(params[0]); return r ? [{state: structuredClone(r.state), revision: r.revision}] : []; }
    if (t.startsWith('update private_rooms set state')) { const r = rows.get(params[0]); if (!r || r.revision !== params[2]) return []; r.state = JSON.parse(params[1]); r.revision += 1; r.last_active = Date.now(); return [{revision: r.revision}]; }
    if (t.startsWith('insert into private_rooms')) { if (rows.has(params[0])) return []; rows.set(params[0], {state: JSON.parse(params[1]), revision: 0, created_at: Date.now(), last_active: Date.now()}); return [{code: params[0]}]; }
    if (t.startsWith('select last_active')) { const r = rows.get(params[0]); return r ? [{last_active: new Date(r.last_active).toISOString(), created_at: new Date(r.created_at).toISOString()}] : []; }
    if (t.startsWith('delete from private_rooms')) { rows.delete(params[0]); return [{code: params[0]}]; }
    throw new Error('unexpected sql: ' + t);
  };
  return {sql};
}

async function harness() {
  const {priv, pub} = await keys();
  const db = fakeDb();
  const worker = buildEdgeRoomWorker({
    authenticate: pilotAuthenticator({publicJwk: JSON.stringify(pub), audience: 'pilot-test'}),
    issueToken: pilotIssuer({privateJwk: JSON.stringify(priv), audience: 'pilot-test'}),
    openStore: code => Object.assign(sqlRoomStore({sql: db.sql, code}), {sql: db.sql}),
    origins: [],
    randomRoomCode: () => 'ABCD2345'
  });
  const call = (token, path, body) => worker.fetch(new Request('https://edge.test' + path, {method: body ? 'POST' : 'GET', headers: {...(token ? {Authorization: 'Bearer ' + token} : {}), ...(body ? {'Content-Type': 'application/json'} : {})}, body: body ? JSON.stringify(body) : undefined}));
  return {call};
}

test('a plain open link gets its own pilot identity and can create a room', async () => {
  const {call} = await harness();
  const page = await call(null, '/');
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type'), /text\/html/);
  assert.equal((await call(null, '/private-lobby', {gameId: 'estmish', name: 'Host'})).status, 401);
  const one = await call(null, '/pilot-session');
  assert.equal(one.status, 200);
  const first = await one.json();
  assert.match(first.uid, /^pilot-[a-z0-9]{4,20}$/);
  const two = await (await call(null, '/pilot-session')).json();
  assert.notEqual(two.uid, first.uid, 'each visitor is a different seat');
  const made = await call(first.token, '/private-lobby', {gameId: 'estmish', name: 'Host'});
  assert.equal(made.status, 201);
  const code = (await made.json()).code;
  const joined = await call(two.token, '/private-lobby/' + code + '/join', {name: 'Friend'});
  assert.equal(joined.status, 200);
  assert.equal((await joined.json()).names.length, 2);
  const forged = first.token.slice(0, -4) + 'AAAA';
  assert.equal((await call(forged, '/private-lobby/' + code + '/join', {name: 'Forger'})).status, 401);
});

test('without a minting key the session route refuses instead of inventing identity', async () => {
  const db = fakeDb();
  const worker = buildEdgeRoomWorker({
    authenticate: async () => null,
    openStore: code => Object.assign(sqlRoomStore({sql: db.sql, code}), {sql: db.sql}),
    origins: []
  });
  const res = await worker.fetch(new Request('https://edge.test/pilot-session'));
  assert.equal(res.status, 503);
  assert.equal((await res.json()).error, 'PILOT_SESSION_UNAVAILABLE');
});
