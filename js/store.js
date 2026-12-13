// تخزين محلي على الجهاز
const KEY = 'nagaty.v1';
const base = () => ({
  me: { id: '', name: '', code: '' },
  chats: {}, calls: [], blocked: [], declined: [],
  settings: { approveNew: false },
  v: 1
});

let S = base();
try {
  const raw = localStorage.getItem(KEY);
  if (raw) {
    const p = JSON.parse(raw);
    if (p && typeof p === 'object') {
      S = Object.assign(base(), p);
      S.me = Object.assign({ id: '', name: '', code: '' }, p.me || {});
      S.settings = Object.assign({ approveNew: false }, p.settings || {});
      if (!Array.isArray(S.blocked)) S.blocked = [];
      if (!Array.isArray(S.declined)) S.declined = [];
    }
  }
} catch (e) {}

export function state() { return S; }
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
}
export function setMe(name, code) {
  S.me.name = String(name || '').trim().slice(0, 24);
  S.me.code = String(code || '').trim().slice(0, 32);
  save();
}
export function setMyId(id) { S.me.id = id || ''; save(); }

export function ensureChat(pid, name) {
  if (!pid) return null;
  let c = S.chats[pid];
  if (!c) {
    c = S.chats[pid] = { id: pid, name: name || 'طرف', msgs: [], unread: 0 };
    save();
  }
  if (name && (!c.name || c.name === 'طرف' || c.name === c.id)) { c.name = name; save(); }
  return c;
}
export function chatOf(pid) { return S.chats[pid] || null; }
export function delChat(pid) { delete S.chats[pid]; save(); }

export function chatList() {
  return Object.values(S.chats).sort((a, b) => {
    const ta = a.msgs.length ? a.msgs[a.msgs.length - 1].ts : 0;
    const tb = b.msgs.length ? b.msgs[b.msgs.length - 1].ts : 0;
    return tb - ta;
  });
}
export function addMsg(pid, m) {
  const c = ensureChat(pid);
  if (!c) return null;
  c.msgs.push(m);
  if (m.from === 'them' && !m.read) c.unread = (c.unread || 0) + 1;
  save();
  return m;
}
export function hasMsg(pid, mid) {
  const c = chatOf(pid);
  return !!(c && c.msgs.some((m) => m.mid === mid));
}
export function patchMsg(pid, mid, patch) {
  const c = chatOf(pid); if (!c) return;
  const m = c.msgs.find((x) => x.mid === mid); if (!m) return;
  Object.assign(m, patch); save();
}
export function markRead(pid) {
  const c = chatOf(pid); if (!c) return;
  c.unread = 0; save();
}
export function pendingMsgs(pid) {
  const c = chatOf(pid);
  return c ? c.msgs.filter((m) => m.from === 'me' && m.state === 'pending') : [];
}
export function addCall(rec) {
  S.calls.unshift(rec);
  if (S.calls.length > 100) S.calls.length = 100;
  save();
}
export function callList() { return S.calls; }

export function isBlocked(pid) { return S.blocked.indexOf(pid) >= 0; }
export function block(pid) {
  if (!isBlocked(pid)) S.blocked.push(pid);
  save();
}
export function unblock(pid) {
  S.blocked = S.blocked.filter((x) => x !== pid);
  save();
}
export function blockedList() { return S.blocked.slice(); }

export function addDeclined(pid, name) {
  S.declined = S.declined.filter((x) => x.id !== pid);
  S.declined.unshift({ id: pid, name: name || '', ts: Date.now() });
  if (S.declined.length > 60) S.declined.length = 60;
  save();
}
export function declinedList() { return S.declined.slice(); }
export function clearDeclined() { S.declined = []; save(); }

export function setting(k) { return S.settings[k]; }
export function setSetting(k, v) { S.settings[k] = v; save(); }
