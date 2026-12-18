// نجاتي أب — التطبيق (Firebase: مصادقة + Firestore + WebRTC)
import { h, ICON, avatar, toast, sheet, copyText, fmtWhen, fmtDur, FIRE, FIRE_SCENE } from './ui.js';
import * as DB from './store.js';
import * as FB from './fb.js';
import { Rtc } from './rtc.js';
import { GAMES, GAME_ICON, gameById, GameHost } from './games.js';
import { ChatScreen } from './chat.js';
import { callView } from './call.js';
import { gameView } from './gamesview.js';
import { createRoom, joinRoom, roomView, GAME_NAMES } from './room.js';
import { STICKERS, stickerById, playStickerSound } from './stickers.js';
import { THEMES, getTheme, setTheme, applyTheme } from './theme.js';
import * as Stories from './stories.js';
import { VERSION, BUILD } from './version.js';
import { brandMark } from './brand.js';
import { t, getLang, setLang, applyLang } from './i18n.js';
import { PRIVATE_ROOM_ORIGIN, PRIVATE_ROOM_VOICE, roomErrorText } from './private-room-config.js';
import { privateRoomApi, showPrivateLobby } from './private-lobby-view.js';

const app = document.getElementById('app');
// كام بوت يكمّلوا الكراسي في اللعب الفردي (الجاسوس ٦ كراسي = ٥ بوتات)
const SOLO_BOTS = { jasees: 5 };
const privateGames = PRIVATE_ROOM_ORIGIN ? [{id:'jasees',title:'الجاسوس'},{id:'estmish',title:'استيميشن'},{id:'categories',title:'أتوبيس كومبليت'}] : [];
const secureApi = PRIVATE_ROOM_ORIGIN ? privateRoomApi(PRIVATE_ROOM_ORIGIN, async () => {
  if (!FB.auth.currentUser) throw Error('SIGN_IN_REQUIRED');
  return FB.auth.currentUser.getIdToken();
}) : null;
let me = { uid: '', name: '', code: '', email: '', photo: '' };
const MAX_PHOTO = 40000;
let shell = null, chat = null, gameHost = null, gameEl = null, callEl = null, callTick = null, roomEl = null;
const route = { tab: 'chats' };
let msgSub = null, chatsSub = null, blockedSub = null, groupsSub = null, grpDocSub = null;
const rtcs = {};
let call = null, invite = null;
const pendingData = [];
const ACCEPTED = 'nagaty.accepted';

const accepted = () => { try { return JSON.parse(localStorage.getItem(ACCEPTED) || '[]'); } catch (e) { return []; } };
const accept = (id) => { const a = accepted(); if (a.indexOf(id) < 0) { a.push(id); localStorage.setItem(ACCEPTED, JSON.stringify(a)); } };

const nameOf = (peer) => (DB.chatOf(peer) || {}).name || 'طرف';
const isGroup = (id) => !!(DB.chatOf(id) || {}).isGroup;
const statusOf = (peer) => {
  const c = DB.chatOf(peer) || {};
  if (c.isGroup) return 'جروب · ' + ((c.members || []).length) + ' أعضاء';
  return DB.isBlocked(peer) ? 'محظور' : 'محادثة مشفّرة';
};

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
      h('div', { class: 'tagline', style: 'color:var(--green);font-weight:700;font-size:13px', text: 'لمة الصحاب' })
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
  me = { uid: user.uid, name: ([p && p.name, user.displayName].find(v => v && String(v).trim() && !String(v).includes('@'))) || 'لاعب', code: (p && p.code) || '', email: user.email || '', photo: (p && p.photo) || '' };
  DB.setMe(me);
  startApp();
});

// خلفية العلامة: 7amlagaa متحرّكة ورا كل تبويب، خفيفة ومابتلمسش أي حاجة
function watermark() {
  return h('div', { class: 'brandwm', 'aria-hidden': 'true' }, h('div', { class: 'wm-art', html: brandMark('A') }));
}

function startApp() {
  applyLang();
  applyTheme();
  app.replaceChildren();
  app.appendChild(watermark());
  shell = h('div', { class: 'shell' });
  app.appendChild(shell);
  renderShell();
  if (chatsSub) chatsSub();
  chatsSub = FB.watchChats(me.uid, (list) => { applyChats(list); });
  if (blockedSub) blockedSub();
  blockedSub = FB.watchBlocked(me.uid, (ids) => { DB.setBlocked(ids); renderShell(); });
  if (groupsSub) groupsSub();
  groupsSub = FB.watchGroups(me.uid, (list) => { applyGroups(list); });
  Stories.init({ me, onChange: () => { if (!chat || !chat.alive()) renderShell(); } });
  Stories.start(me.uid);
  Stories.setContacts(approvedDmPeers());
}

function applyGroups(list) {
  for (let g of list) {
    const legacyG = !g.status;
    if (legacyG) {
      FB.migrateGroup(g.id, me.uid);
      const st2 = {};
      for (const u of (g.members || [])) st2[u] = 'approved';
      g = Object.assign({}, g, { status: st2 });
    }
    DB.ensureChat(g.id, {
      isGroup: true, gid: g.id, name: g.name || 'جروب',
      members: g.members || [], names: g.names || {}, photos: g.photos || {},
      status: g.status || {}, owner: g.owner || '', last: g.lastMsg || null,
      myState: ((g.status || {})[me.uid]) || 'approved'
    });
  }
  const alive = {};
  for (const g of list) alive[g.id] = 1;
  for (const c of DB.chatList()) {
    if (!c.isGroup) continue;
    const gid = c.gid || c.id;
    if (alive[gid]) continue;
    delete DB.state().chats[c.id];
    if (chat && chat.pid() === c.id) closeChat();
  }
  renderShell();
  if (chat && chat.alive()) chat.sync();
}

function approvedDmPeers() {
  return DB.chatList()
    .filter((c) => !c.isGroup && (c.state === 'approved' || (c.msgs && c.msgs.length)))
    .map((c) => c.id);
}

function applyChats(list) {
  const alive = {};
  for (const c of list) {
    const peer = (c.members || []).find((x) => x !== me.uid);
    if (!peer) continue;
    if (c.state === 'rejected') {
      const ex = DB.chatOf(peer);
      if (ex && !ex.isGroup) delete DB.state().chats[peer];
      continue;
    }
    alive[peer] = 1;
    const legacy = (c.state === undefined || c.state === null || c.state === '');
    if (legacy && c.id) { FB.migrateChat(c.id); }
    const st = legacy ? 'approved' : c.state;
    const unread = c.lastMsg && c.lastMsg.uid !== me.uid && ((c.lastRead && c.lastRead[me.uid]) || 0) < c.lastMsg.at;
    const prev = DB.chatOf(peer) || {};
    DB.ensureChat(peer, {
      chatId: c.id,
      name: (c.names && c.names[peer]) || 'طرف',
      photo: (c.photos && c.photos[peer]) || '',
      last: c.lastMsg || null,
      unread: unread ? 1 : 0,
      lastRead: c.lastRead || {},
      state: st,
      createdBy: c.createdBy || '',
      needsApproval: st === 'pending' && c.createdBy !== me.uid && !c.lastMsg,
      waiting: st === 'pending' && c.createdBy === me.uid && !c.lastMsg
    });
    if (st === 'approved' && c.id && !rtcs[peer]) {
      try { rtcFor(peer); } catch (e) {}
    }
  }
  for (const id of Object.keys(DB.state().chats)) {
    const c = DB.state().chats[id];
    if (!c.isGroup && !alive[id]) delete DB.state().chats[id];
  }
  Stories.setContacts(approvedDmPeers());
  renderShell();
  if (chat && chat.alive()) chat.sync();
}

/* ================= الهيكل ================= */
function renderShell() {
  if (!shell) return;
  // كلاس للتبويب الحالي (بيتحكم في مكان العلامة في التبويبات اللي محتواها في النص)
  document.body.classList.remove('tab-chats', 'tab-lama', 'tab-calls', 'tab-play');
  document.body.classList.add('tab-' + route.tab);
  // العلامة الخلفية تظهر بس على الشاشات الفاضية، مش ورا محتوى
  const groups = DB.chatList().filter((c) => c.isGroup);
  const hasContent = route.tab === 'play' ? true
    : route.tab === 'lama' ? groups.length > 0
    : route.tab === 'calls' ? DB.callList().length > 0
    : DB.chatList().length > 0;
  document.body.classList.toggle('has-content', hasContent);
  const parts = [header(), h('div', { class: 'content' }, tabContent()), nav()];
  if (route.tab === 'chats') parts.push(h('button', { class: 'fab', html: ICON.plus, onclick: newChatSheet }));
  shell.replaceChildren(...parts);
}

function header() {
  return h('div', { class: 'hdr' },
    h('div', { class: 'mark', html: FIRE }),
    h('div', { class: 'brand' },
      h('div', { class: 'title', text: '7amlagaa' }),
      h('div', { class: 'tagline', text: t('hdr.tag') })
    ),
    h('div', { class: 'sp' }),
    h('button', { class: 'me', onclick: cardSheet }, avatar(me.name, '', me.photo)),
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
    mk('chats', t('nav.chats'), ICON.chats),
    mk('lama', t('nav.lama'), ICON.flame),
    mk('calls', t('nav.calls'), ICON.phone),
    mk('play', t('nav.play'), ICON.game)
  );
}

function tabContent() {
  const wrap = h('div', {});
  if (invite) wrap.appendChild(inviteBanner());
  if (route.tab === 'lama') wrap.appendChild(lamaTab());
  else if (route.tab === 'chats') wrap.appendChild(chatsTab());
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
  // العلامة القديمة اتشالت من هنا — فيه علامة حيّة واحدة بس ورا الشاشة
  return h('div', { class: 'empty' }, h('div', { class: 'empty-txt', text: txt }));
}

// شاشة اللمة: الرئيسية (مكان الجروبات لما تتبنى)
function lamaTab() {
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'صباح اللمة' : hour < 17 ? 'نهار اللمة' : 'مساء النار واللمة';
  const groups = DB.chatList().filter((c) => c.isGroup && c.myState !== 'rejected');
  const wrap = h('div', { class: 'lama' },
    h('div', { class: 'greet', text: greet + ' يا ' + (me.name || 'صاحبي') }),
    h('div', { class: 'lsub', text: 'لمّات الصحاب — جروبات بتعملها وتتكلم فيها مع اللي انت عايزهم بس.' }),
    h('button', { class: 'btn wide', text: '＋ لمّة جديدة', onclick: () => groupNewSheet() }));

  if (!groups.length) {
    wrap.appendChild(h('div', { class: 'lcard' },
      h('div', { class: 'chip', text: 'لسه فاضية' }),
      h('div', { class: 'scene' },
        h('div', { class: 'game-bubble', html: ICON.game }),
        h('div', { class: 'scene-art', html: FIRE_SCENE })),
      h('div', { class: 'ttl', text: 'مفيش لمّات لسه' }),
      h('div', { class: 'desc', text: 'اعمل أول لمّة، اختار أصحابك من محادثاتك، وكل رسايل اللمّة هتظهر هنا.' }),
      h('button', { class: 'go', onclick: () => groupNewSheet(), text: '＋ اعمل أول لمّة' })));
    wrap.appendChild(h('div', { class: 'lsoon', text: 'مفيش لمّات مفتوحة دلوقتي.' }));
    return wrap;
  }

  const box = h('div', { class: 'glist' });
  for (const c of groups) {
    const last = c.last;
    const n = (c.members || []).filter((u) => ((c.status || {})[u]) !== 'pending').length;
    box.appendChild(h('div', { class: 'row-item', onclick: () => openChat(c.id) },
      avatar(c.name, 'grp' + (c.unread ? ' on' : '')),
      h('div', { class: 'mid' },
        h('div', { class: 'l1' },
          h('div', { class: 'nm' }, h('span', { text: c.name }), h('span', { class: 'tagline-sm', text: ' · ' + n + ' أعضاء' })),
          h('div', { class: 'tm', text: last ? fmtWhen(last.at) : '' })),
        h('div', { class: 'l2' }, h('span', { text: last
          ? (last.uid === me.uid ? 'أنت: ' : (last.name ? last.name + ': ' : '')) + (last.sticker ? (stickerById(last.sticker) || {}).emoji || 'استيكر' : last.text)
          : 'لمّة · ' + n + ' أعضاء' }))),
      c.unread ? h('div', { class: 'un', text: String(c.unread) }) : null));
  }
  wrap.appendChild(box);
  return wrap;
}

/* ---------- عمل لمّة: اسم + اختيار من المحادثات + كود ---------- */
function groupNewSheet() {
  const s = sheet('لمّة جديدة');
  const box = s.querySelector('.sheet');
  const nI = h('input', { type: 'text', placeholder: 'اسم اللمّة', maxlength: 40 });
  box.appendChild(h('div', { class: 'field' }, h('label', { text: 'اسم اللمّة' }), nI));

  const picked = new Map();
  const names = {}, photos = {};
  const peers = approvedDmPeers();
  box.appendChild(h('div', { class: 'lbl', text: 'اختار من محادثاتك' }));
  const listBox = h('div', { class: 'picklist' });
  if (!peers.length) listBox.appendChild(h('div', { class: 'note', text: 'مفيش محادثات مفتوحة لسه. تقدر تضيف صاحبك بكوده تحت.' }));
  for (const uid of peers) {
    const c = DB.chatOf(uid) || {};
    const nm = c.name || 'صاحب';
    names[uid] = nm; photos[uid] = c.photo || '';
    const row = h('div', { class: 'pick' },
      avatar(nm, '', c.photo || ''),
      h('div', { class: 'nm', text: nm }),
      h('div', { class: 'box', text: '' }));
    row.onclick = () => {
      if (picked.has(uid)) { picked.delete(uid); row.classList.remove('on'); row.querySelector('.box').textContent = ''; }
      else { picked.set(uid, nm); row.classList.add('on'); row.querySelector('.box').textContent = '✓'; }
    };
    listBox.appendChild(row);
  }
  box.appendChild(listBox);

  const cI = h('input', { type: 'text', placeholder: 'كود صاحبك', dir: 'ltr' });
  const addB = h('button', { class: 'btn sm line', text: 'ضيف بالكود' });
  box.appendChild(h('div', { class: 'field' }, h('label', { text: 'أو ضيف بكود' }), h('div', { class: 'r2' }, cI, addB)));
  const err = h('div', { class: 'note', style: 'color:#ffb4bd' });
  box.appendChild(err);
  addB.onclick = async () => {
    const code = cI.value.trim();
    if (code.replace(/[\s\-]/g, '').length < 6) { err.textContent = 'الكود 6 حروف أو أرقام على الأقل'; return; }
    err.textContent = 'بندوّر…';
    try {
      const hit = await FB.uidFromCode(code);
      if (!hit || !hit.uid) { err.textContent = 'الكود مش موجود'; return; }
      if (hit.uid === me.uid) { err.textContent = 'ده كودك انت'; return; }
      if (picked.has(hit.uid)) { err.textContent = 'موجود في اللمّة'; return; }
      const nm = hit.name || 'صاحب';
      picked.set(hit.uid, nm); names[hit.uid] = nm; photos[hit.uid] = hit.photo || '';
      const row = h('div', { class: 'pick on' }, avatar(nm, '', photos[hit.uid]), h('div', { class: 'nm', text: nm }), h('div', { class: 'box', text: '✓' }));
      row.onclick = () => { picked.delete(hit.uid); row.remove(); };
      listBox.appendChild(row);
      cI.value = ''; err.textContent = '';
    } catch (e) { err.textContent = 'مش قادر أدوّر على الكود'; }
  };

  box.appendChild(h('button', { class: 'btn wide', text: 'اعمل اللمّة', onclick: async () => {
    const name = nI.value.trim();
    if (name.length < 2) { err.textContent = 'اكتب اسم اللمّة'; return; }
    if (!picked.size) { err.textContent = 'اختار صاحب واحد على الأقل'; return; }
    err.textContent = 'بنجهّز…';
    const members = [me.uid].concat(Array.from(picked.keys()));
    const nm = { [me.uid]: me.name || 'أنت' }, ph = { [me.uid]: me.photo || '' };
    for (const [u, n] of picked) { nm[u] = n; ph[u] = photos[u] || ''; }
    try {
      const gid = await FB.createGroupWithMembers(name, members, nm, ph, me);
      DB.ensureChat(gid, { isGroup: true, gid, name, members, names: nm, photos: ph, owner: me.uid, myState: 'approved' });
      s.remove();
      renderShell();
      openChat(gid);
    } catch (e) {
      err.textContent = 'مش قادر أعمل اللمّة، جرّب تاني';
    }
  } }));
  app.appendChild(s);
  setTimeout(() => nI.focus(), 150);
}

function chatsTab() {
  const list = DB.chatList();
  const box = h('div', {});
  const contacts = list
    .filter((c) => !c.isGroup && (c.state === 'approved' || (c.msgs && c.msgs.length)))
    .map((c) => c.id);
  box.appendChild(Stories.storiesBar({ contacts }));
  if (!list.length) {
    box.appendChild(emptyState(t('empty.chats')));
  }
  let reqHead = false;
  const reqTitle = () => { if (reqHead) return null; reqHead = true; return h('div', { class: 'req-h', text: 'طلبات' }); };
  for (const c of list) {
    if (c.needsApproval) {
      const t = reqTitle(); if (t) box.appendChild(t);
      box.appendChild(h('div', { class: 'banner' },
        h('div', { class: 't', text: 'طلب محادثة من ' + c.name }),
        h('div', { class: 'r' },
          h('button', { class: 'btn sm', text: 'موافقة', onclick: async () => {
            try { await FB.approveChat(c.chatId); c.needsApproval = false; c.state = 'approved'; openChat(c.id); }
            catch (e) { toast('مش قادر أوافق، جرّب تاني'); }
          } }),
          h('button', { class: 'btn sm line', text: 'رفض', onclick: async () => {
            try { await FB.rejectChat(c.chatId); } catch (e) {}
            DB.addDeclined(c.id, c.name);
            delete DB.state().chats[c.id];
            renderShell();
          } })
        )));
      continue;
    }
    if (c.isGroup && c.owner === me.uid) {
      const pend = (c.members || []).filter((u) => ((c.status || {})[u]) === 'pending');
      for (const u of pend) {
        const t = reqTitle(); if (t) box.appendChild(t);
        box.appendChild(h('div', { class: 'banner' },
          h('div', { class: 't', text: ((c.names || {})[u] || 'عضو') + ' عايز ينضم لـ«' + c.name + '»' }),
          h('div', { class: 'r' },
            h('button', { class: 'btn sm', text: 'موافقة', onclick: async () => {
              try { await FB.setMemberState(c.gid, u, 'approved'); toast('اتوافق عليه'); } catch (e) { toast('مش قادر، جرّب تاني'); }
            } }),
            h('button', { class: 'btn sm line', text: 'رفض', onclick: async () => {
              try { await FB.setMemberState(c.gid, u, 'rejected'); } catch (e) {}
            } }))));
      }
    }
    const last = c.last;
    const badge = c.last && c.last.uid !== me.uid && c.unread ? 'on' : '';
    box.appendChild(h('div', { class: 'row-item', onclick: () => openChat(c.id) },
      c.isGroup ? avatar(c.name, 'grp ' + badge) : avatar(c.name, badge, c.photo),
      h('div', { class: 'mid' },
        h('div', { class: 'l1' },
          h('div', { class: 'nm', text: c.name }),
          h('div', { class: 'tm', text: last ? fmtWhen(last.at) : '' })),
        h('div', { class: 'l2' }, h('span', { text: ((c.waiting || (c.isGroup && c.myState === 'pending')) && !last)
          ? 'مستني الموافقة'
          : last
            ? (last.uid === me.uid ? 'أنت: ' : (c.isGroup && last.name ? last.name + ': ' : '')) + (last.sticker ? (stickerById(last.sticker) || {}).emoji || 'استيكر' : last.text)
            : (c.isGroup ? 'جروب · ' + ((c.members || []).filter((u) => ((c.status || {})[u]) !== 'pending').length) + ' أعضاء' : 'محادثة جديدة') }))),
      c.unread ? h('div', { class: 'un', text: String(c.unread) }) : null
    ));
  }
  return box;
}

function callsTab() {
  const list = DB.callList();
  const box = h('div', {});
  if (!list.length) box.appendChild(emptyState(t('empty.calls')));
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
  // دومينو أونلاين بالغرفة: قلب ركن الترفيه
  box.appendChild(h('div', { class: 'rhero' },
    h('div', { class: 'rhero-t', text: 'دومينو أونلاين' }),
    h('div', { class: 'rhero-s', text: 'غرفة بكود، حركة فورية، وشات وصوت جانب اللعبة' }),
    h('div', { class: 'rhero-b' },
      h('button', { class: 'btn', text: 'اعمل غرفة', onclick: () => makeRoom() }),
      h('button', { class: 'btn line', text: 'انضم بكود', onclick: () => joinSheet() }))));
  const grid = h('div', { class: 'tiles' });
  for (const g of GAMES.concat(privateGames)) {
    grid.appendChild(h('button', { class: 'tile', onclick: () => gameRoomSheet(g.id) },
      h('span', { class: 'em', html: GAME_ICON[g.id] || '' }), h('span', { text: g.title })));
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
      call = { peer, video: !!info.video, dir: 'in', state: 'ringing', sdp: info.sdp, muted: false, camOn: true, speaker: true, startedAt: 0 };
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
  if (c.needsApproval) { toast('لازم توافق على الطلب الأول'); return; }
  if (!c.isGroup && c.state !== 'approved' && !(c.msgs && c.msgs.length)) { toast('مستني موافقة الطرف التاني'); return; }
  if (c.isGroup && c.myState !== 'approved' && !(c.msgs && c.msgs.length)) { toast('مستني موافقة صاحب الجروب'); return; }
  if (!chat) {
    chat = ChatScreen({
      onBack: closeChat,
      onSend: sendText,
      onSticker: sendSticker,
      onStickerImage: sendStickerImage,
      onAudio: sendAudio,
      onImage: sendImage,
      onRetry: retryMsg,
      isGroup,
      photoOf: (id) => (DB.chatOf(id) || {}).photo || '',
      memberOf: (id, uid) => {
        const c = DB.chatOf(id) || {};
        return { name: (c.names || {})[uid] || '', photo: (c.photos || {})[uid] || '' };
      },
      onMembers: membersSheet,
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
  if (grpDocSub) { try { grpDocSub(); } catch (e) {} grpDocSub = null; }
  if (c.isGroup) {
    grpDocSub = FB.watchGroupDoc(c.gid, (g) => {
      c.name = g.name || c.name;
      c.members = g.members || [];
      c.names = g.names || {};
      c.photos = g.photos || {};
      c.owner = g.owner || '';
      if (chat && chat.pid() === peer) chat.sync();
      renderShell();
    });
    msgSub = FB.watchGroupMessages(c.gid, (list) => {
      c.msgs = list.map((m) => ({
        mid: m.mid, uid: m.uid, text: m.text, sticker: m.sticker, stk: m.stk || null, media: m.media || null, name: m.name, photo: m.photo, ts: m.ts,
        from: m.uid === me.uid ? 'me' : 'them', state: 'read'
      }));
      if (chat && chat.pid() === peer) chat.sync();
    });
    FB.markGroupRead(c.gid, me.uid);
  } else if (c.chatId) {
    msgSub = FB.watchMessages(c.chatId, (list) => {
      const peerRead = (c.lastRead && c.lastRead[peer]) || 0;
      c.msgs = list.map((m) => ({
        mid: m.mid, text: m.text || '', sticker: m.sticker || '', stk: m.stk || null, media: m.media || null, name: m.name || '', photo: m.photo || '', ts: m.ts,
        from: m.uid === me.uid ? 'me' : 'them',
        state: m.uid === me.uid ? (peerRead >= m.ts ? 'read' : 'sent') : 'read'
      }));
      if (chat && chat.pid() === peer) chat.sync();
    });
    FB.markRead(c.chatId, me.uid);
    rtcFor(peer);
  }
  // نقفل أي شاشة شات قديمة قبل ما نفتح، عشان مايتكدّسوش فوق بعض
  if (chat.alive()) { try { chat.close(); } catch (e) {} }
  chat.open(peer);
  document.body.classList.add('chat-open');
  window.__chatId = c.chatId || '';
  renderShell();
}

function closeChat() {
  document.body.classList.remove('chat-open');
  if (chat) chat.close();
  if (msgSub) { try { msgSub(); } catch (e) {} msgSub = null; }
  renderShell();
}

function sendText(peer, text) { sendPayload(peer, { text }); }

function sendSticker(peer, id) {
  playStickerSound(id);
  sendPayload(peer, { sticker: id });
}

function sendStickerImage(peer, stk) {
  if (!stk || !stk.img) return;
  sendPayload(peer, { stk });
}

function sendAudio(peer, a) {
  if (!a || !a.b64) return;
  sendPayload(peer, { media: { kind: 'audio', mime: a.mime || 'audio/webm', dur: a.dur || 0, b64: a.b64 } });
}

function sendImage(peer, im) {
  if (!im || !im.b64) return;
  sendPayload(peer, { media: { kind: 'image', mime: 'image/jpeg', w: im.w || 0, h: im.h || 0, b64: im.b64 } });
}

function previewOf(payload) {
  const md = payload.media;
  if (payload.stk) return '🎨 استيكر';
  if (md) return md.kind === 'audio' ? '🎤 رسالة صوتية' : '📷 صورة';
  if (payload.sticker) return (stickerById(payload.sticker) || {}).emoji || 'استيكر';
  return payload.text || '';
}

function retryMsg(peer, m) {
  if (!m || !m.payload) return;
  const payload = m.payload;
  DB.removeMsg(peer, m.mid);
  if (chat && chat.pid() === peer) chat.sync();
  sendPayload(peer, payload);
}

function sendPayload(peer, payload) {
  const c = DB.chatOf(peer);
  if (!c) return;
  if (!c.isGroup && !c.chatId) { toast('مفيش محادثة'); return; }
  const media = payload.media || null;
  const preview = previewOf(payload);
  const tmp = {
    mid: 'tmp' + Date.now() + Math.floor(Math.random() * 1000),
    text: payload.text || '', sticker: payload.sticker || '', media, stk: payload.stk || null, payload,
    ts: Date.now(), from: 'me', state: 'pending'
  };
  DB.addMsg(peer, tmp);
  c.last = { text: preview, sticker: payload.sticker || '', uid: me.uid, at: tmp.ts, name: me.name };
  const extra = {};
  if (payload.sticker) extra.sticker = payload.sticker;
  if (payload.stk) extra.stk = payload.stk;
  if (media) extra.media = media;
  const hasExtra = Object.keys(extra).length > 0;
  let settled = false;
  const fail = () => {
    if (settled) return;
    settled = true;
    clearTimeout(watchdog);
    DB.patchMsg(peer, tmp.mid, { state: 'failed' });
    toast(media ? 'الوسيط ماوصلش — اضغط الرسالة وجرّب تاني' : 'الرسالة ماوصلتش، جرّب تاني');
    if (chat && chat.pid() === peer) chat.sync();
    renderShell();
  };
  const ok = () => {
    if (settled) return;
    settled = true;
    clearTimeout(watchdog);
    DB.patchMsg(peer, tmp.mid, { state: 'sent' });
  };
  // لو الإرسال علّق (شبكة واقعة) منسيبش الرسالة «جاري الإرسال» للأبد
  const watchdog = setTimeout(fail, 15000);
  if (c.isGroup) {
    FB.sendGroupMessage(c.gid, me.uid, tmp.text, hasExtra ? extra : null, me).then(ok).catch(fail);
  } else {
    FB.sendMessage(c.chatId, me.uid, tmp.text, hasExtra ? extra : null).then(() => {
      ok();
      try {
        FB.updateDoc(FB.doc(FB.db, 'chats', c.chatId),
          { lastMsg: { text: preview, uid: me.uid, at: Date.now(), sticker: payload.sticker || '' } });
      } catch (e) {}
    }).catch(fail);
  }
  if (chat && chat.pid() === peer) chat.sync();
  renderShell();
}

/* ---------- صورة البروفايل ---------- */
function pickPhoto(cb) {
  const inp = h('input', { type: 'file', accept: 'image/*', style: 'display:none' });
  document.body.appendChild(inp);
  inp.onchange = () => {
    const f = inp.files && inp.files[0];
    inp.remove();
    if (!f) return;
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => {
      const S = 256;
      const cv = document.createElement('canvas');
      cv.width = S; cv.height = S;
      const g = cv.getContext('2d');
      const r = Math.max(S / img.width, S / img.height);
      const w = img.width * r, hh = img.height * r;
      g.drawImage(img, (S - w) / 2, (S - hh) / 2, w, hh);
      try { URL.revokeObjectURL(url); } catch (e) {}
      let data = cv.toDataURL('image/jpeg', 0.72);
      if (data.length > MAX_PHOTO) data = cv.toDataURL('image/jpeg', 0.5);
      if (data.length > MAX_PHOTO) { toast('الصورة كبيرة أوي، جرّب صورة أصغر'); return; }
      cb(data);
    };
    img.onerror = () => { try { URL.revokeObjectURL(url); } catch (e) {} toast('مش قادر أقرا الصورة دي'); };
    img.src = url;
  };
  inp.click();
}

async function savePhoto(data) {
  me.photo = data || '';
  DB.setMe({ photo: me.photo });
  try { await FB.setPhoto(me.uid, me.photo); } catch (e) { toast('مش قادر أحفظ الصورة'); return; }
  for (const c of DB.chatList()) {
    if (c.isGroup) FB.putPhotoInGroup(c.gid, me.uid, me.photo);
    else if (c.chatId) FB.putPhotoInChat(c.chatId, me.uid, me.photo);
  }
  renderShell();
  if (chat && chat.alive()) chat.sync();
}

/* ---------- أعضاء الجروب ---------- */
function membersSheet(gid) {
  const c = DB.chatOf(gid) || {};
  const s = sheet('أعضاء ' + (c.name || 'الجروب'));
  const box = s.querySelector('.sheet');
  box.appendChild(h('div', { class: 'note', text: 'اللي في اللمّة بس هو اللي بيشوف رسايلها. صاحب اللمّة بس يقدر يشيل حد.' }));
  for (const uid of (c.members || [])) {
    const nm = (c.names || {})[uid] || 'عضو';
    const st = ((c.status || {})[uid]) || '';
    if (st === 'rejected') continue;
    const isOwner = uid === c.owner;
    const right = isOwner ? h('div', { class: 'tagline-sm', text: 'المنشئ' })
      : st === 'pending'
        ? (me.uid === c.owner
          ? h('div', { class: 'r2' },
            h('button', { class: 'btn sm', text: 'موافقة', onclick: async () => { try { await FB.setMemberState(c.gid, uid, 'approved'); s.remove(); membersSheet(gid); } catch (e) { toast('مش قادر'); } } }),
            h('button', { class: 'btn sm line', text: 'رفض', onclick: async () => { try { await FB.setMemberState(c.gid, uid, 'rejected'); s.remove(); membersSheet(gid); } catch (e) { toast('مش قادر'); } } }))
          : h('div', { class: 'tagline-sm', text: 'مستني الموافقة' }))
        : (me.uid === c.owner
          ? h('button', { class: 'btn sm line', text: 'شيل', onclick: async () => {
            try { await FB.removeMember(c.gid, uid); s.remove(); membersSheet(gid); toast('اتشال من اللمّة'); }
            catch (e) { toast('مش قادر أشيله، جرّب تاني'); }
          } })
          : h('div', { class: 'tagline-sm', text: '' }));
    box.appendChild(h('div', { class: 'mrow' },
      avatar(nm, '', (c.photos || {})[uid] || ''),
      h('div', { class: 'nm', text: nm + (uid === me.uid ? ' (أنت)' : '') }),
      right));
  }
  app.appendChild(s);
}

/* ---------- إنشاء جروب / انضمام ---------- */
function newGroupSheet() {
  const s = sheet('جروب جديد');
  const box = s.querySelector('.sheet');
  const nI = h('input', { type: 'text', placeholder: 'اسم الجروب', maxlength: 40 });
  const kI = h('input', { type: 'text', placeholder: 'المفتاح (6 حروف على الأقل)', dir: 'ltr' });
  const err = h('div', { class: 'note', style: 'color:#ffb4bd' });
  box.appendChild(h('div', { class: 'field' }, h('label', { text: 'اسم الجروب' }), nI));
  box.appendChild(h('div', { class: 'field' }, h('label', { text: 'مفتاح الجروب' }), kI));
  box.appendChild(h('div', { class: 'note', text: 'اللي معاه المفتاح بس يقدر يدخل الجروب. بنخزن بصمة المفتاح (hash) مش المفتاح نفسه.' }));
  box.appendChild(err);
  box.appendChild(h('button', { class: 'btn wide', text: 'اعمل الجروب', onclick: async () => {
    const name = nI.value.trim(), key = kI.value.trim();
    if (name.length < 2) { err.textContent = 'اكتب اسم الجروب'; return; }
    if (key.replace(/[\s\-]/g, '').length < 6) { err.textContent = 'المفتاح 6 حروف أو أرقام على الأقل'; return; }
    err.textContent = 'بنجهّز…';
    try {
      const gid = await FB.createGroup(name, key, me);
      DB.ensureChat(gid, { isGroup: true, gid, name, members: [me.uid], names: { [me.uid]: me.name }, photos: { [me.uid]: me.photo || '' }, owner: me.uid });
      s.remove();
      openChat(gid);
      toast('الجروب جاهز — ابعت المفتاح لأصحابك');
    } catch (e) {
      err.textContent = (e && e.code === 'key-taken')
        ? 'المفتاح ده مستعمل، اختار مفتاح تاني'
        : 'مش قادر أعمل الجروب، جرّب تاني';
    }
  } }));
  app.appendChild(s);
  setTimeout(() => nI.focus(), 150);
}

function joinGroupSheet() {
  const s = sheet('انضم لجروب');
  const box = s.querySelector('.sheet');
  const kI = h('input', { type: 'text', placeholder: 'مفتاح الجروب', dir: 'ltr' });
  const err = h('div', { class: 'note', style: 'color:#ffb4bd' });
  box.appendChild(h('div', { class: 'field' }, h('label', { text: 'مفتاح الجروب' }), kI));
  box.appendChild(err);
  box.appendChild(h('button', { class: 'btn wide', text: 'ادخل', onclick: async () => {
    const key = kI.value.trim();
    if (key.replace(/[\s\-]/g, '').length < 6) { err.textContent = 'المفتاح 6 حروف أو أرقام على الأقل'; return; }
    err.textContent = 'بندوّر…';
    try {
      const r = await FB.joinGroup(key, me);
      if (!r || !r.gid) { err.textContent = 'مفيش جروب بالمفتاح ده'; return; }
      if (!DB.chatOf(r.gid)) DB.ensureChat(r.gid, { isGroup: true, gid: r.gid, name: 'جروب', myState: r.state });
      s.remove();
      if (r.state === 'approved') { openChat(r.gid); }
      else { toast('اتبعت طلب الانضمام — مستني موافقة صاحب الجروب'); renderShell(); }
    } catch (e) { err.textContent = 'مش قادر أدخل الجروب، جرّب تاني'; }
  } }));
  app.appendChild(s);
  setTimeout(() => kI.focus(), 150);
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

// فتح مسار الصوت في المتصفح (بيده يتقفل لو الصفحة اتحملت من غير دوس)
let audioCtx = null;
function unlockAudio() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch (e) {}
}

function callAudio(on) {
  try { if (window.AndroidCallAudio && window.AndroidCallAudio[on ? 'start' : 'stop']) window.AndroidCallAudio[on ? 'start' : 'stop'](); } catch (e) {}
}

// السبيكر: على الأندرويد بنكلّم الجسر الأصلي، وعلى المتصفح بنحاول setSinkId
function callSpeaker(on) {
  try { if (window.AndroidCallAudio && window.AndroidCallAudio.speaker) { window.AndroidCallAudio.speaker(!!on); return; } } catch (e) {}
  try {
    const id = on ? 'default' : 'communications';
    document.querySelectorAll('.callview audio, .callview video').forEach((el) => {
      if (el.setSinkId) { const p = el.setSinkId(id); if (p && p.catch) p.catch(() => {}); }
    });
  } catch (e) {}
}

function paintCall() {
  callAudio(!!(call && call.state !== 'ringing' && call.state !== 'ended'));
  if (callEl) { callEl.remove(); callEl = null; }
  if (callTick) { clearInterval(callTick); callTick = null; }
  if (!call) { renderShell(); return; }
  callEl = callView({
    pid: call.peer, name: nameOf(call.peer), video: call.video, state: call.state, me: { name: me.name },
    muted: call.muted, camOn: call.camOn, speaker: call.speaker, startedAt: call.startedAt
  }, {
    accept: acceptCall,
    decline: () => endCall('declined'),
    end: () => endCall('ended'),
    toggleMic: () => { call.muted = !call.muted; if (call.stream) call.stream.getAudioTracks().forEach((t) => { t.enabled = !call.muted; }); paintCall(); },
    toggleSpeaker: () => { call.speaker = !call.speaker; callSpeaker(call.speaker); paintCall(); },
    toggleCam: () => { call.camOn = !call.camOn; if (call.stream) call.stream.getVideoTracks().forEach((t) => { t.enabled = call.camOn; }); paintCall(); }
  });
  app.appendChild(callEl);
  if (call.stream) callEl._setLocal(call.stream);
  if (call.remote) callEl._setRemote(call.remote);
  callTick = setInterval(() => { if (callEl && callEl._tick) callEl._tick(); }, 1000);
}

async function startCall(peer, video) {
  if (call) { toast('فيه مكالمة شغالة'); return; }
  unlockAudio();
  if (DB.isBlocked(peer)) { toast('محظور'); return; }
  const r = rtcFor(peer);
  if (!r) { toast('افتح المحادثة الأول'); return; }
  const stream = await getMedia(video);
  if (!stream) return;
  call = { peer, video: !!(video && stream.getVideoTracks().length), dir: 'out', state: 'calling', muted: false, camOn: true, speaker: true, stream, startedAt: 0 };
  paintCall();
  try { await r.startCall(stream, video); } catch (e) { endCall('error'); return; }
  setTimeout(() => { if (call && call.state === 'calling') endCall('missed'); }, 45000);
}

async function acceptCall() {
  if (!call || !call.sdp) return;
  unlockAudio();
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
  callAudio(false);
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

async function makeRoom() {
  try {
    const code = await createRoom(me.uid, me.name, 'dominoes');
    openRoom(code);
  } catch (e) { toast('مش قادر أعمِل غرفة — جرّب تاني'); }
}

function joinSheet() {
  const s = sheet('انضم لغرفة دومينو');
  const inp = h('input', { type: 'text', placeholder: 'كود اللمّة', autocomplete: 'off', style: 'text-transform:uppercase' });
  const go = h('button', { class: 'btn wide', text: 'ادخل الغرفة' });
  go.onclick = async () => {
    const r = await joinRoom(inp.value, me.uid, me.name);
    if (!r.ok) { toast(r.err || 'مش قادر أدخل'); return; }
    s.remove();
    openRoom(r.code);
  };
  s.querySelector('.sheet').appendChild(h('div', { class: 'field' }, inp));
  s.querySelector('.sheet').appendChild(go);
  app.appendChild(s);
  setTimeout(() => inp.focus(), 120);
}

function openRoom(code) {
  closeRoom();
  roomEl = roomView({
    code, uid: me.uid, myName: () => me.name,
    onExit: () => { closeRoom(); renderShell(); },
    onVoice: (peer) => { if (!DB.chatOf(peer)) { toast('محتاج محادثة مع الطرف ده الأول'); return; } startCall(peer, false); }
  });
  app.appendChild(roomEl);
  renderShell();
}

function closeRoom() {
  if (!roomEl) return;
  // مفيش مكالمة تفضل شغالة بعد اللعبة
  if (call) endCall('ended');
  try { if (roomEl.__stop) roomEl.__stop(); } catch (e) {}
  roomEl.remove();
  roomEl = null;
}

function privateGameSheet(gameId) {
  const s = sheet(GAME_NAMES[gameId] || 'لعبة');
  const box = s.querySelector('.sheet');
  const input = h('input', { type:'text', autocapitalize:'characters', autocomplete:'off', maxlength:8, placeholder:'كود الغرفة' });
  const info = h('p', { class:'note' });
  let working = false;
  async function begin(create, length, extra) {
    if (working || !secureApi) return;
    working = true; info.textContent = '';
    try {
      const lobby = create ? await secureApi.create(gameId, me.name, length, extra) : await secureApi.join(input.value, me.name);
      s.remove(); closeRoom();
      roomEl = showPrivateLobby({ api:secureApi, lobby, onExit:()=>{closeRoom();renderShell();},
        audioEnabled:PRIVATE_ROOM_VOICE, onError:(e)=>toast(roomErrorText(e)) });
      app.appendChild(roomEl); renderShell();
    } catch { info.textContent = 'مش قادر أفتح الغرفة. اتأكد من الكود أو جرّب تاني.'; }
    finally { working = false; }
  }
  // الجاسوس أول لعبة فيها «العب لوحدك»: البوتات تكمّل الكراسي وتلعب معاك
  const solo = SOLO_BOTS[gameId] || 0;
  if (gameId === 'categories') {
    box.append(h('div', {class:'note',text:'عدد الأسئلة'}));
    for (const n of [10, 15, 20]) box.appendChild(h('button', {class:'btn line wide', text:n + ' أسئلة', onclick:()=>begin(true, n)}));
    box.append(h('div', {class:'field'},input),h('button',{class:'btn line wide',text:'انضم بكود',onclick:()=>begin(false)}),info);
  } else {
    box.append(h('button', {class:'btn wide',text:'اعمل غرفة',onclick:()=>begin(true)}),
      h('div', {class:'field'},input),h('button',{class:'btn line wide',text:'انضم بكود',onclick:()=>begin(false)}),info);
  }
  app.appendChild(s);
}

// كل لعبة بتفتح غرفة بكود: اعمل غرفة أو انضم بكود
function gameRoomSheet(gameId) {
  if (privateGames.some(g=>g.id===gameId)) { privateGameSheet(gameId); return; }
  const nm = GAME_NAMES[gameId] || 'لعبة';
  const s = sheet(nm + ' أونلاين');
  const box = s.querySelector('.sheet');
  box.appendChild(h('div', { class: 'note', text: 'غرفة بكود، الحركة بتوصل فورًا، ودردشة وصوت جانب اللعبة.' }));
  const mk = (seats, mode = 'solo') => async () => {
    s.remove();
    try { openRoom(await createRoom(me.uid, me.name, gameId, seats ? { seats, mode } : null)); }
    catch (e) { toast('مش قادر أعمِل غرفة — جرّب تاني'); }
  };
  // إكس أو: مدخل إضافي للعب مع بوت، من غير ما نلمس غرفة الأصحاب
  if ((gameId === 'xo' || gameId === 'snakes' || gameId === 'dominoes' || gameId === 'ludo') && secureApi) {
    let botBusy = false;
    // الدومينو ليها وضعين، فبنخلي اللي بيعمل الغرفة يختار زي غرف الأصحاب
    const botModes = gameId === 'dominoes'
      ? [{ seats: 2, label: 'العب مع بوت' }, { seats: 4, label: 'العب مع بوت · ٤ لاعبين' }]
      : gameId === 'ludo'
        ? [{ seats: 2, label: 'العب مع بوت' },
           { seats: 4, mode: 'solo', label: 'العب مع بوت · ٤ لاعبين' },
           { seats: 4, mode: 'teams', label: 'العب مع بوت · ٢ ضد ٢' }]
        : [{ seats: null, label: 'العب مع بوت' }];
    for (const mode of botModes) box.appendChild(h('button', { class: 'btn wide', text: mode.label, onclick: async () => {
      if (botBusy) return;
      botBusy = true;
      try {
        const extra = {}; if (mode.seats) extra.seats = mode.seats; if (mode.mode) extra.mode = mode.mode;
        const lobby = await secureApi.create(gameId, me.name, undefined, Object.keys(extra).length ? extra : undefined);
        const filled = await secureApi.fill(lobby.code, mode.seats ? mode.seats - 1 : 1);
        s.remove(); closeRoom();
        roomEl = showPrivateLobby({ api: secureApi, lobby: filled, onExit: () => { closeRoom(); renderShell(); },
          audioEnabled: PRIVATE_ROOM_VOICE, onError: (e) => toast(roomErrorText(e)) });
        app.appendChild(roomEl); renderShell();
      } catch (e) { console.error('bot room failed', e); toast('مش قادر أبدأ لعبة البوت'); }
      finally { botBusy = false; }
    } }));
  }
  const gObj = GAMES.find((g) => g.id === gameId) || {};
  const maxP = gObj.maxPlayers || 2;
  if (gObj.fixedPlayers) {
    box.appendChild(h('button', { class: 'btn wide', text: 'اعمل غرفة (' + gObj.fixedPlayers + ' لاعبين)', onclick: mk(gObj.fixedPlayers) }));
  } else if (gameId === 'ludo') {
    box.appendChild(h('button', { class: 'btn wide', text: 'اعمل غرفة ١ ضد ١', onclick: mk(2) }));
    box.appendChild(h('button', { class: 'btn line wide', text: 'اعمل غرفة ٤ لاعبين · فردي', onclick: mk(4) }));
    box.appendChild(h('button', { class: 'btn line wide', text: 'اعمل غرفة ٢ ضد ٢ · فريقين', onclick: mk(4, 'teams') }));
  } else if (gameId === 'jasees') {
    box.appendChild(h('button', { class: 'btn wide', text: 'اعمل غرفة ٣ لاعبين', onclick: mk(3) }));
    box.appendChild(h('button', { class: 'btn line wide', text: 'اعمل غرفة ٤ لاعبين', onclick: mk(4) }));
    box.appendChild(h('button', { class: 'btn line wide', text: 'اعمل غرفة ٦ لاعبين', onclick: mk(6) }));
  } else if (maxP > 2) {
    box.appendChild(h('button', { class: 'btn wide', text: 'اعمل غرفة ١ ضد ١', onclick: mk(2) }));
    box.appendChild(h('button', { class: 'btn line wide', text: (gameId === 'dominoes' || gameId === 'ludo') ? 'اعمل غرفة ٢ ضد ٢ (٤ لاعبين)' : 'اعمل غرفة ٤ لاعبين', onclick: mk(4) }));
    if (maxP >= 6) box.appendChild(h('button', { class: 'btn line wide', text: 'اعمل غرفة ٦ لاعبين', onclick: mk(6) }));
  } else {
    box.appendChild(h('button', { class: 'btn wide', text: 'اعمل غرفة', onclick: mk(2) }));
  }
  const inp = h('input', { type: 'text', placeholder: 'كود الغرفة', autocomplete: 'off', style: 'text-transform:uppercase' });
  box.appendChild(h('div', { class: 'field' }, inp));
  box.appendChild(h('button', { class: 'btn line wide', text: 'انضم بكود', onclick: async () => {
    const r = await joinRoom(inp.value, me.uid, me.name);
    if (!r.ok) { toast(r.err || 'مش قادر أدخل'); return; }
    s.remove();
    openRoom(r.code);
  } }));
  app.appendChild(s);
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
      h('span', { class: 'em', html: GAME_ICON[g.id] || '' }), h('span', { text: g.title })));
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
  const big = h('div', { class: 'photo-big' });
  if (me.photo) big.style.backgroundImage = "url('" + me.photo + "')";
  else big.textContent = (me.name || '?').slice(0, 1);
  box.appendChild(big);
  box.appendChild(h('button', { class: 'btn line wide', text: me.photo ? 'غيّر الصورة' : 'حط صورة', onclick: () => {
    pickPhoto(async (data) => { await savePhoto(data); s.remove(); cardSheet(); toast('اتحفظت صورتك'); });
  } }));
  if (me.photo) box.appendChild(h('button', { class: 'btn line sm', text: 'شيل الصورة', onclick: async () => { await savePhoto(''); s.remove(); cardSheet(); } }));
  box.appendChild(h('div', { class: 'kv' }, h('span', { class: 'k', text: 'الاسم' }), h('span', { class: 'v', text: me.name })));
  box.appendChild(h('div', { class: 'code-box', text: me.code || '—' }));
  box.appendChild(h('div', { class: 'note', text: 'ابعت الكود ده للي عايز يكلمك. من غيره محدش يقدر يفتح محادثة معاك.' }));
  box.appendChild(h('button', { class: 'btn wide', text: 'انسخ الكود', onclick: () => copyText(me.code || '') }));
  box.appendChild(h('div', { class: 'verline', text: t('ver')(VERSION, BUILD) }));
  box.appendChild(h('button', { class: 'btn line wide', text: 'تسجيل خروج', onclick: async () => { s.remove(); await FB.signOut(FB.auth); } }));
  app.appendChild(s);
}

function newChatSheet() {
  const s = sheet(t('newchat.title'));
  const box = s.querySelector('.sheet');
  box.appendChild(h('button', { class: 'btn sm wide', text: t('newchat.group'), onclick: () => { s.remove(); groupNewSheet(); } }));
  const cI = h('input', { type: 'text', placeholder: 'الكود اللي أخده من صاحبك', dir: 'ltr' });
  const err = h('div', { class: 'note', style: 'color:#ffb4bd' });
  box.appendChild(h('div', { class: 'field' }, h('label', { text: t('newchat.code') }), cI));
  box.appendChild(err);
  box.appendChild(h('button', { class: 'btn wide', text: t('newchat.connect'), onclick: async () => {
    const code = cI.value.trim();
    if (code.replace(/[\s\-]/g, '').length < 6) { err.textContent = 'الكود 6 حروف أو أرقام على الأقل'; return; }
    err.textContent = 'بندوّر…';
    try {
      const hit = await FB.uidFromCode(code);
      if (!hit || !hit.uid) { err.textContent = 'الكود مش موجود'; return; }
      if (hit.uid === me.uid) { err.textContent = 'ده كودك انت'; return; }
      const r = await FB.ensureChat(me.uid, hit.uid, me.name, hit.name || 'طرف');
      DB.ensureChat(hit.uid, { chatId: r.id, name: hit.name || 'طرف', state: r.state, createdBy: me.uid, waiting: r.state === 'pending' });
      s.remove();
      if (r.state === 'approved') { openChat(hit.uid); }
      else if (r.state === 'pending') { toast('اتبعت الطلب — مستني موافقته'); renderShell(); }
      else { toast('الطلب مرفوض'); renderShell(); }
    } catch (e) { err.textContent = 'مش قادر أفتح المحادثة، جرّب تاني'; }
  } }));
  app.appendChild(s);
  setTimeout(() => cI.focus(), 150);
}

function settingsSheet() {
  const s = sheet(t('set.title'));
  const box = s.querySelector('.sheet');
  // اللغة
  const arB = h('button', { class: 'segbtn' + (getLang() === 'ar' ? ' on' : ''), text: 'عربي' });
  const enB = h('button', { class: 'segbtn' + (getLang() === 'en' ? ' on' : ''), text: 'English' });
  const pick = (v) => { setLang(v); s.remove(); renderShell(); if (chat && chat.alive()) chat.sync(); settingsSheet(); };
  arB.onclick = () => pick('ar');
  enB.onclick = () => pick('en');
  box.appendChild(h('div', { class: 'setrow' },
    h('div', { class: 'lb' }, t('set.lang'), h('small', { text: t('set.lang.hint') })),
    h('div', { class: 'seg' }, arB, enB)));
  // خلفية الشات
  const sw = h('div', { class: 'swatches' });
  const paintSw = () => {
    sw.replaceChildren();
    for (const t of THEMES) {
      const b = h('button', { class: 'swatch sw-' + t.id + (getTheme() === t.id ? ' on' : ''), title: t.name },
        h('span', { class: 'sw-dot' }), h('span', { class: 'sw-nm', text: t.name }));
      b.onclick = () => { setTheme(t.id); paintSw(); };
      sw.appendChild(b);
    }
  };
  paintSw();
  box.appendChild(h('div', { class: 'setrow' },
    h('div', { class: 'lb' }, 'خلفية الشات', h('small', { text: 'بتتغير فورًا، والاختيار محفوظ على جهازك.' })),
    sw));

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
  box.appendChild(h('div', { class: 'verline', text: t('ver')(VERSION, BUILD) }));
  box.appendChild(h('button', { class: 'btn line wide', text: t('set.card'), onclick: () => { s.remove(); cardSheet(); } }));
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
