// حالة التطبيق في الذاكرة (البيانات الحقيقية في Firestore، والإعدادات محليًا)
const KEY = 'nagaty.settings.v2';

const S = {
  me: { uid: '', name: '', code: '', email: '' },
  chats: {},          // peerUid -> { id, chatId, name, msgs: [], unread: 0, last: null }
  calls: [],
  blocked: [],
  declined: [],
  settings: { approveNew: false }
};

try {
  const raw = localStorage.getItem(KEY);
  if (raw) {
    const p = JSON.parse(raw);
    if (p) {
      S.calls = Array.isArray(p.calls) ? p.calls : [];
      S.settings = Object.assign(S.settings, p.settings || {});
    }
  }
} catch (e) {}

export function state() { return S; }
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify({ calls: S.calls, settings: S.settings })); } catch (e) {}
}
export function setMe(p) { Object.assign(S.me, p || {}); }

export function ensureChat(peer, extra) {
  if (!peer) return null;
  let c = S.chats[peer];
  if (!c) {
    c = S.chats[peer] = { id: peer, chatId: '', name: 'طرف', msgs: [], unread: 0, last: null };
  }
  if (extra) Object.assign(c, extra);
  return c;
}
export function chatOf(peer) { return S.chats[peer] || null; }
export function chatList() {
  return Object.values(S.chats).sort((a, b) => {
    const ta = a.last ? a.last.at : 0;
    const tb = b.last ? b.last.at : 0;
    return tb - ta;
  });
}
export function addMsg(peer, m) {
  const c = ensureChat(peer);
  c.msgs.push(m);
  c.msgs.sort((x, y) => x.ts - y.ts);
  save();
  return m;
}
export function hasMsg(peer, mid) {
  const c = chatOf(peer);
  return !!(c && c.msgs.some((m) => m.mid === mid));
}
export function patchMsg(peer, mid, patch) {
  const c = chatOf(peer); if (!c) return;
  const m = c.msgs.find((x) => x.mid === mid); if (!m) return;
  Object.assign(m, patch);
}
export function removeMsg(peer, mid) {
  const c = chatOf(peer); if (!c) return;
  c.msgs = c.msgs.filter((m) => m.mid !== mid);
  save();
}
export function markRead(peer) {
  const c = chatOf(peer); if (!c) return;
  c.unread = 0;
}
export function addCall(rec) {
  S.calls.unshift(rec);
  if (S.calls.length > 100) S.calls.length = 100;
  save();
}
export function callList() { return S.calls; }

export function isBlocked(peer) { return S.blocked.indexOf(peer) >= 0; }
export function setBlocked(list) { S.blocked = list.slice(); }
export function blockedList() { return S.blocked.slice(); }

export function addDeclined(peer, name) {
  S.declined = S.declined.filter((x) => x.id !== peer);
  S.declined.unshift({ id: peer, name: name || '', ts: Date.now() });
  save();
}
export function declinedList() { return S.declined.slice(); }
export function clearDeclined() { S.declined = []; save(); }

export function setting(k) { return S.settings[k]; }
export function setSetting(k, v) { S.settings[k] = v; save(); }
