// Host-neutral room API for the final app: the same lobby, table, chat and
// expiry rules the Durable Object enforces, on top of a compare-and-set SQL
// store. Everything is injected, so this file is exercised in Node against a
// fake store and a fake identity check; the Deno/Postgres wiring lives in
// edge-room-main.mjs and is the only part that needs a real runtime.
import { privateTableHandler } from './private-table-http.mjs';
import { newRoom, joinRoom, fillWithBots, lobbyView, chatSeat, appendChat, roomName } from './private-lobby.mjs';
import { expireRoomIfStale } from './room-store-sql.mjs';
import { PILOT_HTML } from './edge-page.mjs';
import { PILOT_JS, PILOT_CSS } from './pilot-bundle.mjs';

export const ROOM_CODE = /^[A-HJ-NP-Z2-9]{8}$/;
const HEADERS = {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff'};
const reply = (body, status = 200) => new Response(JSON.stringify(body), {status, headers: HEADERS});
const error = (code, status) => reply({error: code}, status);
const ROUTE = /^\/(private-table|private-lobby|private-chat)\/([A-HJ-NP-Z2-9]{8})(\/join|\/fill)?$/;
const randomCode = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), v => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[v & 31]).join('');
async function readJson(req, max = 2048) {
  const type = req.headers.get('Content-Type')?.split(';')[0].trim();
  if (type !== 'application/json') throw new Error('INVALID_CONTENT_TYPE');
  const text = await req.text();
  if (text.length > max) throw new Error('BODY_TOO_LARGE');
  return JSON.parse(text);
}

export function buildEdgeRoomWorker({authenticate, openStore, issueToken = null, expire = null, ttlMs = 6 * 60 * 60 * 1000, allowlist = null, origins = [], randomRoomCode = randomCode, now = () => Date.now()}) {
  if (typeof authenticate !== 'function' || typeof openStore !== 'function') throw new Error('EDGE_ROOM_ADAPTER_REQUIRED');
  const allowed = new Set(origins.map(o => String(o).trim()).filter(Boolean));
  const pilot = allowlist ? new Set(allowlist) : null;
  const cors = origin => (origin && allowed.has(origin)) ? {'Access-Control-Allow-Origin': origin, Vary: 'Origin'} : {};

  return {async fetch(req) {
    const origin = req.headers.get('Origin');
    // Hosts mount the function under their own prefix, so anchor on the route
    // names instead of assuming where the function starts.
    const raw = new URL(req.url).pathname;
    const routeMatch = raw.match(/\/(private-lobby|private-table|private-chat|pilot-session|pilot\.js|pilot\.css)(\/[A-Za-z0-9\/?=&._-]*)?$/);
    const path = routeMatch ? '/' + routeMatch[1] + (routeMatch[2] || '') : '/';
    if (origin && !allowed.has(origin)) return new Response(JSON.stringify({error: 'ORIGIN_NOT_ALLOWED'}), {status: 403, headers: HEADERS});
    if (req.method === 'OPTIONS') return new Response(null, {status: 204, headers: {...cors(origin), 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Max-Age': '600'}});
    // The pilot page is served by this same function: no hosting deploy, no sign-in.
    if (req.method === 'GET') {
      const staticPath = path;
      if (staticPath === '/' || staticPath === '/index.html') return new Response(PILOT_HTML, {status: 200, headers: {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'}});
      if (staticPath === '/pilot.js') return new Response(PILOT_JS, {status: 200, headers: {'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store'}});
      if (staticPath === '/pilot.css') return new Response(PILOT_CSS, {status: 200, headers: {'Content-Type': 'text/css; charset=utf-8', 'Cache-Control': 'no-store'}});
    }
    // A shared link has to work with nothing handed out per person: each
    // visitor asks the function for its own pilot identity, and the page keeps
    // it in localStorage so a reload lands back in the same seat.
    if (req.method === 'GET' && path === '/pilot-session') {
      if (typeof issueToken !== 'function') return new Response(JSON.stringify({error: 'PILOT_SESSION_UNAVAILABLE'}), {status: 503, headers: {...HEADERS, ...cors(origin)}});
      try {
        const made = await issueToken();
        return new Response(JSON.stringify(made), {status: 200, headers: {...HEADERS, ...cors(origin)}});
      } catch {
        return new Response(JSON.stringify({error: 'PILOT_SESSION_FAILED'}), {status: 500, headers: {...HEADERS, ...cors(origin)}});
      }
    }
    let uid = null;
    try { uid = await authenticate(req); } catch { uid = null; }
    if (!uid) return new Response(JSON.stringify({error: 'SIGN_IN_REQUIRED'}), {status: 401, headers: {...HEADERS, ...cors(origin)}});
    if (pilot && !pilot.has(uid)) return new Response(JSON.stringify({error: 'PILOT_NOT_AVAILABLE'}), {status: 403, headers: {...HEADERS, ...cors(origin)}});

    const url = new URL(req.url);
    const withCors = res => { const out = new Response(res.body, res); for (const [k, v] of Object.entries(cors(origin))) out.headers.set(k, v); return out; };

    try {
      if (path === '/private-lobby' && req.method === 'POST') {
        const input = await readJson(req);
        const made = newRoom({gameId: input?.gameId, name: input?.name, uid, now: now(), length: input?.length, bots: input?.bots});
        if (made.error) return withCors(error(made.error, made.status));
        for (let attempt = 0; attempt < 4; attempt++) {
          const code = randomRoomCode();
          const store = openStore(code);
          const outcome = await store.transaction(code, current => current ? {abort: 'CODE_TAKEN'} : {record: made.record, out: 'created'});
          if (outcome === 'created') return withCors(reply(lobbyView({table: made.record, uid, code}).body, 201));
        }
        return withCors(error('NO_ROOM_AVAILABLE', 503));
      }

      const m = ROUTE.exec(path);
      if (!m) return withCors(error('NOT_FOUND', 404));
      const [, kind, code, joining] = m;
      const store = openStore(code);
      const stale = expire ? await expire({store, code}) : await expireRoomIfStale({sql: store.sql, code, ttlMs, now});
      if (stale === 'expired') return withCors(error('ROOM_EXPIRED', 404));

      if (kind === 'private-lobby') {
        if (joining === '/fill') {
          if (req.method !== 'POST') return withCors(error('METHOD_NOT_ALLOWED', 405));
          const asked = await readJson(req).catch(() => ({}));
          const out = await store.transaction(code, current => {
            const filled = fillWithBots({table: current, uid, now: now(), count: asked?.count});
            if (filled.error) return {abort: filled.error};
            return {record: filled.record, out: filled.status};
          });
          if (out?.aborted) return withCors(error(out.aborted, out.aborted === 'NOT_FOUND' ? 404 : out.aborted === 'HOST_ONLY' ? 403 : out.aborted === 'BOT_COUNT_REQUIRED' ? 400 : 409));
          const view = lobbyView({table: await store.read(), uid, code});
          return withCors(view.error ? error(view.error, view.status) : reply(view.body, out));
        }
        if (joining && req.method === 'POST') {
          const body = await readJson(req);
          if (!roomName(body?.name)) return withCors(error('NAME_REQUIRED', 400));
          const out = await store.transaction(code, current => {
            const joined = joinRoom({table: current, name: body?.name, uid, code, now: now()});
            if (joined.error) return {abort: joined.error};
            return {record: joined.record, out: joined.status};
          });
          if (out?.aborted) return withCors(error(out.aborted, out.aborted === 'NOT_FOUND' ? 404 : 409));
          const view = lobbyView({table: await store.read(), uid, code});
          return withCors(view.error ? error(view.error, view.status) : reply(view.body, out));
        }
        if (!joining && req.method === 'GET') {
          const view = lobbyView({table: await store.read(), uid, code});
          return withCors(view.error ? error(view.error, view.status) : reply(view.body, view.status));
        }
        return withCors(error('METHOD_NOT_ALLOWED', 405));
      }

      if (kind === 'private-chat') {
        const table = await store.read();
        const seat = chatSeat(table, uid);
        if (seat === null) return withCors(error('NOT_FOUND', 404));
        if (req.method === 'GET') return withCors(reply({messages: table.chat || []}));
        if (req.method !== 'POST') return withCors(error('METHOD_NOT_ALLOWED', 405));
        const body = await readJson(req);
        const out = await store.transaction(code, current => {
          const appended = appendChat({messages: current?.chat, seat, table: current, text: body?.text, now: now()});
          if (appended.error) return {abort: appended.error};
          return {record: {...current, chat: appended.messages}, out: appended.messages};
        });
        if (out?.aborted) return withCors(error(out.aborted, out.aborted === 'CHAT_RATE_LIMIT' ? 429 : 422));
        return withCors(reply({messages: out}, 201));
      }

      // /private-table: the same handler the Durable Object uses, over SQL.
      const tableHandler = privateTableHandler({
        authenticate: () => uid,
        now,
        store: {
          read: async () => (await store.read())?.room ?? null,
          transaction: async (_code, fn) => store.transaction(code, current => {
            const outcome = fn(current?.room ?? null);
            if (outcome?.abort) return outcome;
            return {record: {...current, room: outcome.record}, out: outcome.out};
          })
        }
      });
      return withCors(await tableHandler(new Request(`https://edge.internal${path}${url.search}`, {method: req.method, headers: req.headers, body: req.method === 'POST' ? await req.text() : undefined})));
    } catch (e) {
      return withCors(reply({error: e.message === 'BODY_TOO_LARGE' ? 'ACTION_TOO_LARGE' : 'ROOM_REQUEST_FAILED', detail: String(e && e.message || e).slice(0, 220)}, e.message === 'BODY_TOO_LARGE' ? 413 : 400));
    }
  }};
}
