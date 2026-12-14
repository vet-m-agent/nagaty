// غرفة دومينو أونلاين: الغرفة على Firestore، الحركة بتوصل للطرف التاني فورًا،
// وفيها شات جانب اللعبة وزرار صوت اختياري. البنية عامة تقدر تشيل ألعاب تانية.
import { db, doc, collection, getDoc, getDocs, setDoc, updateDoc, onSnapshot, query, orderBy, limit, runTransaction, serverTimestamp } from './fb.js';
import { h, ICON, toast, fmtTime } from './ui.js';
import dominoes from './games/dominoes.js';

const ROOM = (code) => doc(db, 'rooms', code);

// Firestore مش بيقبل مصفوفة جوه مصفوفة، وإيد اللاعبين [[..],[..]] —
// فبنخزّنها ككائن {0:..,1:..} وبترجع مصفوفة عند القراءة.
const pack = (s) => Object.assign({}, s, { hands: { 0: (s.hands && s.hands[0]) || [], 1: (s.hands && s.hands[1]) || [] } });
const unpack = (s) => Object.assign({}, s, { hands: [(s.hands && s.hands[0]) || [], (s.hands && s.hands[1]) || []] });
const CHAT = (code) => collection(db, 'rooms', code, 'chat');

export function newCode() {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 5; i++) s += a[Math.floor(Math.random() * a.length)];
  return s;
}

export async function createRoom(uid, name) {
  for (let i = 0; i < 5; i++) {
    const code = newCode();
    const ref = ROOM(code);
    const cur = await getDoc(ref);
    if (cur.exists()) continue;
    await setDoc(ref, {
      gameId: 'dominoes', code, seats: [uid], names: { [uid]: name || 'لاعب' },
      state: null, version: 0, createdAt: Date.now(), updatedAt: Date.now(),
      seen: { [uid]: Date.now() }, host: uid
    });
    return code;
  }
  throw new Error('code');
}

export async function joinRoom(code, uid, name) {
  const c = String(code || '').trim().toUpperCase();
  if (!c) return { err: 'اكتب كود اللمّة' };
  const ref = ROOM(c);
  const cur = await getDoc(ref);
  if (!cur.exists()) return { err: 'مفيش غرفة بالكود ده' };
  const d = cur.data();
  const seats = d.seats || [];
  if (seats.indexOf(uid) >= 0) return { ok: true, code: c };
  if (seats.length >= 2) return { err: 'الغرفة مليانة بلاعبين' };
  await updateDoc(ref, { seats: seats.concat([uid]), ['names.' + uid]: name || 'لاعب', ['seen.' + uid]: Date.now(), updatedAt: Date.now() });
  return { ok: true, code: c };
}

export function watchRoom(code, cb) {
  return onSnapshot(ROOM(code), (d) => { cb(d.exists() ? Object.assign({ id: d.id }, d.data()) : null); }, () => {});
}

// المضيف بيوزّع أول ما يبقى فيه لاعبين
async function dealIfReady(code, uid) {
  await runTransaction(db, async (tx) => {
    const ref = ROOM(code);
    const d = await tx.get(ref);
    if (!d.exists()) return;
    const v = d.data();
    if ((v.seats || []).length < 2 || v.state) return;
    if (v.seats[0] !== uid) return;
    const st = dominoes.init();
    tx.update(ref, { state: pack(st), version: (v.version || 0) + 1, updatedAt: Date.now() });
  });
}

export async function act(code, uid, action) {
  try {
    await runTransaction(db, async (tx) => {
      const ref = ROOM(code);
      const d = await tx.get(ref);
      if (!d.exists()) throw new Error('الغرفة مش موجودة');
      const v = d.data();
      const seats = v.seats || [];
      const seat = seats.indexOf(uid);
      if (seat < 0) throw new Error('انت مش في الغرفة');
      if (!v.state) throw new Error('اللعبة لسه مجهزة');
      const res = dominoes.apply(unpack(v.state), action, seat);
      if (res.error) throw new Error(res.error);
      tx.update(ref, { state: pack(res.state), version: (v.version || 0) + 1, updatedAt: Date.now(), last: { uid, ts: Date.now() } });
    });
    return { ok: true };
  } catch (e) {
    return { err: String(e && (e.message || e)) };
  }
}

export async function sendChat(code, uid, name, text) {
  const t = String(text || '').trim();
  if (!t) return;
  await setDoc(doc(CHAT(code)), { uid, name: name || '', text: t.slice(0, 300), ts: Date.now() });
}

export function watchChat(code, cb) {
  const q = query(CHAT(code), orderBy('ts', 'asc'), limit(40));
  return onSnapshot(q, (snap) => { cb(snap.docs.map((x) => x.data())); }, () => {});
}

export function heartbeat(code, uid) {
  try { updateDoc(ROOM(code), { ['seen.' + uid]: Date.now() }).catch(() => {}); } catch (e) {}
}

/* ---------- رسم الحجر ---------- */
const POS = {
  0: [], 1: [[2, 2]], 2: [[1, 1], [3, 3]], 3: [[1, 1], [2, 2], [3, 3]],
  4: [[1, 1], [1, 3], [3, 1], [3, 3]], 5: [[1, 1], [1, 3], [2, 2], [3, 1], [3, 3]],
  6: [[1, 1], [1, 3], [2, 1], [2, 3], [3, 1], [3, 3]]
};
function halfEl(n) {
  const g = h('div', { class: 'dh' });
  for (const [r, c] of (POS[n] || [])) {
    g.appendChild(h('i', { class: 'dp', style: 'grid-area:' + r + '/' + c }));
  }
  return g;
}
function tileEl(t, cls) {
  return h('div', { class: 'dm-t ' + (cls || '') }, halfEl(t.a), h('span', { class: 'ddiv' }), halfEl(t.b));
}

/* ---------- شاشة الغرفة ---------- */
export function roomView(deps) {
  const { code, uid } = deps;
  const root = h('div', { class: 'roomview' });
  let room = null, chat = [], sub = null, chatSub = null, hb = null, lastVersion = -1, curOpp = null;

  const hdrName = h('div', { class: 'n', text: 'دومينو' });
  const hdrSub = h('div', { class: 's', text: 'بنتوصل…' });
  const dot = h('span', { class: 'dot' });
  const voiceBtn = h('button', { class: 'iconbtn', html: ICON.phone, title: 'كول صوتي', onclick: () => { if (curOpp) deps.onVoice(curOpp); } });
  const chatBtn = h('button', { class: 'iconbtn', html: ICON.chats, title: 'الشات', onclick: () => toggleChat() });

  root.appendChild(h('div', { class: 'hdr' },
    h('button', { class: 'iconbtn', html: ICON.back, onclick: () => deps.onExit() }),
    h('div', { class: 'who' }, hdrName, hdrSub),
    voiceBtn, chatBtn));

  const turnBar = h('div', { class: 'turnbar' });
  const board = h('div', { class: 'rboard' });
  const oppInfo = h('div', { class: 'ropp' });
  const hand = h('div', { class: 'rhand' });
  const acts = h('div', { class: 'ract' });
  const chatBox = h('div', { class: 'rchat' });
  const chatList = h('div', { class: 'rchat-list' });
  const chatInp = h('input', { type: 'text', placeholder: 'اكتب في الشات', autocomplete: 'off' });
  const chatSend = h('button', { class: 'send', html: ICON.send, onclick: () => sendMsg() });
  chatInp.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendMsg(); });
  chatBox.appendChild(h('div', { class: 'rchat-ttl', text: 'شات اللمّة' }));
  chatBox.appendChild(chatList);
  chatBox.appendChild(h('div', { class: 'rchat-inp' }, chatInp, chatSend));

  root.appendChild(turnBar);
  root.appendChild(board);
  root.appendChild(oppInfo);
  root.appendChild(hand);
  root.appendChild(acts);
  root.appendChild(chatBox);

  function toggleChat() {
    chatBox.classList.toggle('hidden');
    if (!chatBox.classList.contains('hidden')) paintChat();
  }
  async function sendMsg() {
    const t = (chatInp.value || '').trim();
    if (!t) return;
    chatInp.value = '';
    try { await sendChat(code, uid, deps.myName(), t); } catch (e) { toast('الشات مش راح'); }
  }
  function paintChat() {
    chatList.replaceChildren();
    for (const m of chat.slice(-20)) {
      chatList.appendChild(h('div', { class: 'rcm' + (m.uid === uid ? ' me' : '') },
        h('b', { text: (m.name || 'لاعب') + ':' }), h('span', { text: ' ' + m.text }),
        h('em', { text: fmtTime(m.ts) })));
    }
    chatList.scrollTop = chatList.scrollHeight;
  }

  function mySeat() { return room ? (room.seats || []).indexOf(uid) : -1; }

  function paint() {
    if (!room) return;
    const seat = mySeat();
    const seats = room.seats || [];
    const oppUid = seats[1 - seat] || null;
    curOpp = oppUid;
    const oppName = oppUid ? ((room.names || {})[oppUid] || 'الخصم') : null;
    hdrSub.textContent = oppName ? ('مع ' + oppName + ' · كود ' + room.code) : ('كود اللمّة ' + room.code + ' — مستني لاعب تاني');
    dot.className = 'dot' + (oppUid && (Date.now() - ((room.seen || {})[oppUid] || 0) < 60000) ? ' on' : '');
    voiceBtn.classList.toggle('hidden', !oppUid);

    if (!room.state) {
      turnBar.textContent = oppUid ? 'بنجهّز اللعبة…' : 'ابعت الكود ' + room.code + ' لصاحبك';
      board.replaceChildren();
      hand.replaceChildren();
      acts.replaceChildren();
      oppInfo.textContent = '';
      return;
    }

    const st = room.state;
    const myTurn = !st.result && st.turn === seat;
    const nm = (i) => ((room.names || {})[seats[i]] || (i === 0 ? 'الأول' : 'التاني'));
    turnBar.replaceChildren();
    turnBar.appendChild(h('span', { text: st.result ? (st.result.draw ? 'تعادل' : nm(st.result.winner) + ' كسب الجولة') : (myTurn ? 'دورك' : 'دور ' + nm(st.turn)) }));
    turnBar.appendChild(h('span', { class: 'role', text: 'نتيجة ' + st.score[0] + ' : ' + st.score[1] + ' · جولة ' + st.round }));

    // الطاولة
    board.replaceChildren();
    for (const t of st.board) board.appendChild(tileEl(t, 'hz'));
    requestAnimationFrame(() => { board.scrollLeft = board.scrollWidth; });

    const oppHand = st.hands[1 - seat] || [];
    oppInfo.textContent = 'إيد ' + (oppName || 'الخصم') + ': ' + oppHand.length + ' حجر · المخزن: ' + st.stock.length;

    // إيدي
    hand.replaceChildren();
    const L = st.board[0].a, R = st.board[st.board.length - 1].b;
    const mine = st.hands[seat] || [];
    for (const t of mine) {
      const playL = t.a === L || t.b === L;
      const playR = t.a === R || t.b === R;
      const can = myTurn && (playL || playR);
      const el = tileEl(t, can ? 'playable' : '');
      if (can) {
        el.addEventListener('click', () => {
          if (playL && playR && L !== R) {
            acts.replaceChildren(
              h('button', { class: 'btn sm', text: 'على الشمال (' + L + ')', onclick: () => play(t, 'left') }),
              h('button', { class: 'btn sm', text: 'على اليمين (' + R + ')', onclick: () => play(t, 'right') }),
              h('button', { class: 'btn sm line', text: 'إلغاء', onclick: () => paint() }));
          } else {
            play(t, playL ? 'left' : 'right');
          }
        });
      }
      hand.appendChild(el);
    }

    // الأزرار
    acts.replaceChildren();
    if (st.result) {
      acts.appendChild(h('button', { class: 'btn wide', text: 'جولة جديدة', onclick: () => doAct({ t: 'rematch' }) }));
      acts.appendChild(h('button', { class: 'btn line wide', text: 'اخرج', onclick: () => deps.onExit() }));
    } else if (myTurn) {
      const any = mine.some((t) => t.a === L || t.b === L || t.a === R || t.b === R);
      if (!any) {
        if (st.stock.length) acts.appendChild(h('button', { class: 'btn wide', text: 'اسحب حجر (' + st.stock.length + ')', onclick: () => doAct({ t: 'draw' }) }));
        else acts.appendChild(h('button', { class: 'btn wide', text: 'باص (مفيش حجر ينفع)', onclick: () => doAct({ t: 'pass' }) }));
      } else {
        acts.appendChild(h('div', { class: 'hint', text: 'اختار حجر من إيدك' }));
      }
    }
  }

  async function play(t, end) {
    const r = await doAct({ t: 'play', tile: { a: t.a, b: t.b }, end });
    if (!r.ok) toast(r.err || 'مش عارف ألعب الحجر ده');
  }
  async function doAct(action) {
    const r = await act(code, uid, action);
    if (!r.ok && r.err) toast(r.err);
    return r;
  }

  function start() {
    sub = watchRoom(code, async (r) => {
      if (!r) { toast('الغرفة اتقفلت'); deps.onExit(); return; }
      room = r;
      if ((r.seats || []).length >= 2 && !r.state) dealIfReady(code, uid).catch(() => {});
      if (r.version !== lastVersion) { lastVersion = r.version; }
      paint();
    });
    chatSub = watchChat(code, (list) => { chat = list; if (!chatBox.classList.contains('hidden')) paintChat(); });
    hb = setInterval(() => heartbeat(code, uid), 20000);
    heartbeat(code, uid);
  }

  root.__stop = () => {
    try { sub && sub(); } catch (e) {}
    try { chatSub && chatSub(); } catch (e) {}
    clearInterval(hb);
  };
  paintChat();
  start();
  return root;
}
