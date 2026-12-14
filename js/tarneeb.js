// طرنيب مصري: ٤ لاعبين، فريقين (٠+٢ ضد ١+٣)، ٥٢ كارت، مزايدة، طرنيب، ٤١ نقطة
const SUITS = ['S', 'H', 'D', 'C'];
const RANKS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
const TARGET = 41;
const teamOf = (seat) => seat % 2;

function rng(seed) {
  let s = seed || 1;
  return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
}

function deck() {
  const d = [];
  for (const s of SUITS) for (const r of RANKS) d.push({ r, s });
  return d;
}

function deal(seed) {
  const rand = rng(seed);
  const d = deck();
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const t = d[i]; d[i] = d[j]; d[j] = t;
  }
  const hands = [[], [], [], []];
  for (let i = 0; i < 52; i++) hands[i % 4].push(d[i]);
  for (const h of hands) h.sort((a, b) => (a.s === b.s ? b.r - a.r : a.s.localeCompare(b.s)));
  return hands;
}

const cardTxt = (c) => ({ S: '♠', H: '♥', D: '♦', C: '♣' }[c.s] + ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A' }[c.r] || c.r));
const sameCard = (a, b) => a && b && a.r === b.r && a.s === b.s;

function newRound(s, first) {
  const seed = (s.seed || 1) + 7919;
  return Object.assign({}, s, {
    seed, hands: deal(seed), phase: 'bid', turn: first, bids: [null, null, null, null],
    bidder: null, contract: null, trump: null, trick: [], leader: first, tricks: [0, 0], round: (s.round || 1), result: null
  });
}

function trickWinner(trick, trump) {
  const led = trick[0].card.s;
  const trumps = trick.filter((p) => p.card.s === trump);
  const pool = trumps.length ? trumps : trick.filter((p) => p.card.s === led);
  return pool.reduce((best, p) => (p.card.r > best.card.r ? p : best), pool[0]).seat;
}

function settleRound(s) {
  const bt = teamOf(s.bidder);
  const score = s.score.slice();
  const made = s.tricks[bt] >= s.contract;
  if (made) score[bt] += s.contract; else score[1 - bt] += s.contract;
  const done = score[0] >= TARGET || score[1] >= TARGET;
  const result = done ? { winner: score[0] >= TARGET ? 0 : 1, team: score[0] >= TARGET ? 0 : 1, why: 'وصل ' + TARGET } : null;
  const next = Object.assign({}, s, { score, result, lastRound: { contract: s.contract, bidder: s.bidder, tricks: s.tricks.slice(), made } });
  if (done) return next;
  const first = (s.bidder + 1) % 4;
  return newRound(Object.assign(next, { round: (s.round || 1) + 1 }), first);
}

export default {
  id: 'tarneeb',
  title: 'طرنيب',
  players: 4,
  maxPlayers: 4,
  fixedPlayers: 4,
  TARGET,

  init() {
    const seed = (Date.now() % 1000000) + 13;
    const base = { seed, hands: [[], [], [], []], phase: 'bid', turn: 0, bids: [null, null, null, null], bidder: null, contract: null, trump: null, trick: [], leader: 0, tricks: [0, 0], score: [0, 0], result: null, round: 1, n: 4, lastRound: null };
    return newRound(base, 0);
  },

  apply(s, action, seat) {
    if (!action) return { error: 'حركة غير معروفة' };
    if (action.t === 'rematch') {
      if (!s.result) return { error: 'الماتش لسه شغال' };
      const base = Object.assign({}, s, { score: [0, 0], round: 1, result: null, seed: (s.seed || 1) + 104729 });
      return { state: newRound(base, 0) };
    }
    if (s.result) return { error: 'الماتش خلص' };

    if (action.t === 'bid') {
      if (s.phase !== 'bid') return { error: 'المزايدة خلصت' };
      if (seat !== s.turn) return { error: 'مش دورك في المزايدة' };
      const n = Number(action.n);
      const high = Math.max(0, ...s.bids.map((b) => b || 0));
      if (n !== 0 && (!(n >= 2 && n <= 13) || n <= high)) return { error: 'المزايدة لازم تكون أعلى من ' + (high || 1) + ' وحتى ١٣' };
      const bids = s.bids.slice();
      bids[seat] = n;
      const done = bids.every((b) => b !== null);
      if (!done) return { state: Object.assign({}, s, { bids, turn: (seat + 1) % 4 }) };
      if (high === 0 && n === 0) {
        // الكل باص: توزيع جديد على نفس النقاط
        return { state: newRound(Object.assign({}, s, { seed: (s.seed || 1) + 3571 }), (s.turn + 1) % 4) };
      }
      const winner = bids.reduce((best, b, i) => ((b || 0) > (bids[best] || 0) ? i : best), 0);
      return { state: Object.assign({}, s, { bids, phase: 'trump', bidder: winner, contract: bids[winner], turn: winner }) };
    }

    if (action.t === 'trump') {
      if (s.phase !== 'trump') return { error: 'مش وقت اختيار الطرنيب' };
      if (seat !== s.bidder) return { error: 'الطرنيب بيختاره صاحب أعلى مزايدة' };
      if (SUITS.indexOf(action.suit) < 0) return { error: 'اختار نوع صحيح' };
      return { state: Object.assign({}, s, { phase: 'play', trump: action.suit, leader: s.bidder, turn: s.bidder, trick: [] }) };
    }

    if (action.t === 'play') {
      if (s.phase !== 'play') return { error: 'مش وقت اللعب' };
      if (seat !== s.turn) return { error: 'مش دورك' };
      const hand = s.hands[seat] || [];
      const idx = hand.findIndex((c) => sameCard(c, action.card));
      if (idx < 0) return { error: 'الكارت مش في إيدك' };
      const card = hand[idx];
      if (s.trick.length) {
        const led = s.trick[0].card.s;
        if (card.s !== led && hand.some((c) => c.s === led)) return { error: 'لازم تتبع النوع ' + led };
      }
      const hands = s.hands.map((h) => h.slice());
      hands[seat].splice(idx, 1);
      const trick = s.trick.concat([{ seat, card }]);
      if (trick.length < 4) return { state: Object.assign({}, s, { hands, trick, turn: (seat + 1) % 4 }) };
      const w = trickWinner(trick, s.trump);
      const tricks = s.tricks.slice();
      tricks[teamOf(w)] += 1;
      const next = Object.assign({}, s, { hands, trick: [], tricks, leader: w, turn: w, lastTrick: { winner: w, cards: trick } });
      if (hands[w].length === 0 || hands.every((h) => h.length === 0)) return { state: settleRound(next) };
      return { state: next };
    }

    return { error: 'حركة غير معروفة' };
  },

  status(s, seats) {
    const nm = (i) => ((seats && seats[i] && seats[i].name) || ('لاعب ' + (i + 1)));
    if (s.result) return { text: 'فريق ' + (s.result.winner + 1) + ' كسب الماتش', over: true, winner: s.result.winner };
    if (s.phase === 'bid') return { text: 'مزايدة · دور ' + nm(s.turn), over: false };
    if (s.phase === 'trump') return { text: nm(s.bidder) + ' مزاد ' + s.contract + ' · يختار الطرنيب', over: false };
    return { text: 'لعب · دور ' + nm(s.turn) + ' · الطرنيب ' + s.trump, over: false };
  },

  teamOf
};
export { teamOf, trickWinner, cardTxt, SUITS, TARGET };
