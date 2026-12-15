// Pilot page for the private room API. Synthetic tokens only: the token arrives
// in the URL, so nothing here touches Firebase sign-in.
import { mountPrivateTable } from './private-table-view.js';
const params = new URLSearchParams(location.search);
const token = params.get('t') || '';
const state = {code: params.get('c') || ''};
const el = id => document.getElementById(id);
const area = el('ta');
const status = msg => { el('status').textContent = msg; };
async function api(path, body) {
  const res = await fetch(path, {method: body ? 'POST' : 'GET', headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + token}, body: body ? JSON.stringify(body) : undefined, cache: 'no-store'});
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.error || 'ROOM_UNAVAILABLE');
  return out;
}
function start(code, lobby) {
  state.code = code;
  el('lobby').style.display = 'none';
  area.hidden = false;
  mountPrivateTable({endpoint: '/private-table/' + code, headers: () => ({Authorization: 'Bearer ' + token}), area, pollInterval: 800, onError: e => status(e.message)});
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
if (!token) status('الرابط ناقص رمز الدخول');
else if (state.code) api('/private-lobby/' + state.code).then(l => start(state.code, l)).catch(e => status(e.message));
