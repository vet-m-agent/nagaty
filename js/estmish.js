// استيميشن (Estimation): ٤ لاعبين كل واحد لنفسه، ٥٢ ورقة، ١٣ لفّة في الجولة.
// مباراة ١٢ توزيعة حسب المطلوب؛ قواعد المزايدة والحساب مستندة إلى كوتشينة.
// المصدر: قواعد كوتشينة استيميشن (koutchina.app/ar/rules/estimation).

const PLAYERS = 4;
const ROUNDS = 12;
// ترتيب الحكم في مايكرو: صنز (بلا حكم) ثم ♠ ثم ♥ ثم ♦ ثم ♣
const TRUMPS = [-1, 3, 2, 1, 0];
const SUITS = ['♣', '♦', '♥', '♠'];
const RANKS = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
export const cardName = (c) => (c ? (RANKS[c.r] || String(c.r)) + SUITS[c.s] : '');
export const trumpName = (t) => (t < 0 ? 'صنز' : SUITS[t]);

let seed = 12345;
const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const shuffle = (a) => { const x = a.slice(); for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = x[i]; x[i] = x[j]; x[j] = t; } return x; };
const deck = () => { const d = []; for (let s = 0; s < 4; s++) for (let r = 2; r <= 14; r++) d.push({ r, s }); return d; };

function deal(s) {
  seed = (s.seed || 1) + s.round * 7919 + s.redeals * 433;
  const d = shuffle(deck());
  const hands = [];
  for (let i = 0; i < PLAYERS; i++) hands.push(d.slice(i * 13, i * 13 + 13).sort((a, b) => (a.s - b.s) || (b.r - a.r)));
  return hands;
}

const orderFrom = (start) => [0, 1, 2, 3].map((i) => (start + i) % PLAYERS);
const estOrder = (s) => orderFrom(((s.call?.seat ?? s.dealer) + 1) % PLAYERS)
  .filter((p) => p !== s.call?.seat && !s.dash?.[p]);
const trumpWeight = (trump) => trump < 0 ? 4 : trump;
const bidValue = (n, trump) => n * 5 + trumpWeight(trump);
const validSuit = (trump) => Number.isInteger(trump) && trump >= -1 && trump <= 3;
const dealerOrder = (s) => orderFrom((s.dealer + 1) % PLAYERS);

function startRound(s, round, dealer, scores, mult, redeals = 0, fixed = false) {
  const base = {
    n: PLAYERS, round, dealer, trump: -1, phase: fixed ? 'est' : 'dash',
    redeals, dash: [false, false, false, false], passed: [false, false, false, false], call: null, superCall: null,
    estimates: new Array(PLAYERS).fill(null), estTurn: 0,
    tricks: new Array(PLAYERS).fill(0), trick: [], leader: null, turn: null,
    scores: scores || new Array(PLAYERS).fill(0), mult: mult || 1,
    seed: (s && s.seed) || Math.floor(Math.random() * 90000) + 7,
    last: null, result: null
  };
  base.hands = deal(base);
  base.turn = estOrder(base)[0];
  return base;
}

function ownerOf(s) {
  if (s.call) return s.call.seat;
  const ord = estOrder(s);
  let best = -1, owner = null;
  for (const seat of ord) {
    const e = s.estimates[seat];
    if (e === null) continue;
    if (e > best) { best = e; owner = seat; }
  }
  return owner;
}
const wizSeats = (s) => {
  const owner = ownerOf(s);
  if (owner === null) return [];
  const v = s.estimates[owner];
  return s.estimates.map((e, i) => (e === v && i !== owner ? i : -1)).filter((i) => i >= 0);
};

function scoreRound(s) {
  const ord = estOrder(s);
  const lastSeat = ord[ord.length - 1];
  const sum = s.estimates.reduce((a, b) => a + (b || 0), 0);
  const diff = Math.abs(sum - 13);
  const risk = diff <= 1 ? 0 : diff <= 3 ? 1 : diff <= 5 ? 2 : 3;
  const owner = ownerOf(s);
  const wizs = wizSeats(s);
  const exact = s.estimates.map((e, i) => (e === s.tricks[i] ? i : -1)).filter((i) => i >= 0);
  const miss = s.estimates.map((e, i) => (e !== s.tricks[i] ? i : -1)).filter((i) => i >= 0);
  const delta = new Array(PLAYERS).fill(0);
  const sa3ayda = exact.length === 0;
  if (!sa3ayda) {
    for (let i = 0; i < PLAYERS; i++) {
      const isOwner = i === owner || wizs.indexOf(i) >= 0;
      let p;
      if (s.estimates[i] === s.tricks[i]) {
        p = 10 + s.tricks[i];
        if (isOwner) p += 10;
        if (exact.length === 1) p += 10;
        if (i === lastSeat) p += 10 * risk;
      } else {
        p = -Math.abs(s.tricks[i] - s.estimates[i]);
        if (isOwner) p -= 10;
        if (miss.length === 1) p -= 10;
        if (i === lastSeat) p -= 10 * risk;
      }
      if (s.dash?.[i]) {
        const exactDash = s.tricks[i] === 0;
        p = (exactDash ? 1 : -1) * ((sum > 13 ? 25 : 33) + ((exactDash ? exact.length : miss.length) === 1 ? 10 : 0));
      }
      delta[i] = p * s.mult;
    }
  }
  const scores = s.scores.map((v, i) => v + delta[i]);
  const mult = sa3ayda ? Math.min(4, s.mult * 2) : 1;
  const done = s.round >= ROUNDS;
  const best = Math.max(...scores);
  const winners = scores.map((v, i) => (v === best ? i : -1)).filter((i) => i >= 0);
  return Object.assign({}, s, {
    phase: done ? 'done' : 'score',
    scores, mult, delta,
    last: { sum, diff, risk, owner, wizs, exact, miss, sa3ayda, trump: s.trump, estimates: s.estimates.slice(), tricks: s.tricks.slice() },
    result: done ? { winners, tie: winners.length > 1, scores, why: winners.length > 1 ? 'تعادل' : null } : null
  });
}

function playCard(s, seat, card) {
  if (!card || typeof card.r !== 'number' || typeof card.s !== 'number') return { error: 'ورقة غلط' };
  const hand = s.hands[seat] || [];
  const idx = hand.findIndex((c) => c.r === card.r && c.s === card.s);
  if (idx < 0) return { error: 'الورقة مش في إيدك' };
  card = hand[idx];
  const lead = s.trick.length ? s.trick[0].card.s : null;
  if (lead !== null && card.s !== lead && hand.some((c) => c.s === lead)) return { error: 'لازم تتبع السنف' };
  const hands = s.hands.map((h, i) => (i === seat ? h.filter((_, k) => k !== idx) : h));
  const trick = s.trick.concat([{ seat, card }]);
  const next = Object.assign({}, s, { hands, trick, last: { played: card, by: seat } });
  if (trick.length < PLAYERS) { next.turn = (seat + 1) % PLAYERS; return { state: next }; }
  // حسم اللفّة
  const trump = s.trump;
  const pool = trick.filter((t) => t.card.s === trump);
  const cands = pool.length ? pool : trick.filter((t) => t.card.s === lead);
  const win = cands.reduce((a, b) => (b.card.r > a.card.r ? b : a));
  const tricks = s.tricks.slice();
  tricks[win.seat] += 1;
  next.tricks = tricks;
  next.trick = [];
  next.turn = win.seat;
  next.last = { won: win.seat, card: win.card, lead };
  const played = s.hands.reduce((a, h) => a + h.length, 0) - 1;
  if (played === 0) {
    const scored = scoreRound(next);
    return { state: Object.assign({}, scored, { hands: next.hands, trick: [], turn: null }) };
  }
  return { state: next };
}

export default {
  id: 'estmish',
  title: 'استيميشن',
  players: PLAYERS,
  maxPlayers: PLAYERS,
  fixedPlayers: PLAYERS,
  ROUNDS, TRUMPS,

  init(opts) {
    const st = startRound({ seed: opts?.seed ?? Math.floor(Math.random() * 0x7fffffff) }, 1, opts?.dealer ?? Math.floor(Math.random() * 4), null, 1, 0, opts?.fixed === true);
    return st;
  },

  apply(s, action, seat) {
    if (!action) return { error: 'حركة مش معروفة' };
    if (s.result) {
      if (action.t === 'rematch') return { state: this.init({ seed: Math.floor(Math.random() * 90000) + 7 }) };
      return { error: 'الماتش خلص' };
    }
    if (action.t === 'next') {
      if (s.phase !== 'score') return { error: 'الجولة لسه ما خلصتش' };
      const st = startRound(s, s.round + 1, (s.dealer + 1) % PLAYERS, s.scores, s.mult);
      return { state: st };
    }
    if (s.phase === 'dash') {
      if (action.t !== 'dash' || typeof action.take !== 'boolean' || s.turn !== seat) return { error: 'مش دورك لإعلان الداش كول' };
      if (action.take && s.dash.filter(Boolean).length >= 2) return { error: 'الداش كول للاعبين بالكتير' };
      const dash = s.dash.slice(); dash[seat] = action.take;
      const order = dealerOrder(s);
      const after = order.indexOf(seat) + 1;
      return { state: { ...s, dash, ...(after < 4 ? { turn: order[after] } : { phase: 'bid', turn: order.find((p) => !dash[p]) }) } };
    }
    if (s.phase === 'bid') {
      if (s.turn !== seat || (action.t !== 'bid' && action.t !== 'pass')) return { error: 'مش دورك في المزايدة' };
      let call = s.call;
      const passed = s.passed.slice();
      if (action.t === 'pass') passed[seat] = true;
      else {
        const { n, trump } = action;
        if (!Number.isInteger(n) || n < 4 || n > 13 || !validSuit(trump)) return { error: 'اختار حكم وكول من ٤ لـ١٣' };
        if (call && bidValue(n, trump) <= bidValue(call.n, call.trump)) return { error: 'المزايدة لازم تكون أعلى من الكول الحالي' };
        call = { seat, n, trump };
      }
      const turn = orderFrom((seat + 1) % 4).find((p) => !s.dash[p] && !passed[p] && p !== call?.seat);
      if (turn !== undefined) return { state: { ...s, passed, call, turn } };
      if (!call) {
        const redeals = s.redeals + 1;
        return { state: startRound(s, s.round, s.dealer, s.scores, s.mult, redeals, redeals >= 3) };
      }
      const estimates = s.dash.map((d, p) => d ? 0 : p === call.seat ? call.n : null);
      const next = { ...s, passed, call, estimates, trump: call.trump, estTurn: 0, phase: 'est' };
      next.turn = estOrder(next)[0];
      return { state: next };
    }
    if (s.phase === 'est') {
      if (action.t !== 'est') return { error: 'وقت التقدير' };
      const ord = estOrder(s);
      if (ord[s.estTurn] !== seat) return { error: 'مش دورك' };
      const v = action.n;
      const max = s.call?.n ?? 13;
      if (!Number.isInteger(v) || v < 0 || v > max) return { error: 'اختار تقدير من صفر لـ' + max };
      const zeros = s.estimates.filter((e) => e === 0).length + (v === 0 ? 1 : 0);
      if (zeros > 2) return { error: 'مينفعش أكتر من اتنين على صفر' };
      const last = s.estTurn === ord.length - 1;
      if (last && s.estimates.reduce((a, b) => a + (b ?? 0), 0) + v === 13) return { error: 'المجموع ما يكونش ١٣ بالظبط، اختار رقم تاني' };
      const estimates = s.estimates.slice();
      estimates[seat] = v;
      const next = { ...s, estimates, estTurn: s.estTurn + 1, turn: ord[s.estTurn + 1] ?? null };
      if (action.trump !== undefined) {
        if (s.call || v < 8 || !validSuit(action.trump) || v <= (s.superCall?.n ?? 7)) return { error: 'السوبر كول لازم يكون ٨ أو أكتر وأعلى من اللي قبله' };
        next.superCall = { seat, n: v, trump: action.trump };
        next.trump = action.trump;
      }
      if (last) {
        next.phase = 'play';
        next.turn = ownerOf(next);
        next.leader = next.turn;
      }
      return { state: next };
    }
    if (s.phase === 'play') {
      if (action.t !== 'play') return { error: 'وقت اللعب' };
      if (s.turn !== seat) return { error: 'مش دورك' };
      return playCard(s, seat, action.card);
    }
    return { error: 'حركة مش معروفة' };
  },

  status(s, seats) {
    const nm = (i) => ((seats && seats[i] && seats[i].name) || ('لاعب ' + (i + 1)));
    if (s.result) return { text: s.result.tie ? 'تعادل' : nm(s.result.winners[0]) + ' كسب', over: true };
    if (s.phase === 'dash' || s.phase === 'bid') return { text: 'مزايدة · جولة ' + s.round, over: false };
    if (s.phase === 'est') return { text: 'تقدير · جولة ' + s.round + ' · حكم ' + trumpName(s.trump), over: false };
    if (s.phase === 'score') return { text: 'حساب · جولة ' + s.round, over: false };
    return { text: 'لعب · جولة ' + s.round + ' · حكم ' + trumpName(s.trump), over: false };
  }
};
export { PLAYERS as EPLAYERS, ROUNDS as EROUNDS, TRUMPS as ETRUMPS, SUITS, ownerOf, wizSeats, estOrder, scoreRound as _scoreRound };
