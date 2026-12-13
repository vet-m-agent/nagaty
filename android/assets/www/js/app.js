// نجاتي أب — التطبيق (Firebase: مصادقة + Firestore + WebRTC)
import { h, ICON, avatar, toast, sheet, copyText, fmtWhen, fmtDur } from './ui.js';
import * as DB from './store.js';
import * as FB from './fb.js';
import { Rtc } from './rtc.js';
import { GAMES, gameById, GameHost } from './games.js';
import { ChatScreen } from './chat.js';
import { callView } from './call.js';
import { gameView } from './gamesview.js';

const app = document.getElementById('app');
let me = { uid: '', name: '', code: '', email: '' };
let shell = null, chat = null, gameHost = null, gameEl = null, callEl = null, callTick = null;
const route = { tab: 'chats' };
let msgSub = null, chatsSub = null, blockedSub = null;
const rtcs = {};
let call = null, invite = null;
const pendingData = [];
const ACCEPTED = 'nagaty.accepted';

const accepted = () => { try { return JSON.parse(localStorage.getItem(ACCEPTED) || '[]'); } catch (e) { return []; } };
const accept = (id) => { const a = accepted(); if (a.indexOf(id) < 0) { a.push(id); localStorage.setItem(ACCEPTED, JSON.stringify(a)); } };

const nameOf = (peer) => (DB.chatOf(peer) || {}).name || 'طرف';
const statusOf = (peer) => (DB.isBlocked(peer) ? 'محظور' : 'محادثة مشفّرة');

/* ================= المصادقة ================= */
function authScreen() {
  const emailI = h('input', { type: 'email', placeholder: 'البريد الإلكتروني', dir: 'ltr', autocomplete: 'email' });
  const passI = h('input', { type: 'password', placeholder: 'كلمة السر', dir: 'ltr', autocomplete: 'current-password' });
  const nameI = h('input', { type: 'text', placeholder: 'اسمك', maxlength: 24 });
  const codeI = h('input', { type: 'text', value: FB.genCode(), dir: 'ltr' });
  const err = h('div', { class: 'note', style: 'color:#ffb4bd' });
  let mode = 'in';

  const signupBox = h('div', { class: 'col', style: 'display:none;flex-direction:column;gap:12px' },
    h('div', { class: 'field' }, h('label', { text: 'اسمك' }), nameI),
    h('div', { class: 'field' }, h('label', { text: 'كودك السري (بتشاركه مع اللي عايز يكلمك)' }), codeI)
  );

  const setMode = (m) => {
    mode = m;
    signupBox.style.display = m === 'up' ? 'flex' : 'none';
    bIn.classList.toggle('on', m === 'in');
    bUp.classList.toggle('on', m === 'up');
    err.textContent = '';
  };
  const bIn = h('button', { class: 'segbtn on', text: 'دخول', onclick: () => setMode('in') });
  const bUp = h('button', { class: 'segbtn', text: 'حساب جديد', onclick: () => setMode('up') });

  const go = async () => {
    const email = emailI.value.trim(), pass = passI.value;
    if (!email || pass.length < 6) { err.textContent = 'اكتب بريد صحيح وكلمة سر 6 حروف على الأقل'; return; }
    try {
      if (mode === 'in') {
        await FB.signIn(email, pass);
      } else {
        const name = nameI.value.trim(), code = codeI.value.trim();
        if (name.length < 2) { err.textContent = 'اكتب اسمك'; return; }
        if (code.replace(/[\s\-]/g, '').length < 6) { err.textContent = 'الكود 6 حروف أو أرقام على الأقل'; return; }
        await FB.signUp(email, pass, name, code);
      }
    } catch (e) {
      const m = String(e && e.code || e && e.message || '');
      err.textContent = m.indexOf('email-already-in-use') >= 0 ? 'البريد مستخدم قبل كده'
        : m.indexOf('invalid-credential') >= 0 || m.indexOf('wrong-password') >= 0 || m.indexOf('user-not-found') >= 0 ? 'البريد أو كلمة السر غلط'
        : m.indexOf('invalid-email') >= 0 ? 'البريد مش صحيح'
        : m.indexOf('weak-password') >= 0 ? 'كلمة السر ضعيفة' : 'مش قادر أكمل، جرّب تاني';
    }
  };

  app.replaceChildren(h('div', { class: 'gate' },
    h('div', { class: 'logo' },
      h('div', { class: 'mark' }, h('img', { src: 'icons/icon-192.png', alt: '', style: 'width:100%;height:100%' })),
      h('h1', { text: '7amlagaa' }),
      h('div', { class: 'tagline', style: 'color:var(--green);font-weight:700;font-size:13px', text: 'لمة صحاب بتتشات' })
    ),
    h('div', { class: 'seg', style: 'align-self:center;margin-bottom:4px' }, bIn, bUp),
    h('div', { class: 'field' }, h('label', { text: 'البريد الإلكتروني' }), emailI),
    h('div', { class: 'field' }, h('label', { text: 'كلمة السر' }), passI),
    signupBox,
    err,
    h('div', { class: 'note', text: 'اللي معاه كودك بس هو اللي يقدر يفتح محادثة معاك.' }),
    h('button', { class: 'btn wide', text: 'تمام', onclick: go })
  ));
  setTimeout(() => emailI.focus(), 150);
}

/* ================= تشغيل ================= */
FB.onAuthStateChanged(FB.auth, async (user) => {
  if (!user) { me = { uid: '', name: '', code: '', email: '' }; authScreen(); return; }
  const p = await FB.myProfile(user.uid);
  me = { uid: user.uid, name: (p && p.name) || user.email || 'أنا', code: (p && p.code) || '', email: user.email || '' };
  DB.setMe(me);
  startApp();
});

function startApp() {
  app.replaceChildren();
  shell = h('div', { class: 'shell' });
  app.appendChild(shell);
  renderShell();
  if (chatsSub) chatsSub();
  chatsSub = FB.watchChats(me.uid, (list) => { applyChats(list); });
  if (blockedSub) blockedSub();
  blockedSub = FB.watchBlocked(me.uid, (ids) => { DB.setBlocked(ids); renderShell(); });
}

function applyChats(list) {
  const acc = accepted();
  for (const c of list) {
    const peer = (c.members || []).find((x) => x !== me.uid);
    if (!peer) continue;
    const unread = c.lastMsg && c.lastMsg.uid !== me.uid && ((c.lastRead && c.lastRead[me.uid]) || 0) < c.lastMsg.at;
    const isNew = !acc.length || acc.indexOf(c.id) < 0;
    DB.ensureChat(peer, {
      chatId: c.id,
      name: (c.names && c.names[peer]) || 'طرف',
      last: c.lastMsg || null,
      unread: unread ? 1 : 0,
      lastRead: c.lastRead || {},
      needsApproval: DB.setting('approveNew') && isNew
    });
  }
  renderShell();
  if (chat && chat.alive()) chat.sync();
}

/* ================= الهيكل ================= */
function renderShell() {
  if (!shell) return;
  const parts = [header(), h('div', { class: 'content' }, tabContent()), nav()];
  if (route.tab === 'chats') parts.push(h('button', { class: 'fab', html: ICON.plus, onclick: newChatSheet }));
  shell.replaceChildren(...parts);
}

function header() {
  return h('div', { class: 'hdr' },
    h('div', { class: 'brand' },
      h('div', { class: 'title', text: '7amlagaa' }),
      h('div', { class: 'tagline', text: 'لمة صحاب بتتشات' })
    ),
    h('span', { class: 'dot ok' }),
    h('div', { class: 'sp' }),
    h('button', { class: 'me', onclick: cardSheet }, h('b', { text: me.name || '' })),
    h('button', { class: 'iconbtn', html: ICON.settings, onclick: settingsSheet })
  );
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
  if (route.tab === 'chats') wrap.appendChild(chatsTab());
  else if (route.tab === 'calls') wrap.appendChild(callsTab());
  else wrap.appendChild(playTab());
  return wrap;
}

function inviteBanner() {
  const g = gameById(invite.gameId);
  return h('div', { class: 'banner' },
    h('div', { class: 't', text: nameOf(invite.peer) + ' بيدعوك لـ«' + (g ? g.title : 'لعبة') + '»' }),
    h('div', { class: 'r' },
      h('button', { class: 'btn sm', text: 'اقبل', onclick: () => { const iv = invite; invite = null; gameHost.accept(iv.peer, iv.gameId); } }),
      h('button', { class: 'btn sm line', text: 'رفض', onclick: () => { const iv = invite; invite = null; gameHost.decline(iv.peer, iv.gameId); renderShell(); } })
    ));
}

const WM = '<svg viewBox="0 0 260 56" aria-hidden="true"><text x="130" y="40" text-anchor="middle" font-size="40" font-weight="800" letter-spacing="0.4" fill="currentColor">7amlagaa</text></svg>';
function emptyState(txt) {
  return h('div', { class: 'empty' },
    h('div', { class: 'wm', html: WM }),
    h('div', { class: 'empty-txt', text: txt }));
}

function chatsTab() {
  const list = DB.chatList();
  const box = h('div', {});
  if (!list.length) {
    box.appendChild(emptyState('مفيش محادثات. اضغط + واكتب كود اللي عايز تكلمه.'));
  }
  for (const c of list) {
    if (c.needsApproval) {
      box.appendChild(h('div', { class: 'banner' },
        h('div', { class: 't', text: 'طلب محادثة من ' + c.name }),
        h('div', { class: 'r' },
          h('button', { class: 'btn sm', text: 'اقبل', onclick: () => { accept(c.chatId); c.needsApproval = false; renderShell(); } }),
          h('button', { class: 'btn sm line', text: 'رفض', onclick: () => {
            FB.blockUser(me.uid, c.id);
            DB.addDeclined(c.id, c.name);
            delete DB.state().chats[c.id];
            renderShell();
          } })
        )));
      continue;
    }
    const last = c.last;
    box.appendChild(h('div', { class: 'row-item', onclick: () => openChat(c.id) },
      avatar(c.name, c.last && c.last.uid !== me.uid && c.unread ? 'on' : ''),
      h('div', { class: 'mid' },
        h('div', { class: 'l1' },
          h('div', { class: 'nm', text: c.name }),
          h('div', { class: 'tm', text: last ? fmtWhen(last.at) : '' })),
        h('div', { class: 'l2' }, h('span', { text: last ? (last.uid === me.uid ? 'أنت: ' : '') + last.text : 'محادثة جديدة' }))),
      c.unread ? h('div', { class: 'un', text: String(c.unread) }) : null
    ));
  }
  return box;
}

function callsTab() {
  const list = DB.callList();
  const box = h('div', {});
  if (!list.length) box.appendChild(emptyState('مفيش مكالمات.'));
  for (const c of list) {
    box.appendChild(h('div', { class: 'callrow' },
      avatar(nameOf(c.peer)),
      h('div', { class: 'mid' },
        h('div', { class: 'nm', text: nameOf(c.peer) }),
        h('div', { class: 'sub' },
          h('span', { text: (c.dir === 'out' ? '↗ ' : '↙ ') + (c.video ? 'فيديو' : 'صوت') + ' · ' + (c.ok ? (c.dur ? fmtDur(c.dur) : 'مكتملة') : 'مش مكتملة') }))),
      h('div', { class: 't', text: fmtWhen(c.ts) }),
      h('button', { class: 'act', html: ICON.phone, onclick: () => startCall(c.peer, false) })
    ));
  }
  return box;
}

function playTab() {
  const box = h('div', {});
  const grid = h('div', { class: 'tiles' });
  for (const g of GAMES) {
    grid.appendChild(h('button', { class: 'tile', onclick: () => pickOpponent(g.id) },
      h('span', { class: 'em', text: g.icon || '🎮' }), h('span', { text: g.title })));
  }
  box.appendChild(grid);
  if (gameHost && gameHost.cur) {
    box.appendChild(h('div', { class: 'banner' },
      h('div', { class: 't', text: 'عندك لعبة شغالة مع ' + nameOf(gameHost.cur.pid) }),
      h('div', { class: 'r' }, h('button', { class: 'btn sm wide', text: 'ارجع للعبة', onclick: () => paintGame() }))));
  }
  return box;
}

/* ================= الشات ================= */
function rtcFor(peer) {
  const c = DB.chatOf(peer);
  if (!c || !c.chatId) return null;
  if (rtcs[peer]) return rtcs[peer];
  const r = new Rtc(c.chatId, me.uid, {
    onData: (d) => {
      if (d && d.t === 'game' && gameHost) gameHost.handle(peer, d);
      if (d && d.t === 'typ') { c.typingAt = Date.now(); if (chat && chat.pid() === peer) chat.sync(); }
    },
    onDataOpen: () => { while (pendingData.length) { const d = pendingData.shift(); r.sendData(d); } },
    onRemoteStream: (stream) => {
      if (!call) return;
      call.remote = stream;
      call.state = 'active';
      call.startedAt = call.startedAt || Date.now();
      paintCall();
    },
    onCallState: (st) => {
      if (!call) return;
      if (st === 'connected' && call.state !== 'active') { call.state = 'active'; call.startedAt = Date.now(); paintCall(); }
      if (st === 'failed' || st === 'disconnected' || st === 'closed') { if (call.state === 'active') endCall('ended'); }
    },
    onIncomingCall: (info) => {
      if (call) return;
      if (DB.isBlocked(peer)) { r.endCall(true); return; }
      call = { peer, video: !!info.video, dir: 'in', state: 'ringing', sdp: info.sdp, muted: false, camOn: true, startedAt: 0 };
      paintCall();
    },
    onCallEnded: () => { if (call) endCall('ended'); }
  });
  rtcs[peer] = r;
  return r;
}

function openChat(peer) {
  const c = DB.chatOf(peer);
  if (!c) return;
  if (!chat) {
    chat = ChatScreen({
      onBack: closeChat,
      onSend: sendText,
      onCall: (p, video) => startCall(p, video),
      onGame: (p) => pickGame(p),
      onTyping: (p) => {
        const r = rtcFor(p);
        if (r && r.dataOpen()) r.sendData({ t: 'typ' });
      },
      statusOf,
      onMenu: (p) => chatMenu(p),
      isTyping: (p) => { const cc = DB.chatOf(p); return cc && cc.typingAt && Date.now() - cc.typingAt < 3200; }
    });
  }
  if (msgSub) { try { msgSub(); } catch (e) {} msgSub = null; }
  if (c.chatId) {
    msgSub = FB.watchMessages(c.chatId, (list) => {
      const peerRead = (c.lastRead && c.lastRead[peer]) || 0;
      c.msgs = list.map((m) => ({
        mid: m.mid, text: m.text, ts: m.ts,
        from: m.uid === me.uid ? 'me' : 'them',
        state: m.uid === me.uid ? (peerRead >= m.ts ? 'read' : 'sent') : 'read'
      }));
      if (chat && chat.pid() === peer) chat.sync();
    });
    FB.markRead(c.chatId, me.uid);
    rtcFor(peer);
  }
  chat.open(peer);
  renderShell();
}

function closeChat() {
  if (chat) chat.close();
  if (msgSub) { try { msgSub(); } catch (e) {} msgSub = null; }
  renderShell();
}

function sendText(peer, text) {
  const c = DB.chatOf(peer);
  if (!c || !c.chatId) { toast('مفيش محادثة'); return; }
  const tmp = { mid: 'tmp' + Date.now(), text, ts: Date.now(), from: 'me', state: 'sent' };
  DB.addMsg(peer, tmp);
  c.last = { text, uid: me.uid, at: tmp.ts };
  FB.sendMessage(c.chatId, me.uid, text).then(() => {
    try { FB.updateDoc(FB.doc(FB.db, 'chats', c.chatId), { lastMsg: { text, uid: me.uid, at: Date.now() } }); } catch (e) {}
  }).catch(() => toast('الرسالة ماوصلتش، جرّب تاني'));
  if (chat && chat.pid() === peer) chat.sync();
  renderShell();
}

function chatMenu(peer) {
  const c = DB.chatOf(peer);
  const s = sheet(nameOf(peer));
  const box = s.querySelector('.sheet');
  if (DB.isBlocked(peer)) {
    box.appendChild(h('button', { class: 'btn wide', text: 'فك الحظر', onclick: () => { FB.unblockUser(me.uid, peer); s.remove(); renderShell(); } }));
  } else {
    box.appendChild(h('button', { class: 'btn wide red', text: 'بلوك', onclick: () => { FB.blockUser(me.uid, peer); s.remove(); closeChat(); openChat(peer); } }));
  }
  box.appendChild(h('div', { class: 'note', text: 'الكود: ' + (c && c.chatId ? c.chatId.slice(0, 10) + '…' : '') }));
  app.appendChild(s);
}

/* ================= المكالمات ================= */
async function getMedia(video) {
  const c = { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: video ? { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } : false };
  try { return await navigator.mediaDevices.getUserMedia(c); }
  catch (e) {
    if (video) { try { return await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e2) {} }
    toast('لازم تسمح بالمايك' + (video ? ' والكاميرا' : ''));
    return null;
  }
}

function paintCall() {
  if (callEl) { callEl.remove(); callEl = null; }
  if (callTick) { clearInterval(callTick); callTick = null; }
  if (!call) { renderShell(); return; }
  callEl = callView({
    pid: call.peer, name: nameOf(call.peer), video: call.video, state: call.state,
    muted: call.muted, camOn: call.camOn, startedAt: call.startedAt
  }, {
    accept: acceptCall,
    decline: () => endCall('declined'),
    end: () => endCall('ended'),
    toggleMic: () => { call.muted = !call.muted; if (call.stream) call.stream.getAudioTracks().forEach((t) => { t.enabled = !call.muted; }); paintCall(); },
    toggleCam: () => { call.camOn = !call.camOn; if (call.stream) call.stream.getVideoTracks().forEach((t) => { t.enabled = call.camOn; }); paintCall(); }
  });
  app.appendChild(callEl);
  if (call.stream) callEl._setLocal(call.stream);
  if (call.remote) callEl._setRemote(call.remote);
  callTick = setInterval(() => { if (callEl && callEl._tick) callEl._tick(); }, 1000);
}

async function startCall(peer, video) {
  if (call) { toast('فيه مكالمة شغالة'); return; }
  if (DB.isBlocked(peer)) { toast('محظور'); return; }
  const r = rtcFor(peer);
  if (!r) { toast('افتح المحادثة الأول'); return; }
  const stream = await getMedia(video);
  if (!stream) return;
  call = { peer, video: !!(video && stream.getVideoTracks().length), dir: 'out', state: 'calling', muted: false, camOn: true, stream, startedAt: 0 };
  paintCall();
  try { await r.startCall(stream, video); } catch (e) { endCall('error'); return; }
  setTimeout(() => { if (call && call.state === 'calling') endCall('missed'); }, 45000);
}

async function acceptCall() {
  if (!call || !call.sdp) return;
  const stream = await getMedia(call.video);
  if (!stream) { endCall('failed'); return; }
  call.stream = stream;
  call.state = 'connecting';
  paintCall();
  const r = rtcFor(call.peer);
  try { await r.answerCall(call.sdp, stream); } catch (e) { endCall('error'); }
}

function endCall(reason) {
  if (!call) return;
  const c = call;
  call = null;
  const r = rtcs[c.peer];
  if (r) r.endCall(true);
  try { if (c.stream) c.stream.getTracks().forEach((t) => t.stop()); } catch (e) {}
  const dur = c.startedAt ? Math.round((Date.now() - c.startedAt) / 1000) : 0;
  if (c.dir === 'out' || c.startedAt) DB.addCall({ peer: c.peer, video: c.video, dir: c.dir, ts: Date.now(), dur, ok: !!c.startedAt, reason });
  paintCall();
}

/* ================= الألعاب ================= */
function paintGame() {
  if (gameEl) { gameEl.remove(); gameEl = null; }
  if (gameHost && gameHost.cur) {
    gameEl = gameView(gameHost, { close: () => gameHost.leave(), nameOf, rerender: () => paintGame() });
    app.appendChild(gameEl);
  }
  renderShell();
}

function pickOpponent(gameId) {
  const list = DB.chatList();
  if (!list.length) { toast('ضيف محادثة الأول'); return; }
  const s = sheet('العب ' + ((gameById(gameId) || {}).title || '') + ' مع مين؟');
  for (const c of list) {
    s.querySelector('.sheet').appendChild(h('div', { class: 'row-item', onclick: () => { s.remove(); startGame(gameId, c.id); } },
      avatar(c.name), h('div', { class: 'mid' }, h('div', { class: 'nm', text: c.name }))));
  }
  app.appendChild(s);
}

function pickGame(peer) {
  const s = sheet('اختار لعبة لـ' + nameOf(peer));
  const grid = h('div', { class: 'tiles' });
  for (const g of GAMES) {
    grid.appendChild(h('button', { class: 'tile', onclick: () => { s.remove(); startGame(g.id, peer); } },
      h('span', { class: 'em', text: g.icon || '🎮' }), h('span', { text: g.title })));
  }
  s.querySelector('.sheet').appendChild(grid);
  app.appendChild(s);
}

function startGame(gameId, peer) {
  const r = rtcFor(peer);
  if (!r) { toast('افتح المحادثة الأول'); return; }
  r.ensureData().catch(() => {});
  gameHost.invite(gameId, peer);
}

/* ================= الشيتات ================= */
function cardSheet() {
  const s = sheet('بطاقتي');
  const box = s.querySelector('.sheet');
  box.appendChild(h('div', { class: 'kv' }, h('span', { class: 'k', text: 'الاسم' }), h('span', { class: 'v', text: me.name })));
  box.appendChild(h('div', { class: 'code-box', text: me.code || '—' }));
  box.appendChild(h('div', { class: 'note', text: 'ابعت الكود ده للي عايز يكلمك. من غيره محدش يقدر يفتح محادثة معاك.' }));
  box.appendChild(h('button', { class: 'btn wide', text: 'انسخ الكود', onclick: () => copyText(me.code || '') }));
  box.appendChild(h('button', { class: 'btn line wide', text: 'تسجيل خروج', onclick: async () => { s.remove(); await FB.signOut(FB.auth); } }));
  app.appendChild(s);
}

function newChatSheet() {
  const s = sheet('محادثة جديدة');
  const box = s.querySelector('.sheet');
  const cI = h('input', { type: 'text', placeholder: 'الكود اللي أخده من صاحبك', dir: 'ltr' });
  const err = h('div', { class: 'note', style: 'color:#ffb4bd' });
  box.appendChild(h('div', { class: 'field' }, h('label', { text: 'كود المحادثة' }), cI));
  box.appendChild(err);
  box.appendChild(h('button', { class: 'btn wide', text: 'اتصال', onclick: async () => {
    const code = cI.value.trim();
    if (code.replace(/[\s\-]/g, '').length < 6) { err.textContent = 'الكود 6 حروف أو أرقام على الأقل'; return; }
    err.textContent = 'بندوّر…';
    try {
      const hit = await FB.uidFromCode(code);
      if (!hit || !hit.uid) { err.textContent = 'الكود مش موجود'; return; }
      if (hit.uid === me.uid) { err.textContent = 'ده كودك انت'; return; }
      const chatId = await FB.ensureChat(me.uid, hit.uid, me.name, hit.name || 'طرف');
      accept(chatId);
      DB.ensureChat(hit.uid, { chatId, name: hit.name || 'طرف' });
      s.remove();
      openChat(hit.uid);
    } catch (e) { err.textContent = 'مش قادر أفتح المحادثة، جرّب تاني'; }
  } }));
  app.appendChild(s);
  setTimeout(() => cI.focus(), 150);
}

function settingsSheet() {
  const s = sheet('الإعدادات');
  const box = s.querySelector('.sheet');
  const b1 = h('button', { class: 'segbtn' + (DB.setting('approveNew') ? '' : ' on'), text: 'بالكود بس' });
  const b2 = h('button', { class: 'segbtn' + (DB.setting('approveNew') ? ' on' : ''), text: 'بالكود + موافقتي' });
  b1.onclick = () => { DB.setSetting('approveNew', false); b1.classList.add('on'); b2.classList.remove('on'); };
  b2.onclick = () => { DB.setSetting('approveNew', true); b2.classList.add('on'); b1.classList.remove('on'); };
  box.appendChild(h('div', { class: 'setrow' },
    h('div', { class: 'lb' }, 'مين يقدر يفتح محادثة', h('small', { text: 'بالكود بس: أي حد معاه الكود يدخل على طول. + موافقتي: يبعت طلب وانت توافق.' })),
    h('div', { class: 'seg' }, b1, b2)));

  const blocked = DB.blockedList();
  box.appendChild(h('div', { class: 'setrow' }, h('div', { class: 'lb', text: 'المحظورين (' + blocked.length + ')' })));
  for (const uid of blocked) {
    box.appendChild(h('div', { class: 'list-line' },
      h('span', { text: nameOf(uid) }),
      h('button', { class: 'btn sm line', text: 'فك الحظر', onclick: () => { FB.unblockUser(me.uid, uid); s.remove(); settingsSheet(); } })));
  }
  const dec = DB.declinedList();
  box.appendChild(h('div', { class: 'setrow' }, h('div', { class: 'lb', text: 'طلبات مرفوضة (' + dec.length + ')' })));
  for (const d of dec) box.appendChild(h('div', { class: 'list-line' }, h('span', { text: d.name || 'طرف' })));
  if (dec.length) box.appendChild(h('button', { class: 'btn line sm', text: 'امسح الطلبات المرفوضة', onclick: () => { DB.clearDeclined(); s.remove(); settingsSheet(); } }));
  box.appendChild(h('div', { class: 'note', text: 'الرسايل بتتخزن في حسابك على Firebase ومحدش غيرك وغير الطرف التاني يقدر يقراها. المكالمات P2P مشفّرة.' }));
  box.appendChild(h('button', { class: 'btn line wide', text: 'بطاقتي', onclick: () => { s.remove(); cardSheet(); } }));
  app.appendChild(s);
}

/* ================= بدء ================= */
gameHost = new GameHost({
  send: (peer, obj) => {
    const r = rtcFor(peer);
    if (r && r.sendData(obj)) return true;
    pendingData.push(obj);
    if (r) r.ensureData().catch(() => {});
    return true;
  },
  myName: () => me.name,
  nameOf,
  onChange: () => paintGame(),
  onInvite: (peer, gameId) => { invite = { peer, gameId }; renderShell(); },
  toast
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {}); });
}

/* السبلاش */
setTimeout(() => {
  const sp = document.getElementById('splash');
  if (sp) { sp.classList.add('hide'); setTimeout(() => sp.remove(), 600); }
}, 1100);
