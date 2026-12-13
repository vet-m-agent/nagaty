// نجاتي أب — التطبيق
import { h, ICON, avatar, toast, sheet, copyText, fmtWhen, fmtDur } from './ui.js';
import * as DB from './store.js';
import { Net } from './net.js';
import { GAMES, gameById, GameHost } from './games.js';
import { ChatScreen } from './chat.js';
import { callView } from './call.js';
import { gameView } from './gamesview.js';

const app = document.getElementById('app');
let net = null, gameHost = null, chat = null, shell = null;
const route = { tab: 'chats' };
const online = new Set();
const typing = {};
const pending = {};
let invite = null;
let call = null, callEl = null, callTick = null;
let gameEl = null;
let netState = 'off';

/* ---------------- الهوية: الاسم + الكود = peer id ---------------- */
const norm = (s) => String(s || '').trim().toLowerCase().replace(/[\s\-_.]+/g, '');
const genCode = () => {
  const a = 'abcdefghjkmnpqrstuvwxyz23456789';
  let s = '';
  for (let i = 0; i < 8; i++) s += a[Math.floor(Math.random() * a.length)];
  return s.slice(0, 4) + '-' + s.slice(4);
};

async function deriveId(name, code) {
  const raw = 'nagaty1|' + norm(name) + '|' + norm(code);
  try {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
    return 'n' + [...new Uint8Array(buf)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch (e) {
    let a = 0x811c9dc5, b = 0x01000193;
    for (let i = 0; i < raw.length; i++) {
      a = ((a ^ raw.charCodeAt(i)) * 16777619) >>> 0;
      b = ((b + raw.charCodeAt(i) * (i + 3)) * 2654435761) >>> 0;
    }
    return 'n' + a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
  }
}

/* ---------------- الحالة والاتصال ---------------- */
const nameOf = (pid) => (DB.chatOf(pid) || {}).name || 'طرف';
const statusOf = (pid) => (DB.isBlocked(pid) ? 'محظور' : online.has(pid) ? 'متصل' : 'مش متصل');

function send(pid, obj) { return net ? net.send(pid, obj) : false; }

function ensureConn(pid) {
  if (!net || net.isOpen(pid)) return;
  net.connect(pid).catch((e) => {
    const m = String((e && e.message) || '');
    const c = DB.chatOf(pid);
    const empty = c && c.msgs.length === 0;
    if (empty) {
      DB.delChat(pid);
      if (chat && chat.pid() === pid) chat.close();
      renderShell();
    }
    if (m.indexOf('timeout') >= 0) toast('الطرف التاني مش متصل دلوقتي');
    else toast('مش لاقي الطرف التاني — اتأكد من الاسم والكود');
  });
}

function deliver(pid, obj) {
  if (send(pid, obj)) {
    if (obj.t === 'msg') DB.patchMsg(pid, obj.mid, { state: 'sent' });
    return true;
  }
  ensureConn(pid);
  return false;
}

function flushPending(pid) {
  for (const m of DB.pendingMsgs(pid)) {
    if (send(pid, { t: 'msg', mid: m.mid, text: m.text, ts: m.ts })) DB.patchMsg(pid, m.mid, { state: 'sent' });
  }
  if (chat && chat.pid() === pid) chat.sync();
  renderShell();
}

async function boot() {
  const me = DB.state().me;
  if (!me.name || !me.code) { renderGate(); return; }
  netState = 'conn';
  buildShell();
  renderShell();
  const id = await deriveId(me.name, me.code);
  DB.setMyId(id);
  net = new Net({
    onOpen: (pid) => {
      online.add(pid);
      const known = DB.chatOf(pid);
      if (!known && DB.setting('approveNew') && !pending[pid]) pending[pid] = { name: '', ts: Date.now() };
      if (DB.isBlocked(pid)) { online.delete(pid); return; }
      send(pid, { t: 'hello', name: DB.state().me.name });
      if (known) flushPending(pid);
      if (chat && chat.pid() === pid) chat.sync();
      renderShell();
    },
    onClose: (pid) => {
      online.delete(pid);
      if (chat && chat.pid() === pid) chat.sync();
      renderShell();
    },
    onData,
    onIncomingCall,
    onNetError: (e, pid) => {
      if (pid) online.delete(pid);
      renderShell();
    },
    onPeerUnavailable: (pid) => { if (pid) online.delete(pid); renderShell(); }
  });
  try {
    await net.start(id);
    netState = 'on';
  } catch (e) {
    netState = 'off';
    toast('مش قادر أوصل للسيرفر — اتأكد من النت');
  }
  renderShell();
}

/* ---------------- استقبال البيانات ---------------- */
function onData(pid, d) {
  if (!d || typeof d !== 'object') return;
  if (DB.isBlocked(pid)) return;
  const t = d.t;

  if (t === 'hello') {
    if (pending[pid]) {
      pending[pid].name = String(d.name || '');
      renderShell();
      return;
    }
    DB.ensureChat(pid, String(d.name || '').slice(0, 24));
    flushPending(pid);
    return;
  }

  if (t === 'msg') {
    if (pending[pid]) { pending[pid].name = pending[pid].name || 'طرف'; renderShell(); return; }
    if (DB.hasMsg(pid, d.mid)) return;
    DB.ensureChat(pid);
    DB.addMsg(pid, {
      mid: String(d.mid || ''), text: String(d.text || '').slice(0, 4000),
      ts: Number(d.ts) || Date.now(), from: 'them', state: 'read'
    });
    send(pid, { t: 'ack', mids: [d.mid] });
    if (chat && chat.pid() === pid) {
      DB.markRead(pid);
      send(pid, { t: 'read', mids: [d.mid] });
      chat.sync();
    }
    renderShell();
    return;
  }

  if (t === 'ack') { (d.mids || []).forEach((mid) => DB.patchMsg(pid, mid, { state: 'sent' })); if (chat && chat.pid() === pid) chat.sync(); return; }
  if (t === 'read') { (d.mids || []).forEach((mid) => DB.patchMsg(pid, mid, { state: 'read' })); if (chat && chat.pid() === pid) chat.sync(); return; }

  if (t === 'typ') {
    typing[pid] = Date.now();
    if (chat && chat.pid() === pid) chat.sync();
    setTimeout(() => { if (chat && chat.pid() === pid) chat.sync(); }, 3600);
    return;
  }

  if (t === 'game') { if (gameHost) gameHost.handle(pid, d); return; }
  if (t === 'bye') { online.delete(pid); renderShell(); }
}

/* ---------------- شاشة الدخول ---------------- */
function renderGate() {
  const me = DB.state().me;
  const nameI = h('input', { type: 'text', placeholder: 'اسمك', maxlength: 24, value: me.name || '', autocomplete: 'name' });
  const codeI = h('input', { type: 'text', placeholder: 'الكود', value: me.code || genCode(), dir: 'ltr', autocomplete: 'off' });
  const err = h('div', { class: 'note', style: 'color:#ffb4bd' });
  const go = () => {
    const n = nameI.value.trim(), c = codeI.value.trim();
    if (n.length < 2) { err.textContent = 'اكتب اسمك'; return; }
    if (norm(c).length < 6) { err.textContent = 'الكود 6 حروف أو أرقام على الأقل'; return; }
    DB.setMe(n, c);
    app.replaceChildren();
    boot();
  };
  const box = h('div', { class: 'gate' },
    h('div', { class: 'logo' },
      h('div', { class: 'mark', html: ICON.shield }),
      h('h1', { text: 'نجاتي أب' })
    ),
    h('div', { class: 'field' }, h('label', { text: 'اسمك' }), nameI),
    h('div', { class: 'field' }, h('label', { text: 'الكود اللي اتفقتوا عليه' }), codeI),
    h('div', { class: 'note', text: 'الاسم + الكود هما اللي بيفتحوا محادثتك. اللي معاه الكود بس هو اللي يقدر يوصلك.' }),
    err,
    h('button', { class: 'btn wide', text: 'دخول', onclick: go })
  );
  app.replaceChildren(box);
  setTimeout(() => nameI.focus(), 150);
}

/* ---------------- الهيكل ---------------- */
function buildShell() {
  if (shell) return;
  shell = h('div', { class: 'shell' });
  app.appendChild(shell);
}

function header() {
  const me = DB.state().me;
  const dot = netState === 'on' ? 'ok' : netState === 'off' ? 'bad' : '';
  return h('div', { class: 'hdr' },
    h('div', { class: 'title', text: 'نجاتي أب' }),
    h('span', { class: 'dot ' + dot }),
    h('div', { class: 'sp' }),
    h('button', { class: 'me', onclick: openCard }, h('b', { text: me.name || '' })),
    h('button', { class: 'iconbtn', html: ICON.settings, onclick: openSettings })
  );
}

function renderShell() {
  if (!shell) return;
  const parts = [header(), h('div', { class: 'content' }, tabContent()), nav()];
  if (route.tab === 'chats') parts.push(h('button', { class: 'fab', html: ICON.plus, onclick: openNewChat }));
  shell.replaceChildren(...parts);
}

function nav() {
  const unread = DB.chatList().reduce((n, c) => n + (c.unread || 0), 0);
  const mk = (id, label, icon) => {
    const b = h('button', { class: route.tab === id ? 'on' : '', onclick: () => { route.tab = id; renderShell(); } },
      h('span', { html: icon }), h('span', { text: label }));
    if (id === 'chats' && unread) b.appendChild(h('span', { class: 'badge', text: String(unread) }));
    return b;
  };
  return h('div', { class: 'nav' },
    mk('chats', 'المحادثات', ICON.chats),
    mk('calls', 'المكالمات', ICON.phone),
    mk('play', 'الترفيه', ICON.game)
  );
}

function tabContent() {
  const wrap = h('div', {});
  if (invite) wrap.appendChild(inviteBanner());
  for (const pid in pending) wrap.appendChild(requestBanner(pid));
  if (route.tab === 'chats') wrap.appendChild(chatsTab());
  else if (route.tab === 'calls') wrap.appendChild(callsTab());
  else wrap.appendChild(playTab());
  return wrap;
}

function inviteBanner() {
  const g = gameById(invite.gameId);
  return h('div', { class: 'banner' },
    h('div', { class: 't', text: nameOf(invite.pid) + ' بيدعوك لـ«' + (g ? g.title : 'لعبة') + '»' }),
    h('div', { class: 'r' },
      h('button', { class: 'btn sm', text: 'اقبل', onclick: () => {
        const iv = invite; invite = null;
        gameHost.accept(iv.pid, iv.gameId);
      } }),
      h('button', { class: 'btn sm line', text: 'رفض', onclick: () => {
        const iv = invite; invite = null;
        gameHost.decline(iv.pid, iv.gameId);
        renderShell();
      } })
    )
  );
}

function requestBanner(pid) {
  return h('div', { class: 'banner' },
    h('div', { class: 't', text: 'طلب محادثة من ' + (pending[pid].name || 'طرف') }),
    h('div', { class: 'r' },
      h('button', { class: 'btn sm', text: 'اقبل', onclick: () => {
        DB.ensureChat(pid, pending[pid].name);
        delete pending[pid];
        flushPending(pid);
        renderShell();
      } }),
      h('button', { class: 'btn sm line', text: 'رفض', onclick: () => {
        DB.addDeclined(pid, pending[pid].name);
        delete pending[pid];
        send(pid, { t: 'bye' });
        online.delete(pid);
        renderShell();
      } })
    )
  );
}

function chatsTab() {
  const list = DB.chatList();
  const box = h('div', {});
  if (!list.length) {
    box.appendChild(h('div', { class: 'empty', text: 'مفيش محادثات لسه. اضغط + واكتب اسم صاحبك والكود اللي اتفقتوا عليه.' }));
  }
  for (const c of list) {
    const last = c.msgs.length ? c.msgs[c.msgs.length - 1] : null;
    const row = h('div', { class: 'row-item', onclick: () => openChat(c.id) },
      avatar(c.name, online.has(c.id) ? 'on' : ''),
      h('div', { class: 'mid' },
        h('div', { class: 'l1' },
          h('div', { class: 'nm', text: c.name }),
          h('div', { class: 'tm', text: last ? fmtWhen(last.ts) : '' })
        ),
        h('div', { class: 'l2' },
          h('span', { text: last ? (last.from === 'me' ? 'أنت: ' : '') + last.text : (online.has(c.id) ? 'متصل' : 'مش متصل') })
        )
      ),
      c.unread ? h('div', { class: 'un', text: String(c.unread) }) : null
    );
    box.appendChild(row);
  }
  return box;
}

function callsTab() {
  const list = DB.callList();
  const box = h('div', {});
  if (!list.length) box.appendChild(h('div', { class: 'empty', text: 'مفيش مكالمات.' }));
  for (const c of list) {
    box.appendChild(h('div', { class: 'callrow' },
      avatar(nameOf(c.pid)),
      h('div', { class: 'mid' },
        h('div', { class: 'nm', text: nameOf(c.pid) }),
        h('div', { class: 'sub' },
          h('span', { html: c.dir === 'out' ? '↗' : '↙' }),
          h('span', { text: (c.video ? 'فيديو' : 'صوت') + ' · ' + (c.ok ? (c.dur ? fmtDur(c.dur) : 'مكتملة') : c.reason === 'missed' ? 'مردش' : 'مش مكتملة') })
        )
      ),
      h('div', { class: 't', text: fmtWhen(c.ts) }),
      h('button', { class: 'act', html: ICON.phone, onclick: () => startCall(c.pid, false) })
    ));
  }
  return box;
}

function playTab() {
  const box = h('div', {});
  const grid = h('div', { class: 'tiles' });
  for (const g of GAMES) {
    grid.appendChild(h('button', { class: 'tile', onclick: () => pickOpponent(g.id) },
      h('span', { class: 'em', text: g.icon || '🎮' }),
      h('span', { text: g.title })
    ));
  }
  box.appendChild(grid);
  if (gameHost && gameHost.cur) {
    box.appendChild(h('div', { class: 'banner' },
      h('div', { class: 't', text: 'عندك لعبة شغالة مع ' + nameOf(gameHost.cur.pid) }),
      h('div', { class: 'r' }, h('button', { class: 'btn sm wide', text: 'ارجع للعبة', onclick: () => paintGame() }))
    ));
  }
  return box;
}

/* ---------------- الشات ---------------- */
function openChat(pid) {
  if (!chat) {
    chat = ChatScreen({
      onBack: closeChat,
      onSend: sendText,
      onCall: (p, video) => startCall(p, video),
      onGame: (p) => pickGame(p),
      onTyping: (p) => {
        const now = Date.now();
        if (typing['out:' + p] && now - typing['out:' + p] < 2000) return;
        typing['out:' + p] = now;
        if (net && net.isOpen(p)) send(p, { t: 'typ' });
      },
      statusOf,
      onMenu: (p) => openChatMenu(p),
      isTyping: (p) => typing[p] && Date.now() - typing[p] < 3200
    });
  }
  DB.markRead(pid);
  const c = DB.chatOf(pid);
  if (c) {
    for (const m of c.msgs) {
      if (m.from === 'them') send(pid, { t: 'read', mids: [m.mid] });
    }
  }
  chat.open(pid);
  if (!net || !net.isOpen(pid)) ensureConn(pid);
  renderShell();
}
function closeChat() {
  if (chat) chat.close();
  renderShell();
}

function openChatMenu(pid) {
  const s = sheet(nameOf(pid));
  const box = s.querySelector('.sheet');
  if (DB.isBlocked(pid)) {
    box.appendChild(h('button', { class: 'btn wide', text: 'فك الحظر', onclick: () => { DB.unblock(pid); s.remove(); renderShell(); } }));
  } else {
    box.appendChild(h('button', { class: 'btn wide red', text: 'بلوك', onclick: () => {
      DB.block(pid);
      send(pid, { t: 'bye' });
      online.delete(pid);
      s.remove();
      if (chat) chat.close();
      renderShell();
      openChat(pid);
    } }));
  }
  box.appendChild(h('button', { class: 'btn line wide', text: 'امسح المحادثة', onclick: () => {
    DB.delChat(pid); s.remove(); if (chat) chat.close(); renderShell();
  } }));
  app.appendChild(s);
}

function sendText(pid, text) {
  const mid = 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const ts = Date.now();
  DB.addMsg(pid, { mid, text, ts, from: 'me', state: 'pending' });
  deliver(pid, { t: 'msg', mid, text, ts });
  if (chat && chat.pid() === pid) chat.sync();
  renderShell();
}

/* ---------------- المكالمات ---------------- */
async function getMedia(video) {
  const c = {
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    video: video ? { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } : false
  };
  try {
    return await navigator.mediaDevices.getUserMedia(c);
  } catch (e) {
    if (video) {
      try { return await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e2) {}
    }
    toast('لازم تسمح بالمايك' + (video ? ' والكاميرا' : ''));
    return null;
  }
}

function paintCall() {
  if (callEl) { callEl.remove(); callEl = null; }
  if (callTick) { clearInterval(callTick); callTick = null; }
  if (!call) { renderShell(); return; }
  callEl = callView({
    pid: call.pid, name: nameOf(call.pid), video: call.video, state: call.state,
    muted: call.muted, camOn: call.camOn, startedAt: call.startedAt
  }, {
    accept: acceptCall,
    decline: () => endCall('declined'),
    end: () => endCall('ended'),
    toggleMic: () => {
      call.muted = !call.muted;
      if (call.stream) call.stream.getAudioTracks().forEach((t) => { t.enabled = !call.muted; });
      paintCall();
    },
    toggleCam: () => {
      call.camOn = !call.camOn;
      if (call.stream) call.stream.getVideoTracks().forEach((t) => { t.enabled = call.camOn; });
      paintCall();
    }
  });
  app.appendChild(callEl);
  if (call.stream) callEl._setLocal(call.stream);
  if (call.remote) callEl._setRemote(call.remote);
  callTick = setInterval(() => { if (callEl && callEl._tick) callEl._tick(); }, 1000);
}

async function startCall(pid, video) {
  if (call) { toast('فيه مكالمة شغالة'); return; }
  if (DB.isBlocked(pid)) { toast('محظور'); return; }
  if (!net || !net.isOpen(pid)) { ensureConn(pid); toast('مش متصل — بجرب أوصل'); return; }
  const stream = await getMedia(video);
  if (!stream) return;
  call = { pid, video: !!(video && stream.getVideoTracks().length), dir: 'out', state: 'calling', muted: false, camOn: true, stream, startedAt: 0 };
  paintCall();
  let mc;
  try { mc = net.call(pid, stream, { video: call.video }); }
  catch (e) { endCall('error'); return; }
  call.mc = mc;
  mc.on('stream', (rs) => {
    if (!call) return;
    call.remote = rs;
    call.state = 'active';
    call.startedAt = Date.now();
    paintCall();
  });
  mc.on('close', () => endCall('ended'));
  mc.on('error', () => endCall('error'));
  setTimeout(() => { if (call && call.state === 'calling') endCall('missed'); }, 45000);
}

function onIncomingCall(mc) {
  const pid = mc.peer;
  if (DB.isBlocked(pid)) { try { mc.close(); } catch (e) {} return; }
  if (call) { try { mc.close(); } catch (e) {} return; }
  const video = !!(mc.metadata && mc.metadata.video);
  call = { pid, video, dir: 'in', state: 'ringing', muted: false, camOn: true, mc, startedAt: 0 };
  paintCall();
}

async function acceptCall() {
  if (!call || !call.mc) return;
  const stream = await getMedia(call.video);
  if (!stream) { endCall('failed'); return; }
  call.stream = stream;
  call.state = 'connecting';
  paintCall();
  call.mc.answer(stream);
  call.mc.on('stream', (rs) => {
    if (!call) return;
    call.remote = rs;
    call.state = 'active';
    call.startedAt = Date.now();
    paintCall();
  });
  call.mc.on('close', () => endCall('ended'));
  call.mc.on('error', () => endCall('error'));
}

function endCall(reason) {
  if (!call) return;
  const c = call;
  call = null;
  try { if (c.mc) c.mc.close(); } catch (e) {}
  try { if (c.stream) c.stream.getTracks().forEach((t) => t.stop()); } catch (e) {}
  const dur = c.startedAt ? Math.round((Date.now() - c.startedAt) / 1000) : 0;
  if (c.dir === 'out' || c.startedAt) {
    DB.addCall({ pid: c.pid, video: c.video, dir: c.dir, ts: Date.now(), dur, ok: !!c.startedAt, reason });
  }
  paintCall();
  renderShell();
}

/* ---------------- الألعاب ---------------- */
function paintGame() {
  if (gameEl) { gameEl.remove(); gameEl = null; }
  if (gameHost && gameHost.cur) {
    gameEl = gameView(gameHost, {
      close: () => { gameHost.leave(); },
      nameOf,
      rerender: () => paintGame()
    });
    app.appendChild(gameEl);
  }
  renderShell();
}

function pickOpponent(gameId) {
  const list = DB.chatList();
  if (!list.length) { toast('ضيف محادثة الأول'); return; }
  const s = sheet('العب ' + (gameById(gameId) || {}).title + ' مع مين؟');
  for (const c of list) {
    s.querySelector('.sheet').appendChild(h('div', { class: 'row-item', onclick: () => {
      s.remove();
      gameHost.invite(gameId, c.id);
    } },
      avatar(c.name, online.has(c.id) ? 'on' : ''),
      h('div', { class: 'mid' },
        h('div', { class: 'nm', text: c.name }),
        h('div', { class: 'l2' }, h('span', { text: online.has(c.id) ? 'متصل' : 'مش متصل' }))
      )
    ));
  }
  app.appendChild(s);
}

function pickGame(pid) {
  const s = sheet('اختار لعبة لـ' + nameOf(pid));
  const grid = h('div', { class: 'tiles' });
  for (const g of GAMES) {
    grid.appendChild(h('button', { class: 'tile', onclick: () => {
      s.remove();
      gameHost.invite(g.id, pid);
    } }, h('span', { class: 'em', text: g.icon || '🎮' }), h('span', { text: g.title })));
  }
  s.querySelector('.sheet').appendChild(grid);
  app.appendChild(s);
}

/* ---------------- الشيتات ---------------- */
function openCard() {
  const me = DB.state().me;
  const s = sheet('بطاقتي');
  const box = s.querySelector('.sheet');
  box.appendChild(h('div', { class: 'kv' }, h('span', { class: 'k', text: 'الاسم' }), h('span', { class: 'v', text: me.name })));
  box.appendChild(h('div', { class: 'kv' }, h('span', { class: 'k', text: 'الكود' }), h('span', { class: 'v', text: me.code })));
  box.appendChild(h('div', { class: 'note', text: 'ابعت الاسم والكود للي عايز يكلمك. من غيرهم محدش يقدر يفتح محادثة معاك.' }));
  box.appendChild(h('button', { class: 'btn wide', html: '', text: 'انسخ الاتنين',
    onclick: () => copyText('الاسم: ' + me.name + '\nالكود: ' + me.code) }));
  box.appendChild(h('div', { class: 'note', text: 'لو غيّرت الاسم أو الكود، معرّفك بيتغير ولازم تبعت الجديد للي بيكلموك.' }));
  app.appendChild(s);
}

function openNewChat() {
  const s = sheet('محادثة جديدة');
  const box = s.querySelector('.sheet');
  const nI = h('input', { type: 'text', placeholder: 'اسم صاحبك', maxlength: 24 });
  const cI = h('input', { type: 'text', placeholder: 'الكود اللي اتفقتوا عليه', dir: 'ltr' });
  const err = h('div', { class: 'note', style: 'color:#ffb4bd' });
  box.appendChild(h('div', { class: 'field' }, h('label', { text: 'الاسم' }), nI));
  box.appendChild(h('div', { class: 'field' }, h('label', { text: 'الكود' }), cI));
  box.appendChild(err);
  box.appendChild(h('button', { class: 'btn wide', text: 'اتصال', onclick: async () => {
    const n = nI.value.trim(), c = cI.value.trim();
    if (n.length < 2) { err.textContent = 'اكتب الاسم'; return; }
    if (norm(c).length < 6) { err.textContent = 'الكود 6 حروف أو أرقام على الأقل'; return; }
    const id = await deriveId(n, c);
    s.remove();
    DB.ensureChat(id, n);
    openChat(id);
    ensureConn(id);
  } }));
  app.appendChild(s);
  setTimeout(() => nI.focus(), 150);
}

function openSettings() {
  const s = sheet('الإعدادات');
  const box = s.querySelector('.sheet');

  const seg = h('div', { class: 'seg' });
  const mkSeg = (label, val) => h('button', {
    class: DB.setting('approveNew') === val ? 'on' : '', text: label,
    onclick: () => { DB.setSetting('approveNew', val); seg.querySelectorAll('button').forEach((b) => b.classList.remove('on')); }
  });
  const b1 = mkSeg('بالكود بس', false);
  const b2 = mkSeg('بالكود + موافقتي', true);
  b1.onclick = () => { DB.setSetting('approveNew', false); b1.classList.add('on'); b2.classList.remove('on'); };
  b2.onclick = () => { DB.setSetting('approveNew', true); b2.classList.add('on'); b1.classList.remove('on'); };
  seg.appendChild(b1); seg.appendChild(b2);
  box.appendChild(h('div', { class: 'setrow' },
    h('div', { class: 'lb' }, 'مين يقدر يفتح محادثة',
      h('small', { text: 'بالكود بس: أي حد معاه الكود يدخل على طول. + موافقتي: يبعت طلب وأنت توافق.' })),
    seg
  ));

  const blocked = DB.blockedList();
  box.appendChild(h('div', { class: 'setrow' }, h('div', { class: 'lb', text: 'المحظورين (' + blocked.length + ')' })));
  for (const pid of blocked) {
    box.appendChild(h('div', { class: 'list-line' },
      h('span', { text: nameOf(pid) }),
      h('span', { class: 'g', text: pid }),
      h('button', { class: 'btn sm line', text: 'فك الحظر', onclick: () => { DB.unblock(pid); s.remove(); openSettings(); renderShell(); } })
    ));
  }

  const dec = DB.declinedList();
  box.appendChild(h('div', { class: 'setrow' }, h('div', { class: 'lb', text: 'طلبات مرفوضة (' + dec.length + ')' })));
  for (const d of dec) {
    box.appendChild(h('div', { class: 'list-line' },
      h('span', { text: d.name || 'طرف' }),
      h('span', { class: 'g', text: d.id })
    ));
  }
  if (dec.length) box.appendChild(h('button', { class: 'btn line sm', text: 'امسح الطلبات المرفوضة', onclick: () => { DB.clearDeclined(); s.remove(); openSettings(); } }));

  box.appendChild(h('div', { class: 'note', text: 'الرسايل والمكالمات بينك وبين الطرف التاني مباشرة، مشفّرة، ومش بتتخزن على سيرفر.' }));
  box.appendChild(h('button', { class: 'btn line wide', text: 'بطاقتي', onclick: () => { s.remove(); openCard(); } }));
  app.appendChild(s);
}

/* ---------------- بدء ---------------- */
gameHost = new GameHost({
  send: (pid, obj) => send(pid, obj),
  myName: () => DB.state().me.name,
  nameOf,
  onChange: () => paintGame(),
  onInvite: (pid, gameId) => { invite = { pid, gameId }; renderShell(); },
  toast
});

boot();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {});
  });
}
