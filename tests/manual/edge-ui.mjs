// Manual end-to-end QA for the SQL room API and the pilot page it serves:
// four browser clients open the page, create and join a room by UI, and play a
// full Estimation deal. In-process only: no deploy, no database, no network.
// Run: node tests/manual/edge-ui.mjs   (needs puppeteer-core + Chrome)
import http from 'node:http';
import assert from 'node:assert/strict';
import { buildEdgeRoomWorker } from '../../server/edge-room-entry.mjs';
import { sqlRoomStore } from '../../server/room-store-sql.mjs';
const puppeteer = (await import(process.env.PUPPETEER_CORE || '/tmp/pt/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js')).default;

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
const worker = buildEdgeRoomWorker({
  authenticate: async req => req.headers.get('Authorization')?.match(/^Bearer user-(\d)$/)?.[1] ?? null,
  openStore: code => Object.assign(sqlRoomStore({sql, code}), {sql}),
  origins: ['http://127.0.0.1:8799']
});
const server = http.createServer(async (req, res) => {
  try {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const r = await worker.fetch(new Request('http://127.0.0.1:8799' + req.url, {
      method: req.method,
      headers: {Origin: 'http://127.0.0.1:8799', ...(req.headers.authorization ? {Authorization: req.headers.authorization} : {}), ...(body ? {'Content-Type': 'application/json'} : {})},
      body
    }));
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(Buffer.from(await r.arrayBuffer()));
  } catch (e) { res.writeHead(500); res.end(String(e.message)); }
});
await new Promise(r => server.listen(8799, '127.0.0.1', r));
const b = await puppeteer.launch({executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox']});
try {
  const pages = [];
  for (let i = 0; i < 4; i++) {
    const ctx = await b.createBrowserContext();
    const p = await ctx.newPage();
    await p.setViewport({width: 360, height: 640, deviceScaleFactor: 1, isMobile: true, hasTouch: true});
    await p.goto('http://127.0.0.1:8799/?t=user-' + i, {waitUntil: 'load'});
    await p.waitForSelector('#name');
    await p.type('#name', 'لاعب ' + (i + 1));
    pages.push(p);
  }
  await pages[0].click('#create');
  await pages[0].waitForFunction(() => document.getElementById('share')?.textContent?.length === 8, {timeout: 15000});
  const code = await pages[0].evaluate(() => document.getElementById('share').textContent);
  assert.match(code, /^[A-HJ-NP-Z2-9]{8}$/);
  for (const p of pages.slice(1)) {
    await p.type('#code', code);
    await p.click('#join');
  }
  for (const p of pages) {
    await p.waitForSelector('.es-hand .ecard', {timeout: 15000});
    assert.equal((await p.$$('.es-hand .ecard')).length, 13, 'each seat holds thirteen cards');
  }
  const call = (path, body) => fetch('http://127.0.0.1:8799' + path, {method: body ? 'POST' : 'GET', headers: {Authorization: 'Bearer user-0', 'Content-Type': 'application/json'}, body: body ? JSON.stringify(body) : undefined});
  const status = () => call('/private-table/' + code).then(r => r.json());
  const go = async (view, select, text) => {
    const p = pages[view.publicState.turn];
    await p.waitForFunction(v => Number(document.querySelector('#ta')?.dataset.version) === v, {}, view.version);
    if (text) await p.evaluate((s, t) => [...document.querySelectorAll(s)].find(x => x.textContent.trim() === t).click(), select, text);
    else await p.click(select);
    await p.waitForFunction(v => Number(document.querySelector('#ta')?.dataset.version) > v, {}, view.version);
  };
  for (let i = 0; i < 4; i++) await go(await status(), '.es-est button', 'عدّي');
  const bid = await status();
  await pages[bid.publicState.turn].waitForSelector('.es-est select');
  await go(bid, '.es-est button', 'زايد');
  for (let i = 0; i < 3; i++) await go(await status(), '.es-est button', 'باس');
  for (let i = 0; i < 3; i++) await go(await status(), '.es-est button', '2');
  assert.equal((await status()).publicState.phase, 'play');
  for (let i = 0; i < 52; i++) await go(await status(), '.es-hand .ecard.playable');
  const scored = await status();
  assert.equal(scored.publicState.phase, 'score');
  assert.equal(scored.publicState.tricks.reduce((a, x) => a + x, 0), 13);
  await pages[0].waitForSelector('.es-score');
  await pages[0].screenshot({path: '/downloads/shots/edge-pilot-score.png', fullPage: true});
  console.log('PASS pilot page served by the room function: four clients created and joined by UI and played a full Estimation deal (' + code + ')');
} finally { await b.close(); server.close(); }
