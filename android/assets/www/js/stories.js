// ستوري: صور بتختفي بعد 24 ساعة، للصحاب اللي بينهم محادثة معتمدة بس
import { h, ICON, avatar, toast } from './ui.js';
import * as FB from './fb.js';
import { compressImage, MAX_B64 } from './media.js';

export const STORY_TTL = 24 * 3600 * 1000;
const SEEN_KEY = 'nagaty.seen.stories';
const SHOW_MS = 5000;

let me = { uid: '', name: '', photo: '' };
let items = [];
let onChange = () => {};
let unsub = null;
let tick = null;
let viewerEl = null;

/* ---------- Seen محلي ---------- */
function seenMap() {
  try { return JSON.parse(localStorage.getItem(SEEN_KEY) || '{}') || {}; } catch (e) { return {}; }
}
function markSeen(id) {
  try {
    const m = seenMap();
    m[id] = Date.now();
    const keys = Object.keys(m);
    if (keys.length > 400) keys.slice(0, keys.length - 400).forEach((k) => delete m[k]);
    localStorage.setItem(SEEN_KEY, JSON.stringify(m));
  } catch (e) {}
}
const isSeen = (id) => !!seenMap()[id];

/* ---------- بيانات ---------- */
export function init(opts) {
  me = opts.me || me;
  onChange = opts.onChange || (() => {});
}

export function active() {
  const now = Date.now();
  return items.filter((s) => (s.expiresAt || 0) > now);
}

export function byOwner() {
  const list = active();
  const map = {};
  for (const s of list) {
    (map[s.uid] = map[s.uid] || []).push(s);
  }
  for (const k of Object.keys(map)) map[k].sort((a, b) => a.createdAt - b.createdAt);
  return map;
}

let tries = 0;

function openListener(uid) {
  // بنسأل عن اللي لسه فاضل له دقيقتين على الأقل، عشان مفيش مستند منتهي يرجع ويكسر الاستعلام
  const now = Date.now() + 120000;
  // بنجيب ستوريات الناس اللي بينا وبينهم محادثة معتمدة دلوقتي (القواعد بتتأكد من ده عند كل قراءة)
  const owners = ownersToWatch();
  if (!owners.length) { items = []; onChange(); return; }
  // بنسأل بالجمهور (audience) عشان القواعد تقدر تتحقق من الاستعلام نفسه،
  // والقواعد لسه بتتأكد من المحادثة المعتمدة عند كل قراءة.
  const q = FB.query(
    FB.collection(FB.db, 'stories'),
    FB.where('audience', 'array-contains', me.uid),
    FB.where('expiresAt', '>', now)
  );
  unsub = FB.onSnapshot(q, (snap) => {
    tries = 0;
    items = snap.docs.map((d) => Object.assign({ id: d.id }, d.data()));
    onChange();
  }, (e) => {
    console.error('stories', e && e.code);
    if (unsub) { try { unsub(); } catch (x) {} unsub = null; }
    tries++;
    if (tries <= 6) setTimeout(() => { if (!unsub && me.uid === uid) openListener(uid); }, 4000);
  });
}

// قراءة طازة عند الطلب (الضغط على الحلقة أو بعد النشر) — مش بنستنى اللسنر
export async function refresh() {
  const owners = ownersToWatch();
  const now = Date.now() + 120000;
  if (!owners.length) { items = []; onChange(); return items; }
  const q = FB.query(
    FB.collection(FB.db, 'stories'),
    FB.where('audience', 'array-contains', me.uid),
    FB.where('expiresAt', '>', now)
  );
  const snap = await FB.getDocs(q);
  items = snap.docs.map((d) => Object.assign({ id: d.id }, d.data()));
  onChange();
  return items;
}

export function start(uid) {
  stop();
  me.uid = uid;
  tries = 0;
  openListener(uid);
  cleanupMine(uid);
  tick = setInterval(() => onChange(), 60000);
}

let contacts = [];

export function setContacts(list) {
  const next = (list || []).filter(Boolean).slice(0, 29);
  if (next.join(',') === contacts.join(',')) return;
  contacts = next;
  if (me.uid) { tries = 0; openListener(me.uid); }
}

function ownersToWatch() {
  const out = [me.uid];
  for (const u of contacts) if (u && out.indexOf(u) < 0) out.push(u);
  return out.slice(0, 30);
}

export function stop() {
  if (unsub) { try { unsub(); } catch (e) {} unsub = null; }
  if (tick) { clearInterval(tick); tick = null; }
  items = [];
}

// حذف ستورياتي المنتهية (مفيش Functions على Spark، فالتنظيف بيحصل من جهاز صاحبها)
export async function cleanupMine(uid) {
  try {
    const q = FB.query(FB.collection(FB.db, 'stories'), FB.where('uid', '==', uid));
    const snap = await FB.getDocs(q);
    for (const d of snap.docs) {
      const v = d.data() || {};
      if ((v.expiresAt || 0) <= Date.now()) {
        try { await FB.deleteDoc(d.ref); } catch (e) {}
      }
    }
  } catch (e) {}
}

async function loadMedia(id) {
  const d = await FB.getDoc(FB.doc(FB.db, 'stories', id, 'media', 'main'));
  if (!d.exists || !d.exists()) throw new Error('gone');
  const v = d.data() || {};
  if (!v.b64) throw new Error('gone');
  return v;
}

/* ---------- النشر ---------- */
export async function postFromFile(file, contacts) {
  const im = await compressImage(file);
  if (!im || !im.b64) throw new Error('image');
  if (im.b64.length > MAX_B64) throw new Error('too-big');
  const aud = (contacts || []).filter((u) => u && u !== me.uid);
  if (!aud.length) throw new Error('no-audience');
  const audience = aud.concat([me.uid]);
  const now = Date.now();
  // المستند الأساسي بيانات بس (عشان استعلام الشريط يبقى مسموح بالقواعد)،
  // والصورة في مستند فرعي قواعد قراءته بتتأكد من المحادثة المعتمدة في كل مرة.
  const ref = await FB.addDoc(FB.collection(FB.db, 'stories'), {
    uid: me.uid,
    name: me.name || '',
    photo: me.photo || '',
    w: im.w || 0,
    h: im.h || 0,
    createdAt: now,
    expiresAt: now + STORY_TTL,
    viewers: {},
    audience
  });
  await FB.setDoc(FB.doc(FB.db, 'stories', ref.id, 'media', 'main'), {
    b64: im.b64,
    mime: 'image/jpeg'
  });
}

async function markViewed(id) {
  markSeen(id);
  try {
    await FB.updateDoc(FB.doc(FB.db, 'stories', id), { ['viewers.' + me.uid]: Date.now() });
  } catch (e) {}
}

/* ---------- الشريط ---------- */
export function storiesBar(opts) {
  const map = byOwner();
  const others = Object.keys(map).filter((u) => u !== me.uid);
  others.sort((a, b) => {
    const la = map[a][map[a].length - 1].createdAt;
    const lb = map[b][map[b].length - 1].createdAt;
    return lb - la;
  });
  const mine = map[me.uid] || [];
  const mineNew = mine.some((s) => !isSeen(s.id));

  const bar = h('div', { class: 'stories' });

  const plus = h('span', { class: 'st-plus', text: '+', title: 'ستوري جديد' });
  plus.addEventListener('click', (e) => { e.stopPropagation(); pickAndPost(opts); });
  const myTile = h('div', {
    class: 'st-tile', onclick: async () => {
      // بنقرا الطازة وقت الضغط: لو فيه حالة لسه ماوصلتش، الضغطة متضيعش
      let now = mine;
      try { await refresh(); now = byOwner()[me.uid] || []; } catch (e) { now = mine; }
      if (now.length) openViewer(byOwner(), me.uid, 0, true);
      else pickAndPost(opts);
    }
  },
    h('div', { class: 'st-ring' + (mine.length ? (mineNew ? ' new' : ' seen') : ' bare') },
      avatar(me.name, '', me.photo),
      plus),
    h('div', { class: 'st-nm', text: 'حالتك' }));

  bar.appendChild(myTile);

  for (const u of others) {
    const list = map[u];
    const anyNew = list.some((s) => !isSeen(s.id));
    const last = list[list.length - 1];
    bar.appendChild(h('div', {
      class: 'st-tile', onclick: () => openViewer(map, u, 0, false)
    },
      h('div', { class: 'st-ring' + (anyNew ? ' new' : ' seen') }, avatar(last.name || '؟', '', last.photo)),
      h('div', { class: 'st-nm', text: last.name || 'صاحب' })));
  }
  return bar;
}

function pickAndPost(opts) {
  if (!(opts && opts.contacts && opts.contacts.length)) {
    toast('محتاج محادثة معتمدة الأول عشان تنشر ستوري');
    return;
  }
  const f = h('input', { type: 'file', accept: 'image/*', style: 'display:none' });
  document.body.appendChild(f);
  f.onchange = async () => {
    const file = f.files && f.files[0];
    f.remove();
    if (!file) return;
    toast('بننشر الستوري…');
    try {
      await postFromFile(file, opts.contacts);
      toast('الستوري اتنشر — هيتشاف 24 ساعة');
      try { await refresh(); } catch (e) { onChange(); }
      setTimeout(onChange, 500);
    } catch (e) {
      const m = e && e.message;
      toast(m === 'no-audience' ? 'مفيش حد معتمد تشوف ستوريك' : m === 'too-big' ? 'الصورة كبيرة جدًا' : 'مش قادر أنشر الستوري');
    }
  };
  f.click();
}

/* ---------- العرض ---------- */
export function openViewer(map, uid, startIdx, isMine) {
  closeViewer();
  const list = (map[uid] || []).slice();
  if (!list.length) return;
  let idx = Math.max(0, Math.min(startIdx || 0, list.length - 1));
  let timer = null;
  let startedAt = 0;

  const segs = h('div', { class: 'segs' });
  const head = h('div', { class: 'head' });
  const imgWrap = h('div', { class: 'img' });
  const counter = h('div', { class: 'st-count' });
  const closeBtn = h('button', { class: 'st-close', html: ICON.x, onclick: () => closeViewer() });
  const left = h('div', { class: 'tap left' });
  const right = h('div', { class: 'tap right' });
  left.onclick = () => go(-1);
  right.onclick = () => go(1);

  viewerEl = h('div', { class: 'stview' },
    h('div', { class: 'bars' }, segs),
    head,
    h('div', { class: 'body' }, imgWrap, left, right),
    counter,
    closeBtn);
  document.body.appendChild(viewerEl);

  function renderSegs() {
    segs.replaceChildren();
    for (let i = 0; i < list.length; i++) {
      segs.appendChild(h('div', { class: 'seg' }, h('i', { style: i < idx ? 'width:100%' : 'width:0' })));
    }
  }

  function show() {
    const s = list[idx];
    renderSegs();
    const viewers = Object.keys(s.viewers || {}).length;
    const kids = [
      avatar(s.name || '؟', '', s.photo),
      h('div', { class: 'who' },
        h('div', { class: 'nm', text: s.name || 'صاحب' }),
        h('div', { class: 'tm', text: ago(s.createdAt) }))
    ];
    if (isMine) kids.push(h('div', { class: 'vw', text: '👁 ' + viewers }));
    head.replaceChildren.apply(head, kids);
    counter.textContent = (idx + 1) + ' / ' + list.length;
    imgWrap.replaceChildren(h('div', { class: 'st-load', text: '…' }));
    loadMedia(s.id).then((m) => {
      if (!viewerEl || list[idx] !== s) return;
      const src = String(m.b64).startsWith('data:') ? m.b64 : 'data:' + (m.mime || 'image/jpeg') + ';base64,' + m.b64;
      imgWrap.replaceChildren(h('img', { src, alt: '' }));
    }).catch(() => {
      if (!viewerEl || list[idx] !== s) return;
      imgWrap.replaceChildren(h('div', { class: 'st-load', text: 'مش متاح' }));
    });
    if (!isMine) markViewed(s.id);
    startProgress();
    if (isMine) onChange();
  }

  function startProgress() {
    clearInterval(timer);
    startedAt = Date.now();
    const seg = segs.children[idx];
    const fill = seg && seg.firstChild;
    timer = setInterval(() => {
      const p = Math.min(1, (Date.now() - startedAt) / SHOW_MS);
      if (fill) fill.style.width = (p * 100) + '%';
      if (p >= 1) { clearInterval(timer); go(1); }
    }, 50);
  }

  function go(dir) {
    clearInterval(timer);
    const next = idx + dir;
    if (next < 0) { idx = 0; show(); return; }
    if (next >= list.length) { closeViewer(); return; }
    idx = next;
    show();
  }

  show();
}

export function closeViewer() {
  if (viewerEl) { viewerEl.remove(); viewerEl = null; }
}

function ago(ts) {
  const d = Math.max(0, Date.now() - (ts || 0));
  const m = Math.floor(d / 60000);
  if (m < 1) return 'دلوقتي';
  if (m < 60) return 'من ' + m + ' دقيقة';
  const hh = Math.floor(m / 60);
  return 'من ' + hh + ' ساعة';
}
