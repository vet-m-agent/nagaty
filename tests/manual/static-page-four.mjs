import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {buildEdgeRoomWorker} from '/tmp/nagaty/server/edge-room-entry.mjs';
import {sqlRoomStore} from '/tmp/nagaty/server/room-store-sql.mjs';
import {pilotAuthenticator, pilotIssuer} from '/tmp/nagaty/server/pilot-auth.mjs';
const puppeteer = (await import('/tmp/pt/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js')).default;
const pair = await crypto.subtle.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, true, ['sign', 'verify']);
const priv = await crypto.subtle.exportKey('jwk', pair.privateKey);
const pub = await crypto.subtle.exportKey('jwk', pair.publicKey);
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
const ORIGIN = 'http://127.0.0.1:8801';
const worker = buildEdgeRoomWorker({
  authenticate: pilotAuthenticator({publicJwk: JSON.stringify(pub), audience: 'pilot-static'}),
  issueToken: pilotIssuer({privateJwk: JSON.stringify(priv), audience: 'pilot-static'}),
  openStore: code => Object.assign(sqlRoomStore({sql, code}), {sql}),
  origins: [ORIGIN],
  randomRoomCode: () => 'ZQ4M7T2K'
});
const types = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8'};
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, ORIGIN);
  if (url.pathname.startsWith('/api/')) {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const r = await worker.fetch(new Request(ORIGIN + url.pathname.replace(/^\/api/, '') + url.search, {
      method: req.method,
      headers: {Origin: ORIGIN, ...(req.headers.authorization ? {Authorization: req.headers.authorization} : {}), ...(body ? {'Content-Type': 'application/json'} : {})},
      body
    }));
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(Buffer.from(await r.arrayBuffer()));
    return;
  }
  const file = url.pathname === '/' ? '/index.html' : url.pathname;
  try {
    const data = await readFile('/tmp/pilot-static' + file);
    const ext = file.slice(file.lastIndexOf('.'));
    res.writeHead(200, {'Content-Type': types[ext] || 'application/octet-stream'});
    res.end(data);
  } catch { res.writeHead(404); res.end('not found'); }
});
await new Promise(r => server.listen(8801, '127.0.0.1', r));
const b = await puppeteer.launch({executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox']});
try {
  const mk = async name => {
    const ctx = await b.createBrowserContext();
    const page = await ctx.newPage();
    await page.setViewport({width: 390, height: 780});
    page.on('pageerror', e => console.log('pageerror', name, e.message));
    await page.goto(ORIGIN + '/', {waitUntil: 'networkidle2'});
    await page.type('#name', name);
    return page;
  };
  const host = await mk('Hosam');
  await host.click('#create');
  await host.waitForFunction(() => document.getElementById('share').textContent.length === 8, {timeout: 10000});
  const code = await host.$eval('#share', el => el.textContent);
  const guests = [];
  for (const n of ['Mona', 'Sara', 'Omar']) {
    const p = await mk(n);
    await p.type('#code', code);
    await p.click('#join');
    guests.push(p);
  }
  const all = [host, ...guests];
  for (const p of all) await p.waitForFunction(() => document.querySelectorAll('#ta .ecard').length > 0, {timeout: 20000});
  const counts = [];
  for (const p of all) counts.push(await p.evaluate(() => ({cards: document.querySelectorAll('#ta .ecard').length, status: document.getElementById('status').textContent, seatRows: document.querySelectorAll('#ta .es-seat').length})));
  await host.screenshot({path: '/downloads/shots/static-pilot-board.png'});
  console.log('code', code);
  console.log(JSON.stringify(counts, null, 1));
} finally { await b.close(); server.close(); }
