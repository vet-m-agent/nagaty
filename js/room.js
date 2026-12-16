// غرف الألعاب أونلاين: الحالة في Firestore، الحركة بتوصل فورًا، شات جانب اللعبة، وزرار صوت.
// البنية عامة: كل لعبة عندها قواعد (init/apply/status) وشاشة رسم، والغرفة واحدة للكل.
import { db, doc, collection, getDoc, setDoc, updateDoc, onSnapshot, query, orderBy, limit, runTransaction } from './fb.js';
import { h, ICON, toast, fmtTime } from './ui.js';
import dominoes from './games/dominoes.js';
import xo from './xo.js';
import snakes, { LADDERS, SNAKES, GOAL } from './snakes.js';
import ludo, { DONE, legalTokens } from './ludo.js';
import { Chess } from '../vendor/chess.js';
import { ludoBoard, LUDO_PIECE_MARK } from './ludoboard.js';
import tawla, { legalMoves as twMoves } from './tawla.js';
import chess from './games/chess.js';
import tarneeb from './tarneeb.js';
import estmish from './estmish.js';
import { tarneebBoard } from './tarneebboard.js';
import { estmishBoard } from './estmishboard.js';
import autobus from './autobus.js';
import { autobusBoard } from './autobusboard.js';
import jasees from './jasees.js';
import { jaseesBoard } from './jaseesboard.js';
import { tawlaBoard } from './tawlaboard.js';

const RULES = { dominoes, xo, snakes, ludo, tawla, chess, tarneeb, autobus, jasees, estmish };
export const GAME_NAMES = { dominoes: 'دومينو', xo: 'إكس أو', snakes: 'سلم وتعبان', ludo: 'لودو', tawla: 'طاولة الزهر', chess: 'شطرنج', tarneeb: 'طرنيب', autobus: 'أتوبيس كومبليت', jasees: 'الجاسوس', estmish: 'استيميشن' };
export const GAME_IDS = Object.keys(RULES);

const ROOM = (code) => doc(db, 'rooms', code);
const CHAT = (code) => collection(db, 'rooms', code, 'chat');

// Firestore مش بيقبل مصفوفة جوه مصفوفة (إيد الدومينو) — بنخزّنها ككائن
const pack = (s) => Object.assign({}, s, { hands: (s.hands || []).reduce((o, h, i) => { o[i] = h; return o; }, {}) });
const unpack = (s) => {
  const h = s.hands;
  let hands;
  if (Array.isArray(h)) hands = h;
  else if (h && typeof h === 'object') hands = Object.keys(h).sort((a, b) => Number(a) - Number(b)).map((k) => h[k] || []);
  else hands = [];
  const n = s.n || Math.max(2, hands.length);
  while (hands.length < n) hands.push([]);
  return Object.assign({}, s, { hands, passed: Array.isArray(s.passed) ? s.passed : new Array(n).fill(false) });
};

// لودو كمان فيه مصفوفة جوه مصفوفة (قطع كل لاعب) — نفس الحل
const packL = (s) => Object.assign({}, s, { tokens: (s.tokens || []).reduce((o, t, i) => { o[i] = t; return o; }, {}) });
const maxSeatsOf = (gid) => (RULES[gid] && (RULES[gid].fixedPlayers || RULES[gid].maxPlayers)) || 2;
const minSeatsOf = (gid) => (RULES[gid] && RULES[gid].minPlayers) || maxSeatsOf(gid);
const unpackL = (s) => Object.assign({}, s, { tokens: Array.from({ length: s.players || 2 }, (_, i) => (s.tokens && s.tokens[i]) || []) });
const packAB = (s) => Object.assign({}, s, { answers: (s.answers || []).reduce((o, row, i) => { o[i] = row; return o; }, {}) });
const unpackAB = (s) => {
  const a = s.answers;
  let answers;
  if (Array.isArray(a)) answers = a;
  else if (a && typeof a === 'object') answers = Object.keys(a).sort((x, y) => Number(x) - Number(y)).map((k) => a[k] || []);
  else answers = [];
  const n = s.n || 2;
  while (answers.length < n) answers.push((s.cats || []).map(() => ''));
  return Object.assign({}, s, { answers });
};
const PACKED = { dominoes: 1, tarneeb: 1, estmish: 1 };
const packState = (gid, s) => (gid === 'autobus' ? packAB(s) : PACKED[gid] ? pack(s) : gid === 'ludo' ? packL(s) : s);
const unpackState = (gid, s) => (gid === 'autobus' ? unpackAB(s) : PACKED[gid] ? unpack(s) : gid === 'ludo' ? unpackL(s) : s);

export function newCode() {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 5; i++) s += a[Math.floor(Math.random() * a.length)];
  return s;
}

const DISABLED_GAMES = { jasees: 'الجاسوس متوقف مؤقتًا لحد ما نظبط سرية الأدوار', estmish: 'استيميشن تحت التجربة' };
export async function createRoom(uid, name, gameId, opts) {
  const gid = RULES[gameId] ? gameId : 'dominoes';
  if (DISABLED_GAMES[gid]) throw new Error(DISABLED_GAMES[gid]);
  for (let i = 0; i < 5; i++) {
    const code = newCode();
    const ref = ROOM(code);
    const cur = await getDoc(ref);
    if (cur.exists()) continue;
    await setDoc(ref, {
      gameId: gid, code, seats: [uid], maxSeats: (opts && opts.seats) || maxSeatsOf(gid), names: { [uid]: name || 'لاعب' },
      ...(gid === 'ludo' ? { mode: opts?.seats === 4 && opts?.mode === 'teams' ? 'teams' : 'solo' } : {}),
      state: null, version: 0, createdAt: Date.now(), updatedAt: Date.now(),
      seen: { [uid]: Date.now() }, host: uid
    });
    return code;
  }
  throw new Error('code');
}

export async function joinRoom(code, uid, name) {
  const c = String(code || '').trim().toUpperCase();
  if (!c) return { err: 'اكتب كود الغرفة' };
  const ref = ROOM(c);
  const cur = await getDoc(ref);
  if (!cur.exists()) return { err: 'مفيش غرفة بالكود ده' };
  const d = cur.data();
  const seats = d.seats || [];
  if (seats.indexOf(uid) >= 0) return { ok: true, code: c, gameId: d.gameId };
  const max = d.maxSeats || maxSeatsOf(d.gameId);
  if (seats.length >= max) return { err: 'الغرفة مليانة' };
  await updateDoc(ref, { seats: seats.concat([uid]), ['names.' + uid]: name || 'لاعب', ['seen.' + uid]: Date.now(), updatedAt: Date.now() });
  return { ok: true, code: c, gameId: d.gameId };
}

export function watchRoom(code, cb) {
  return onSnapshot(ROOM(code), (d) => { cb(d.exists() ? Object.assign({ id: d.id }, d.data()) : null); }, () => {});
}

export async function startGame(code, uid) {
  let ok = false, err = '';
  await runTransaction(db, async (tx) => {
    const ref = ROOM(code);
    const d = await tx.get(ref);
    if (!d.exists()) { err = 'الغرفة مش موجودة'; return; }
    const v = d.data();
    const seats = v.seats || [];
    if (v.state) { err = 'اللعبة بدأت بالفعل'; return; }
    if (v.host !== uid && seats[0] !== uid) { err = 'صاحب الغرفة بس اللي يبدأ'; return; }
    const min = minSeatsOf(v.gameId);
    if (seats.length < min) { err = 'محتاج ' + min + ' لاعبين على الأقل'; return; }
    const rules = RULES[v.gameId] || dominoes;
    const st = rules.init({ players: seats.length });
    tx.update(ref, { state: packState(v.gameId, st), maxSeats: seats.length, version: (v.version || 0) + 1, updatedAt: Date.now() });
    ok = true;
  }).catch((e) => { err = e.message; });
  return ok ? { ok: true } : { err: err || 'مش عارف أبدأ' };
}

async function dealIfReady(code, uid) {
  await runTransaction(db, async (tx) => {
    const ref = ROOM(code);
    const d = await tx.get(ref);
    if (!d.exists()) return;
    const v = d.data();
    const need = v.maxSeats || maxSeatsOf(v.gameId);
    if ((v.seats || []).length < need || v.state) return;
    if (v.seats[0] !== uid) return;
    const rules = RULES[v.gameId] || dominoes;
    const st = rules.init({ players: need, mode: v.mode });
    tx.update(ref, { state: packState(v.gameId, st), version: (v.version || 0) + 1, updatedAt: Date.now() });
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
      const rules = RULES[v.gameId] || dominoes;
      const cur = unpackState(v.gameId, v.state);
      const res = (rules.move && action && action.t === 'move') ? rules.move(cur, action, seat) : rules.apply(cur, action, seat);
      if (res.error) throw new Error(res.error);
      tx.update(ref, {
        state: packState(v.gameId, res.state),
        version: (v.version || 0) + 1, updatedAt: Date.now(), last: { uid, ts: Date.now() }
      });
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

/* ---------- أحجار الدومينو ---------- */
const POS = {
  0: [], 1: [[2, 2]], 2: [[1, 1], [3, 3]], 3: [[1, 1], [2, 2], [3, 3]],
  4: [[1, 1], [1, 3], [3, 1], [3, 3]], 5: [[1, 1], [1, 3], [2, 2], [3, 1], [3, 3]],
  6: [[1, 1], [1, 3], [2, 1], [2, 3], [3, 1], [3, 3]]
};
function halfEl(n) {
  const g = h('div', { class: 'dh' });
  for (const [r, c] of (POS[n] || [])) g.appendChild(h('i', { class: 'dp', style: 'grid-area:' + r + '/' + c }));
  return g;
}
function tileEl(t, cls) { return h('div', { class: 'dm-t ' + (cls || '') }, halfEl(t.a), h('span', { class: 'ddiv' }), halfEl(t.b)); }

/* ---------- شاشة الغرفة ---------- */
export function roomView(deps) {
  const { code, uid } = deps;
  const root = h('div', { class: 'roomview' });
  let room = null, chat = [], sub = null, chatSub = null, hb = null, curOpp = null;

  const titleEl = h('div', { class: 'rg-t', text: 'لعبة' });
  const chipEl = h('div', { class: 'rg-chip' });
  const voiceBtn = h('button', { class: 'rg-ic', html: ICON.phone, title: 'مكالمة صوتية', onclick: () => { if (curOpp) deps.onVoice(curOpp); } });
  const chatBtn = h('button', { class: 'rg-ic', html: ICON.chats, title: 'دردشة', onclick: () => toggleChat() });
  root.appendChild(h('div', { class: 'rg-hdr' },
    h('button', { class: 'rg-ic', html: ICON.back, onclick: () => deps.onExit() }),
    h('div', { class: 'rg-hdr-mid' }, titleEl, chipEl),
    voiceBtn, chatBtn));

  const cards = h('div', { class: 'rg-players' });
  const pill = h('div', { class: 'rg-pill' });
  const area = h('div', { class: 'rg-area' });
  const note = h('div', { class: 'rg-note' });
  const acts = h('div', { class: 'rg-acts' });
  const chatBox = h('div', { class: 'rchat hidden' });
  const chatList = h('div', { class: 'rchat-list' });
  const chatInp = h('input', { type: 'text', placeholder: 'اكتب في الدردشة', autocomplete: 'off' });
  chatInp.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendMsg(); });
  chatBox.appendChild(h('div', { class: 'rchat-ttl', text: 'دردشة اللمّة' }));
  chatBox.appendChild(chatList);
  chatBox.appendChild(h('div', { class: 'rchat-inp' }, chatInp,
    h('button', { class: 'send', html: ICON.send, onclick: () => sendMsg() })));

  root.appendChild(cards);
  root.appendChild(pill);
  root.appendChild(area);
  root.appendChild(note);
  root.appendChild(acts);
  root.appendChild(chatBox);
  root.appendChild(h('button', { class: 'rg-leave', text: 'مغادرة الغرفة', onclick: () => deps.onExit() }));

  function toggleChat() {
    chatBox.classList.toggle('hidden');
    if (!chatBox.classList.contains('hidden')) { paintChat(); chatInp.focus(); }
  }
  async function sendMsg() {
    const t = (chatInp.value || '').trim();
    if (!t) return;
    chatInp.value = '';
    try { await sendChat(code, uid, deps.myName(), t); } catch (e) { toast('الدردشة مش راحت'); }
  }
  function paintChat() {
    chatList.replaceChildren();
    for (const m of chat.slice(-20)) {
      chatList.appendChild(h('div', { class: 'rcm' + (m.uid === uid ? ' me' : '') },
        h('b', { text: (m.name || 'لاعب') + ':' }), h('span', { text: ' ' + m.text }), h('em', { text: fmtTime(m.ts) })));
    }
    chatList.scrollTop = chatList.scrollHeight;
  }

  const mySeat = () => (room ? (room.seats || []).indexOf(uid) : -1);
  const rulesOf = () => RULES[room && room.gameId] || dominoes;

  function playerCard(seat, mine) {
    const seats = room.seats || [];
    const u = seats[seat];
    const nm = (room.names || {})[u] || (mine ? deps.myName() : 'خصمك');
    const st = room.state || {};
    const wins = st.wins ? st.wins[seat] : (st.score ? st.score[seat] : 0);
    const online = u && (Date.now() - ((room.seen || {})[u] || 0) < 70000);
    return h('div', { class: 'rg-pc' + (mine ? ' me' : '') },
      h('div', { class: 'rg-av' + (online ? ' on' : '') }, h('span', { text: String(nm).slice(0, 1) })),
      h('div', { class: 'rg-pn', text: nm }),
      h('div', { class: 'rg-sub', text: mine ? 'أنت' : 'خصمك' }),
      h('div', { class: 'rg-win', text: 'انتصارات: ' + (wins || 0) }));
  }

  function paint() {
    if (!room) return;
    const seat = mySeat();
    const seats = room.seats || [];
    curOpp = seats.find((u, i) => i !== seat) || null;
    const oppName = curOpp ? ((room.names || {})[curOpp] || 'خصمك') : null;
    titleEl.textContent = GAME_NAMES[room.gameId] || 'لعبة';
    const need = room.maxSeats || maxSeatsOf(room.gameId);
    const rnd = room.state && room.state.round ? (' · جولة ' + room.state.round) : '';
    chipEl.textContent = seats.length >= need ? ('#' + room.code + ' · ' + (seats.length > 2 ? (seats.length + ' لاعبين') : oppName) + rnd)
      : ('#' + room.code + ' · ' + seats.length + '/' + need);
    voiceBtn.classList.toggle('hidden', !curOpp);

    cards.replaceChildren();
    const ludoPanels = room.gameId === 'ludo' && room.state?.players === 4;
    cards.classList.toggle('hidden', !!ludoPanels);
    if (seats.length <= 2) {
      cards.appendChild(playerCard(seat < 0 ? 0 : seat, true));
      cards.appendChild(h('span', { class: 'rg-vs', text: 'VS' }));
      cards.appendChild(playerCard(seat === 0 ? 1 : 0, false));
    } else {
      for (let i = 0; i < seats.length; i++) cards.appendChild(playerCard(i, i === seat));
    }

    if (!room.state) {
      const full = seats.length >= (room.maxSeats || maxSeatsOf(room.gameId));
      pill.textContent = full ? 'بنجهّز اللعبة…' : 'ابعت الكود ' + room.code + ' للي معاك';
      area.replaceChildren();
      note.textContent = '';
      acts.replaceChildren();
      const min = minSeatsOf(room.gameId);
      if (!full && seats.length >= min && (room.host === uid || seats[0] === uid)) {
        acts.appendChild(h('button', { class: 'rg-btn gold', onclick: () => startGame(room.code, uid).then((r) => { if (r.err) note.textContent = r.err; }) },
          h('span', { class: 'ci', html: ICON.play }), h('span', { text: 'ابدأ اللعب (' + seats.length + ' لاعبين)' })));
      }
      return;
    }
    const rules = rulesOf();
    const st = unpackState(room.gameId, room.state);
    const compactAutobus = room.gameId === 'autobus' && st.phase === 'play';
    root.classList.toggle('ab-room-play', compactAutobus);
    const chessSide = room.gameId === 'chess' ? (new Chess(st.fen).turn() === 'w' ? 0 : 1) : -1;
    const turnSeat = room.gameId === 'chess' ? chessSide : st.turn;
    const myTurn = !st.result && turnSeat === seat;
    const nm = (i) => ((room.names || {})[seats[i]] || (i === 0 ? 'الأول' : 'التاني'));
    const endTxt = room.gameId === 'jasees' ? (st.result ? (st.result.tie ? 'تعادل' : (st.result.winner === 'crew' ? 'اللاعبين كسبوا' : 'الجاسوس كسب')) : (st.phase === 'vote' ? 'تصويت · جولة ' + st.round : 'نقاش · جولة ' + st.round)) : room.gameId === 'autobus'
      ? (st.result ? (st.result.tie ? 'تعادل' : nm(st.result.winner) + ' كسب') : ('جولة ' + st.round + ' · حرف ' + st.letter))
      : st.result ? (st.result.draw ? (st.result.why || 'تعادل') : (room.gameId === 'ludo' && st.result.team != null ? 'الفريق ' + (st.result.team + 1) + ' كسب' : nm(st.result.winner) + ' كسب') + (st.result.why ? ' · ' + st.result.why : '')) : (myTurn ? 'دورك الآن — ' + deps.myName() : 'دور ' + nm(turnSeat));

    pill.replaceChildren(h('span', { class: 'sp', text: '✦' }),
      h('span', { text: endTxt }),
      h('span', { class: 'sp', text: '✦' }));

    acts.replaceChildren();
    acts.appendChild(h('button', { class: 'rg-btn', onclick: () => toggleChat() },
      h('span', { class: 'ci', html: ICON.chats }), h('span', { text: 'دردشة' })));
    acts.appendChild(h('button', { class: 'rg-btn', onclick: () => { if (curOpp) deps.onVoice(curOpp); } },
      h('span', { class: 'ci', html: ICON.phone }), h('span', { text: 'مكالمة صوتية' })));
    if (st.result) acts.appendChild(h('button', { class: 'rg-btn gold', onclick: () => doAct({ t: 'rematch' }) },
      h('span', { class: 'ci', html: ICON.play }), h('span', { text: 'إعادة اللعب' })));

    if (room.gameId === 'xo') paintXo(st, seat, myTurn);
    else if (room.gameId === 'snakes') paintSnakes(st, seat, myTurn);
    else if (room.gameId === 'ludo') paintLudo(st, seat, myTurn);
    else if (room.gameId === 'tawla') paintTawla(st, seat, myTurn);
    else if (room.gameId === 'chess') paintChess(st, seat, myTurn);
    else if (room.gameId === 'tarneeb') paintTarneeb(st, seat, myTurn);
    else if (room.gameId === 'autobus') paintAutobus(st, seat, myTurn);
    else if (room.gameId === 'jasees') paintJasees(st, seat, myTurn);
    else if (room.gameId === 'estmish') paintEstmish(st, seat, myTurn);
    else paintDomino(st, seat, myTurn);
  }

  /* ---------- إكس أو ---------- */
  /* ---------- شريط الجولة والنتيجة (لكل الألعاب) ---------- */
  function scoreRow(st, seat) {
    const seats = room.seats || [];
    const sc = (i) => (st.score ? (st.score[i] || 0) : st.wins ? (st.wins[i] || 0) : 0);
    return h('div', { class: 'rg-scorerow' },
      h('span', { class: 'rg-round', text: 'جولة ' + (st.round || 1) }),
      h('span', { class: 'rg-score', text: (room.names || {})[seats[seat]] || 'أنت' }),
      h('span', { class: 'rg-scoren', text: String(sc(seat)) }),
      h('span', { class: 'rg-colon', text: ':' }),
      h('span', { class: 'rg-scoren', text: String(sc(1 - seat)) }),
      h('span', { class: 'rg-score', text: (room.names || {})[seats[1 - seat]] || 'الخصم' }));
  }

  function paintXo(st, seat, myTurn) {
    area.replaceChildren();
    area.appendChild(scoreRow(st, seat));
    const grid = h('div', { class: 'xo-grid' });
    const win = st.line || [];
    for (let i = 0; i < 9; i++) {
      const v = st.cells[i];
      const cell = h('button', { class: 'xo-cell' + (win.indexOf(i) >= 0 ? ' win' : '') + (v ? ' has' : '') },
        v ? h('span', { class: 'xo-m ' + (v === 'X' ? 'x' : 'o'), text: v }) : null);
      if (!v && myTurn) cell.addEventListener('click', () => doAct({ t: 'play', cell: i }));
      grid.appendChild(cell);
    }
    area.appendChild(grid);
    note.textContent = 'الدور ' + Math.min(9, (st.moves || 0) + 1) + ' من ٩ · ثلاثة في صف واحد';
  }

  /* ---------- سلم وتعبان ---------- */
  function paintSnakes(st, seat, myTurn) {
    area.replaceChildren();
    area.appendChild(scoreRow(st, seat));
    const grid = h('div', { class: 'sn-grid' });
    for (let row = 9; row >= 0; row--) {
      const cells = [];
      for (let col = 0; col < 10; col++) {
        const n = row * 10 + (row % 2 === 0 ? col + 1 : 10 - col);
        const here = [0, 1].filter((p) => st.pos[p] === n);
        const isLadder = !!LADDERS[n], isSnake = !!SNAKES[n];
        cells.push(h('div', { class: 'sn-c' + (isLadder ? ' lad' : '') + (isSnake ? ' snk' : '') + (n === GOAL ? ' goal' : '') },
          h('span', { class: 'sn-n', text: String(n) }),
          isLadder ? h('span', { class: 'sn-gl', text: '↑' + LADDERS[n] }) : isSnake ? h('span', { class: 'sn-gl down', text: '↓' + SNAKES[n] }) : null,
          here.length ? h('span', { class: 'sn-tok' + (here[0] === seat ? ' me' : '') }, h('i'), h('i', { class: here.length > 1 ? '' : 'hidden' })) : null));
      }
      if (row % 2 === 0) cells.reverse();
      for (const c of cells) grid.appendChild(c);
    }
    area.appendChild(grid);
    const last = st.last;
    area.appendChild(h('div', { class: 'sn-info', text: last ? ('آخر رمية: ' + last.dice + (last.kind === 'ladder' ? ' · سلم لفوق' : last.kind === 'snake' ? ' · تعبان لتحت' : '')) : 'ارم النرد عشان تبدأ' }));
    if (myTurn && !st.result) {
      area.appendChild(h('button', { class: 'btn wide sn-roll', onclick: () => doAct({ t: 'roll' }) },
        h('span', { class: 'ci', html: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="17" height="17" rx="4"/><circle cx="8.5" cy="8.5" r="1.1" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.1" fill="currentColor"/><circle cx="12" cy="12" r="1.1" fill="currentColor"/></svg>' }),
        h('span', { text: 'ارم النرد' })));
    }
    note.textContent = 'أنت ' + st.pos[seat] + ' · الخصم ' + st.pos[1 - seat];
  }

  /* ---------- لودو ---------- */
  function paintLudo(st, seat, myTurn) {
    area.replaceChildren();
    if (st.players === 2) area.appendChild(scoreRow(st, seat));
    else area.appendChild(h('div', { class: 'ld-seatrow' }, ...st.tokens.map((tokens, i) => h('div', { class: 'ld-seat p' + i + (st.turn === i && !st.result ? ' live' : '') },
      h('b', null, h('i', { class:'ld-mark', text:LUDO_PIECE_MARK[i] }), ' ', i === seat ? 'أنت' : room.names?.[room.seats[i]] || ('لاعب ' + (i + 1))),
      h('span', { text: (st.mode === 'teams' ? 'فريق ' + (Math.floor(i / 2) + 1) + ' · ' : '') + tokens.filter((p) => p === DONE).length + '/4' })) )));
    area.appendChild(ludoBoard(st, seat, (ti) => doAct({ t: 'move', token: ti })));
    const last = st.last;
    area.appendChild(h('div', { class: 'sn-info', text: last
      ? ('آخر رمية: ' + last.dice + (last.moved ? (last.killed ? ' · قتلت قطعة' : '') : (last.reason ? ' · ' + last.reason : '')))
      : 'ارم النرد عشان تبدأ' }));
    if (!st.result) {
      if (myTurn && st.awaiting) area.appendChild(h('div', { class: 'ld-choices' }, ...legalTokens(st, seat).map((i) => h('button', { class: 'btn sm', text: 'قطعة ' + (i + 1), onclick: () => doAct({ t: 'move', token: i }) }))));
      else if (myTurn) {
        area.appendChild(h('button', { class: 'btn wide sn-roll', onclick: () => doAct({ t: 'roll' }) },
          h('span', { class: 'ci', html: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="17" height="17" rx="4"/><circle cx="8.5" cy="8.5" r="1.1" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.1" fill="currentColor"/><circle cx="12" cy="12" r="1.1" fill="currentColor"/></svg>' }),
          h('span', { text: 'ارم النرد' })));
      }
    }
    note.textContent = 'في البيت ' + st.tokens[seat].filter((p) => p === -1).length + ' · خلّصت ' + st.tokens[seat].filter((p) => p === DONE).length;
  }

  /* ---------- الجاسوس ---------- */
  function paintJasees(st, seat, myTurn) {
    area.replaceChildren();
    const nm = (room.seats || []).map((u, i) => (room.names || {})[u] || ('لاعب ' + (i + 1)));
    const view = jasees.view(st, seat);
    area.appendChild(jaseesBoard(st, seat, nm, (a) => doAct(a), view));
    note.textContent = '٣ جولات · الجاسوس واحد منكم';
  }

  function paintEstmish(st, seat, myTurn) {
    area.replaceChildren();
    const nm = (room.seats || []).map((u, i) => (room.names || {})[u] || ('لاعب ' + (i + 1)));
    area.appendChild(estmishBoard(st, seat, st.turn === seat, nm, (a) => doAct(a)));
    note.textContent = '٤ لاعبين · ١٣ لفّة · الحكم ' + (st.trump < 0 ? 'صنز' : '♠♥♦♣'[st.trump]);
  }

  /* ---------- أتوبيس كومبليت ---------- */
  function paintAutobus(st, seat, myTurn) {
    const nm = (room.seats || []).map((u, i) => (room.names || {})[u] || ('لاعب ' + (i + 1)));
    const existing = area.firstElementChild;
    const key = st.phase === 'play' ? [st.round, st.roundStart, seat, st.locked[seat]].join(':') : '';
    if (key && existing?.__abKey === key) existing.__update(st, nm);
    else {
      const board = autobusBoard(st, seat, nm, (a) => doAct(a));
      board.__abKey = key;
      area.replaceChildren(board);
    }
    note.textContent = '٧ نقط لكل إجابة صح · ٥ جولات';
  }

  /* ---------- طرنيب ---------- */
  function paintTarneeb(st, seat, myTurn) {
    area.replaceChildren();
    const nm = (room.seats || []).map((u, i) => (room.names || {})[u] || ('لاعب ' + (i + 1)));
    area.appendChild(tarneebBoard(st, seat, myTurn, nm, (a) => doAct(a)));
    const teamOf = (i) => i % 2;
    note.textContent = 'فريقك ' + st.score[teamOf(seat)] + ' · الخصم ' + st.score[1 - teamOf(seat)] + ' · للفوز ٤١';
  }

  /* ---------- شطرنج ---------- */
  const CH_GLYPH = { wp: '♙', wn: '♘', wb: '♗', wr: '♖', wq: '♕', wk: '♔', bp: '♟', bn: '♞', bb: '♝', br: '♜', bq: '♛', bk: '♚' };
  const CH_FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  function fmtClock(ms) {
    const t = Math.max(0, Math.round((ms || 0) / 1000));
    return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
  }
  function paintChess(st, seat, myTurn) {
    area.replaceChildren();
    const c = new Chess(st.fen);
    const mySide = seat === 0 ? 'w' : 'b';
    let sel = paintChess._sel || null;
    if (sel) { const ok = c.moves({ square: sel, verbose: true }); if (!ok.length) { sel = null; paintChess._sel = null; } }
    const targets = sel ? c.moves({ square: sel, verbose: true }) : [];
    const board = h('div', { class: 'ch-board' });
    const list = [];
    c.board().forEach((row, r) => row.forEach((cell, i) => list.push({ sq: CH_FILES[i] + (8 - r), cell, dark: (r + i) % 2 === 1 })));
    if (mySide === 'b') list.reverse();
    list.forEach(({ sq, cell, dark }) => {
      const cls = 'ch-sq ' + (dark ? 'dark' : 'light')
        + (st.last && (st.last.from === sq || st.last.to === sq) ? ' last' : '')
        + (sel === sq ? ' sel' : '')
        + (targets.some((t) => t.to === sq) ? ' target' : '');
      const b = h('button', { class: cls, 'data-sq': sq, onclick: () => {
        if (!myTurn || st.result) return;
        if (sel && targets.some((t) => t.to === sq)) {
          const promo = targets.some((t) => t.to === sq && t.promotion);
          paintChess._sel = null;
          if (promo) {
            acts.replaceChildren();
            for (const pc of ['q', 'r', 'b', 'n']) {
              acts.appendChild(h('button', { class: 'btn sm', text: { q: '♕ وزير', r: '♖ رخ', b: '♗ فيل', n: '♘ حصان' }[pc], onclick: () => doAct({ t: 'move', from: sel, to: sq, promotion: pc }) }));
            }
            return;
          }
          doAct({ t: 'move', from: sel, to: sq });
          return;
        }
        if (cell && cell.color === mySide) { paintChess._sel = paintChess._sel === sq ? null : sq; paint(); return; }
        paintChess._sel = null; paint();
      } });
      if (cell) b.appendChild(h('span', { class: 'ch-pc ' + cell.color, text: CH_GLYPH[cell.color + cell.type] || '' }));
      board.appendChild(b);
    });
    area.appendChild(board);
    const cl = st.clocks || [0, 0];
    const pcs = cards.querySelectorAll('.rg-pc');
    const putClock = (idx, ms, mine) => {
      const card = pcs[idx];
      if (!card) return;
      const old = card.querySelector('.rg-clock');
      if (old) old.remove();
      card.appendChild(h('div', { class: 'rg-clock' + (mine ? ' me' : '') + (ms < 60000 ? ' low' : ''), text: fmtClock(ms) }));
    };
    putClock(seat, cl[seat], true);
    putClock(1 - seat, cl[1 - seat], false);
    if (st.last && st.last.san) area.appendChild(h('div', { class: 'sn-info', text: 'آخر حركة: ' + st.last.san }));
    if (c.inCheck() && !st.result) area.appendChild(h('div', { class: 'sn-info', text: 'كش!' }));
    if (st.result) {
      area.appendChild(h('button', { class: 'btn wide', text: 'ماتش جديد', onclick: () => doAct({ t: 'rematch' }) }));
    }
    note.textContent = 'أنت ' + (seat === 0 ? 'الأبيض' : 'الأسود') + ' · النتيجة ' + (st.score ? st.score[0] + ' : ' + st.score[1] : '0 : 0');
  }

  /* ---------- طاولة الزهر ---------- */
  function paintTawla(st, seat, myTurn) {
    area.replaceChildren();
    area.appendChild(scoreRow(st, seat));
    area.appendChild(tawlaBoard(st, seat, (m) => doAct({ t: 'move', from: m.from, to: m.to, die: m.die })));
    const last = st.last;
    const line = !last ? 'ارم النرد عشان تبدأ'
      : last.doubled ? ('الخصم ضاعف — الكوب بقى ' + (st.cube || 2) + '×')
      : last.dice ? (last.passed ? 'مفيش حركة، الدور عدّى' : ('رمية ' + last.dice.join(' · ')))
      : ((last.killed ? 'ضربة! ' : 'آخر حركة: ') + (last.from === 'bar' ? 'من البار' : 'من ' + (Number(last.from) + 1)) + ' لـ ' + (last.to === 'off' ? 'خارج' : (Number(last.to) + 1)));
    area.appendChild(h('div', { class: 'sn-info', text: line }));
    if (myTurn && !st.result) {
      if (st.moves && st.moves.length) {
        area.appendChild(h('div', { class: 'sn-info', text: 'باقي حركات: ' + st.moves.join(' · ') }));
      } else {
        area.appendChild(h('button', { class: 'btn wide sn-roll', onclick: () => doAct({ t: 'roll' }) },
          h('span', { class: 'ci', html: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="17" height="17" rx="4"/><circle cx="8.5" cy="8.5" r="1.1" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.1" fill="currentColor"/><circle cx="12" cy="12" r="1.1" fill="currentColor"/></svg>' }),
          h('span', { text: 'ارم النرد' })));
        if (st.cubeOwner === -1 || st.cubeOwner === seat) {
          area.appendChild(h('button', { class: 'btn line wide', text: 'مضاعفة (' + (st.cube || 1) + '× → ' + (st.cube || 1) * 2 + '×)', onclick: () => doAct({ t: 'double' }) }));
        }
      }
    }
    note.textContent = 'الكوب ' + (st.cube || 1) + '× · أنت ' + st.off[seat] + ' · الخصم ' + st.off[1 - seat];
  }

  /* ---------- دومينو ---------- */
  function paintDomino(st, seat, myTurn) {
    area.replaceChildren();
    const seats = room.seats || [];
    const board = h('div', { class: 'rboard' });
    const PER = 8;
    for (let i = 0; i < st.board.length; i += PER) {
      const chunk = st.board.slice(i, i + PER);
      const rowEl = h('div', { class: 'dm-crow' + (((i / PER) % 2) ? ' rev' : '') });
      const ordered = (((i / PER) % 2) ? chunk.slice().reverse() : chunk);
      for (const t of ordered) rowEl.appendChild(tileEl(t, 'hz' + (t.a === t.b ? ' vert' : '')));
      board.appendChild(rowEl);
    }
    const oppInfo = h('div', { class: 'ropp' });
    const hand = h('div', { class: 'rhand' });
    const row = h('div', { class: 'ract' });

    const table = h('div', { class: 'dm-table' });
    const seatRow = h('div', { class: 'dm-panels' });
    st.hands.forEach((hh, i) => {
      const nm = (room.names || {})[seats[i]] || ('لاعب ' + (i + 1));
      const isTeam = (st.n || 2) === 4 && i % 2 === seat % 2;
      const sc = (st.score || [0, 0])[i] || 0;
      seatRow.appendChild(h('div', { class: 'dm-panel' + (i === seat ? ' me' : '') + (isTeam && i !== seat ? ' team' : '') },
        h('div', { class: 'dm-av' }, h('span', { text: String(nm).slice(0, 1) })),
        h('div', { class: 'dm-pinfo' },
          h('div', { class: 'dm-nm', text: nm }),
          h('div', { class: 'dm-prow' },
            h('span', { class: 'dm-sc', text: String(sc) }),
            h('span', { class: 'dm-tl', text: ((hh || []).length) + ' حجر' })))));
    });
    const timer = h('div', { class: 'rg-timer dm-timer' }, h('span', { class: 'rg-tsec', text: '0:45' }));
    const hud = h('div', { class: 'dm-hud' },
      h('span', { class: 'dm-chip', text: 'جولة ' + (st.round || 1) }),
      timer,
      h('span', { class: 'dm-chip gold', text: (st.score || [0, 0])[seat] + ' : ' + (st.score || [0, 0])[1 - seat] }),
      h('span', { class: 'dm-chip', text: 'مخزن ' + st.stock.length }));
    table.appendChild(seatRow);
    table.appendChild(board);
    table.appendChild(hand);
    table.appendChild(hud);
    const quick = h('div', { class: 'dm-quick' });
    for (const e of ['برافو', 'هههه', 'يلا بينا', 'حرام', 'شكرًا', '؟؟', 'كدا تمام', 'استنى']) {
      quick.appendChild(h('button', { class: 'dm-emo', text: e, onclick: () => { sendChat(code, uid, deps.myName(), e).catch(() => {}); if (chatBox.classList.contains('hidden')) toggleChat(); } }));
    }
    table.appendChild(quick);
    area.appendChild(table);
    area.appendChild(oppInfo);
    area.appendChild(row);
    requestAnimationFrame(() => { board.scrollLeft = board.scrollWidth; });

    if (paintDomino._iv) clearInterval(paintDomino._iv);
    const secEl = timer.querySelector('.rg-tsec');
    const tick = () => {
      if (!timer.isConnected) { clearInterval(paintDomino._iv); return; }
      const left = Math.max(0, Math.round(((st.turnMs || 45000) - (Date.now() - (st.turnStart || Date.now()))) / 1000));
      secEl.textContent = '0:' + String(left).padStart(2, '0');
      timer.classList.toggle('warn', left <= 10);
      if (left === 0) {
        clearInterval(paintDomino._iv);
        if (myTurn) doAct({ t: 'timeout' });
      }
    };
    tick();
    paintDomino._iv = setInterval(tick, 1000);

    const others = st.hands.map((_, i) => i).filter((i) => i !== seat);
    const teamTxt = (st.n || 2) === 4 ? ((i) => (i % 2 === seat % 2 ? 'شريكك' : 'خصم')) : (() => 'خصم');
    oppInfo.textContent = others.map((i) => ((room.names || {})[seats[i]] || ('لاعب ' + (i + 1))) + ' (' + teamTxt(i) + '): ' + ((st.hands[i] || []).length)).join(' · ') + ' · المخزن: ' + st.stock.length;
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
            row.replaceChildren(
              h('button', { class: 'btn sm', text: 'شمال (' + L + ')', onclick: () => doAct({ t: 'play', tile: { a: t.a, b: t.b }, end: 'left' }) }),
              h('button', { class: 'btn sm', text: 'يمين (' + R + ')', onclick: () => doAct({ t: 'play', tile: { a: t.a, b: t.b }, end: 'right' }) }));
          } else doAct({ t: 'play', tile: { a: t.a, b: t.b }, end: playL ? 'left' : 'right' });
        });
      }
      hand.appendChild(el);
    }
    if (!st.result && myTurn) {
      const any = mine.some((t) => t.a === L || t.b === L || t.a === R || t.b === R);
      if (!any) {
        row.replaceChildren(st.stock.length
          ? h('button', { class: 'btn wide', text: 'اسحب حجر (' + st.stock.length + ')', onclick: () => doAct({ t: 'draw' }) })
          : h('button', { class: 'btn wide', text: 'باص (مفيش حجر ينفع)', onclick: () => doAct({ t: 'pass' }) }));
      }
    }
    note.textContent = 'الطرفين ' + L + ' · ' + R + ' · المخزن ' + st.stock.length;
  }

  async function doAct(action) {
    const r = await act(code, uid, action);
    if (!r.ok && r.err) toast(r.err);
    return r;
  }

  function start() {
    sub = watchRoom(code, (r) => {
      if (!r) { toast('الغرفة اتقفلت'); deps.onExit(); return; }
      room = r;
      if ((r.seats || []).length >= 2 && !r.state) dealIfReady(code, uid).catch(() => {});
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
