// Pilot page for the private room API. Synthetic tokens only: the token arrives
// in the URL, so nothing here touches Firebase sign-in.
import { mountPrivateTable } from './private-table-view.js';
const params = new URLSearchParams(location.search);
let token = params.get('t') || '';
// On a static host the page and the API live on different origins: the
// host page sets window.PILOT_API. Served by the function itself, same origin.
const base = (window.PILOT_API ?? location.pathname.replace(/\/(index\.html)?$/, '')).replace(/\/+$/, '');
const state = {code: params.get('c') || ''};
const el = id => document.getElementById(id);
const area = el('ta');
const status = msg => { el('status').textContent = msg; };
// One link for everyone: no token in the URL. The page asks the function for
// its own pilot identity once, then keeps it so a reload returns to the seat.
async function session() {
  if (token) return token;
  try { token = localStorage.getItem('pilot-token') || ''; } catch { token = ''; }
  if (token) return token;
  const res = await fetch(base + '/pilot-session', {cache: 'no-store'});
  const out = await res.json().catch(() => ({}));
  if (!res.ok || !out.token) throw new Error(out.error || 'PILOT_SESSION_FAILED');
  token = out.token;
  try { localStorage.setItem('pilot-token', token); } catch {}
  return token;
}
async function api(path, body) {
  await session();
  const res = await fetch(base + path, {method: body ? 'POST' : 'GET', headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + token}, body: body ? JSON.stringify(body) : undefined, cache: 'no-store'});
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.error || 'ROOM_UNAVAILABLE');
  return out;
}
function start(code, lobby) {
  state.code = code;
  el('lobby').style.display = 'none';
  area.hidden = false;
  mountPrivateTable({endpoint: base + '/private-table/' + code, headers: () => ({Authorization: 'Bearer ' + token}), area, pollInterval: 800, onError: e => status(e.message)});
  status(lobby ? 'الغرفة: ' + code + ' — ' + lobby.names.length + ' / ' + lobby.maxPlayers : 'الغرفة: ' + code);
  if (lobby) el('share').textContent = code;
}
el('create').onclick = async () => {
  try {
    const name = el('name').value.trim();
    if (!name) return status('اكتب اسمك');
    const lobby = await api('/private-lobby', {gameId: 'estmish', name});
    start(lobby.code, lobby);
  } catch (e) { status(e.message); }
};
el('join').onclick = async () => {
  try {
    const name = el('name').value.trim();
    const code = el('code').value.trim().toUpperCase();
    if (!name || code.length !== 8) return status('اكتب اسمك وكود الغرفة');
    const lobby = await api('/private-lobby/' + code + '/join', {name});
    start(code, lobby);
  } catch (e) { status(e.message); }
};
(async () => {
  try { await session(); } catch (e) { return status(e.message); }
  if (!state.code) return;
  try { start(state.code, await api('/private-lobby/' + state.code)); } catch (e) { status(e.message); }
})();
