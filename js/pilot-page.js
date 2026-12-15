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
// A room is not playable until it is full, and the table answers NOT_FOUND
// until then. Wait in the lobby with the code and the names instead of showing
// that error to the person who just created the room.
async function start(code, lobby) {
  state.code = code;
  el('lobby').style.display = 'none';
  el('share').textContent = code;
  const waiting = v => status('الغرفة: ' + code + ' — ' + v.names.length + ' / ' + v.maxPlayers + (v.names.length < v.maxPlayers ? '\n' + v.names.join(' · ') : ''));
  let view = lobby;
  if (view) waiting(view);
  while (view && !view.ready) {
    await new Promise(r => setTimeout(r, 1500));
    try { view = await api('/private-lobby/' + code); waiting(view); }
    catch (e) { return status(e.message); }
  }
  if (!view) return status('الغرفة: ' + code);
  area.hidden = false;
  status('الغرفة: ' + code + ' — ' + view.names.length + ' / ' + view.maxPlayers);
  mountPrivateTable({endpoint: base + '/private-table/' + code, headers: () => ({Authorization: 'Bearer ' + token}), area, pollInterval: 800, onError: e => status(e.message)});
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
