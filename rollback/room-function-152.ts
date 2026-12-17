// server/edge-room-main-rest.mjs
import { createClient } from "npm:@supabase/supabase-js@2";

// js/jasees.js
var WORDS = [
  "\u0642\u0647\u0648\u0629",
  "\u0634\u0645\u0633",
  "\u0628\u062D\u0631",
  "\u0645\u062F\u0631\u0633\u0629",
  "\u0645\u0648\u0628\u0627\u064A\u0644",
  "\u0639\u0631\u0628\u064A\u0629",
  "\u0634\u0627\u064A",
  "\u0642\u0645\u0631",
  "\u0645\u0637\u0628\u062E",
  "\u0633\u0641\u0631",
  "\u0645\u0633\u062A\u0634\u0641\u0649",
  "\u0645\u0644\u0639\u0628",
  "\u0643\u0648\u0631\u0629",
  "\u0645\u0637\u0631",
  "\u0635\u062D\u0631\u0627",
  "\u0646\u064A\u0644",
  "\u0641\u0637\u0627\u0631",
  "\u0645\u0648\u0644\u062F",
  "\u0634\u0627\u0631\u0639",
  "\u0628\u0644\u0643\u0648\u0646\u0629",
  "\u062A\u0644\u064A\u0641\u0632\u064A\u0648\u0646",
  "\u0645\u0641\u062A\u0627\u062D",
  "\u0634\u0646\u0637\u0629",
  "\u062C\u0632\u0645\u0629",
  "\u0633\u0627\u0639\u0629",
  "\u0645\u0631\u0627\u064A\u0629",
  "\u0633\u062C\u0627\u062F\u0629",
  "\u0644\u0645\u0628\u0629",
  "\u0643\u0648\u0628\u0627\u064A\u0629",
  "\u0637\u0628\u0642"
];
var ROUNDS = 3;
var PLAYERS = 6;
var DISCUSS_MS = 9e4;
function rng(seed2) {
  let s = seed2 || 1;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}
function newRound(s) {
  const seed2 = (s.seed || 1) + 4271;
  const rand = rng(seed2);
  const n = s.n || PLAYERS;
  const spy = Math.floor(rand() * n);
  const word = WORDS[Math.floor(rand() * WORDS.length)];
  return Object.assign({}, s, {
    seed: seed2,
    spy,
    word,
    phase: "discuss",
    votes: new Array(n).fill(null),
    roundStart: Date.now(),
    lastRound: null
  });
}
var jasees_default = {
  id: "jasees",
  title: "\u0627\u0644\u062C\u0627\u0633\u0648\u0633",
  players: PLAYERS,
  maxPlayers: PLAYERS,
  minPlayers: 3,
  ROUNDS,
  WORDS,
  init(opts) {
    const n = Math.max(3, Math.min(PLAYERS, opts && opts.players || PLAYERS));
    const base = { n, round: 1, scores: { spy: 0, crew: 0 }, result: null, seed: Date.now() % 1e6 + 29, lastRound: null, phase: "discuss", votes: [], spy: 0, word: WORDS[0], roundStart: Date.now() };
    return newRound(base);
  },
  view(s, seat2) {
    if (s.spy === seat2) return { spy: true, text: "\u0627\u0646\u062A \u0627\u0644\u062C\u0627\u0633\u0648\u0633 \u2014 \u0645\u0634 \u0639\u0627\u0631\u0641 \u0627\u0644\u0643\u0644\u0645\u0629\u060C \u0627\u0633\u0645\u0639 \u0643\u0644\u0627\u0645\u0647\u0645 \u0648\u062E\u0645\u0651\u0646" };
    return { spy: false, word: s.word, text: "\u0627\u0644\u0643\u0644\u0645\u0629: " + s.word };
  },
  apply(s, action, seat2) {
    if (!action) return { error: "\u062D\u0631\u0643\u0629 \u063A\u064A\u0631 \u0645\u0639\u0631\u0648\u0641\u0629" };
    const n = s.n || PLAYERS;
    if (action.t === "rematch") {
      if (!s.result) return { error: "\u0627\u0644\u0645\u0627\u062A\u0634 \u0644\u0633\u0647 \u0634\u063A\u0627\u0644" };
      return { state: this.init({ players: n }) };
    }
    if (s.result) return { error: "\u0627\u0644\u0645\u0627\u062A\u0634 \u062E\u0644\u0635" };
    if (action.t === "next") return this.next(s);
    if (action.t === "startvote") {
      if (s.phase !== "discuss") return { error: "\u0627\u0644\u062A\u0635\u0648\u064A\u062A \u0628\u062F\u0623 \u062E\u0644\u0627\u0635" };
      const left = Math.max(0, DISCUSS_MS - (Date.now() - (s.roundStart || 0)));
      if (left > 1500) return { error: "\u0644\u0633\u0647 \u0641\u064A \u0648\u0642\u062A \u0644\u0644\u0646\u0642\u0627\u0634\u060C \u0641\u0627\u0636\u0644 " + Math.ceil(left / 1e3) + " \u062B\u0627\u0646\u064A\u0629" };
      return { state: Object.assign({}, s, { phase: "vote", votes: new Array(n).fill(null) }) };
    }
    if (action.t === "vote") {
      if (s.phase !== "vote") return { error: "\u0645\u0634 \u0648\u0642\u062A \u0627\u0644\u062A\u0635\u0648\u064A\u062A" };
      const t = Number(action.target);
      if (!(t >= 0 && t < n)) return { error: "\u0627\u062E\u062A\u0631 \u0644\u0627\u0639\u0628" };
      if (t === seat2) return { error: "\u0645\u064A\u0646\u0641\u0639\u0634 \u062A\u0635\u0648\u0651\u062A \u0644\u0646\u0641\u0633\u0643" };
      const votes = s.votes.slice();
      if (votes[seat2] !== null) return { error: "\u0627\u0646\u062A \u0635\u0648\u0651\u062A\u062A \u062E\u0644\u0627\u0635" };
      votes[seat2] = t;
      const next = Object.assign({}, s, { votes });
      if (votes.every((v) => v !== null)) return { state: this.tally(next) };
      return { state: next };
    }
    return { error: "\u062D\u0631\u0643\u0629 \u063A\u064A\u0631 \u0645\u0639\u0631\u0648\u0641\u0629" };
  },
  tally(s) {
    const n = s.n || PLAYERS;
    const counts = new Array(n).fill(0);
    for (const v of s.votes) if (v !== null) counts[v] += 1;
    const top = Math.max(...counts);
    const tops = counts.map((c, i) => c === top ? i : -1).filter((i) => i >= 0);
    const out = tops.length === 1 ? tops[0] : null;
    const caught = out === s.spy;
    const scores = { spy: s.scores.spy + (caught ? 0 : 1), crew: s.scores.crew + (caught ? 1 : 0) };
    const done = s.round >= ROUNDS;
    const result = done ? { winner: scores.crew > scores.spy ? "crew" : scores.spy > scores.crew ? "spy" : null, tie: scores.crew === scores.spy, scores } : null;
    return Object.assign({}, s, {
      counts,
      phase: done ? "done" : "result",
      scores,
      result,
      lastRound: { out, spy: s.spy, caught, word: s.word, tie: tops.length > 1 }
    });
  },
  status(s, seats) {
    const nm = (i) => seats && seats[i] && seats[i].name || "\u0644\u0627\u0639\u0628 " + (i + 1);
    if (s.result) return { text: s.result.tie ? "\u062A\u0639\u0627\u062F\u0644" : s.result.winner === "crew" ? "\u0627\u0644\u0644\u0627\u0639\u0628\u064A\u0646 \u0643\u0633\u0628\u0648\u0627" : "\u0627\u0644\u062C\u0627\u0633\u0648\u0633 \u0643\u0633\u0628", over: true };
    if (s.phase === "discuss") return { text: "\u0646\u0642\u0627\u0634 \xB7 \u062C\u0648\u0644\u0629 " + s.round, over: false };
    if (s.phase === "vote") return { text: "\u062A\u0635\u0648\u064A\u062A \xB7 \u062C\u0648\u0644\u0629 " + s.round, over: false };
    return { text: "\u0627\u0644\u0646\u062A\u064A\u062C\u0629 \xB7 \u062C\u0648\u0644\u0629 " + s.round, over: false };
  },
  next(s) {
    if (s.phase !== "result") return { error: "\u0627\u0644\u062C\u0648\u0644\u0629 \u0644\u0633\u0647 \u0645\u0627 \u062E\u0644\u0635\u062A\u0634" };
    if (s.round >= ROUNDS) return { error: "\u0627\u0644\u0645\u0627\u062A\u0634 \u062E\u0644\u0635" };
    return { state: newRound(Object.assign({}, s, { round: s.round + 1 })) };
  }
};

// js/estmish.js
var PLAYERS2 = 4;
var ROUNDS2 = 12;
var TRUMPS = [-1, 3, 2, 1, 0];
var SUITS = ["\u2663", "\u2666", "\u2665", "\u2660"];
var trumpName = (t) => t < 0 ? "\u0635\u0646\u0632" : SUITS[t];
var seed = 12345;
var rnd = () => {
  seed = Math.imul(seed, 1103515245) + 12345 & 2147483647;
  return seed / 2147483647;
};
var shuffle = (a) => {
  const x = a.slice();
  for (let i = x.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const t = x[i];
    x[i] = x[j];
    x[j] = t;
  }
  return x;
};
var deck = () => {
  const d = [];
  for (let s = 0; s < 4; s++) for (let r = 2; r <= 14; r++) d.push({ r, s });
  return d;
};
function deal(s) {
  seed = (s.seed || 1) + s.round * 7919 + s.redeals * 433;
  const d = shuffle(deck());
  const hands = [];
  for (let i = 0; i < PLAYERS2; i++) hands.push(d.slice(i * 13, i * 13 + 13).sort((a, b) => a.s - b.s || b.r - a.r));
  return hands;
}
var orderFrom = (start) => [0, 1, 2, 3].map((i) => (start + i) % PLAYERS2);
var estOrder = (s) => orderFrom(((s.call?.seat ?? s.dealer) + 1) % PLAYERS2).filter((p) => p !== s.call?.seat && !s.dash?.[p]);
var trumpWeight = (trump) => trump < 0 ? 4 : trump;
var bidValue = (n, trump) => n * 5 + trumpWeight(trump);
var validSuit = (trump) => Number.isInteger(trump) && trump >= -1 && trump <= 3;
var dealerOrder = (s) => orderFrom((s.dealer + 1) % PLAYERS2);
function startRound(s, round, dealer, scores, mult, redeals = 0, fixed = false) {
  const base = {
    n: PLAYERS2,
    round,
    dealer,
    trump: -1,
    phase: fixed ? "est" : "dash",
    redeals,
    dash: [false, false, false, false],
    passed: [false, false, false, false],
    call: null,
    superCall: null,
    estimates: new Array(PLAYERS2).fill(null),
    estTurn: 0,
    tricks: new Array(PLAYERS2).fill(0),
    trick: [],
    leader: null,
    turn: null,
    scores: scores || new Array(PLAYERS2).fill(0),
    mult: mult || 1,
    seed: s && s.seed || Math.floor(Math.random() * 9e4) + 7,
    last: null,
    result: null
  };
  base.hands = deal(base);
  base.turn = estOrder(base)[0];
  return base;
}
function ownerOf(s) {
  if (s.call) return s.call.seat;
  const ord = estOrder(s);
  let best = -1, owner = null;
  for (const seat2 of ord) {
    const e = s.estimates[seat2];
    if (e === null) continue;
    if (e > best) {
      best = e;
      owner = seat2;
    }
  }
  return owner;
}
var wizSeats = (s) => {
  const owner = ownerOf(s);
  if (owner === null) return [];
  const v = s.estimates[owner];
  return s.estimates.map((e, i) => e === v && i !== owner ? i : -1).filter((i) => i >= 0);
};
function scoreRound(s) {
  const ord = estOrder(s);
  const lastSeat = ord[ord.length - 1];
  const sum = s.estimates.reduce((a, b) => a + (b || 0), 0);
  const diff = Math.abs(sum - 13);
  const risk = diff <= 1 ? 0 : diff <= 3 ? 1 : diff <= 5 ? 2 : 3;
  const owner = ownerOf(s);
  const wizs = wizSeats(s);
  const exact = s.estimates.map((e, i) => e === s.tricks[i] ? i : -1).filter((i) => i >= 0);
  const miss = s.estimates.map((e, i) => e !== s.tricks[i] ? i : -1).filter((i) => i >= 0);
  const delta = new Array(PLAYERS2).fill(0);
  const sa3ayda = exact.length === 0;
  if (!sa3ayda) {
    for (let i = 0; i < PLAYERS2; i++) {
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
  const done = s.round >= ROUNDS2;
  const best = Math.max(...scores);
  const winners = scores.map((v, i) => v === best ? i : -1).filter((i) => i >= 0);
  return Object.assign({}, s, {
    phase: done ? "done" : "score",
    scores,
    mult,
    delta,
    last: { sum, diff, risk, owner, wizs, exact, miss, sa3ayda, trump: s.trump, estimates: s.estimates.slice(), tricks: s.tricks.slice() },
    result: done ? { winners, tie: winners.length > 1, scores, why: winners.length > 1 ? "\u062A\u0639\u0627\u062F\u0644" : null } : null
  });
}
function playCard(s, seat2, card) {
  if (!card || typeof card.r !== "number" || typeof card.s !== "number") return { error: "\u0648\u0631\u0642\u0629 \u063A\u0644\u0637" };
  const hand = s.hands[seat2] || [];
  const idx = hand.findIndex((c) => c.r === card.r && c.s === card.s);
  if (idx < 0) return { error: "\u0627\u0644\u0648\u0631\u0642\u0629 \u0645\u0634 \u0641\u064A \u0625\u064A\u062F\u0643" };
  card = hand[idx];
  const lead = s.trick.length ? s.trick[0].card.s : null;
  if (lead !== null && card.s !== lead && hand.some((c) => c.s === lead)) return { error: "\u0644\u0627\u0632\u0645 \u062A\u062A\u0628\u0639 \u0627\u0644\u0633\u0646\u0641" };
  const hands = s.hands.map((h, i) => i === seat2 ? h.filter((_, k) => k !== idx) : h);
  const trick = s.trick.concat([{ seat: seat2, card }]);
  const next = Object.assign({}, s, { hands, trick, last: { played: card, by: seat2 } });
  if (trick.length < PLAYERS2) {
    next.turn = (seat2 + 1) % PLAYERS2;
    return { state: next };
  }
  const trump = s.trump;
  const pool = trick.filter((t) => t.card.s === trump);
  const cands = pool.length ? pool : trick.filter((t) => t.card.s === lead);
  const win = cands.reduce((a, b) => b.card.r > a.card.r ? b : a);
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
var estmish_default = {
  id: "estmish",
  title: "\u0627\u0633\u062A\u0645\u064A\u0634",
  players: PLAYERS2,
  maxPlayers: PLAYERS2,
  fixedPlayers: PLAYERS2,
  ROUNDS: ROUNDS2,
  TRUMPS,
  init(opts) {
    const st = startRound({ seed: opts?.seed ?? Math.floor(Math.random() * 2147483647) }, 1, opts?.dealer ?? Math.floor(Math.random() * 4), null, 1, 0, opts?.fixed === true);
    return st;
  },
  apply(s, action, seat2) {
    if (!action) return { error: "\u062D\u0631\u0643\u0629 \u0645\u0634 \u0645\u0639\u0631\u0648\u0641\u0629" };
    if (s.result) {
      if (action.t === "rematch") return { state: this.init({ seed: Math.floor(Math.random() * 9e4) + 7 }) };
      return { error: "\u0627\u0644\u0645\u0627\u062A\u0634 \u062E\u0644\u0635" };
    }
    if (action.t === "next") {
      if (s.phase !== "score") return { error: "\u0627\u0644\u062C\u0648\u0644\u0629 \u0644\u0633\u0647 \u0645\u0627 \u062E\u0644\u0635\u062A\u0634" };
      const st = startRound(s, s.round + 1, (s.dealer + 1) % PLAYERS2, s.scores, s.mult);
      return { state: st };
    }
    if (s.phase === "dash") {
      if (action.t !== "dash" || typeof action.take !== "boolean" || s.turn !== seat2) return { error: "\u0645\u0634 \u062F\u0648\u0631\u0643 \u0644\u0625\u0639\u0644\u0627\u0646 \u0627\u0644\u062F\u0627\u0634 \u0643\u0648\u0644" };
      if (action.take && s.dash.filter(Boolean).length >= 2) return { error: "\u0627\u0644\u062F\u0627\u0634 \u0643\u0648\u0644 \u0644\u0644\u0627\u0639\u0628\u064A\u0646 \u0628\u0627\u0644\u0643\u062A\u064A\u0631" };
      const dash = s.dash.slice();
      dash[seat2] = action.take;
      const order = dealerOrder(s);
      const after = order.indexOf(seat2) + 1;
      return { state: { ...s, dash, ...after < 4 ? { turn: order[after] } : { phase: "bid", turn: order.find((p) => !dash[p]) } } };
    }
    if (s.phase === "bid") {
      if (s.turn !== seat2 || action.t !== "bid" && action.t !== "pass") return { error: "\u0645\u0634 \u062F\u0648\u0631\u0643 \u0641\u064A \u0627\u0644\u0645\u0632\u0627\u064A\u062F\u0629" };
      let call = s.call;
      const passed = s.passed.slice();
      if (action.t === "pass") passed[seat2] = true;
      else {
        const { n, trump } = action;
        if (!Number.isInteger(n) || n < 4 || n > 13 || !validSuit(trump)) return { error: "\u0627\u062E\u062A\u0627\u0631 \u062D\u0643\u0645 \u0648\u0643\u0648\u0644 \u0645\u0646 \u0664 \u0644\u0640\u0661\u0663" };
        if (call && bidValue(n, trump) <= bidValue(call.n, call.trump)) return { error: "\u0627\u0644\u0645\u0632\u0627\u064A\u062F\u0629 \u0644\u0627\u0632\u0645 \u062A\u0643\u0648\u0646 \u0623\u0639\u0644\u0649 \u0645\u0646 \u0627\u0644\u0643\u0648\u0644 \u0627\u0644\u062D\u0627\u0644\u064A" };
        call = { seat: seat2, n, trump };
      }
      const turn = orderFrom((seat2 + 1) % 4).find((p) => !s.dash[p] && !passed[p] && p !== call?.seat);
      if (turn !== void 0) return { state: { ...s, passed, call, turn } };
      if (!call) {
        const redeals = s.redeals + 1;
        return { state: startRound(s, s.round, s.dealer, s.scores, s.mult, redeals, redeals >= 3) };
      }
      const estimates = s.dash.map((d, p) => d ? 0 : p === call.seat ? call.n : null);
      const next = { ...s, passed, call, estimates, trump: call.trump, estTurn: 0, phase: "est" };
      next.turn = estOrder(next)[0];
      return { state: next };
    }
    if (s.phase === "est") {
      if (action.t !== "est") return { error: "\u0648\u0642\u062A \u0627\u0644\u062A\u0642\u062F\u064A\u0631" };
      const ord = estOrder(s);
      if (ord[s.estTurn] !== seat2) return { error: "\u0645\u0634 \u062F\u0648\u0631\u0643" };
      const v = action.n;
      const max = s.call?.n ?? 13;
      if (!Number.isInteger(v) || v < 0 || v > max) return { error: "\u0627\u062E\u062A\u0627\u0631 \u062A\u0642\u062F\u064A\u0631 \u0645\u0646 \u0635\u0641\u0631 \u0644\u0640" + max };
      const zeros = s.estimates.filter((e) => e === 0).length + (v === 0 ? 1 : 0);
      if (zeros > 2) return { error: "\u0645\u064A\u0646\u0641\u0639\u0634 \u0623\u0643\u062A\u0631 \u0645\u0646 \u0627\u062A\u0646\u064A\u0646 \u0639\u0644\u0649 \u0635\u0641\u0631" };
      const last = s.estTurn === ord.length - 1;
      if (last && s.estimates.reduce((a, b) => a + (b ?? 0), 0) + v === 13) return { error: "\u0627\u0644\u0645\u062C\u0645\u0648\u0639 \u0645\u0627 \u064A\u0643\u0648\u0646\u0634 \u0661\u0663 \u0628\u0627\u0644\u0638\u0628\u0637\u060C \u0627\u062E\u062A\u0627\u0631 \u0631\u0642\u0645 \u062A\u0627\u0646\u064A" };
      const estimates = s.estimates.slice();
      estimates[seat2] = v;
      const next = { ...s, estimates, estTurn: s.estTurn + 1, turn: ord[s.estTurn + 1] ?? null };
      if (action.trump !== void 0) {
        if (s.call || v < 8 || !validSuit(action.trump) || v <= (s.superCall?.n ?? 7)) return { error: "\u0627\u0644\u0633\u0648\u0628\u0631 \u0643\u0648\u0644 \u0644\u0627\u0632\u0645 \u064A\u0643\u0648\u0646 \u0668 \u0623\u0648 \u0623\u0643\u062A\u0631 \u0648\u0623\u0639\u0644\u0649 \u0645\u0646 \u0627\u0644\u0644\u064A \u0642\u0628\u0644\u0647" };
        next.superCall = { seat: seat2, n: v, trump: action.trump };
        next.trump = action.trump;
      }
      if (last) {
        next.phase = "play";
        next.turn = ownerOf(next);
        next.leader = next.turn;
      }
      return { state: next };
    }
    if (s.phase === "play") {
      if (action.t !== "play") return { error: "\u0648\u0642\u062A \u0627\u0644\u0644\u0639\u0628" };
      if (s.turn !== seat2) return { error: "\u0645\u0634 \u062F\u0648\u0631\u0643" };
      return playCard(s, seat2, action.card);
    }
    return { error: "\u062D\u0631\u0643\u0629 \u0645\u0634 \u0645\u0639\u0631\u0648\u0641\u0629" };
  },
  status(s, seats) {
    const nm = (i) => seats && seats[i] && seats[i].name || "\u0644\u0627\u0639\u0628 " + (i + 1);
    if (s.result) return { text: s.result.tie ? "\u062A\u0639\u0627\u062F\u0644" : nm(s.result.winners[0]) + " \u0643\u0633\u0628", over: true };
    if (s.phase === "dash" || s.phase === "bid") return { text: "\u0645\u0632\u0627\u064A\u062F\u0629 \xB7 \u062C\u0648\u0644\u0629 " + s.round, over: false };
    if (s.phase === "est") return { text: "\u062A\u0642\u062F\u064A\u0631 \xB7 \u062C\u0648\u0644\u0629 " + s.round + " \xB7 \u062D\u0643\u0645 " + trumpName(s.trump), over: false };
    if (s.phase === "score") return { text: "\u062D\u0633\u0627\u0628 \xB7 \u062C\u0648\u0644\u0629 " + s.round, over: false };
    return { text: "\u0644\u0639\u0628 \xB7 \u062C\u0648\u0644\u0629 " + s.round + " \xB7 \u062D\u0643\u0645 " + trumpName(s.trump), over: false };
  }
};

// server/categories-match.mjs
var LENGTHS = Object.freeze([10, 15, 20]);
var answerKey = (input) => String(input || "").normalize("NFKC").replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/gu, "").replace(/[أإآٱ]/gu, "\u0627").replace(/\s+/gu, " ").trim().toLowerCase();
function startCategories({ players, length, prompts, host = 0 }) {
  if (!LENGTHS.includes(length) || !Number.isInteger(players) || players < 2 || players > 6 || !Array.isArray(prompts) || prompts.length !== length) throw new Error("INVALID_MATCH");
  if (!Number.isInteger(host) || host < 0 || host >= players) throw new Error("INVALID_HOST");
  if (prompts.some((p) => typeof p?.category !== "string" || !p.category.trim() || Array.from(answerKey(p.letter)).length !== 1)) throw new Error("INVALID_PROMPTS");
  return {
    n: players,
    host,
    length,
    prompts: prompts.map((p) => ({ letter: p.letter, category: p.category })),
    question: 1,
    phase: "answer",
    scores: Array(players).fill(0),
    used: Array.from({ length: players }, () => []),
    picks: Array(players).fill(null),
    entries: Array(players).fill(null),
    last: null,
    result: null
  };
}
function seat(s, i) {
  if (!Number.isInteger(i) || i < 0 || i >= s.n) throw new Error("NOT_A_PLAYER");
}
function review(s, knownFlags2 = null) {
  const count = /* @__PURE__ */ new Map();
  for (const entry of s.entries) if (entry?.key) count.set(entry.key, (count.get(entry.key) || 0) + 1);
  return s.entries.map((entry, i) => {
    const duplicate = !!entry?.key && count.get(entry.key) > 1;
    const starts = !!entry?.key && entry.key.startsWith(answerKey(s.prompts[s.question - 1].letter));
    const known = entry?.known === true || knownFlags2?.[i] === true;
    return {
      seat: i,
      answer: entry?.answer ?? "",
      points: s.picks[i],
      duplicate,
      starts,
      known,
      needsReview: starts && !duplicate,
      needsHost: starts && !duplicate && !known
    };
  });
}
function categoriesAction(s, i, action) {
  seat(s, i);
  if (!action || s.phase !== "answer") throw new Error("NOT_ANSWERING");
  const { t, points, answer } = action;
  if (s.entries[i] !== null) throw new Error("ALREADY_SUBMITTED");
  if (t === "pick" || t === "pickAndSubmit") {
    if (s.picks[i] !== null) throw new Error("ALREADY_PICKED");
    if (!Number.isInteger(points) || points < 1 || points > s.length) throw new Error("INVALID_POINTS");
    if (s.used[i].includes(points)) throw new Error("POINTS_ALREADY_USED");
    s = { ...s, picks: s.picks.map((v, j) => j === i ? points : v), used: s.used.map((v, j) => j === i ? v.concat(points) : v) };
    if (t === "pick") return s;
  }
  if (t !== "submit" && t !== "pickAndSubmit") throw new Error("INVALID_ACTION");
  if (s.picks[i] === null) throw new Error("PICK_POINTS_FIRST");
  if (typeof answer !== "string" || Array.from(answer).length > 60 || !answerKey(answer)) throw new Error("INVALID_ANSWER");
  const entries = s.entries.map((v, j) => j === i ? { answer: answer.trim(), key: answerKey(answer) } : v);
  return { ...s, entries, phase: entries.every(Boolean) ? "review" : "answer" };
}
function categoriesReview(s, known = null) {
  if (s.phase !== "review") throw new Error("ROUND_NOT_READY");
  return review(s, Array.isArray(known) ? known.map((v) => v === true) : null);
}
function resolveCategories(s, judgments, { known = null, judge = null } = {}) {
  if (judge !== null && judge !== s.host) throw new Error("NOT_THE_HOST");
  const knownFlags2 = Array.isArray(known) ? known.map((v) => v === true) : null;
  const reviewed = categoriesReview(s, knownFlags2);
  const pending = reviewed.map((r, i) => r.needsReview && !(knownFlags2?.[i] === true));
  if (!Array.isArray(judgments) || judgments.length !== s.n || reviewed.some((r, i) => pending[i] && typeof judgments[i] !== "boolean")) throw new Error("UNREVIEWED_ANSWER");
  const results = reviewed.map((r, i) => {
    const accepted = pending[i] ? judgments[i] === true : r.needsReview;
    return { ...r, awarded: accepted ? r.points : 0, accepted };
  });
  const scores = s.scores.map((n, i) => n + results[i].awarded);
  const done = s.question === s.length;
  return {
    ...s,
    scores,
    phase: done ? "done" : "result",
    last: { question: s.question, prompt: s.prompts[s.question - 1], results },
    result: done ? { winners: scores.flatMap((n, i) => n === Math.max(...scores) ? [i] : []) } : null
  };
}
function nextCategories(s) {
  if (s.phase !== "result") throw new Error("NO_NEXT_QUESTION");
  return { ...s, question: s.question + 1, phase: "answer", picks: Array(s.n).fill(null), entries: Array(s.n).fill(null), last: null };
}

// server/categories-words.mjs
var WORDS2 = {
  "\u0627\u0633\u0645": `\u0623\u062D\u0645\u062F \u0645\u062D\u0645\u062F \u0645\u062D\u0645\u0648\u062F \u0645\u0635\u0637\u0641\u0649 \u0625\u0628\u0631\u0627\u0647\u064A\u0645 \u064A\u0648\u0633\u0641 \u0639\u0645\u0631 \u062E\u0627\u0644\u062F \u0637\u0627\u0631\u0642 \u0633\u0627\u0645\u064A \u0647\u0634\u0627\u0645 \u0648\u0644\u064A\u062F \u0634\u0631\u064A\u0641 \u0639\u0627\u062F\u0644
    \u0633\u0639\u064A\u062F \u062D\u0633\u0646 \u062D\u0633\u064A\u0646 \u0639\u0644\u064A \u0641\u0627\u0637\u0645\u0629 \u0639\u0627\u0626\u0634\u0629 \u0645\u0631\u064A\u0645 \u0632\u064A\u0646\u0628 \u062E\u062F\u064A\u062C\u0629 \u0633\u0644\u0645\u0649 \u0646\u0648\u0631\u0647\u0627\u0646 \u0647\u0646\u062F \u062F\u0627\u0644\u064A\u0627 \u0631\u0627\u0646\u064A\u0627 \u0645\u064A \u0645\u0646\u0649
    \u064A\u0627\u0633\u0645\u064A\u0646 \u0634\u064A\u0645\u0627\u0621 \u0625\u064A\u0645\u0627\u0646 \u0623\u0645\u0644 \u0633\u0627\u0631\u0629 \u0647\u0628\u0629 \u0646\u0627\u062F\u064A\u0629 \u0644\u064A\u0644\u0649 \u0633\u0639\u0627\u062F \u0633\u0645\u064A\u0631\u0629 \u0646\u062C\u0644\u0627\u0621 \u0631\u062D\u0627\u0628 \u0635\u0641\u0627\u0621 \u0648\u0641\u0627\u0621 \u0623\u0633\u0645\u0627\u0621
    \u0643\u0631\u064A\u0645 \u0639\u0645\u0631\u0648 \u0623\u0646\u0633 \u0632\u064A\u0627\u062F \u064A\u0627\u0633\u064A\u0646 \u062D\u0627\u062A\u0645 \u0631\u0627\u0645\u064A \u062A\u0627\u0645\u0631 \u0634\u0627\u062F\u064A \u0628\u0627\u0633\u0645 \u062C\u0645\u0627\u0644 \u0643\u0645\u0627\u0644 \u0646\u0628\u064A\u0644 \u0631\u0623\u0641\u062A \u0639\u0627\u0637\u0641 \u0633\u0627\u0645\u062D
    \u0645\u0627\u062C\u062F \u0641\u0627\u062F\u064A \u0645\u0631\u0648\u0627\u0646 \u0631\u0645\u0632\u064A \u0639\u0635\u0627\u0645 \u0647\u0627\u0646\u064A \u0623\u0634\u0631\u0641 \u0639\u0645\u0627\u062F \u0635\u0644\u0627\u062D \u0641\u062A\u062D\u064A \u0645\u062C\u062F\u064A \u0639\u0627\u064A\u062F\u0629 \u0633\u0646\u0627\u0621 \u0639\u0644\u064A\u0627\u0621 \u0646\u0647\u0649`,
  "\u062D\u064A\u0648\u0627\u0646": `\u0623\u0633\u062F \u0646\u0645\u0631 \u0641\u0647\u062F \u0630\u0626\u0628 \u062B\u0639\u0644\u0628 \u062F\u0628 \u0642\u0631\u062F \u0641\u064A\u0644 \u0632\u0631\u0627\u0641\u0629 \u062D\u0635\u0627\u0646 \u062D\u0645\u0627\u0631 \u062C\u0645\u0644 \u062E\u0631\u0648\u0641 \u0645\u0627\u0639\u0632 \u0628\u0642\u0631\u0629 \u062C\u0627\u0645\u0648\u0633
    \u0643\u0644\u0628 \u0642\u0637 \u0623\u0631\u0646\u0628 \u0641\u0623\u0631 \u0633\u0646\u062C\u0627\u0628 \u063A\u0632\u0627\u0644 \u062E\u0646\u0632\u064A\u0631 \u062F\u064A\u0643 \u062F\u062C\u0627\u062C\u0629 \u0628\u0637\u0629 \u0623\u0648\u0632\u0629 \u062D\u0645\u0627\u0645\u0629 \u0639\u0635\u0641\u0648\u0631 \u063A\u0631\u0627\u0628 \u0635\u0642\u0631 \u0646\u0633\u0631 \u0628\u0648\u0645
    \u062A\u0645\u0633\u0627\u062D \u062B\u0639\u0628\u0627\u0646 \u0633\u0644\u062D\u0641\u0627\u0629 \u0636\u0641\u062F\u0639 \u0633\u0645\u0643\u0629 \u0642\u0631\u0634 \u062F\u0644\u0641\u064A\u0646 \u062D\u0648\u062A \u0623\u062E\u0637\u0628\u0648\u0637 \u062C\u0645\u0628\u0631\u064A \u0643\u0627\u0628\u0648\u0631\u064A\u0627 \u0646\u0645\u0644\u0629 \u0646\u062D\u0644\u0629 \u0630\u0628\u0627\u0628\u0629
    \u0628\u0639\u0648\u0636\u0629 \u0639\u0646\u0643\u0628\u0648\u062A \u0639\u0642\u0631\u0628 \u0635\u0631\u0635\u0648\u0631 \u0641\u0631\u0627\u0634\u0629 \u062C\u0631\u0627\u062F\u0629 \u062E\u0641\u0627\u0634 \u0642\u0646\u0641\u0630 \u0648\u0639\u0644 \u0636\u0628\u0639 \u0643\u0631\u0643\u062F\u0646 \u0641\u0631\u0633 \u0646\u0647\u0631
    \u0642\u0637\u0629 \u0643\u0644\u0628\u0629 \u0639\u0635\u0641\u0648\u0631\u0629 \u0646\u0645\u0644\u0647 \u0646\u062D\u0645\u0644\u0647 \u0639\u0646\u0643\u0628\u0648\u062A`,
  "\u0646\u0628\u0627\u062A": `\u0634\u062C\u0631\u0629 \u0646\u062E\u0644\u0629 \u0648\u0631\u062F\u0629 \u064A\u0627\u0633\u0645\u064A\u0646 \u0641\u0644 \u0632\u0647\u0631\u0629 \u0628\u0631\u062A\u0642\u0627\u0644 \u0644\u064A\u0645\u0648\u0646 \u0645\u0627\u0646\u062C\u0648 \u0645\u0648\u0632 \u062A\u0641\u0627\u062D \u0639\u0646\u0628 \u062A\u064A\u0646 \u0631\u0645\u0627\u0646 \u062C\u0648\u0627\u0641\u0629
    \u0641\u0631\u0627\u0648\u0644\u0629 \u0628\u0637\u064A\u062E \u0634\u0645\u0627\u0645 \u062E\u064A\u0627\u0631 \u0637\u0645\u0627\u0637\u0645 \u0628\u0627\u0645\u064A\u0629 \u0628\u0635\u0644 \u062B\u0648\u0645 \u062C\u0632\u0631 \u0641\u062C\u0644 \u0628\u0637\u0627\u0637\u0633 \u0643\u0648\u0633\u0629 \u0628\u0627\u0630\u0646\u062C\u0627\u0646 \u0641\u0644\u0641\u0644 \u0634\u0637\u0629
    \u0639\u062F\u0633 \u0641\u0648\u0644 \u062D\u0645\u0635 \u0642\u0645\u062D \u0634\u0639\u064A\u0631 \u0623\u0631\u0632 \u0630\u0631\u0629 \u0642\u0637\u0646 \u0642\u0635\u0628 \u0628\u0631\u0633\u064A\u0645 \u0646\u0639\u0646\u0627\u0639 \u0634\u0628\u062A \u0643\u0632\u0628\u0631\u0629 \u0628\u0642\u062F\u0648\u0646\u0633 \u0631\u064A\u062D\u0627\u0646 \u062D\u0628\u0642
    \u0635\u0628\u0627\u0631 \u0633\u0646\u0637 \u0643\u0627\u0641\u0648\u0631 \u0635\u0641\u0635\u0627\u0641 \u062A\u0648\u062A \u0632\u064A\u062A\u0648\u0646 \u0639\u0646\u0628 \u062A\u0641\u0627\u062D \u062E\u0633 \u0633\u0628\u0627\u0646\u062E \u0645\u0644\u0648\u062E\u064A\u0629 \u0642\u0631\u0646\u0628\u064A\u0637 \u0643\u0631\u0646\u0628 \u0644\u0641\u062A
    \u0634\u062C\u0631 \u0632\u0631\u0639 \u062D\u0634\u064A\u0634`,
  "\u062C\u0645\u0627\u062F": `\u0643\u0631\u0633\u064A \u062A\u0631\u0627\u0628\u064A\u0632\u0629 \u0633\u0631\u064A\u0631 \u062F\u0648\u0644\u0627\u0628 \u0628\u0627\u0628 \u0634\u0628\u0627\u0643 \u0645\u0641\u062A\u0627\u062D \u0642\u0644\u0645 \u0643\u0631\u0627\u0633\u0629 \u0643\u062A\u0627\u0628 \u0643\u0648\u0628 \u0637\u0628\u0642 \u0645\u0639\u0644\u0642\u0629 \u0633\u0643\u064A\u0646\u0629
    \u0634\u0648\u0643\u0629 \u0637\u0646\u062C\u0631\u0629 \u062D\u0644\u0629 \u062A\u0644\u0627\u062C\u0629 \u063A\u0633\u0627\u0644\u0629 \u062A\u0644\u064A\u0641\u0632\u064A\u0648\u0646 \u0631\u0627\u062F\u064A\u0648 \u062A\u0644\u064A\u0641\u0648\u0646 \u0645\u0648\u0628\u0627\u064A\u0644 \u0644\u0627\u0628 \u062A\u0648\u0628 \u0645\u0631\u0648\u062D\u0629 \u062A\u0643\u064A\u064A\u0641 \u0644\u0645\u0628\u0629
    \u0633\u0627\u0639\u0629 \u0645\u0631\u0627\u064A\u0629 \u0634\u0646\u0637\u0629 \u062C\u0632\u0645\u0629 \u0634\u0628\u0634\u0628 \u0641\u0627\u0646\u0644\u0629 \u0628\u0646\u0637\u0644\u0648\u0646 \u062C\u0627\u0643\u064A\u062A \u0637\u0627\u0642\u064A\u0629 \u0643\u0627\u0628 \u0633\u0644\u0633\u0644\u0629 \u062E\u0627\u062A\u0645 \u0633\u0627\u0639\u0629 \u0645\u062D\u0641\u0638\u0629
    \u0641\u0644\u0648\u0633 \u0643\u064A\u0633 \u0634\u0645\u0627\u0639\u0629 \u0645\u0643\u0646\u0633\u0629 \u0633\u062C\u0627\u062F\u0629 \u0633\u062A\u0627\u0631\u0629 \u0645\u062E\u062F\u0629 \u0628\u0637\u0627\u0646\u064A\u0629 \u0643\u0648\u0628\u0627\u064A\u0629 \u0643\u0628\u0627\u064A\u0629 \u0637\u0628\u0642 \u0635\u064A\u0646\u064A\u0629 \u0634\u0648\u0643\u0629
    \u0639\u0631\u0628\u064A\u0629 \u0645\u0648\u062A\u0648\u0633\u064A\u0643\u0644 \u0639\u062C\u0644\u0629 \u062A\u0643\u0633\u0649 \u0645\u064A\u0643\u0631\u0648\u0628\u0627\u0635 \u0633\u0644\u0645 \u0645\u0641\u062A\u0627\u062D \u0634\u0627\u0643\u0648\u0634 \u0645\u0633\u0637\u0631\u0629 \u0645\u0642\u0635 \u062F\u0628\u0627\u0633\u0629`,
  "\u0628\u0644\u062F": `\u0645\u0635\u0631 \u0627\u0644\u0633\u0648\u062F\u0627\u0646 \u0644\u064A\u0628\u064A\u0627 \u062A\u0648\u0646\u0633 \u0627\u0644\u062C\u0632\u0627\u0626\u0631 \u0627\u0644\u0645\u063A\u0631\u0628 \u0645\u0648\u0631\u064A\u062A\u0627\u0646\u064A\u0627 \u0627\u0644\u0633\u0639\u0648\u062F\u064A\u0629 \u0627\u0644\u064A\u0645\u0646 \u0639\u0645\u0627\u0646 \u0627\u0644\u0625\u0645\u0627\u0631\u0627\u062A
    \u0642\u0637\u0631 \u0627\u0644\u0628\u062D\u0631\u064A\u0646 \u0627\u0644\u0643\u0648\u064A\u062A \u0627\u0644\u0639\u0631\u0627\u0642 \u0633\u0648\u0631\u064A\u0627 \u0644\u0628\u0646\u0627\u0646 \u0627\u0644\u0623\u0631\u062F\u0646 \u0641\u0644\u0633\u0637\u064A\u0646 \u062A\u0631\u0643\u064A\u0627 \u0625\u064A\u0631\u0627\u0646 \u0627\u0644\u064A\u0648\u0646\u0627\u0646 \u0625\u064A\u0637\u0627\u0644\u064A\u0627
    \u0641\u0631\u0646\u0633\u0627 \u0625\u0633\u0628\u0627\u0646\u064A\u0627 \u0623\u0644\u0645\u0627\u0646\u064A\u0627 \u0625\u0646\u062C\u0644\u062A\u0631\u0627 \u0628\u0631\u064A\u0637\u0627\u0646\u064A\u0627 \u0631\u0648\u0633\u064A\u0627 \u0627\u0644\u0635\u064A\u0646 \u0627\u0644\u064A\u0627\u0628\u0627\u0646 \u0627\u0644\u0647\u0646\u062F \u0628\u0627\u0643\u0633\u062A\u0627\u0646 \u0625\u0646\u062F\u0648\u0646\u064A\u0633\u064A\u0627
    \u0627\u0644\u0628\u0631\u0627\u0632\u064A\u0644 \u0627\u0644\u0623\u0631\u062C\u0646\u062A\u064A\u0646 \u0627\u0644\u0645\u0643\u0633\u064A\u0643 \u0643\u0646\u062F\u0627 \u0623\u0645\u0631\u064A\u0643\u0627 \u0623\u0633\u062A\u0631\u0627\u0644\u064A\u0627 \u0646\u064A\u062C\u064A\u0631\u064A\u0627 \u0643\u064A\u0646\u064A\u0627 \u0625\u062B\u064A\u0648\u0628\u064A\u0627 \u0627\u0644\u0633\u0646\u063A\u0627\u0644
    \u063A\u0627\u0646\u0627 \u0623\u0648\u063A\u0646\u062F\u0627 \u062A\u0646\u0632\u0627\u0646\u064A\u0627 \u062C\u0646\u0648\u0628 \u0623\u0641\u0631\u064A\u0642\u064A\u0627 \u0627\u0644\u0646\u0631\u0648\u064A\u062C \u0627\u0644\u0633\u0648\u064A\u062F \u0627\u0644\u062F\u0646\u0645\u0627\u0631\u0643 \u0628\u0648\u0644\u0646\u062F\u0627 \u0623\u0648\u0643\u0631\u0627\u0646\u064A\u0627`,
  "\u0623\u0643\u0644\u0629": `\u0643\u0634\u0631\u064A \u0641\u0648\u0644 \u0637\u0639\u0645\u064A\u0629 \u0645\u0644\u0648\u062E\u064A\u0629 \u0628\u0627\u0645\u064A\u0629 \u0645\u062D\u0634\u064A \u0648\u0631\u0642 \u0639\u0646\u0628 \u0643\u0628\u0627\u0628 \u0643\u0641\u062A\u0629 \u062D\u0645\u0627\u0645 \u0634\u0627\u0648\u0631\u0645\u0627 \u0641\u0633\u064A\u062E \u0631\u0646\u062C\u0629
    \u0633\u0645\u0643 \u0645\u0634\u0648\u064A \u0628\u0637 \u0645\u062D\u0634\u064A \u0643\u0648\u0627\u0631\u0639 \u0641\u062A\u0629 \u0631\u0632 \u0645\u0639\u0645\u0631 \u0645\u0643\u0631\u0648\u0646\u0629 \u0628\u0634\u0627\u0645\u064A\u0644 \u0645\u0633\u0642\u0639\u0629 \u0635\u064A\u0627\u062F\u064A\u0629 \u062D\u0648\u0627\u0648\u0634\u064A \u0633\u062C\u0642
    \u0628\u064A\u0636 \u0639\u062C\u0629 \u0641\u0637\u064A\u0631 \u0645\u0634\u0644\u062A\u062A \u0628\u0644\u062D \u0634\u0631\u0628\u0627\u062A \u0628\u0633\u0628\u0648\u0633\u0629 \u0643\u0646\u0627\u0641\u0629 \u0642\u0637\u0627\u064A\u0641 \u0628\u062E\u062A\u0629 \u0623\u0645 \u0639\u0644\u064A \u0645\u0647\u0644\u0628\u064A\u0629 \u0631\u0632 \u0628\u0644\u0628\u0646
    \u0639\u064A\u0634 \u0641\u064A\u0646\u0648 \u0639\u064A\u0634 \u0628\u0644\u062F\u064A \u062C\u0628\u0646\u0629 \u0628\u064A\u0636\u0627\u0621 \u062C\u0628\u0646\u0629 \u0631\u0648\u0645\u064A \u0632\u0628\u0627\u062F\u064A \u0644\u0628\u0646\u0629 \u0639\u0633\u0644 \u0645\u0631\u0628\u0649 \u0637\u062D\u064A\u0646\u0629 \u062D\u0644\u0627\u0648\u0629 \u0628\u0644\u064A\u0644\u0629`
};
var CATEGORY_ALIASES = {
  "\u0627\u0633\u0645": ["\u0627\u0633\u0645", "\u0623\u0633\u0645\u0627\u0621", "\u0627\u0633\u0645\u0627\u0621"],
  "\u062D\u064A\u0648\u0627\u0646": ["\u062D\u064A\u0648\u0627\u0646", "\u062D\u064A\u0648\u0627\u0646\u0627\u062A"],
  "\u0646\u0628\u0627\u062A": ["\u0646\u0628\u0627\u062A", "\u0646\u0628\u0627\u062A\u0627\u062A", "\u0632\u0631\u0639"],
  "\u062C\u0645\u0627\u062F": ["\u062C\u0645\u0627\u062F", "\u062C\u0645\u0627\u062F\u0627\u062A", "\u062D\u0627\u062C\u0629", "\u0634\u064A\u0621"],
  "\u0628\u0644\u062F": ["\u0628\u0644\u062F", "\u0628\u0644\u0627\u062F", "\u062F\u0648\u0644\u0629", "\u062F\u0648\u0644", "\u0628\u0644\u062F\u0627\u062A"],
  "\u0623\u0643\u0644\u0629": ["\u0623\u0643\u0644\u0629", "\u0627\u0643\u0644\u0629", "\u0623\u0643\u0644", "\u0627\u0643\u0644", "\u0637\u0639\u0627\u0645"]
};
var STRIP = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/gu;
var ARABIC_ONLY = /^[\u0621-\u064A ]+$/u;
function normalizeArabic(input) {
  const base = String(input || "").normalize("NFKC").replace(STRIP, "").replace(/[أإآٱ]/gu, "\u0627").replace(/ى/gu, "\u064A").replace(/ة/gu, "\u0647").replace(/ؤ/gu, "\u0648").replace(/ئ/gu, "\u064A").replace(/\s+/gu, " ").trim().toLowerCase();
  return base.replace(/^ال(?=.{2,})/u, "");
}
function buildIndex() {
  const index = /* @__PURE__ */ new Map();
  for (const [category, list] of Object.entries(WORDS2)) {
    const set = new Set(String(list).split(/\s+/).map(normalizeArabic).filter(Boolean));
    index.set(category, set);
  }
  return index;
}
var INDEX = buildIndex();
var ALIAS_TO_CATEGORY = /* @__PURE__ */ new Map();
for (const [category, aliases] of Object.entries(CATEGORY_ALIASES)) {
  for (const alias of aliases) ALIAS_TO_CATEGORY.set(normalizeArabic(alias), category);
}
function canonicalCategory(category) {
  return ALIAS_TO_CATEGORY.get(normalizeArabic(category)) ?? null;
}
function dictionaryKnows(category, answer) {
  const canonical = canonicalCategory(category);
  if (!canonical || !INDEX.has(canonical)) return null;
  const key = normalizeArabic(answer);
  if (!key || !ARABIC_ONLY.test(key)) return false;
  return INDEX.get(canonical).has(key);
}
function knownFlags(category, answers) {
  return answers.map((answer) => dictionaryKnows(category, answer) === true);
}
var DICTIONARY_CATEGORIES = Object.freeze([...INDEX.keys()]);

// server/categories-prompts.mjs
var LETTERS = Object.freeze("\u0627\u0628\u062A\u062B\u062C\u062D\u062E\u062F\u0630\u0631\u0632\u0633\u0634\u0635\u0636\u0637\u0638\u0639\u063A\u0641\u0642\u0643\u0644\u0645\u0646\u0647\u0648\u064A".split(""));
function makePrompts(length, rng2 = Math.random) {
  if (!Number.isInteger(length) || length < 1) throw new Error("INVALID_LENGTH");
  const cats = DICTIONARY_CATEGORIES.slice();
  if (!cats.length) throw new Error("NO_CATEGORIES");
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (let i = 0; i < length; i++) {
    const category = cats[i % cats.length];
    let letter = null;
    for (let tries = 0; tries < 200; tries++) {
      const candidate = LETTERS[Math.floor(rng2() * LETTERS.length) % LETTERS.length];
      if (!seen.has(category + ":" + candidate)) {
        letter = candidate;
        break;
      }
    }
    if (!letter) {
      letter = LETTERS[i % LETTERS.length];
    }
    seen.add(category + ":" + letter);
    out.push({ letter, category });
  }
  return out;
}

// server/private-table.mjs
var privateGames = /* @__PURE__ */ new Set(["jasees", "estmish", "categories"]);
function seatOf(room, uid) {
  const seat2 = typeof uid === "string" && uid ? room.seats.indexOf(uid) : -1;
  if (seat2 < 0) throw new Error("NOT_A_PLAYER");
  return seat2;
}
function secureNumber(max) {
  const n = new Uint32Array(1);
  const bound = Math.floor(4294967296 / max) * max;
  do {
    globalThis.crypto.getRandomValues(n);
  } while (n[0] >= bound);
  return n[0] % max;
}
function freshEstimationDeck(s) {
  const deck2 = Array.from({ length: 52 }, (_, i) => ({ s: Math.floor(i / 13), r: 2 + i % 13 }));
  for (let i = 51; i > 0; i--) {
    const j = secureNumber(i + 1);
    [deck2[i], deck2[j]] = [deck2[j], deck2[i]];
  }
  return { ...s, hands: Array.from({ length: 4 }, (_, i) => deck2.slice(i * 13, (i + 1) * 13).sort((a, b) => a.s - b.s || b.r - a.r)) };
}
function spyRound(n, round, scores, now) {
  return {
    n,
    round,
    scores,
    spy: secureNumber(n),
    word: WORDS[secureNumber(WORDS.length)],
    votes: Array(n).fill(null),
    phase: "discuss",
    roundStart: now,
    lastRound: null,
    result: null
  };
}
function startPrivateTable(gameId, players, now = Date.now(), opts = {}) {
  if (!privateGames.has(gameId) || !Array.isArray(players)) throw new Error("INVALID_GAME");
  const seats = players.map((p) => p.uid);
  if (new Set(seats).size !== seats.length || seats.some((x) => typeof x !== "string" || !x)) throw new Error("INVALID_PLAYERS");
  if (seats.length !== (gameId === "jasees" ? 6 : 4)) throw new Error("INCOMPLETE_TABLE");
  let state;
  if (gameId === "jasees") state = spyRound(6, 1, { spy: 0, crew: 0 }, now);
  else if (gameId === "categories") {
    const length = LENGTHS.includes(opts.length) ? opts.length : LENGTHS[0];
    state = { ...startCategories({ players: seats.length, length, prompts: makePrompts(length), host: 0 }), questionStart: now };
  } else state = freshEstimationDeck(estmish_default.init({ dealer: secureNumber(4) }));
  return { gameId, seats, names: players.map((p) => String(p.name || "").slice(0, 36)), state, version: 0 };
}
function categoriesReviewAvailable(s, seat2) {
  const publicState = {
    n: s.n,
    question: s.question,
    length: s.length,
    phase: s.phase,
    prompt: s.prompts[s.question - 1],
    scores: s.scores,
    last: s.last,
    result: s.result,
    submitted: s.entries.map(Boolean),
    host: s.host,
    questionStart: s.questionStart ?? null,
    deadlineMs: CATEGORIES_MS
  };
  const own = { points: s.picks[seat2], used: s.used[seat2], answer: s.entries[seat2]?.answer ?? null, isHost: seat2 === s.host };
  if (s.phase === "review") {
    const known = knownFlags(s.prompts[s.question - 1].category, s.entries.map((e) => e?.answer ?? ""));
    publicState.review = categoriesReview(s, known).map((r) => ({
      seat: r.seat,
      answer: r.answer,
      points: r.points,
      duplicate: r.duplicate,
      starts: r.starts,
      known: r.known,
      needsHost: r.needsHost
    }));
    publicState.known = known;
  }
  return { public: publicState, own };
}
function privateTableResponse(room, verifiedUid) {
  const seat2 = seatOf(room, verifiedUid);
  const { state: s } = room;
  const common = { seat: seat2, gameId: room.gameId, version: room.version, names: room.names.slice() };
  if (room.gameId === "jasees") {
    const publicState = {
      n: s.n,
      round: s.round,
      phase: s.phase,
      scores: s.scores,
      roundStart: s.roundStart,
      voted: s.votes.map((v) => v !== null),
      lastRound: s.lastRound,
      result: s.result
    };
    const own = { spy: s.spy === seat2 };
    if (!own.spy) own.word = s.word;
    return structuredClone({ ...common, publicState, own });
  }
  if (room.gameId === "categories") {
    const v = categoriesReviewAvailable(s, seat2);
    return structuredClone({ ...common, publicState: v.public, own: v.own });
  }
  const {
    n,
    round,
    dealer,
    trump,
    phase,
    redeals,
    dash,
    passed,
    call,
    superCall,
    estimates,
    estTurn,
    tricks,
    trick,
    leader,
    turn,
    scores,
    mult,
    last,
    result,
    delta
  } = s;
  return structuredClone({ ...common, publicState: {
    n,
    round,
    dealer,
    trump,
    phase,
    redeals,
    dash,
    passed,
    call,
    superCall,
    estimates,
    estTurn,
    tricks,
    trick,
    leader,
    turn,
    scores,
    mult,
    last,
    result,
    delta,
    remaining: s.hands.map((h) => h.length)
  }, own: { hand: s.hands[seat2] } });
}
function spyAction(s, t, seat2, now) {
  switch (t.t) {
    case "startvote":
      if (s.phase !== "discuss" || now - s.roundStart < DISCUSS_MS) throw new Error("DISCUSSION_NOT_OVER");
      return { ...s, phase: "vote" };
    case "vote": {
      if (s.phase !== "vote" || !Number.isInteger(t.target) || t.target < 0 || t.target >= s.n || t.target === seat2) throw new Error("INVALID_VOTE");
      if (s.votes[seat2] !== null) throw new Error("ALREADY_VOTED");
      const votes = s.votes.slice();
      votes[seat2] = t.target;
      const candidate = { ...s, votes };
      return votes.every((v) => v !== null) ? jasees_default.tally(candidate) : candidate;
    }
    case "next":
      if (s.phase !== "result" || s.round >= ROUNDS) throw new Error("ROUND_NOT_OVER");
      return spyRound(s.n, s.round + 1, s.scores, now);
    case "rematch":
      if (s.phase !== "done") throw new Error("MATCH_NOT_OVER");
      return spyRound(s.n, 1, { spy: 0, crew: 0 }, now);
    default:
      throw new Error("INVALID_ACTION");
  }
}
var CATEGORIES_MS = 6e4;
function categoriesClose(s, now) {
  if (s.phase !== "answer") throw new Error("NOT_ANSWERING");
  if (now - (s.questionStart || 0) < CATEGORIES_MS) throw new Error("TIME_LEFT");
  const entries = s.entries.map((e, i) => e === null ? { answer: "", key: "" } : e);
  return { ...s, entries, phase: "review" };
}
function categoriesAct(s, input, seat2, now = Date.now()) {
  if (input.t === "close") return categoriesClose(s, now);
  if (input.t === "resolve") {
    const prompt = s.prompts[s.question - 1];
    const known = knownFlags(prompt.category, s.entries.map((e) => e?.answer ?? ""));
    return resolveCategories(s, input.judgments, { known, judge: seat2 });
  }
  if (input.t === "next") return { ...nextCategories(s), questionStart: now };
  return categoriesAction(s, seat2, input);
}
function privateTableAct(room, verifiedUid, expectedVersion, input, now = Date.now()) {
  const seat2 = seatOf(room, verifiedUid);
  if (expectedVersion !== room.version) throw new Error("OUTDATED_ACTION");
  if (input == null || typeof input !== "object" || typeof input.t !== "string") throw new Error("INVALID_ACTION");
  let next;
  if (room.gameId === "categories") next = categoriesAct(room.state, input, seat2, now);
  else if (room.gameId === "jasees") next = spyAction(room.state, input, seat2, now);
  else {
    if (input.t === "rematch" && room.state.result) next = freshEstimationDeck(estmish_default.init({ dealer: secureNumber(4) }));
    else {
      const r = estmish_default.apply(room.state, input, seat2);
      if (!r.state) throw new Error(r.error || "INVALID_ACTION");
      next = r.state;
      if (next.round !== room.state.round || next.redeals !== room.state.redeals) next = freshEstimationDeck(next);
    }
  }
  const record = { ...room, state: next, version: room.version + 1 };
  return { record, response: privateTableResponse(record, verifiedUid) };
}

// server/private-table-http.mjs
var json = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
var actionErrors = /* @__PURE__ */ new Set(["DISCUSSION_NOT_OVER", "INVALID_VOTE", "ALREADY_VOTED", "ROUND_NOT_OVER", "MATCH_NOT_OVER", "INVALID_ACTION", "OUTDATED_ACTION"]);
function privateTableHandler({ authenticate, store, now = Date.now }) {
  if (typeof authenticate !== "function" || !store?.read || !store?.transaction) throw new Error("PRIVATE_TABLE_ADAPTER_REQUIRED");
  return async (req) => {
    const path = new URL(req.url).pathname;
    const match = /^\/private-table\/([A-Z2-9]{5,16})$/.exec(path);
    if (!match) return json({ error: "NOT_FOUND" }, 404);
    if (!["GET", "POST"].includes(req.method)) return json({ error: "METHOD_NOT_ALLOWED" }, 405);
    let uid;
    try {
      uid = await authenticate(req);
    } catch {
      return json({ error: "SIGN_IN_REQUIRED" }, 401);
    }
    if (typeof uid !== "string" || !uid) return json({ error: "SIGN_IN_REQUIRED" }, 401);
    const code = match[1];
    try {
      if (req.method === "GET") {
        const r = await store.read(code);
        if (!r) return json({ error: "NOT_FOUND" }, 404);
        return json({ ...privateTableResponse(r, uid), serverNow: now() });
      }
      const type = req.headers.get("Content-Type")?.split(";")[0].trim();
      if (type !== "application/json") return json({ error: "INVALID_CONTENT_TYPE" }, 415);
      const reader = req.body?.getReader();
      const decoder = new TextDecoder();
      let size = 0, raw = "";
      if (!reader) return json({ error: "INVALID_ACTION" }, 400);
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 2048) {
          await reader.cancel();
          return json({ error: "ACTION_TOO_LARGE" }, 413);
        }
        raw += decoder.decode(value, { stream: true });
      }
      raw += decoder.decode();
      let input;
      try {
        input = JSON.parse(raw);
      } catch {
        return json({ error: "INVALID_ACTION" }, 400);
      }
      if (!Number.isInteger(input?.version) || input.version < 0 || typeof input.action !== "object" || !input.action) return json({ error: "INVALID_ACTION" }, 400);
      const projected = await store.transaction(code, (current) => {
        if (!current) throw new Error("NOT_FOUND");
        const next = privateTableAct(current, uid, input.version, input.action, now());
        return { record: next.record, out: next.response };
      });
      return json({ ...projected, serverNow: now() });
    } catch (e) {
      if (e.message === "NOT_FOUND" || e.message === "NOT_A_PLAYER") return json({ error: "NOT_FOUND" }, 404);
      if (actionErrors.has(e.message)) return json({ error: e.message }, 409);
      return json({ error: "MOVE_REJECTED" }, 422);
    }
  };
}

// server/private-lobby.mjs
var roomName = (name) => typeof name === "string" ? name.trim().slice(0, 36) : "";
var roomCount = (gameId) => gameId === "jasees" ? 6 : 4;
var lobbyProjection = (data, uid, code) => ({
  gameId: data.gameId,
  code,
  maxPlayers: roomCount(data.gameId),
  names: data.players.map((p) => p.name),
  seat: data.players.findIndex((p) => p.uid === uid),
  ready: !!data.room
});
function newRoom({ gameId, name, uid, now, length }) {
  if (!privateGames.has(gameId) || !roomName(name)) return { error: "INVALID_ROOM", status: 400 };
  if (gameId === "categories" && !LENGTHS.includes(length)) return { error: "INVALID_LENGTH", status: 400 };
  return { status: 201, record: {
    gameId,
    players: [{ uid, name: roomName(name) }],
    room: null,
    createdAt: now,
    lastActive: now,
    ...gameId === "categories" ? { length } : {}
  } };
}
function joinRoom({ table, name, uid, code, now }) {
  if (!roomName(name)) return { error: "NAME_REQUIRED", status: 400 };
  if (!table) return { error: "NOT_FOUND", status: 404 };
  table.lastActive = now;
  if (table.players.some((p) => p.uid === uid)) return { status: 200, record: table };
  if (table.room || table.players.length >= roomCount(table.gameId)) return { error: "ROOM_UNAVAILABLE", status: 409 };
  table.players.push({ uid, name: roomName(name) });
  if (table.players.length === roomCount(table.gameId)) table.room = startPrivateTable(table.gameId, table.players, now, { length: table.length });
  return { status: 200, record: table };
}
function lobbyView({ table, uid, code }) {
  if (!table?.players.some((p) => p.uid === uid)) return { error: "NOT_FOUND", status: 404 };
  return { status: 200, body: lobbyProjection(table, uid, code) };
}
function chatSeat(table, uid) {
  const seat2 = table?.players.findIndex((p) => p.uid === uid) ?? -1;
  return seat2 < 0 ? null : seat2;
}
function appendChat({ messages, seat: seat2, table, text, now, windowMs = 1e4, limit = 6, keep = 30 }) {
  const clean = typeof text === "string" ? text.trim() : "";
  if (!clean || Array.from(clean).length > 200) return { error: "INVALID_CHAT", status: 422 };
  const recent = (messages || []).filter((m) => m.seat === seat2 && now - m.at < windowMs);
  if (recent.length >= limit) return { error: "CHAT_RATE_LIMIT", status: 429 };
  const updated = (messages || []).concat({ seat: seat2, name: table.players[seat2].name, text: clean, at: now }).slice(-keep);
  return { status: 201, messages: updated };
}

// server/room-store-sql.mjs
async function expireRoomIfStale({ sql, code, ttlMs: ttlMs2, now = Date.now }) {
  const rows = await sql("select last_active, created_at from private_rooms where code = $1", [code]);
  const row = rows?.[0];
  if (!row) return "missing";
  const last = new Date(row.last_active ?? row.created_at).getTime();
  if (Number.isFinite(last) && now() - last > ttlMs2) {
    await sql("delete from private_rooms where code = $1", [code]);
    return "expired";
  }
  return "live";
}

// server/pilot-bundle.mjs
var PILOT_JS = `// js/ui.js
function h(tag, props, ...kids) {
  const n = document.createElement(tag);
  if (props) {
    for (const k in props) {
      const v = props[k];
      if (v == null || v === false) continue;
      if (k === "class") n.className = v;
      else if (k === "text") n.textContent = v;
      else if (k === "html") n.innerHTML = v;
      else if (k === "data") {
        for (const d in v) n.dataset[d] = v[d];
      } else if (k.startsWith("on") && typeof v === "function") n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v);
    }
  }
  add(n, kids);
  return n;
}
function add(n, kids) {
  for (const k of kids) {
    if (k == null || k === false) continue;
    if (Array.isArray(k)) {
      add(n, k);
      continue;
    }
    n.appendChild(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}
var svg = (d, extra) => '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"' + (extra || "") + ">" + d + "</svg>";
var person = (x, y, k) => '<g transform="translate(' + x + "," + y + ") scale(" + k + ')"><circle cx="0" cy="-17" r="9.5" fill="#2A1350" stroke="rgba(247,208,98,.45)" stroke-width="1.3"/><path d="M-15 15 q0-16 15-16 q15 0 15 16 z" fill="#2A1350" stroke="rgba(247,208,98,.45)" stroke-width="1.3"/></g>';
var FIRE_SCENE = '<svg viewBox="0 0 320 122" fill="none" aria-hidden="true"><defs><radialGradient id="gl" cx="50%" cy="60%" r="55%"><stop offset="0%" stop-color="#FF8A3D" stop-opacity=".40"/><stop offset="100%" stop-color="#FF8A3D" stop-opacity="0"/></radialGradient></defs><ellipse cx="160" cy="70" rx="120" ry="62" fill="url(#gl)"/><ellipse cx="160" cy="112" rx="118" ry="8" fill="rgba(247,208,98,.10)"/>' + person(74, 88, 1.15) + person(112, 96, 0.95) + person(208, 96, 0.95) + person(246, 88, 1.15) + '<g transform="translate(160,58) scale(.52) translate(-60,-70)"><path d="M60 14c13 22 32 32 32 56 0 21-14 36-32 36S28 91 28 70c0-15 9-22 15-33 3 9 6 13 11 15-3-15 1-27 6-38z" fill="#FF8A3D"/><path d="M60 54c7 11 16 16 16 27 0 11-7 19-16 19s-16-8-16-19c0-8 5-12 9-19 1 6 4 8 7 9-1-7 0-12 0-17z" fill="#FFE9A8"/><rect x="32" y="102" width="56" height="7" rx="3.5" fill="#7A3A1C" transform="rotate(-9 60 106)"/><rect x="32" y="102" width="56" height="7" rx="3.5" fill="#93501F" transform="rotate(9 60 106)"/></g><circle cx="150" cy="30" r="1.6" fill="#F7D062" opacity=".8"/><circle cx="172" cy="22" r="1.2" fill="#F7D062" opacity=".6"/><circle cx="160" cy="40" r="1" fill="#FBBA59" opacity=".7"/></svg>';
var ICON = {
  chats: svg('<path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H8l-4 3v-4.6A8.5 8.5 0 1 1 21 11.5z"/>'),
  phone: svg('<path d="M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.5.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.4c.6 0 1 .4 1 1 0 1.2.2 2.4.6 3.5.1.4 0 .8-.2 1z"/>'),
  game: svg('<rect x="2.5" y="7.5" width="19" height="10" rx="4.5"/><path d="M7.5 11v3M6 12.5h3M15.5 11.6h.01M17.6 13.6h.01"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  back: svg('<path d="M9 5l7 7-7 7"/>'),
  send: svg('<path d="M21 3L3 10.5l7 3 3 7z" fill="currentColor" stroke="none"/>'),
  clock: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  check: svg('<path d="M4.5 12.5l5 5L20 7"/>'),
  check2: svg('<path d="M1.5 12.5l5 5L15 8"/><path d="M8.5 14.5l2 2L22 7"/>'),
  video: svg('<rect x="2.5" y="6" width="12.5" height="12" rx="2.5"/><path d="M15 11l6-3.5v9L15 13z"/>'),
  mic: svg('<rect x="9" y="2.5" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>'),
  micOff: svg('<path d="M9 5.5a3 3 0 0 1 6 0V11M9 9v1.5a3 3 0 0 0 4.6 2.5M5.5 11a6.5 6.5 0 0 0 10 5.5M12 17.5V21M4 3l16 18"/>'),
  cam: svg('<rect x="2.5" y="6" width="12.5" height="12" rx="2.5"/><path d="M15 11l6-3.5v9L15 13z"/>'),
  camOff: svg('<path d="M15 11l6-3.5v9l-3-1.7M12.5 18H5a2.5 2.5 0 0 1-2.5-2.5V8.5A2.5 2.5 0 0 1 5 6h7.5M3 3l18 18"/>'),
  end: svg('<path d="M3.5 15.5c4-3.5 13-3.5 17 0l-2.5 2.5-3-1.5v-2c-2-.5-4-.5-6 0v2L6 18z" fill="currentColor" stroke="none"/>'),
  settings: svg('<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M4.5 4.5l1.7 1.7M17.8 17.8l1.7 1.7M2.8 12h2.4M18.8 12h2.4M4.5 19.5l1.7-1.7M17.8 6.2l1.7-1.7"/>'),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  shield: svg('<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>'),
  copy: svg('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'),
  share: svg('<path d="M12 16V4M8 8l4-4 4 4M4 14v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>'),
  user: svg('<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>'),
  lock: svg('<rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>'),
  trash: svg('<path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13"/>'),
  ban: svg('<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>'),
  smile: svg('<circle cx="12" cy="12" r="8.6"/><path d="M8.5 14.2a4.2 4.2 0 0 0 7 0"/><path d="M9 9.6h.01M15 9.6h.01"/>'),
  sticker: svg('<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v8.6L14.1 20H5.5A1.5 1.5 0 0 1 4 18.5z"/><path d="M20 14h-4.4A1.6 1.6 0 0 0 14 15.6V20"/><path d="M8.8 10.4h.01M15.2 10.4h.01M9.4 13.2a3.4 3.4 0 0 0 5.2 0"/>'),
  speaker: svg('<path d="M4 9.5h3L11.5 6v12L7 14.5H4z"/><path d="M15 9.2a4.2 4.2 0 0 1 0 5.6"/><path d="M17.8 6.6a8 8 0 0 1 0 10.8"/>'),
  users: svg('<circle cx="9" cy="8.5" r="3.2"/><path d="M2.8 19.5a6.2 6.2 0 0 1 12.4 0"/><path d="M16.2 6.2a3 3 0 0 1 0 5.6M17.6 14.4a5.6 5.6 0 0 1 3.6 5.1"/>'),
  camera: svg('<path d="M4 8.5h3l1.4-2h7.2l1.4 2h3v10.5H4z"/><circle cx="12" cy="13.5" r="3.4"/>'),
  flame: svg('<path d="M12 3c3 5 7 7 7 12a7 7 0 0 1-14 0c0-3 2-5 3-7 1 2 2 3 3 3-1-3 0-6 1-8z" fill="currentColor" stroke="none"/>'),
  play: svg('<path d="M8 5l11 7-11 7z" fill="currentColor" stroke="none"/>'),
  pause: svg('<path d="M7.5 5h3.5v14H7.5zM13 5h3.5v14H13z" fill="currentColor" stroke="none"/>'),
  warn: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5.6M12 16.2h.01"/>'),
  key: svg('<circle cx="8" cy="12" r="4"/><path d="M12 12h9M18 12v3M15.5 12v2.5"/>')
};

// js/jaseesboard.js
function jaseesBoard(st, seat, names, act, view) {
  const wrap = h("div", { class: "js-wrap" });
  const me = view || {};
  wrap.appendChild(h(
    "div",
    { class: "js-role" + (me.spy ? " spy" : "") },
    h("span", { class: "js-rl", text: me.spy ? "\\u0627\\u0644\\u062C\\u0627\\u0633\\u0648\\u0633" : "\\u0627\\u0644\\u0643\\u0644\\u0645\\u0629" }),
    h("span", { class: "js-rv", text: me.spy ? "\\u061F" : me.word || "" }),
    h("span", { class: "js-rt", text: me.spy ? "\\u0627\\u0633\\u0645\\u0639\\u0644\\u0647\\u0645 \\u0648\\u062E\\u0645\\u0651\\u0646 \\u0627\\u0644\\u0643\\u0644\\u0645\\u0629" : "\\u0645\\u062A\\u0639\\u0631\\u0641\\u0634 \\u0627\\u0644\\u062C\\u0627\\u0633\\u0648\\u0633 \\u0645\\u064A\\u0646" })
  ));
  wrap.appendChild(h("div", { class: "sn-info", text: "\\u062C\\u0648\\u0644\\u0629 " + st.round + " / 3 \\xB7 \\u0627\\u0644\\u0644\\u0627\\u0639\\u0628\\u064A\\u0646 " + st.scores.crew + " \\xB7 \\u0627\\u0644\\u062C\\u0627\\u0633\\u0648\\u0633 " + st.scores.spy }));
  if (st.phase === "discuss") {
    const info = h("div", { class: "sn-info" });
    const start2 = h("button", { class: "btn wide", text: "\\u0627\\u0628\\u062F\\u0623 \\u0627\\u0644\\u062A\\u0635\\u0648\\u064A\\u062A", onclick: () => act({ t: "startvote" }) });
    const serverOffset = Number.isFinite(st.serverNow) ? st.serverNow - Date.now() : 0;
    const tick = () => {
      const left = Math.max(0, Math.ceil((9e4 - (Date.now() + serverOffset - (st.roundStart || 0))) / 1e3));
      info.textContent = left ? "\\u0646\\u0642\\u0627\\u0634 \\xB7 \\u0641\\u0627\\u0636\\u0644 " + left + " \\u062B\\u0627\\u0646\\u064A\\u0629" : "\\u0648\\u0642\\u062A \\u0627\\u0644\\u062A\\u0635\\u0648\\u064A\\u062A";
      start2.disabled = left > 0;
    };
    tick();
    wrap.append(info, start2);
    requestAnimationFrame(() => {
      if (!wrap.isConnected) return;
      const iv = setInterval(() => {
        if (wrap.isConnected) tick();
        else clearInterval(iv);
      }, 300);
    });
  }
  if (st.phase === "vote") {
    const flags = st.voted ?? st.votes?.map((v) => v !== null) ?? Array(names.length).fill(false);
    const voted = flags[seat];
    wrap.appendChild(h("div", { class: "sn-info", text: voted ? "\\u0635\\u0648\\u0651\\u062A\\u062A \\xB7 \\u0645\\u0633\\u062A\\u0646\\u064A \\u0627\\u0644\\u0628\\u0627\\u0642\\u064A" : "\\u0635\\u0648\\u0651\\u062A \\u0644\\u0645\\u064A\\u0646 \\u062A\\u062D\\u0633 \\u0625\\u0646\\u0647 \\u0627\\u0644\\u062C\\u0627\\u0633\\u0648\\u0633" }));
    const row = h("div", { class: "js-votes" });
    names.forEach((n, i) => {
      if (i === seat) return;
      const b = h("button", { class: "btn sm" + (voted ? " line" : ""), text: n, onclick: () => {
        if (!voted) act({ t: "vote", target: i });
      } });
      row.appendChild(b);
    });
    wrap.appendChild(row);
    const waiting = flags.map((v, i) => !v ? names[i] : null).filter(Boolean);
    if (waiting.length) wrap.appendChild(h("div", { class: "sn-info", text: "\\u0645\\u0633\\u062A\\u0646\\u064A \\u062A\\u0635\\u0648\\u064A\\u062A: " + waiting.join(" \\xB7 ") }));
  }
  if (st.phase === "result" || st.phase === "done") {
    const lr = st.lastRound || {};
    wrap.appendChild(h(
      "div",
      { class: "js-res" },
      h("span", { text: "\\u0627\\u0644\\u062C\\u0627\\u0633\\u0648\\u0633 \\u0643\\u0627\\u0646: " + (names[lr.spy] || "\\u061F") }),
      h("span", { text: "\\u0627\\u0644\\u0643\\u0644\\u0645\\u0629: " + (lr.word || "") }),
      h("span", { text: lr.tie ? "\\u062A\\u0635\\u0648\\u064A\\u062A \\u0645\\u062A\\u0639\\u0627\\u062F\\u0644 \\u2014 \\u0627\\u0644\\u062C\\u0627\\u0633\\u0648\\u0633 \\u0643\\u0633\\u0628" : lr.caught ? "\\u0627\\u062A\\u0643\\u0634\\u0641 \\u2014 \\u0627\\u0644\\u0644\\u0627\\u0639\\u0628\\u064A\\u0646 \\u0643\\u0633\\u0628\\u0648\\u0627" : "\\u0645\\u0627 \\u0627\\u062A\\u0643\\u0634\\u0641\\u0634 \\u2014 \\u0627\\u0644\\u062C\\u0627\\u0633\\u0648\\u0633 \\u0643\\u0633\\u0628" })
    ));
    if (st.round < 3) wrap.appendChild(h("button", { class: "btn wide", text: "\\u0627\\u0644\\u062C\\u0648\\u0644\\u0629 \\u0627\\u0644\\u062C\\u0627\\u064A\\u0629", onclick: () => act({ t: "next" }) }));
    else wrap.appendChild(h("button", { class: "btn wide", text: "\\u0645\\u0627\\u062A\\u0634 \\u062C\\u062F\\u064A\\u062F", onclick: () => act({ t: "rematch" }) }));
  }
  return wrap;
}

// js/estmish.js
var PLAYERS = 4;
var ROUNDS = 12;
var SUITS = ["\\u2663", "\\u2666", "\\u2665", "\\u2660"];
var RANKS = { 11: "J", 12: "Q", 13: "K", 14: "A" };
var cardName = (c) => c ? (RANKS[c.r] || String(c.r)) + SUITS[c.s] : "";
var trumpName = (t) => t < 0 ? "\\u0635\\u0646\\u0632" : SUITS[t];
var orderFrom = (start2) => [0, 1, 2, 3].map((i) => (start2 + i) % PLAYERS);
var estOrder = (s) => orderFrom(((s.call?.seat ?? s.dealer) + 1) % PLAYERS).filter((p) => p !== s.call?.seat && !s.dash?.[p]);

// js/estmishboard.js
var SUIT_GLYPH = ["\\u2663", "\\u2666", "\\u2665", "\\u2660"];
var rankTxt = (r) => ({ 11: "J", 12: "Q", 13: "K", 14: "A" })[r] || String(r);
var red = (s) => s === 1 || s === 2;
function cardEl(c, cls, onclick) {
  return h(
    onclick ? "button" : "div",
    { type: onclick ? "button" : null, "aria-label": cardName(c), class: "ecard" + (red(c.s) ? " red" : "") + (cls ? " " + cls : ""), onclick },
    h("span", { class: "er", text: rankTxt(c.r) }),
    h("span", { class: "es", text: SUIT_GLYPH[c.s] })
  );
}
function estmishBoard(st, seat, myTurn, names, act) {
  const wrap = h("div", { class: "es-wrap" });
  const nm = (i) => names[i] || "\\u0644\\u0627\\u0639\\u0628 " + (i + 1);
  wrap.appendChild(h(
    "div",
    { class: "es-strip" },
    h("span", { class: "es-chip gold", text: "\\u062C\\u0648\\u0644\\u0629 " + st.round + " / " + ROUNDS }),
    h("span", { class: "es-chip", text: "\\u062D\\u0643\\u0645 " + trumpName(st.trump) }),
    st.mult > 1 ? h("span", { class: "es-chip warn", text: "\\u0645\\u0636\\u0627\\u0639\\u0641 \\xD7" + st.mult }) : null
  ));
  const seatsRow = h("div", { class: "es-seats" });
  for (let i = 0; i < st.n; i++) {
    const est = st.estimates[i];
    const tk = st.tricks[i];
    const me = i === seat;
    const turnNow = st.turn === i;
    seatsRow.appendChild(h(
      "div",
      { class: "es-seat" + (me ? " me" : "") + (turnNow ? " live" : "") },
      h("div", { class: "es-av", text: String(nm(i)).slice(0, 1) }),
      h("div", { class: "es-nm", text: me ? "\\u0623\\u0646\\u062A" : nm(i) }),
      h("div", { class: "es-tk", dir: "ltr", text: est === null ? "\\u2014" : tk + " / " + est }),
      h("div", { class: "es-sc", dir: "ltr", text: String(st.scores[i] || 0) })
    ));
  }
  wrap.appendChild(seatsRow);
  if (st.call) wrap.appendChild(h("div", { class: "es-prompt", text: "\\u0627\\u0644\\u0643\\u0648\\u0644: " + nm(st.call.seat) + " \\xB7 " + st.call.n + " " + trumpName(st.call.trump) }));
  if (st.phase === "dash") {
    wrap.appendChild(h("div", { class: "es-prompt", text: myTurn ? "\\u0647\\u062A\\u0639\\u0644\\u0646 \\u062F\\u0627\\u0634 \\u0643\\u0648\\u0644\\u061F" : "\\u0645\\u0633\\u062A\\u0646\\u064A \\u0625\\u0639\\u0644\\u0627\\u0646 " + nm(st.turn) }));
    if (myTurn) wrap.appendChild(h(
      "div",
      { class: "es-est" },
      st.dash.filter(Boolean).length < 2 ? h("button", { class: "btn sm", text: "\\u062F\\u0627\\u0634 \\u0643\\u0648\\u0644", onclick: () => act({ t: "dash", take: true }) }) : null,
      h("button", { class: "btn line sm", text: "\\u0639\\u062F\\u0651\\u064A", onclick: () => act({ t: "dash", take: false }) })
    ));
  }
  if (st.phase === "bid") {
    wrap.appendChild(h("div", { class: "es-prompt", text: myTurn ? "\\u0632\\u0627\\u064A\\u062F \\u0639\\u0644\\u0649 \\u0627\\u0644\\u0643\\u0648\\u0644 \\u0623\\u0648 \\u0639\\u062F\\u0651\\u064A" : "\\u0645\\u0633\\u062A\\u0646\\u064A \\u0645\\u0632\\u0627\\u064A\\u062F\\u0629 " + nm(st.turn) }));
    if (myTurn) {
      const number = h("select", { "aria-label": "\\u0639\\u062F\\u062F \\u0627\\u0644\\u0644\\u0641\\u0627\\u062A" });
      const suit = h("select", { "aria-label": "\\u0627\\u0644\\u062D\\u0643\\u0645" });
      for (let n = st.call?.n ?? 4; n <= 13; n++) number.appendChild(h("option", { value: n, text: n }));
      const weight = (t) => t === -1 ? 4 : t;
      const bid = h("button", { class: "btn sm", text: "\\u0632\\u0627\\u064A\\u062F", onclick: () => act({ t: "bid", n: Number(number.value), trump: Number(suit.value) }) });
      const fillSuits = () => {
        suit.replaceChildren();
        for (const t of [0, 1, 2, 3, -1]) {
          if (st.call && Number(number.value) === st.call.n && weight(t) <= weight(st.call.trump)) continue;
          suit.appendChild(h("option", { value: t, text: trumpName(t) }));
        }
        bid.disabled = !suit.options.length;
      };
      number.addEventListener("change", fillSuits);
      fillSuits();
      wrap.appendChild(h(
        "div",
        { class: "es-est" },
        number,
        suit,
        bid,
        h("button", { class: "btn line sm", text: "\\u0628\\u0627\\u0633", onclick: () => act({ t: "pass" }) })
      ));
    }
  }
  if (st.phase === "est") {
    const ord = estOrder(st);
    const who = ord[st.estTurn];
    wrap.appendChild(h("div", { class: "es-prompt", text: st.turn === seat ? "\\u0642\\u062F\\u0651\\u0631 \\u0643\\u0627\\u0645 \\u0644\\u0641\\u0651\\u0629 \\u0647\\u062A\\u0627\\u062E\\u062F" : "\\u0628\\u0633\\u062A\\u0646\\u0649 \\u062A\\u0642\\u062F\\u064A\\u0631 " + nm(who) }));
    if (st.turn === seat) {
      const zeros = st.estimates.filter((e) => e === 0).length;
      const isLast = st.estTurn === ord.length - 1;
      const sumOthers = st.estimates.reduce((a, b) => a + (b || 0), 0);
      const row = h("div", { class: "es-est" });
      for (let n = 0; n <= (st.call?.n ?? 13); n++) {
        if (n === 0 && zeros >= 2) continue;
        if (isLast && sumOthers + n === 13) continue;
        row.appendChild(h("button", { class: "btn sm es-e", text: String(n), onclick: () => act({ t: "est", n }) }));
      }
      wrap.appendChild(row);
    }
  }
  if (st.phase === "play") {
    const trick = h("div", { class: "es-trick" });
    for (let i = 0; i < st.n; i++) {
      const played = (st.trick || []).find((t) => t.seat === i);
      trick.appendChild(h(
        "div",
        { class: "es-slot" + (played ? " has" : "") },
        played ? cardEl(played.card) : h("span", { class: "es-wait", text: nm(i).slice(0, 1) })
      ));
    }
    wrap.appendChild(trick);
    const last = st.last;
    if (last && last.won !== void 0) {
      wrap.appendChild(h("div", { class: "sn-info", text: "\\u0627\\u0644\\u0644\\u0641\\u0651\\u0629 \\u0631\\u0627\\u062D\\u062A \\u0644\\u0640" + nm(last.won) }));
    }
  }
  if (st.phase === "score" || st.phase === "done") {
    const L = st.last || {};
    const tbl = h("div", { class: "es-score" });
    tbl.appendChild(h(
      "div",
      { class: "es-srow es-sh" },
      h("span", { text: "\\u0627\\u0644\\u0644\\u0627\\u0639\\u0628" }),
      h("span", { text: "\\u0642\\u062F\\u0651\\u0631" }),
      h("span", { text: "\\u0623\\u062E\\u062F" }),
      h("span", { text: "\\u0627\\u0644\\u0646\\u0642\\u0627\\u0637" })
    ));
    for (let i = 0; i < st.n; i++) {
      const d = (st.delta || [])[i] || 0;
      tbl.appendChild(h(
        "div",
        { class: "es-srow" + (i === seat ? " me" : "") },
        h("span", { text: i === seat ? "\\u0623\\u0646\\u062A" : nm(i) }),
        h("span", { dir: "ltr", text: String((L.estimates || [])[i] ?? "\\u2014") }),
        h("span", { dir: "ltr", text: String((L.tricks || [])[i] ?? "\\u2014") }),
        h("span", { dir: "ltr", class: d > 0 ? "up" : d < 0 ? "down" : "", text: (d > 0 ? "+" : "") + d })
      ));
    }
    wrap.appendChild(tbl);
    const extra = [];
    if (L.sa3ayda) extra.push("\\u0635\\u0639\\u0627\\u064A\\u062F\\u0629 \\u2014 \\u0645\\u0627\\u0641\\u064A\\u0634 \\u0646\\u0642\\u0627\\u0637 \\u0648\\u0627\\u0644\\u062C\\u0648\\u0644\\u0629 \\u0627\\u0644\\u062C\\u0627\\u064A\\u0629 \\xD7" + st.mult);
    if (L.risk) extra.push("\\u0631\\u064A\\u0633\\u0643 " + L.risk);
    if (L.sum !== void 0) extra.push("\\u0627\\u0644\\u0645\\u062C\\u0645\\u0648\\u0639 " + L.sum);
    if (extra.length) wrap.appendChild(h("div", { class: "sn-info", text: extra.join(" \\xB7 ") }));
    if (st.phase === "score") {
      wrap.appendChild(h("button", { class: "btn wide", text: "\\u0627\\u0644\\u062C\\u0648\\u0644\\u0629 \\u0627\\u0644\\u0644\\u064A \\u0628\\u0639\\u062F\\u0647\\u0627", onclick: () => act({ t: "next" }) }));
    }
  }
  if (["dash", "bid", "est", "play"].includes(st.phase)) {
    const hand = h("div", { class: "es-hand" });
    const lead = st.trick && st.trick.length ? st.trick[0].card.s : null;
    const mine = st.hands?.[seat] || [];
    const mustSuit = lead !== null && mine.some((c) => c.s === lead);
    for (const c of mine) {
      const canPlay = st.phase === "play" && myTurn && (lead === null || !mustSuit || c.s === lead);
      hand.appendChild(cardEl(c, canPlay ? "playable" : st.phase === "play" && myTurn ? "dim" : "", canPlay ? () => act({ t: "play", card: { r: c.r, s: c.s } }) : null));
    }
    wrap.append(h("div", { class: "es-hand-label", text: "\\u0648\\u0631\\u0642\\u0643 \\xB7 " + new Intl.NumberFormat("ar-EG").format(mine.length) }), hand);
  }
  return wrap;
}

// js/private-table-view.js
function mountPrivateTable({ endpoint, headers, area: area2, onError = () => {
}, pollInterval = 1400, waitForChanges = false }) {
  let view = null, timeout = null, stopped = false, acting = false, polling = false;
  const signal = new AbortController();
  const render = (latest) => {
    if (view && latest.version < view.version) return;
    const changed = view?.version !== latest.version || view?.publicState.phase === "discuss" && Math.abs(latest.serverNow - (view?.serverNow || 0)) > 2e3;
    view = latest;
    area2.dataset.version = latest.version;
    if (!changed) return;
    const p = latest.publicState;
    const state2 = { ...p, serverNow: latest.serverNow };
    if (latest.gameId === "jasees") area2.replaceChildren(jaseesBoard(state2, latest.seat, latest.names, act, latest.own));
    else if (latest.gameId === "estmish") {
      const hands = Array(state2.n).fill(null);
      hands[latest.seat] = latest.own.hand;
      area2.replaceChildren(estmishBoard({ ...state2, hands }, latest.seat, state2.turn === latest.seat, latest.names, act));
      if (state2.result) area2.append(h("button", { class: "btn wide", text: "\\u0645\\u0627\\u062A\\u0634 \\u062C\\u062F\\u064A\\u062F", onclick: () => act({ t: "rematch" }) }));
    }
  };
  async function request(action, holdForUpdate = false) {
    const requestHeaders = new Headers(await headers());
    if (action) requestHeaders.set("Content-Type", "application/json");
    const opts = { headers: requestHeaders, signal: signal.signal, redirect: "error", cache: "no-store", method: action ? "POST" : "GET" };
    if (action) opts.body = JSON.stringify({ version: view.version, action });
    const url = new URL(endpoint, location.origin);
    if (!action && holdForUpdate && waitForChanges && view) {
      url.searchParams.set("after", String(view.version));
      url.searchParams.set("wait", "8500");
    }
    const res = await fetch(url, opts);
    const body = await res.json();
    if (!res.ok) throw new Error(body.error || "ROOM_UNAVAILABLE");
    if (!stopped) render(body);
  }
  async function act(action) {
    if (acting || stopped || !view) return;
    acting = true;
    try {
      await request(action);
    } catch (e) {
      if (!stopped && e.message !== "OUTDATED_ACTION") onError(e);
      if (!stopped && e.message === "OUTDATED_ACTION") {
        try {
          await request();
        } catch (err) {
          if (!stopped) onError(err);
        }
      }
    } finally {
      acting = false;
    }
  }
  async function poll() {
    if (stopped) return;
    if (!acting && !polling) {
      polling = true;
      try {
        await request(null, true);
      } catch (e) {
        if (!stopped) onError(e);
      } finally {
        polling = false;
      }
    }
    if (!stopped) timeout = setTimeout(poll, waitForChanges ? 200 : Math.max(100, pollInterval));
  }
  poll();
  return () => {
    stopped = true;
    clearTimeout(timeout);
    signal.abort();
    area2.replaceChildren();
  };
}

// js/pilot-page.js
var params = new URLSearchParams(location.search);
var token = params.get("t") || "";
var base = (window.PILOT_API ?? location.pathname.replace(/\\/(index\\.html)?$/, "")).replace(/\\/+$/, "");
var state = { code: params.get("c") || "" };
var el = (id) => document.getElementById(id);
var area = el("ta");
var status = (msg) => {
  el("status").textContent = msg;
};
async function session() {
  if (token) return token;
  try {
    token = localStorage.getItem("pilot-token") || "";
  } catch {
    token = "";
  }
  if (token) return token;
  const res = await fetch(base + "/pilot-session", { cache: "no-store" });
  const out = await res.json().catch(() => ({}));
  if (!res.ok || !out.token) throw new Error(out.error || "PILOT_SESSION_FAILED");
  token = out.token;
  try {
    localStorage.setItem("pilot-token", token);
  } catch {
  }
  return token;
}
async function api(path, body) {
  await session();
  const res = await fetch(base + path, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: body ? JSON.stringify(body) : void 0, cache: "no-store" });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.error || "ROOM_UNAVAILABLE");
  return out;
}
async function start(code, lobby) {
  state.code = code;
  el("lobby").style.display = "none";
  el("share").textContent = code;
  const waiting = (v) => status("\\u0627\\u0644\\u063A\\u0631\\u0641\\u0629: " + code + " \\u2014 " + v.names.length + " / " + v.maxPlayers + (v.names.length < v.maxPlayers ? "\\n" + v.names.join(" \\xB7 ") : ""));
  let view = lobby;
  if (view) waiting(view);
  while (view && !view.ready) {
    await new Promise((r) => setTimeout(r, 1500));
    try {
      view = await api("/private-lobby/" + code);
      waiting(view);
    } catch (e) {
      return status(e.message);
    }
  }
  if (!view) return status("\\u0627\\u0644\\u063A\\u0631\\u0641\\u0629: " + code);
  area.hidden = false;
  status("\\u0627\\u0644\\u063A\\u0631\\u0641\\u0629: " + code + " \\u2014 " + view.names.length + " / " + view.maxPlayers);
  mountPrivateTable({ endpoint: base + "/private-table/" + code, headers: () => ({ Authorization: "Bearer " + token }), area, pollInterval: 800, onError: (e) => status(e.message) });
}
el("create").onclick = async () => {
  try {
    const name = el("name").value.trim();
    if (!name) return status("\\u0627\\u0643\\u062A\\u0628 \\u0627\\u0633\\u0645\\u0643");
    const lobby = await api("/private-lobby", { gameId: "estmish", name });
    start(lobby.code, lobby);
  } catch (e) {
    status(e.message);
  }
};
el("join").onclick = async () => {
  try {
    const name = el("name").value.trim();
    const code = el("code").value.trim().toUpperCase();
    if (!name || code.length !== 8) return status("\\u0627\\u0643\\u062A\\u0628 \\u0627\\u0633\\u0645\\u0643 \\u0648\\u0643\\u0648\\u062F \\u0627\\u0644\\u063A\\u0631\\u0641\\u0629");
    const lobby = await api("/private-lobby/" + code + "/join", { name });
    start(code, lobby);
  } catch (e) {
    status(e.message);
  }
};
(async () => {
  try {
    await session();
  } catch (e) {
    return status(e.message);
  }
  if (!state.code) return;
  try {
    start(state.code, await api("/private-lobby/" + state.code));
  } catch (e) {
    status(e.message);
  }
})();
`;
var PILOT_CSS = `/* \u0646\u062C\u0627\u062A\u064A \u0623\u0628 \u2014 \u0648\u0627\u062C\u0647\u0629 \u0634\u0627\u062A \u0648\u0645\u0643\u0627\u0644\u0645\u0627\u062A \u0639\u0631\u0628\u064A\u0629 RTL */
:root{
  --bg:#1B0A34; --bg2:#2B1055; --panel:#150826; --panel2:#261046;
  --line:rgba(247,208,98,.16);
  --ink:#F8F1E7; --muted:#B8A2D8; --green:#F7D062; --green2:#BC7238;
  --in:#2A1350; --out:#F7D062; --out-ink:#1B0A34; --blue:#140725; --danger:#E2606E;
  --amber:#FBBA59; --bronze:#BC7238; --flame:#FF8A3D; --gold:#F7D062;
  --hdr:56px; --nav:66px;
}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;padding:0;height:100%;overflow:hidden}
body{
  background:radial-gradient(120% 70% at 50% 100%, #2E1052 0%, var(--bg) 60%) no-repeat, var(--bg); color:var(--ink);
  font-family:"Segoe UI",Tahoma,"Noto Kufi Arabic","Noto Naskh Arabic",Arial,sans-serif;
  font-size:15px; line-height:1.5; overscroll-behavior:none;
}
#app{height:100%;display:flex;flex-direction:column;position:relative}
button{font-family:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer}
input,textarea{font-family:inherit;font-size:16px}
.hidden{display:none!important}

/* ---------- \u0627\u0644\u062F\u062E\u0648\u0644 ---------- */
.gate{flex:1;display:flex;flex-direction:column;justify-content:center;gap:14px;padding:24px 20px}
.gate .logo{display:flex;flex-direction:column;align-items:center;gap:10px;margin-bottom:6px}
.gate .logo .mark{width:96px;height:96px;border-radius:26px;overflow:hidden;display:grid;place-items:center;background:var(--bg);box-shadow:0 10px 30px rgba(0,0,0,.45)}
.gate h1{font-size:22px;margin:0;font-weight:800;letter-spacing:.2px}
.field{display:flex;flex-direction:column;gap:6px}
.field label{font-size:12px;color:var(--muted);font-weight:700}
.field input{
  background:var(--panel);border:1px solid var(--line);border-radius:12px;color:var(--ink);
  padding:13px 14px;outline:none;width:100%
}
.field input:focus{border-color:var(--green)}
.btn{
  border-radius:12px;padding:13px 16px;font-size:15px;font-weight:700;
  background:var(--green);color:#04211a;display:inline-flex;align-items:center;justify-content:center;gap:8px
}
.btn:active{transform:translateY(1px)}
.btn.ghost{background:var(--panel2);color:var(--ink)}
.btn.line{background:transparent;border:1px solid var(--line);color:var(--ink)}
.btn.red{background:#3a1d22;color:#ffb4bd;border:1px solid #63303a}
.btn.sm{padding:8px 12px;font-size:13px;border-radius:10px}
.btn.wide{width:100%}
.btn[disabled]{opacity:.45}

/* ---------- \u0627\u0644\u0647\u064A\u0643\u0644 ---------- */
.shell{flex:1;display:flex;flex-direction:column;min-height:0}
.hdr{
  height:var(--hdr);flex:0 0 auto;display:flex;align-items:center;gap:8px;padding:0 10px;
  background:var(--panel);border-bottom:1px solid var(--line);padding-top:env(safe-area-inset-top)
}
.hdr .title{font-size:17px;font-weight:800}
.hdr .sp{flex:1}
.hdr .me{display:flex;align-items:center;gap:6px;background:var(--panel2);border:1px solid var(--line);
  border-radius:99px;padding:5px 10px;font-size:12px;color:var(--muted);direction:ltr}
.hdr .me b{color:var(--ink);font-weight:700}
.iconbtn{width:38px;height:38px;border-radius:50%;display:grid;place-items:center;color:var(--ink)}
.iconbtn:active{background:var(--panel2)}
.dot{width:7px;height:7px;border-radius:50%;background:var(--muted)}
.dot.ok{background:var(--green)}
.dot.bad{background:var(--danger)}

.content{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch}
.nav{
  flex:0 0 auto;height:var(--nav);display:flex;background:var(--panel);border-top:1px solid var(--line);
  padding-bottom:env(safe-area-inset-bottom)
}
.nav button{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;
  color:var(--muted);font-size:11px;font-weight:700;position:relative}
.nav button.on{color:var(--green)}
.nav .badge{position:absolute;top:6px;inset-inline-end:calc(50% - 22px);min-width:17px;height:17px;border-radius:99px;
  background:var(--green);color:#04211a;font-size:10px;font-weight:800;display:grid;place-items:center;padding:0 4px}

/* ---------- \u0642\u0627\u064A\u0645\u0629 \u0627\u0644\u0645\u062D\u0627\u062F\u062B\u0627\u062A ---------- */
.row-item{display:flex;align-items:center;gap:12px;padding:10px 14px;border-bottom:1px solid #16212a}
.row-item:active{background:var(--panel)}
.av{width:48px;height:48px;border-radius:50%;flex:0 0 auto;display:grid;place-items:center;font-weight:800;
  font-size:18px;background:#2a3942;color:#d3dde3}
.av.on{box-shadow:0 0 0 2px var(--green)}
.row-item .mid{flex:1;min-width:0}
.row-item .l1{display:flex;align-items:baseline;gap:8px}
.row-item .nm{font-weight:700;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.row-item .tm{font-size:11px;color:var(--muted);margin-inline-start:auto;flex:0 0 auto}
.row-item .l2{display:flex;align-items:center;gap:6px;color:var(--muted);font-size:13px}
.row-item .l2 span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.row-item .un{min-width:20px;height:20px;border-radius:99px;background:var(--green);color:#04211a;
  font-size:11px;font-weight:800;display:grid;place-items:center;padding:0 5px;flex:0 0 auto}
.empty{position:relative;min-height:calc(100vh - var(--hdr) - var(--nav) - 40px);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px;padding:24px;text-align:center;color:var(--muted);font-size:14px}
.wm{width:min(72%,260px);color:var(--green);opacity:.07;pointer-events:none}
.wm svg{width:100%;height:auto;display:block;font-family:inherit}
.empty-txt{position:relative;max-width:280px;line-height:1.7}
.fab{position:absolute;inset-inline-end:18px;bottom:calc(var(--nav) + 18px + env(safe-area-inset-bottom));
  width:56px;height:56px;border-radius:50%;background:var(--green);color:#04211a;display:grid;place-items:center;
  box-shadow:0 6px 18px rgba(0,0,0,.45);z-index:5}

/* ---------- \u0634\u0627\u0634\u0629 \u0627\u0644\u0634\u0627\u062A ---------- */
.screen{position:absolute;inset:0;background:var(--bg);display:flex;flex-direction:column;z-index:20}
.screen .hdr{gap:6px}
.screen .hdr .who{display:flex;flex-direction:column;line-height:1.25;min-width:0}
.screen .hdr .who .n{font-size:15px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.screen .hdr .who .s{font-size:11px;color:var(--muted)}
.msgs{flex:1;min-height:0;overflow-y:auto;padding:12px 10px 8px;display:flex;flex-direction:column;gap:4px;
  background:
    radial-gradient(circle at 12% 8%, rgba(0,168,132,.05), transparent 40%),
    radial-gradient(circle at 88% 92%, rgba(0,168,132,.04), transparent 40%),
    var(--bg)}
.sysline{align-self:center;background:#170A38;color:#B9A3D4;font-size:11.5px;text-align:center;
  border-radius:8px;padding:5px 10px;margin:2px auto 8px;max-width:88%}
.msg{max-width:82%;padding:6px 9px 5px;border-radius:10px;position:relative;display:flex;flex-direction:column;
  word-break:break-word;white-space:pre-wrap}
.msg.in{align-self:flex-start;background:var(--in);border:1px solid #553188;border-start-start-radius:2px}
.msg.out{align-self:flex-end;background:var(--out);color:var(--out-ink);border-start-end-radius:2px}
.msg .meta{display:flex;align-items:center;gap:4px;justify-content:flex-start;margin-top:2px;
  font-size:10.5px;color:rgba(246,239,226,.55);direction:ltr}
.msg.out .meta{justify-content:flex-start;color:rgba(10,3,38,.62)}
.msg .tick{display:inline-flex;color:rgba(246,239,226,.6)}
.msg .tick.read{color:var(--green)}
.msg .tick svg{width:15px;height:15px;display:block}
.typing{align-self:flex-start;color:var(--muted);font-size:12px;padding:2px 6px}
.composer{flex:0 0 auto;display:flex;align-items:flex-end;gap:8px;padding:8px 8px calc(8px + env(safe-area-inset-bottom));
  background:var(--panel);border-top:1px solid var(--line)}
.composer .inp{flex:1;background:var(--panel2);border-radius:22px;padding:10px 14px;display:flex}
.composer input{background:none;border:0;outline:none;color:var(--ink);width:100%}
.send{width:44px;height:44px;border-radius:50%;background:var(--green);color:#04211a;display:grid;place-items:center;flex:0 0 auto}
.send[disabled]{opacity:.55}
.send:not([disabled]){box-shadow:0 4px 14px rgba(247,208,98,.28)}

/* ---------- \u0645\u0643\u0627\u0644\u0645\u0627\u062A ---------- */
.callrow{display:flex;align-items:center;gap:12px;padding:10px 14px;border-bottom:1px solid #16212a}
.callrow .mid{flex:1;min-width:0}
.callrow .nm{font-weight:700;font-size:15px}
.callrow .sub{font-size:12px;color:var(--muted);display:flex;align-items:center;gap:5px}
.callrow .t{font-size:11px;color:var(--muted);flex:0 0 auto}
.callrow .act{color:var(--green);width:36px;height:36px;display:grid;place-items:center;border-radius:50%}

.callview{position:absolute;inset:0;background:#0a0f14;z-index:40;display:flex;flex-direction:column;justify-content:center;
  padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)}
.callview .top{flex:1;position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;min-height:0}
.callview .peer-name{font-size:20px;font-weight:800}
.callview .callstate{color:var(--muted);font-size:14px}
.callview .big-av{width:110px;height:110px;border-radius:50%;background:#1f2c34;display:grid;place-items:center;
  font-size:40px;font-weight:800;color:#cfdae0}
.callview video.remote{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#000}
.callview video.local{position:absolute;inset-inline-end:12px;top:12px;width:104px;height:150px;object-fit:cover;
  border-radius:12px;border:1px solid #2a3942;z-index:2;background:#000}
.callview .ovl{position:absolute;inset-inline:0;bottom:16px;z-index:2;text-align:center;
  text-shadow:0 1px 8px rgba(0,0,0,.85);display:flex;flex-direction:column;gap:2px}
.callview .ovl .peer-name{font-size:18px}
.callview .ovl .callstate{font-size:13px;color:#dfe7ea}
.callview .ctrls{flex:0 0 auto;display:flex;align-items:center;justify-content:center;gap:18px;padding:22px 16px 30px;z-index:3}
.cbtn{min-width:78px;padding:11px 12px;border-radius:18px;background:#1f2c34;display:flex;flex-direction:column;
  align-items:center;gap:4px;color:var(--ink)}
.cbtn .ci{display:flex}
.cbtn .cl{font-size:11.5px;font-weight:700;opacity:.9}
.cbtn.on{background:#3a4b54}
.cbtn.end{background:var(--danger);color:#fff}
.cbtn.ans{background:var(--green);color:#04211a}
.callview .lbl{font-size:11px;color:var(--muted);text-align:center;margin-top:4px}

/* ---------- \u0627\u0644\u062A\u0631\u0641\u064A\u0647 ---------- */
.tiles{display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:14px}
.tile{background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:16px 10px;display:flex;
  flex-direction:column;align-items:center;gap:8px;font-weight:700;font-size:14px;color:var(--ink)}
.tile:active{transform:scale(.985)}
.tile .em{color:var(--green);display:flex}
.tile .em svg{width:30px;height:30px}
.banner{margin:10px 14px;background:#1b2b33;border:1px solid #2f4a52;border-radius:14px;padding:12px;
  display:flex;flex-direction:column;gap:10px}
.banner .t{font-size:14px;font-weight:700}
.banner .r{display:flex;gap:8px}
.banner .r .btn{flex:1}

.gameview{position:absolute;inset:0;background:var(--bg);z-index:30;display:flex;flex-direction:column}
.gameview .body{flex:1;min-height:0;overflow-y:auto;padding:12px 12px calc(16px + env(safe-area-inset-bottom))}
.turnbar{display:flex;justify-content:space-between;align-items:center;gap:10px;background:var(--panel);
  border:1px solid var(--line);border-radius:12px;padding:10px 12px;font-size:14px;font-weight:700;margin-bottom:12px}
.turnbar .role{font-size:11px;color:var(--muted);background:#0e1724;border:1px solid var(--line);
  padding:3px 9px;border-radius:99px;white-space:nowrap}

/* ---------- \u0634\u064A\u062A ---------- */
.sheet-wrap{position:absolute;inset:0;background:rgba(0,0,0,.55);z-index:50;display:flex;align-items:flex-end}
.sheet{width:100%;background:var(--panel);border-radius:18px 18px 0 0;padding:16px 16px calc(20px + env(safe-area-inset-bottom));
  display:flex;flex-direction:column;gap:12px;max-height:88%;overflow-y:auto}
.sheet h2{font-size:16px;margin:0;font-weight:800}
.sheet .note{font-size:12px;color:var(--muted);line-height:1.5}
.code-box{background:#0e1720;border:1px dashed #35505c;border-radius:12px;padding:12px;text-align:center;
  font-size:20px;font-weight:900;letter-spacing:.1em;direction:ltr;color:#8ef0bd;word-break:break-all}
.kv{display:flex;align-items:center;gap:8px;justify-content:space-between;background:#0e1720;border:1px solid var(--line);
  border-radius:12px;padding:10px 12px}
.kv .k{font-size:12px;color:var(--muted)}
.kv .v{font-weight:800;direction:ltr;font-size:14px}
.setrow{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 0;border-bottom:1px solid #1b262e;flex-wrap:wrap}
.setrow:last-child{border-bottom:0}
.setrow .lb{font-size:14px;font-weight:700;flex:1 1 140px;min-width:0}
.setrow .lb small{display:block;font-weight:400;color:var(--muted);font-size:11.5px;margin-top:2px}
.seg{display:flex;background:#0e1720;border:1px solid var(--line);border-radius:10px;overflow:hidden;flex:0 0 auto;max-width:100%}
.seg button{padding:7px 11px;font-size:12px;font-weight:700;color:var(--muted)}
.seg button.on{background:var(--green);color:#04211a}
.list-line{display:flex;align-items:center;gap:8px;font-size:13px;padding:8px 0;border-bottom:1px solid #1b262e}
.list-line .g{flex:1;min-width:0;direction:ltr;text-align:start;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--muted);font-size:12px}

.toast{position:absolute;inset-inline:0;bottom:calc(24px + env(safe-area-inset-bottom));margin:auto;width:max-content;
  max-width:86%;background:#23343c;border:1px solid var(--line);color:var(--ink);padding:10px 16px;border-radius:99px;
  font-size:13px;z-index:60;pointer-events:none;box-shadow:0 8px 24px rgba(0,0,0,.5)}

/* ---------- \u0623\u0644\u0639\u0627\u0628 ---------- */
.xo-board{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;width:min(84vw,340px);margin:6px auto}
.xo-cell{aspect-ratio:1/1;border-radius:16px;background:#16222f;border:1px solid var(--line);display:grid;
  place-items:center;font-size:44px;font-weight:900;color:var(--ink)}
.xo-cell.x{color:#63b3ff}.xo-cell.o{color:#ffb15c}.xo-cell.win{background:#1d3b2c;border-color:var(--green)}
.dom-board{display:flex;gap:6px;overflow-x:auto;padding:8px 2px;align-items:center;min-height:76px}
.dom-hand{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:8px}
.dom-tile{background:#eef4ff;color:#16222f;border-radius:8px;width:44px;height:76px;display:flex;flex-direction:column;
  align-items:center;justify-content:space-between;padding:6px 0;font-weight:900;font-size:17px;border:2px solid #cfd9e8}
.dom-tile.small{width:34px;height:58px;font-size:14px}
.dom-tile .div{height:2px;background:#c3cddd;width:70%}
.dom-tile.playable{border-color:var(--green);box-shadow:0 0 0 3px rgba(0,168,132,.25)}
.dom-tile.end{border-color:#e0a53a}
.snake-grid{display:grid;grid-template-columns:repeat(10,1fr);gap:2px;width:min(100%,400px);margin:0 auto}
.sq{position:relative;aspect-ratio:1/1;background:#16222f;border:1px solid #22334a;border-radius:5px;display:grid;
  place-items:center;font-size:9px;color:#7f93ab}
.sq.lad{background:#173225;border-color:#2c6a4b}
.sq.snk{background:#33211f;border-color:#7a4038}
.sq .num{position:absolute;top:2px;right:3px;font-size:9px;font-weight:700}
.sq .tok{position:absolute;bottom:1px;left:2px;font-size:13px;font-weight:900}
.sq .tok.p0{color:#63b3ff}.sq .tok.p1{color:#ffb15c}
.ludo-grid{display:grid;grid-template-columns:repeat(15,1fr);gap:1px;width:min(100%,400px);margin:0 auto;
  background:#0d1724;padding:2px;border-radius:8px}
.lc{aspect-ratio:1/1;border-radius:2px;position:relative;display:grid;place-items:center}
.lc.track{background:#1d2c3d;border:1px solid #2b3f57}
.lc.track.safe{background:#274a63}
.lc.home.h0{background:#1f3f6b}.lc.home.h1{background:#5a3a1c}
.lc.center{background:#0f1a26;border:1px solid #2b3f57;font-size:9px}
.lc.base{background:#101a25}.lc.base.b0{background:#17324f}.lc.base.b1{background:#42301a}
.fin{font-size:7px;color:#8fa6bf;font-weight:700}
.lc.blank{background:transparent}
.pc{font-size:9px;line-height:1}.pc.p0{color:#63b3ff}.pc.p1{color:#ffb15c}
.pc.mine{text-shadow:0 0 4px currentColor}
.ch-board{display:grid;grid-template-columns:repeat(8,1fr);width:100%;max-width:380px;direction:ltr;margin:0 auto;
  border-radius:8px;overflow:hidden;border:1px solid #2b3f57}
.ch-sq{aspect-ratio:1/1;display:grid;place-items:center;border:0;padding:0;font-size:26px;line-height:1;
  position:relative}
.ch-sq.light{background:#d8e2ef;color:#12202e}
.ch-sq.dark{background:#5b7f9e;color:#0d1824}
.ch-sq.last{box-shadow:inset 0 0 0 3px #e0a53a}
.ch-sq.sel{box-shadow:inset 0 0 0 3px var(--green)}
.ch-sq.target::after{content:'';width:10px;height:10px;border-radius:50%;background:rgba(0,168,132,.75);position:absolute}
.ch-pc.w{color:#f7fbff;text-shadow:0 1px 2px rgba(0,0,0,.55)}
.ch-pc.b{color:#0d1824;text-shadow:0 1px 1px rgba(255,255,255,.25)}
.ring{width:64%;height:64%;border-radius:50%;border:1px dashed rgba(255,255,255,.16);position:absolute}
.ring.p0{border-color:rgba(99,179,255,.45)}.ring.p1{border-color:rgba(255,177,92,.45)}

.segbtn{padding:9px 13px;font-size:12.5px;font-weight:700;color:var(--muted);border-radius:9px;white-space:nowrap}
.segbtn.on{background:var(--green);color:#04211a}

/* ---------- \u0627\u0644\u0633\u0628\u0644\u0627\u0634 ---------- */
#splash{position:fixed;inset:0;z-index:99;background:radial-gradient(80% 60% at 50% 38%, #3A1663 0%, #230B41 55%, #1A0733 100%);
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;transition:opacity .45s ease}
#splash.hide{opacity:0;pointer-events:none}
#splash .art{width:190px;height:190px;filter:drop-shadow(0 12px 28px rgba(0,0,0,.45))}
#splash .art img{width:100%;height:100%;display:block;border-radius:26%;box-shadow:0 0 0 1px rgba(247,208,98,.18)}
#splash .word{font-size:38px;font-weight:900;letter-spacing:.5px;direction:ltr;color:#fff}
#splash .word b{color:var(--green);font-weight:900}
#splash .tag{font-size:16px;color:var(--green);font-weight:700;margin-top:-8px}
#splash .stars{position:absolute;inset:0;pointer-events:none;opacity:.75}
.hdr .tagline{font-size:10.5px;color:var(--green);font-weight:700;margin-top:-2px;line-height:1}
.hdr .brand{display:flex;flex-direction:column;justify-content:center}

.mark img{border-radius:26%;}

/* ===== \u0635\u0648\u0631\u0629 \u0627\u0644\u0628\u0631\u0648\u0641\u0627\u064A\u0644 + \u0627\u0644\u062C\u0631\u0648\u0628\u0627\u062A + \u0627\u0644\u0627\u0633\u062A\u064A\u0643\u0631\u0627\u062A ===== */
.av.img{background-size:cover;background-position:center;background-color:#170A38;text-indent:-9999px;overflow:hidden}
.av.sm{width:26px;height:26px;font-size:12px;flex:0 0 auto;margin-top:4px}
.av.grp{border-radius:12px}
.gline{display:flex;gap:8px;align-items:flex-start;max-width:100%}
.gcol{display:flex;flex-direction:column;gap:2px;min-width:0;align-items:flex-start}
.gnm{font-size:11.5px;color:var(--muted);padding-inline-start:4px}
.msg.stk{padding:6px 10px 4px}
.sticker{font-size:52px;line-height:1.15;text-align:center;cursor:pointer;user-select:none;filter:drop-shadow(0 4px 10px rgba(0,0,0,.35))}
.tray{display:flex;gap:6px;overflow-x:auto;padding:8px 10px;background:var(--panel);border-top:1px solid var(--line)}
.tray .stk-pick{flex:0 0 auto;width:52px;height:52px;border-radius:14px;background:var(--panel2);display:grid;place-items:center}
.tray .stk-pick .em{font-size:28px}
.iconbtn.smile.on{color:var(--green)}
.photo-big{width:96px;height:96px;border-radius:50%;margin:6px auto 2px;background-size:cover;background-position:center;display:grid;place-items:center;font-size:34px;font-weight:800;color:var(--bg);background-color:var(--green)}
.mrow{display:flex;align-items:center;gap:10px;padding:8px 2px;border-bottom:1px solid var(--line)}
.mrow .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tagline-sm{font-size:11px;color:var(--muted)}

.r2{display:flex;gap:6px;flex:0 0 auto}
.req-h{font-size:12px;font-weight:700;color:var(--amber);padding:10px 4px 2px}

.fbmsg{font-size:12.5px;color:var(--muted);font-style:italic}

/* ---------- \u0648\u0633\u0627\u0626\u0637: \u062A\u0633\u062C\u064A\u0644 \u0635\u0648\u062A \u0648\u0635\u0648\u0631 ---------- */
.iconbtn.micbtn{color:var(--ink)}
.iconbtn.micbtn.rec{color:#ff6b6b}
.recbar{flex:1;display:flex;align-items:center;gap:9px;background:var(--panel2);border-radius:22px;padding:11px 14px;color:var(--ink)}
.recbar .dot{width:10px;height:10px;border-radius:50%;background:#ff5b5b;flex:0 0 auto;animation:recblink 1s infinite}
.recbar .rt{font-weight:700;font-variant-numeric:tabular-nums}
.recbar .hint{font-size:12px;color:var(--muted)}
@keyframes recblink{0%,100%{opacity:1}50%{opacity:.2}}
.iconbtn.cancelrec{color:#ff9a9a}

.msg.audmsg{padding:6px 10px 4px;min-width:200px}
.aud{display:flex;align-items:center;gap:9px;min-width:176px}
.audplay{width:34px;height:34px;border-radius:50%;background:rgba(0,0,0,.20);display:grid;place-items:center;flex:0 0 auto;color:inherit}
.msg.in .audplay{background:rgba(255,255,255,.12)}
.audplay svg{width:17px;height:17px;display:block}
.audtrack{flex:1;height:4px;border-radius:2px;background:rgba(0,0,0,.22);overflow:hidden}
.msg.in .audtrack{background:rgba(255,255,255,.16)}
.audfill{height:100%;width:0;background:currentColor;opacity:.75}
.audtime{font-size:11px;opacity:.85;font-variant-numeric:tabular-nums;flex:0 0 auto}

.msg.pic{padding:3px 3px 4px}
.msg.pic .meta{padding:1px 7px 2px}
.imgmsg{max-width:min(70vw,260px);max-height:320px;border-radius:9px;display:block;object-fit:cover;cursor:zoom-in;background:#12062b}
.imgview{position:fixed;inset:0;background:rgba(0,0,0,.93);z-index:220;display:grid;place-items:center;padding:16px}
.imgview img{max-width:100%;max-height:100%;object-fit:contain;border-radius:10px}
.imgclose{position:absolute;top:calc(12px + env(safe-area-inset-top));inset-inline-end:12px;width:42px;height:42px;border-radius:50%;background:rgba(255,255,255,.16);color:#fff;display:grid;place-items:center}
.retry{font-size:11.5px;margin-top:5px;color:#ffb4bd;text-decoration:underline;text-align:start}
.msg .tick.fail{color:#ff6b6b}

/* ---------- \u0633\u062A\u0648\u0631\u064A ---------- */
.stories{display:flex;flex:0 0 auto;align-items:flex-start;gap:12px;overflow-x:auto;padding:10px 12px 8px;border-bottom:1px solid var(--line)}
.st-tile{flex:0 0 auto;align-self:flex-start;display:flex;flex-direction:column;align-items:center;gap:5px;width:64px;cursor:pointer}
.st-ring{position:relative;width:56px;height:56px;border-radius:50%;display:grid;place-items:center;padding:2.5px;
  background:linear-gradient(135deg,#F7D062,#FBBA59)}
.st-ring.seen{background:#3f2d63}
.st-ring.bare{background:#2a1b49}
.st-ring .av{width:51px;height:51px;font-size:18px}
.st-plus{position:absolute;bottom:-2px;inset-inline-end:-2px;width:20px;height:20px;border-radius:50%;
  background:var(--green);color:#04211a;font-weight:800;font-size:14px;line-height:20px;text-align:center;border:2px solid var(--panel)}
.st-nm{font-size:11px;color:var(--muted);max-width:62px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}

.stview{position:fixed;inset:0;background:#000;z-index:230;display:flex;flex-direction:column}
.stview .bars{padding:10px 12px 0;padding-top:calc(10px + env(safe-area-inset-top))}
.stview .segs{display:flex;gap:4px}
.stview .seg{flex:1;height:3px;border-radius:2px;background:rgba(255,255,255,.28);overflow:hidden}
.stview .seg i{display:block;height:100%;width:0;background:#fff}
.stview .head{display:flex;align-items:center;gap:10px;padding:12px 14px;color:#fff}
.stview .head .av{width:38px;height:38px;font-size:15px}
.stview .head .nm{font-weight:700;font-size:14px}
.stview .head .tm{font-size:11.5px;opacity:.75}
.stview .head .vw{margin-inline-start:auto;margin-inline-end:46px;font-size:12.5px;opacity:.9}
.stview .body{flex:1;position:relative;display:grid;place-items:center;min-height:0;padding:8px 8px 0}
.stview .img{width:100%;height:100%;display:grid;place-items:center;min-height:0}
.stview .img img{max-width:100%;max-height:100%;object-fit:contain;border-radius:10px}
.stview .tap{position:absolute;top:0;bottom:0;width:38%}
.stview .tap.left{inset-inline-start:0}
.stview .tap.right{inset-inline-end:0}
.stview .st-count{color:#fff;opacity:.7;font-size:12px;text-align:center;direction:ltr;padding:10px 0 calc(14px + env(safe-area-inset-bottom))}
.stview .st-close{position:absolute;top:calc(10px + env(safe-area-inset-top));inset-inline-end:10px;width:38px;height:38px;
  border-radius:50%;background:rgba(255,255,255,.16);color:#fff;display:grid;place-items:center;z-index:2}

/* ================= \u0627\u0644\u0647\u0648\u064A\u0629: \u0644\u0645\u0629 \u0639\u0644\u0649 \u0627\u0644\u0646\u0627\u0631 ================= */
body{
  font-family:'Tajawal','Segoe UI',Tahoma,'Noto Kufi Arabic',Arial,'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji','Twemoji Mozilla',sans-serif;
  background:
    radial-gradient(95% 55% at 50% 112%, rgba(255,138,61,.30) 0%, rgba(255,138,61,0) 60%),
    radial-gradient(130% 85% at 50% -10%, #3C1673 0%, #1B0A34 58%, #130620 100%) no-repeat,
    #130620;
}
.hdr .title,.gate h1,.hero .greet,.hero .ttl,.cv-name,.cv-game-t,.sheet h2,.empty-txt b,.play-h{font-family:'Baloo Bhaijaan 2','Tajawal','Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji','Twemoji Mozilla',sans-serif}

/* \u0627\u0644\u0647\u064A\u062F\u0631 */
.hdr{background:transparent;border-bottom:1px solid var(--line)}
.hdr .brand{display:flex;flex-direction:column;line-height:1.1;gap:1px}
.hdr .title{font-size:19px;color:#FFF3D8;letter-spacing:.3px}
.hdr .tagline{font-size:11px;color:var(--amber);font-weight:700}
.hdr .me{background:rgba(247,208,98,.08);border-color:rgba(247,208,98,.28);color:#F3E6FF}
.hdr .me .av{width:30px;height:30px;font-size:13px}
.hdr .mark{width:40px;height:40px;border-radius:13px;display:grid;place-items:center;
  background:linear-gradient(160deg,rgba(247,208,98,.20),rgba(255,138,61,.12));border:1px solid rgba(247,208,98,.35)}
.hdr .mark svg{width:22px;height:22px}

/* \u0627\u0644\u0646\u0627\u0641 \u0628\u0627\u0631 */
.nav{background:rgba(16,6,30,.92);border-top:1px solid var(--line);gap:6px;padding:7px 8px calc(9px + env(safe-area-inset-bottom));height:auto;min-height:var(--nav)}
.nav button{flex:1;flex-direction:column;gap:2px;padding:7px 4px;border-radius:16px;font-size:10.5px;color:#9B85BE;font-weight:700}
.nav button.on{background:rgba(247,208,98,.12);color:var(--gold);box-shadow:inset 0 0 0 1px rgba(247,208,98,.35)}
.nav .badge{top:2px;inset-inline-end:calc(50% - 24px)}

/* \u0627\u0644\u0628\u0637\u0627\u0642\u0629 \u0627\u0644\u0631\u0626\u064A\u0633\u064A\u0629 */
.hero{margin:8px 12px 4px;border-radius:24px;padding:14px 14px 12px;position:relative;overflow:hidden;
  background:linear-gradient(165deg,#3E1878 0%,#281049 58%,#1E0C3C 100%);
  border:1px solid rgba(247,208,98,.22);box-shadow:0 12px 30px rgba(0,0,0,.35)}
.hero .greet{font-size:18px;color:#FFF3D8;margin-bottom:8px;line-height:1.35}
.hero .scene{position:relative;height:104px;margin:2px 0 6px}
.hero .scene svg{width:100%;height:100%;display:block}
.hero .ttl{font-size:17px;color:#FFF3D8;margin:0 0 2px}
.hero .sub{font-size:12.5px;color:#C9B4E6;line-height:1.5;margin-bottom:10px}
.hero .go{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;border-radius:16px;padding:12px;
  background:linear-gradient(135deg,#FBBA59,#F7D062);color:#2A0F12;font-weight:800;font-size:15px;
  box-shadow:0 8px 20px rgba(247,208,98,.25)}
.hero .go:active{transform:translateY(1px)}
.hero .live{position:absolute;inset-inline-start:14px;top:14px;display:inline-flex;align-items:center;gap:6px;
  background:rgba(226,96,110,.18);border:1px solid rgba(226,96,110,.5);color:#FFC9CF;font-size:11px;font-weight:700;
  border-radius:99px;padding:4px 10px}
.hero .live i{width:7px;height:7px;border-radius:50%;background:#FF6B7A;box-shadow:0 0 8px #FF6B7A}

/* \u0642\u0627\u064A\u0645\u0629 \u0627\u0644\u0645\u062D\u0627\u062F\u062B\u0627\u062A */
.row-item{border-bottom:1px solid rgba(247,208,98,.09);padding:11px 14px}
.row-item:active{background:rgba(247,208,98,.06)}
.av{background:linear-gradient(160deg,#3B1B6B,#281049);color:#F3E6FF;border:1px solid rgba(247,208,98,.22)}
.av.on{box-shadow:0 0 0 2px var(--gold)}
.row-item .nm{color:#FFF3D8}
.row-item .un{background:linear-gradient(135deg,#FBBA59,#F7D062);color:#2A0F12}

/* \u0641\u0642\u0627\u0639\u0627\u062A \u0627\u0644\u0634\u0627\u062A */
.msgs{background:radial-gradient(85% 45% at 50% 108%, rgba(255,138,61,.13) 0%, rgba(255,138,61,0) 62%)}
.msg{border-radius:18px;padding:8px 12px 6px;box-shadow:0 4px 14px rgba(0,0,0,.22)}
.msg.in{background:rgba(58,28,102,.72);border:1px solid rgba(247,208,98,.16);border-start-start-radius:6px;color:#F1E7FF}
.msg.out{background:linear-gradient(140deg,#FBBA59,#F0C455);border:1px solid rgba(255,255,255,.22);
  border-start-end-radius:6px;color:#2A0F12}
.msg .meta{color:rgba(243,230,255,.55)}
.msg.out .meta{color:rgba(42,15,18,.6)}
.msg .tick{color:rgba(243,230,255,.6)}
.msg .tick.read{color:#8BE3A8}
.gline .gnm{color:var(--amber);font-weight:800;font-size:12px}
.sysline{background:rgba(247,208,98,.10);color:#D8C6F0;border:1px solid rgba(247,208,98,.16)}

/* \u0627\u0644\u0643\u0648\u0645\u0628\u0648\u0632\u0631 */
.composer{background:rgba(16,6,30,.94);border-top:1px solid var(--line)}
.composer .inp{background:rgba(255,255,255,.06);border:1px solid rgba(247,208,98,.22);border-radius:22px}
.composer input{color:#FFF3D8}
.composer input::placeholder{color:#9B85BE}
.send{background:linear-gradient(135deg,#FBBA59,#F7D062);color:#2A0F12}
.iconbtn{color:#E8D8FF}
.fab{background:linear-gradient(135deg,#FBBA59,#F7D062);color:#2A0F12;box-shadow:0 10px 26px rgba(247,208,98,.32)}

/* \u0623\u0632\u0631\u0627\u0631 \u0639\u0627\u0645\u0629 */
.btn{background:linear-gradient(135deg,#FBBA59,#F7D062);color:#2A0F12;border-radius:14px}
.btn.line{background:transparent;border:1px solid rgba(247,208,98,.35);color:#F3E6FF}
.btn.ghost{background:rgba(255,255,255,.06);color:#F3E6FF;border:1px solid rgba(247,208,98,.18)}
.sheet{background:linear-gradient(170deg,#2B1150,#190A31);border:1px solid rgba(247,208,98,.22)}
.field input{background:rgba(255,255,255,.05);border:1px solid rgba(247,208,98,.22);color:#FFF3D8;border-radius:14px}
.gate .logo .mark{background:linear-gradient(160deg,#3A1670,#1E0C3C);border:1px solid rgba(247,208,98,.3)}

/* \u0634\u0627\u0634\u0629 \u0627\u0644\u0645\u0643\u0627\u0644\u0645\u0629 \u0627\u0644\u062F\u0627\u0626\u0631\u064A\u0629 */
.callview{background:
  radial-gradient(70% 45% at 50% 52%, rgba(255,138,61,.22) 0%, rgba(255,138,61,0) 70%),
  radial-gradient(120% 80% at 50% -10%, #3C1673 0%, #1B0A34 60%, #12051F 100%)}
.callview .cv-top{flex:0 0 auto;text-align:center;padding:14px 16px 0}
.callview .cv-name{font-size:20px;color:#FFF3D8}
.callview .cv-badge{display:inline-flex;align-items:center;gap:7px;margin-top:8px;border-radius:99px;padding:6px 12px;
  background:rgba(226,96,110,.16);border:1px solid rgba(226,96,110,.45);color:#FFC9CF;font-size:12px;font-weight:700}
.callview .cv-badge i{width:7px;height:7px;border-radius:50%;background:#FF6B7A;box-shadow:0 0 8px #FF6B7A}
.callview .cv-badge b{color:#FFE6C7;font-weight:800;font-variant-numeric:tabular-nums}
.ring{position:relative;--rs:min(84vw,320px,44vh);width:var(--rs);height:var(--rs);margin:8px auto 0;flex:0 0 auto}
.ring .dash{position:absolute;inset:0;border:1px dashed rgba(247,208,98,.28);border-radius:50%}
.ring .dash2{position:absolute;inset:12%;border:1px solid rgba(247,208,98,.10);border-radius:50%}
.ring .fire{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:94px;height:112px}
.ring .fire svg{width:100%;height:100%;filter:drop-shadow(0 10px 26px rgba(255,138,61,.45))}
.seat{position:absolute;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:6px;width:96px}
.seat .av{width:62px;height:62px;font-size:21px;border:2px solid rgba(247,208,98,.45);box-shadow:0 6px 18px rgba(0,0,0,.4)}
.seat.me .av{border-color:var(--gold);box-shadow:0 0 0 4px rgba(247,208,98,.16)}
.seat .lbl{font-size:11px;font-weight:700;color:#F3E6FF;background:rgba(16,6,30,.8);
  border:1px solid rgba(247,208,98,.22);border-radius:99px;padding:3px 9px;white-space:nowrap;max-width:104px;overflow:hidden;text-overflow:ellipsis}
.seat .lbl.you{color:var(--gold)}
.seat .muted{position:absolute;top:-2px;inset-inline-end:2px;width:20px;height:20px;border-radius:50%;
  background:#E2606E;color:#fff;display:grid;place-items:center}
.seat .muted svg{width:12px;height:12px}
.cv-ctrls{flex:0 0 auto;display:flex;align-items:flex-start;justify-content:center;gap:16px;padding:14px 16px calc(20px + env(safe-area-inset-bottom))}
.callview .cbtn{min-width:64px;background:none;border-radius:0;padding:0;display:flex;flex-direction:column;align-items:center;gap:7px;color:#E8D8FF}
.callview .cbtn.end{background:none;color:#E8D8FF}
.cbtn .ci{width:56px;height:56px;border-radius:50%;display:grid;place-items:center;
  background:rgba(255,255,255,.08);border:1px solid rgba(247,208,98,.22)}
.cbtn .cl{font-size:11px;font-weight:700;color:#B8A2D8}
.cbtn.on .ci{background:linear-gradient(135deg,#FBBA59,#F7D062);color:#2A0F12;border-color:transparent}
.cbtn.on .cl{color:var(--gold)}
.cbtn.end .ci{background:#E2606E;color:#fff;border-color:transparent;box-shadow:0 8px 22px rgba(226,96,110,.4)}
.cbtn.end .cl{color:#FFB9C1}
.cbtn.ans .ci{background:linear-gradient(135deg,#FBBA59,#F7D062);color:#2A0F12;border-color:transparent;
  box-shadow:0 8px 22px rgba(247,208,98,.35);animation:pulse 1.4s infinite}
@keyframes pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.07)}}
.callview video.remote{border-radius:0}
.callview video.local{border-radius:18px;border:1px solid rgba(247,208,98,.35);inset-inline-end:14px;top:14px}

/* ---------- \u0634\u0627\u0634\u0629 \u0627\u0644\u0644\u0645\u0629 ---------- */
.lama{padding:2px 0 10px}
.lama .greet{font-family:'Baloo Bhaijaan 2','Tajawal',sans-serif;font-size:22px;color:#FFF3D8;padding:10px 16px 2px}
.lama .lsub{font-size:12.5px;color:#B8A2D8;padding:0 16px 12px}
.lcard{position:relative;margin:0 12px;border-radius:26px;padding:16px 16px 14px;
  background:linear-gradient(165deg,#3E1878 0%,#281049 58%,#1E0C3C 100%);
  border:1px solid rgba(247,208,98,.22);box-shadow:0 12px 30px rgba(0,0,0,.35)}
.lcard .chip{position:absolute;top:14px;inset-inline-start:14px;font-size:11px;font-weight:800;color:#2A0F12;
  background:linear-gradient(135deg,#FBBA59,#F7D062);border-radius:99px;padding:4px 11px;z-index:3}
.lcard .scene{position:relative;height:134px;margin:6px 0 2px}
.lcard .scene-art{position:absolute;inset:0}
.lcard .scene-art svg{width:100%;height:100%}
.lcard .game-bubble{position:absolute;top:0;left:50%;transform:translateX(-50%);width:58px;height:42px;
  border-radius:14px;border:1.5px dashed rgba(247,208,98,.55);background:rgba(20,7,37,.55);
  display:grid;place-items:center;color:var(--gold);z-index:2}
.lcard .ttl{font-family:'Baloo Bhaijaan 2','Tajawal',sans-serif;font-size:19px;color:#FFF3D8;margin:8px 0 4px}
.lcard .desc{font-size:13px;color:#C9B4E6;line-height:1.65;margin-bottom:14px}
.lcard .go{width:100%;border-radius:16px;padding:12px;font-weight:800;font-size:15px;
  background:linear-gradient(135deg,#FBBA59,#F7D062);color:#2A0F12;box-shadow:0 8px 20px rgba(247,208,98,.25)}
.lsoon{text-align:center;font-size:12px;color:#9B85BE;padding:16px 24px}

/* \u0642\u0627\u0626\u0645\u0629 \u0627\u062E\u062A\u064A\u0627\u0631 \u0627\u0644\u0623\u0639\u0636\u0627\u0621 + \u0644\u0633\u062A\u0629 \u0627\u0644\u0644\u0645\u0651\u0627\u062A */
.glist{margin:10px 0 0}
.lbl{font-size:12px;color:var(--muted);margin:10px 0 2px}
.picklist{max-height:34vh;overflow:auto;margin:4px 0 8px;border-radius:16px;background:rgba(255,255,255,.03)}
.pick{display:flex;align-items:center;gap:10px;padding:8px 10px;border-bottom:1px solid var(--line);cursor:pointer}
.pick:last-child{border-bottom:0}
.pick .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:700}
.pick .box{width:24px;height:24px;border-radius:8px;border:1px solid rgba(255,255,255,.25);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:14px}
.pick.on .box{background:#ff7a18;border-color:#ff7a18;color:#1a0d05}

/* ===== \u0639\u0644\u0627\u0645\u0629 7amlagaa \u0627\u0644\u062D\u064A\u0651\u0629 \u0648\u0631\u0627 \u0643\u0644 \u062A\u0628\u0648\u064A\u0628 ===== */
#app{position:relative}
.brandwm{position:fixed;inset:0;z-index:0;pointer-events:none;overflow:hidden;display:flex;align-items:center;justify-content:center;padding-bottom:9vh;user-select:none}
body.chat-open .brandwm{display:none}
/* \u0627\u0644\u0644\u0645\u0629 \u0648\u0627\u0644\u0643\u0648\u0644: \u0627\u0644\u0645\u062D\u062A\u0648\u0649 \u0641\u064A \u0627\u0644\u0646\u0635\u060C \u0641\u0646\u0646\u0632\u0651\u0644 \u0627\u0644\u0639\u0644\u0627\u0645\u0629 \u062A\u062D\u062A\u064A\u0647 \u0641\u064A \u0627\u0644\u0645\u0633\u0627\u062D\u0629 \u0627\u0644\u0641\u0627\u0636\u064A\u0629 */
body.tab-lama .brandwm,body.tab-calls .brandwm{align-items:flex-end;padding-bottom:17vh}
.brandwm .wm-art{width:min(78vw,330px);opacity:1;filter:drop-shadow(0 0 22px rgba(255,110,20,.26)) saturate(1.15)}
.brandwm .wm-art svg{width:100%;height:auto;display:block}
.shell{position:relative;z-index:1}

.brandwm svg .word{transform-box:fill-box;transform-origin:center bottom;animation:brandSway 13s ease-in-out infinite alternate}
@keyframes brandSway{
  0%{transform:translateY(2px) rotate(-1.8deg) scale(1)}
  45%{transform:translateY(-5px) rotate(.6deg) scale(1.012)}
  100%{transform:translateY(-9px) rotate(2.1deg) scale(1.02)}
}
.brandwm svg .fl{transform-box:fill-box;transform-origin:center bottom;animation:flameUp 1.9s ease-in-out infinite alternate}
@keyframes flameUp{
  0%{transform:scaleY(.7) scaleX(1.06) translateY(3px);opacity:.5}
  55%{transform:scaleY(1.02) scaleX(.97) translateY(-1px);opacity:.85}
  100%{transform:scaleY(1.16) scaleX(.9) translateY(-4px);opacity:1}
}
.brandwm svg .em{animation:emberUp 6.4s linear infinite;opacity:.9}
@keyframes emberUp{
  0%{transform:translateY(6px);opacity:0}
  14%{opacity:.95}
  70%{opacity:.55}
  100%{transform:translateY(-140px);opacity:0}
}
.brandwm svg .glow{transform-box:fill-box;transform-origin:center;animation:breathe 5.6s ease-in-out infinite alternate}
@keyframes breathe{
  0%{opacity:.32;transform:scale(.95)}
  100%{opacity:.72;transform:scale(1.06)}
}

/* \u0627\u0644\u0639\u0644\u0627\u0645\u0629 \u062C\u0648\u0647 \u0634\u0627\u0634\u0629 \u0627\u0644\u0645\u062D\u0627\u062F\u062B\u0629 \u0643\u0645\u0627\u0646 (\u062A\u062D\u062A \u0627\u0644\u0631\u0633\u0627\u064A\u0644\u060C \u0645\u0646 \u063A\u064A\u0631 \u0623\u064A \u0644\u0645\u0633) */
.screen>*{position:relative;z-index:1}
.screen>.wm-in{position:absolute;inset:0;z-index:0;pointer-events:none;display:flex;align-items:center;justify-content:center;opacity:.85}
.screen>.wm-in svg{width:min(80vw,340px);height:auto;opacity:.55}
.verline{margin:14px 0 2px;text-align:center;font-size:11.5px;letter-spacing:.3px;color:var(--muted);direction:ltr}

@media (prefers-reduced-motion: reduce){
  .brandwm svg .word,.brandwm svg .fl,.brandwm svg .em,.brandwm svg .glow{animation:none !important}
  .brandwm svg .glow{opacity:.5}
}

/* ---------- \u0627\u0644\u0627\u0633\u062A\u064A\u0643\u0631\u0627\u062A ---------- */
.stkpanel{display:flex;flex-direction:column;gap:8px;padding:8px 10px 10px;background:var(--panel);border-top:1px solid var(--line);max-height:46vh}
.stkpacks{display:flex;gap:6px;overflow-x:auto;padding-bottom:2px}
.stkchip{flex:0 0 auto;padding:6px 12px;border-radius:999px;background:var(--panel2);border:1px solid var(--line);font-size:13px;color:var(--ink);white-space:nowrap}
.stkchip.on{background:var(--gold);color:#1B0A34;border-color:var(--gold);font-weight:700}
.stkchip.add{border-style:dashed}
.stkgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(62px,1fr));gap:6px;overflow-y:auto;max-height:24vh}
.stkcell{position:relative;aspect-ratio:1;border-radius:14px;background:rgba(255,255,255,.04);display:grid;place-items:center;padding:4px}
.stkcell img{width:100%;height:100%;object-fit:contain;display:block}
.stkcell .snddot{position:absolute;inset-inline-end:3px;bottom:0;font-size:11px;line-height:1}
.stk-empty{font-size:12px;color:var(--muted);padding:4px 2px;line-height:1.5}
.stkacts{display:flex;gap:6px;overflow-x:auto}
.stkacts .btn{flex:0 0 auto;white-space:nowrap}
/* \u0631\u0633\u0627\u0644\u0629 \u0627\u0633\u062A\u064A\u0643\u0631: \u0635\u0648\u0631\u0629 \u0644\u0648\u062D\u062F\u0647\u0627\u060C \u0628\u062F\u0648\u0646 \u0641\u0642\u0627\u0639\u0629 \u0648\u0628\u062F\u0648\u0646 \u0648\u0642\u062A */
.msg.stkimg{background:none!important;border:0!important;box-shadow:none!important;padding:0!important;max-width:none}
.msg.stkimg .meta{display:none}
.stkmsg{position:relative;display:block;line-height:0}
.stkmsg img.stkmsg-img{width:132px;height:132px;object-fit:contain;display:block}
.stkmsg .stk-snd{position:absolute;inset-inline-end:2px;bottom:2px;width:22px;height:22px;border-radius:50%;background:rgba(20,7,37,.8);display:grid;place-items:center;color:var(--gold);line-height:0}
.stkmsg .stk-snd svg{width:14px;height:14px}
/* \u0642\u0635 \u0627\u0644\u0635\u0648\u0631\u0629 */
.crop-wrap{position:fixed;inset:0;z-index:120;background:rgba(6,2,16,.94);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:16px}
.crop-hint{font-size:13px;color:var(--muted);text-align:center;max-width:320px;line-height:1.6}
.crop-stage{position:relative;overflow:hidden;border-radius:18px;background:#000;touch-action:none;border:2px solid rgba(247,208,98,.5)}
.crop-img{position:absolute;top:0;left:0;transform-origin:0 0;max-width:none;user-select:none;-webkit-user-drag:none}
.crop-zoom{width:min(320px,80vw);accent-color:var(--gold)}
.crop-btns{display:flex;gap:10px}
.rec-box{display:flex;flex-direction:column;align-items:center;gap:12px;background:var(--panel);padding:20px;border-radius:18px;border:1px solid var(--line);min-width:240px}
.rec-time{font-size:22px;font-weight:800;color:var(--gold)}
.stk-prev{display:grid;place-items:center;padding:6px}
.stk-prev img{width:120px;height:120px;object-fit:contain}
.snd-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.snd-ok{font-size:13px;color:var(--green)}

/* ---------- \u062E\u0644\u0641\u064A\u0627\u062A \u0627\u0644\u0634\u0627\u062A ---------- */
.screen{background:var(--bg)}
body[data-theme="lama"] .screen{background:radial-gradient(120% 70% at 50% 100%, #2E1052 0%, var(--bg) 60%) no-repeat, var(--bg)}
body[data-theme="lama"] .msgs{background:radial-gradient(85% 45% at 50% 108%, rgba(255,138,61,.13) 0%, rgba(255,138,61,0) 62%)}
body[data-theme="night"] .screen{background:linear-gradient(180deg,#060A16,#0B1224 55%,#101A33)}
body[data-theme="night"] .msgs{background:radial-gradient(70% 42% at 50% 0%, rgba(110,150,255,.12), rgba(110,150,255,0) 70%)}
body[data-theme="sand"] .screen{background:linear-gradient(180deg,#1B140D,#241B12 55%,#2C2116)}
body[data-theme="sand"] .msgs{background:radial-gradient(80% 46% at 50% 106%, rgba(226,180,104,.14), rgba(226,180,104,0) 66%)}
body[data-theme="fire"] .screen{background:linear-gradient(180deg,#1E060A,#350C0E 55%,#4A1408)}
body[data-theme="fire"] .msgs{background:radial-gradient(85% 50% at 50% 110%, rgba(255,110,40,.20), rgba(255,110,40,0) 64%)}
.swatches{display:flex;gap:8px;flex-wrap:wrap;flex:0 0 auto}
.swatch{display:flex;flex-direction:column;align-items:center;gap:4px;padding:6px 8px;border-radius:14px;border:1px solid var(--line);background:var(--panel2)}
.swatch.on{border-color:var(--gold);box-shadow:inset 0 0 0 2px rgba(247,208,98,.22)}
.sw-dot{width:34px;height:34px;border-radius:10px;display:block}
.sw-lama .sw-dot{background:radial-gradient(120% 80% at 50% 100%,#3B1466,#1B0A34)}
.sw-night .sw-dot{background:linear-gradient(180deg,#060A16,#101A33)}
.sw-sand .sw-dot{background:linear-gradient(180deg,#1B140D,#2C2116)}
.sw-fire .sw-dot{background:linear-gradient(180deg,#1E060A,#4A1408)}
.sw-nm{font-size:11px;color:var(--muted)}
.swatch.on .sw-nm{color:var(--ink)}
.callview .sink{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none}
.callview .sink-a{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none}
/* \u0627\u0644\u062B\u064A\u0645\u0627\u062A: \u0645\u062A\u063A\u064A\u0651\u0631\u0627\u062A \u0627\u0644\u0635\u0641\u062D\u0629 + \u0627\u0644\u0634\u0631\u064A\u0637 \u0648\u0627\u0644\u0643\u062A\u0627\u0628\u0629 \u0648\u0641\u0642\u0627\u0639\u0627\u062A \u0627\u0644\u0648\u0627\u0631\u062F */
body[data-theme="night"]{--bg:#070B18;--bg2:#0B1224;--panel:#080E1C;--panel2:#111A2E;--in:#16233F;--line:rgba(140,170,255,.16)}
body[data-theme="night"] .composer,body[data-theme="night"] .nav{background:rgba(8,14,28,.94)}
body[data-theme="night"] .msg.in{background:rgba(24,38,68,.85);border-color:rgba(140,170,255,.18)}
body[data-theme="sand"]{--bg:#1B140D;--bg2:#241B12;--panel:#140F09;--panel2:#2A2015;--in:#2B2115;--line:rgba(226,180,104,.18)}
body[data-theme="sand"] .composer,body[data-theme="sand"] .nav{background:rgba(20,15,9,.94)}
body[data-theme="sand"] .msg.in{background:rgba(58,44,28,.88);border-color:rgba(226,180,104,.2)}
body[data-theme="fire"]{--bg:#1E060A;--bg2:#350C0E;--panel:#160407;--panel2:#3A1112;--in:#3A1112;--line:rgba(255,140,80,.18)}
body[data-theme="fire"] .composer,body[data-theme="fire"] .nav{background:rgba(22,4,7,.94)}
body[data-theme="fire"] .msg.in{background:rgba(72,26,20,.88);border-color:rgba(255,140,80,.2)}
.callview .snd-hint{position:absolute;z-index:6;inset-inline:16px;top:calc(50% + 40px);margin:auto;padding:12px 16px;border-radius:14px;
  background:rgba(247,208,98,.96);color:#1B0A34;font-weight:800;font-size:14px;box-shadow:0 8px 24px rgba(0,0,0,.4)}

/* ---------- \u062F\u0648\u0645\u064A\u0646\u0648 \u0623\u0648\u0646\u0644\u0627\u064A\u0646 (\u063A\u0631\u0641\u0629) ---------- */
.rhero{margin:10px 12px 4px;padding:14px;border-radius:18px;background:linear-gradient(150deg,#3A1663,#1F0C3C);border:1px solid var(--line)}
.rhero-t{font-family:'Baloo Bhaijaan 2','Tajawal',sans-serif;font-size:20px;color:#FFF3D8}
.rhero-s{font-size:12px;color:var(--muted);margin:2px 0 10px;line-height:1.5}
.rhero-b{display:flex;gap:8px}
.roomview{position:absolute;inset:0;z-index:30;display:flex;flex-direction:column;background:var(--bg)}
.roomview .turnbar{justify-content:space-between}
.roomview .dot{width:8px;height:8px;border-radius:50%;background:#6b5a86;display:inline-block;margin-inline-end:6px}
.roomview .dot.on{background:#63d68a;box-shadow:0 0 8px rgba(99,214,138,.8)}
.rboard{display:flex;gap:4px;overflow-x:auto;padding:10px;min-height:58px;align-items:center;background:rgba(0,0,0,.28);border-radius:14px;margin:8px 10px;border:1px solid var(--line)}
.rhand{display:flex;gap:6px;overflow-x:auto;padding:8px 12px 6px;align-items:flex-end;min-height:96px}
.ropp{font-size:12px;color:var(--muted);text-align:center;padding:2px 0}
.ract{display:flex;gap:8px;padding:6px 12px 10px;flex-wrap:wrap}
.ract .hint{font-size:12px;color:var(--muted);padding:6px 2px}
.dm-t{display:flex;flex-direction:column;align-items:center;justify-content:space-between;background:linear-gradient(160deg,#FFFDF6,#EFE4CE);border:1px solid #C9B89A;border-radius:7px;box-shadow:0 3px 8px rgba(0,0,0,.35);padding:4px 3px;flex:0 0 auto}
.dm-t .dh{position:relative;width:100%;flex:1;display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(3,1fr);place-items:center}
.dm-t .dp{width:5px;height:5px;border-radius:50%;background:#241046;display:block}
.dm-t .ddiv{width:82%;height:1px;background:#C9B89A;margin:3px 0}
.dm-t.hz{flex-direction:row;padding:3px 4px}
.dm-t.hz .ddiv{width:1px;height:82%;margin:0 3px}
.rhand .dm-t{width:44px;height:88px}
.rboard .dm-t.hz{width:68px;height:36px}
.rhand .dm-t.playable{border-color:var(--gold);box-shadow:0 0 0 2px rgba(247,208,98,.6),0 6px 14px rgba(0,0,0,.45);transform:translateY(-8px);cursor:pointer}
.rchat{border-top:1px solid var(--line);background:var(--panel);max-height:44vh;display:flex;flex-direction:column}
.rchat-list{overflow-y:auto;padding:8px 12px;display:flex;flex-direction:column;gap:6px;min-height:80px}
.rcm{font-size:13px;color:var(--ink);line-height:1.45}
.rcm b{color:var(--gold);font-weight:700}
.rcm.me b{color:#9fe6b5}
.rcm em{font-size:10px;color:var(--muted);font-style:normal;margin-inline-start:6px}
.rchat-inp{display:flex;gap:8px;padding:8px 10px calc(8px + env(safe-area-inset-bottom));align-items:center}
.rchat-inp input{flex:1;background:var(--panel2);border:1px solid var(--line);border-radius:22px;padding:10px 14px;color:var(--ink);outline:none}
/* \u062A\u0631\u062A\u064A\u0628 \u0634\u0627\u0634\u0629 \u0627\u0644\u063A\u0631\u0641\u0629: \u0627\u0644\u0637\u0627\u0648\u0644\u0629 \u0641\u0648\u0642\u060C \u0627\u0644\u0625\u064A\u062F \u062A\u062D\u062A \u0641\u0648\u0642 \u0627\u0644\u0623\u0632\u0631\u0627\u0631 */
.roomview{justify-content:flex-start}
.roomview .rhand{margin-top:auto;background:rgba(0,0,0,.18);border-top:1px solid var(--line)}
.roomview .rboard{flex:0 0 auto}
.roomview .ract{flex:0 0 auto;background:transparent}
.rhand .dm-t{transition:transform .12s ease, box-shadow .12s ease}
/* \u0627\u0644\u0637\u0627\u0648\u0644\u0629: \u0645\u0633\u0627\u062D\u0629 \u0643\u0627\u0641\u064A\u0629 \u0644\u0644\u062D\u062C\u0631 \u0627\u0644\u0623\u0641\u0642\u064A \u0648\u0645\u0641\u064A\u0634 \u0642\u0635 */
.roomview .rboard{min-height:96px;padding:14px 12px;align-items:center;overflow-y:hidden}
.roomview .rboard .dm-t.hz{width:86px;height:58px}
.roomview .rboard .dm-t .dh{padding:2px}
.roomview .rhand{padding:10px 12px 12px;min-height:104px}
/* \u0627\u0644\u0637\u0627\u0648\u0644\u0629 \u0648\u0627\u0644\u0625\u064A\u062F \u0645\u0646 \u0627\u0644\u0634\u0645\u0627\u0644 \u0644\u0644\u064A\u0645\u064A\u0646 \u0639\u0634\u0627\u0646 \u062A\u0631\u062A\u064A\u0628 \u0627\u0644\u0623\u062D\u062C\u0627\u0631 \u064A\u0637\u0627\u0628\u0642 \u0627\u0644\u0634\u0627\u0634\u0629 */
.roomview .rboard,.roomview .rhand,.roomview .dm-t{direction:ltr}
/* \u0627\u0644\u0634\u0627\u062A \u062C\u0627\u0646\u0628 \u0627\u0644\u0644\u0639\u0628\u0629: \u0628\u064A\u0645\u0644\u0627 \u0627\u0644\u0645\u0633\u0627\u062D\u0629 \u0628\u064A\u0646 \u0627\u0644\u0637\u0627\u0648\u0644\u0629 \u0648\u0627\u0644\u0625\u064A\u062F */
.roomview .rchat{flex:1 1 auto;min-height:0;max-height:none;border-top:1px solid var(--line);background:rgba(0,0,0,.14)}
.roomview .rchat-list{flex:1 1 auto;min-height:0}
.rchat-ttl{font-size:11px;color:var(--muted);padding:8px 12px 0;font-weight:700}
.roomview .rhand{margin-top:0}
.roomview .ract{padding-bottom:calc(8px + env(safe-area-inset-bottom))}
/* \u0627\u0644\u0639\u0644\u0627\u0645\u0629 \u0627\u0644\u062E\u0644\u0641\u064A\u0629: \u0628\u0633 \u0639\u0644\u0649 \u0627\u0644\u0634\u0627\u0634\u0627\u062A \u0627\u0644\u0641\u0627\u0636\u064A\u0629 */
body.has-content .brandwm{display:none}
/* \u0623\u064A\u0642\u0648\u0646\u0627\u062A \u0643\u0631\u0648\u062A \u0627\u0644\u0623\u0644\u0639\u0627\u0628 SVG */
.tile .em{display:grid;place-items:center;color:var(--gold);line-height:0}
.tile .em svg{width:30px;height:30px}

/* ---------- \u0634\u0643\u0644 \u0627\u0644\u063A\u0631\u0641\u0629 (\u0637\u0628\u0642\u0627\u064B \u0644\u062A\u0635\u0627\u0645\u064A\u0645 \u062D\u0633\u0627\u0645) ---------- */
.roomview{position:absolute;inset:0;z-index:30;display:flex;flex-direction:column;overflow-y:auto;
  background:radial-gradient(120% 55% at 50% 0%, #3E1869 0%, #1B0A34 55%, #150826 100%)}
.rg-hdr{display:flex;align-items:center;gap:8px;padding:10px 12px 4px}
.rg-hdr-mid{flex:1;min-width:0;text-align:center}
.rg-t{font-family:'Baloo Bhaijaan 2','Tajawal',sans-serif;font-size:19px;color:var(--gold);line-height:1.2}
.rg-chip{font-size:11px;color:var(--muted);background:rgba(247,208,98,.10);border:1px solid var(--line);border-radius:999px;padding:2px 10px;display:inline-block;margin-top:3px}
.rg-ic{width:36px;height:36px;border-radius:12px;display:grid;place-items:center;color:var(--gold);background:rgba(247,208,98,.08);border:1px solid var(--line);flex:0 0 auto}
.rg-ic svg{width:19px;height:19px}
.rg-players{display:flex;align-items:center;gap:6px;padding:8px 10px 4px}
.rg-pc{flex:1;min-width:0;background:linear-gradient(160deg,rgba(58,22,99,.92),rgba(31,12,60,.92));border:1px solid rgba(247,208,98,.35);border-radius:16px;padding:8px 6px;display:flex;flex-direction:column;align-items:center;gap:2px}
.rg-av{width:46px;height:46px;border-radius:50%;display:grid;place-items:center;background:#2A1350;border:2px solid var(--gold);font-weight:800;color:var(--gold);font-size:19px}
.rg-av.on{box-shadow:0 0 0 3px rgba(99,214,138,.28)}
.rg-pn{font-size:13px;font-weight:800;color:#FFF3D8;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rg-sub{font-size:10px;color:var(--muted)}
.rg-win{font-size:11px;color:#2A0F12;background:linear-gradient(140deg,#FBBA59,#F0C455);border-radius:999px;padding:1px 10px;margin-top:3px;font-weight:700}
.rg-vs{font-size:11px;font-weight:800;color:var(--gold);background:#1B0A34;border:1px solid var(--line);border-radius:50%;width:30px;height:30px;display:grid;place-items:center;flex:0 0 auto}
.rg-pill{display:flex;align-items:center;justify-content:center;gap:10px;margin:8px auto;padding:9px 20px;border-radius:999px;
  background:linear-gradient(140deg,#FBBA59,#F0C455);color:#2A0F12;font-weight:800;font-size:14px;box-shadow:0 6px 18px rgba(247,208,98,.22);max-width:92%}
.rg-pill .sp{opacity:.6;font-size:11px}
.rg-area{padding:6px 12px;display:flex;flex-direction:column;gap:8px}
.rg-note{text-align:center;font-size:11px;color:var(--muted);padding:8px 12px}
.rg-acts{display:flex;gap:8px;padding:0 12px 8px}
.rg-btn{flex:1;display:flex;align-items:center;justify-content:center;gap:6px;padding:11px 6px;border-radius:14px;
  background:rgba(247,208,98,.10);border:1px solid rgba(247,208,98,.4);color:var(--gold);font-weight:700;font-size:12px}
.rg-btn.gold{background:linear-gradient(140deg,#FBBA59,#F0C455);color:#2A0F12;border-color:transparent}
.rg-btn .ci svg{width:16px;height:16px}
.rg-leave{margin:2px 12px calc(12px + env(safe-area-inset-bottom));padding:13px;border-radius:16px;border:1px solid rgba(247,208,98,.5);color:var(--gold);font-weight:700}
/* \u0625\u0643\u0633 \u0623\u0648 */
.xo-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;background:rgba(0,0,0,.28);border:2px solid rgba(247,208,98,.5);
  border-radius:22px;padding:10px;box-shadow:0 0 30px rgba(247,208,98,.12)}
.xo-cell{aspect-ratio:1;border-radius:14px;background:rgba(30,10,55,.75);border:1px solid rgba(247,208,98,.18);display:grid;place-items:center;padding:0}
.xo-cell.has{background:rgba(58,22,99,.6)}
.xo-cell.win{background:rgba(247,208,98,.18);border-color:var(--gold);box-shadow:0 0 18px rgba(247,208,98,.45)}
.xo-m{font-family:'Baloo Bhaijaan 2','Tajawal',sans-serif;font-size:56px;font-weight:800;line-height:1;
  background:linear-gradient(160deg,#FFE9A8,#E8A93C);-webkit-background-clip:text;background-clip:text;color:transparent;
  filter:drop-shadow(0 3px 6px rgba(0,0,0,.55))}
.roomview .rchat{max-height:44vh}
/* \u0633\u0644\u0645 \u0648\u062A\u0639\u0628\u0627\u0646 */
.sn-grid{display:grid;grid-template-columns:repeat(10,1fr);gap:2px;background:rgba(0,0,0,.3);border:2px solid rgba(247,208,98,.45);border-radius:16px;padding:6px}
.sn-c{position:relative;aspect-ratio:1;border-radius:5px;background:rgba(45,18,78,.85);display:grid;place-items:center;font-size:8px;color:rgba(248,241,231,.55)}
.sn-c.lad{background:rgba(99,214,138,.18);border:1px solid rgba(99,214,138,.45)}
.sn-c.snk{background:rgba(226,96,110,.18);border:1px solid rgba(226,96,110,.45)}
.sn-c.goal{background:rgba(247,208,98,.3);border:1px solid var(--gold)}
.sn-n{position:absolute;top:1px;inset-inline-start:2px;font-size:7px;opacity:.7}
.sn-tok{position:absolute;inset:0;display:grid;place-items:center;gap:1px}
.sn-tok i{width:8px;height:8px;border-radius:50%;background:#F7D062;display:block;box-shadow:0 0 6px rgba(247,208,98,.7)}
.sn-tok i.hidden{display:none}
.sn-tok.me i:first-child{background:#63D68A;box-shadow:0 0 6px rgba(99,214,138,.8)}
.sn-info{text-align:center;font-size:11px;color:var(--muted);padding:2px}
.rg-note{white-space:normal;line-height:1.5}
.sn-roll{display:flex;align-items:center;justify-content:center;gap:8px}
.sn-roll .ci svg{width:18px;height:18px;display:block}
/* \u0634\u0628\u0643\u0629 \u0633\u0644\u0645 \u0648\u062A\u0639\u0628\u0627\u0646: \u0645\u0641\u064A\u0634 \u062E\u0631\u0648\u062C \u0623\u0641\u0642\u064A */
.roomview{overflow-x:hidden}
.sn-grid{width:100%;box-sizing:border-box}
.sn-c{min-width:0;min-height:0;overflow:hidden}
.sn-n{font-size:6px}
.rg-note{overflow-wrap:anywhere}
.rg-note{max-width:100%;padding-inline:16px;text-align:center}
/* \u0644\u0648\u062F\u0648 */
.ld-grid{display:grid;grid-template-columns:repeat(15,1fr);grid-template-rows:repeat(15,1fr);gap:1px;aspect-ratio:1;
  width:100%;background:rgba(0,0,0,.35);border:2px solid rgba(247,208,98,.45);border-radius:18px;padding:4px;position:relative}
.ld-c{background:rgba(38,16,68,.85);border-radius:3px}
.ld-c.track{background:rgba(58,28,100,.9);border:1px solid rgba(247,208,98,.12)}
.ld-c.start.p0{background:rgba(247,208,98,.55)}
.ld-c.start.p1{background:rgba(99,214,138,.5)}
.ld-c.home.p0{background:rgba(247,208,98,.3)}
.ld-c.home.p1{background:rgba(99,214,138,.28)}
.ld-base{background:color-mix(in srgb, var(--pc) 22%, rgba(20,7,37,.9));border:2px solid var(--pc);border-radius:12px}
.ld-tok{display:grid;place-items:center;z-index:2}
.ld-tok i{width:min(4.6vw,20px);height:min(4.6vw,20px);border-radius:50%;background:var(--pc);border:2px solid rgba(20,7,37,.75);box-shadow:0 2px 6px rgba(0,0,0,.5);display:block}
.ld-tok.mine i{border-color:#fff}
.ld-tok.pick{cursor:pointer;animation:ldPulse 1s ease-in-out infinite alternate}
.ld-tok.done i{opacity:.75}
@keyframes ldPulse{from{transform:scale(1)}to{transform:scale(1.18)}}
/* \u0637\u0627\u0648\u0644\u0629 \u0627\u0644\u0632\u0647\u0631 */
.tw-wrap{display:flex;flex-direction:column;gap:6px;background:rgba(0,0,0,.28);border:2px solid rgba(247,208,98,.4);border-radius:16px;padding:8px}
.tw-row{display:grid;grid-template-columns:repeat(12,1fr);gap:2px}
.tw-pt{position:relative;min-height:64px;border-radius:6px;background:rgba(45,18,78,.7);display:flex;flex-direction:column;align-items:center;justify-content:flex-end;padding:2px}
.tw-pt.live{box-shadow:inset 0 0 0 1px rgba(247,208,98,.7)}
.tw-no{position:absolute;top:1px;font-size:7px;color:rgba(248,241,231,.45)}
.tw-stack{display:flex;flex-direction:column-reverse;align-items:center;gap:1px;padding-bottom:2px}
.tw-stack.up{flex-direction:column}
.tw-stack.can{cursor:pointer;outline:2px solid rgba(247,208,98,.8);border-radius:6px}
.tw-ch{width:min(2.6vw,12px);height:min(2.6vw,12px);border-radius:50%;display:block;border:1px solid rgba(0,0,0,.5)}
.tw-ch.p0{background:#F7D062}
.tw-ch.p1{background:#63D68A}
.tw-more{font-size:8px;color:#FFF3D8}
.tw-mid{display:flex;align-items:center;justify-content:space-between;padding:2px 4px;font-size:11px;color:var(--muted)}
.tw-bar b,.tw-off b{display:inline-block;min-width:16px;text-align:center;border-radius:6px;padding:0 4px;margin-inline-start:4px}
.tw-bar b.p0,.tw-off b.p0{background:rgba(247,208,98,.25);color:#F7D062}
.tw-bar b.p1,.tw-off b.p1{background:rgba(99,214,138,.25);color:#63D68A}
.tw-dice{display:flex;gap:4px}
.tw-die{width:24px;height:24px;border-radius:6px;background:#FFF3D8;color:#2A0F12;font-weight:800;display:grid;place-items:center;font-size:13px}
.tw-pick{display:flex;gap:6px;flex-wrap:wrap;padding:4px 0}
.tw-baract{display:flex;gap:6px;flex-wrap:wrap}
/* \u0637\u0631\u0646\u064A\u0628 */
.tn-wrap{display:flex;flex-direction:column;gap:8px}
.tn-score{display:flex;flex-wrap:wrap;gap:8px;font-size:11px;color:var(--muted);justify-content:center}
.tn-bids{display:flex;flex-wrap:wrap;gap:6px;font-size:11px;color:var(--muted);align-items:center}
.tn-b{background:rgba(255,255,255,.06);border-radius:6px;padding:1px 6px}
.tn-b.me{background:rgba(247,208,98,.2);color:#F7D062}
.tn-bidrow,.tn-suits{display:flex;flex-wrap:wrap;gap:5px;justify-content:center}
.tn-table{display:flex;gap:6px;justify-content:center;min-height:74px;align-items:center}
.tn-slot{display:flex;flex-direction:column;align-items:center;gap:2px}
.tn-who{font-size:9px;color:var(--muted)}
.tn-hand{display:flex;gap:3px;overflow-x:auto;padding:4px 0}
.tcard{min-width:34px;height:52px;border-radius:6px;background:#FFF6E4;color:#241022;display:flex;flex-direction:column;align-items:center;justify-content:center;font-weight:800;flex:0 0 auto}
.tcard.red{color:#C0392B}
.tcard .tr{font-size:13px;line-height:1}
.tcard .ts{font-size:13px;line-height:1}
.tcard.sm{min-width:28px;height:42px}
.tcard.play{box-shadow:0 0 0 2px #63D68A;cursor:pointer}
.tcard.dim{opacity:.45}
.btn.red{color:#F08A7E;border-color:rgba(240,138,126,.5)}
/* \u0623\u062A\u0648\u0628\u064A\u0633 \u0643\u0648\u0645\u0628\u0644\u064A\u062A */
.ab-wrap{display:flex;flex-direction:column;gap:8px}
.ab-head{display:flex;align-items:center;justify-content:space-between}
.ab-round{font-size:12px;color:var(--muted)}
.ab-letter{width:44px;height:44px;border-radius:12px;background:#F7D062;color:#2A0F12;font-weight:800;font-size:24px;display:grid;place-items:center}
.ab-row{display:flex;align-items:center;gap:8px}
.ab-cat{min-width:52px;font-size:12px;color:var(--muted)}
.ab-inp{flex:1;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);border-radius:10px;padding:10px;color:var(--text);font-family:inherit;font-size:14px}
.ab-scores{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;font-size:12px;color:var(--muted)}
.ab-sc{background:rgba(255,255,255,.06);border-radius:8px;padding:3px 8px}
.ab-sc.me{background:rgba(247,208,98,.18);color:#F7D062}
/* \u0627\u0644\u062C\u0627\u0633\u0648\u0633 */
.js-wrap{display:flex;flex-direction:column;gap:8px}
.js-role{display:flex;flex-direction:column;align-items:center;gap:2px;padding:12px;border-radius:14px;background:rgba(99,214,138,.12);border:1px solid rgba(99,214,138,.35)}
.js-role.spy{background:rgba(240,138,126,.12);border-color:rgba(240,138,126,.4)}
.js-rl{font-size:11px;color:var(--muted)}
.js-rv{font-size:22px;font-weight:800}
.js-rt{font-size:10px;color:var(--muted)}
.js-votes{display:flex;flex-wrap:wrap;gap:6px;justify-content:center}
.js-res{display:flex;flex-direction:column;align-items:center;gap:3px;font-size:12px;color:var(--muted)}
/* ====== \u0633\u062A\u0627\u064A\u0644 \u0627\u0644\u063A\u0631\u0641: \u0644\u064A\u0644 \u0628\u0646\u0641\u0633\u062C\u064A + \u0630\u0647\u0628\u064A (\u0632\u064A \u0627\u0644\u062F\u064A\u0632\u0627\u064A\u0646\u0627\u062A) ====== */
.roomview{
  background:
    radial-gradient(1.5px 1.5px at 18% 12%, rgba(255,215,120,.55), transparent 60%),
    radial-gradient(1.5px 1.5px at 78% 22%, rgba(255,215,120,.4), transparent 60%),
    radial-gradient(1.5px 1.5px at 42% 68%, rgba(255,255,255,.35), transparent 60%),
    radial-gradient(1.5px 1.5px at 88% 82%, rgba(255,215,120,.35), transparent 60%),
    radial-gradient(120% 80% at 50% 0%, #2A1350 0%, #1A0C36 45%, #0E0620 100%) !important;
}
.roomview .rg-hdr{
  background:linear-gradient(180deg, rgba(58,28,104,.95), rgba(36,16,70,.95));
  border:1.5px solid rgba(240,199,94,.55);
  border-radius:22px; box-shadow:0 6px 20px rgba(0,0,0,.35), inset 0 0 18px rgba(240,199,94,.08);
  padding:8px 10px;
}
.roomview .rg-t{font-weight:800;letter-spacing:.2px}
.roomview .rg-chip{color:#F2CE6A;font-size:11px}
.roomview .rg-ic{background:rgba(255,255,255,.06);border:1px solid rgba(240,199,94,.45);border-radius:14px;color:#F2CE6A}
.roomview .rg-players{gap:10px}
.roomview .rg-pc{
  background:linear-gradient(180deg, rgba(52,24,96,.95), rgba(30,13,60,.95));
  border:1.5px solid rgba(240,199,94,.5); border-radius:20px;
  box-shadow:0 8px 22px rgba(0,0,0,.4), inset 0 1px 0 rgba(255,255,255,.06);
  padding:12px 10px;
}
.roomview .rg-pc.me{border-color:#F2CE6A;box-shadow:0 8px 26px rgba(240,199,94,.28), inset 0 0 18px rgba(240,199,94,.1)}
.roomview .rg-av{
  width:58px;height:58px;border-radius:50%;
  background:radial-gradient(circle at 35% 30%, #6C4BB6, #2A1350 70%);
  border:2px solid rgba(240,199,94,.75); box-shadow:0 0 0 4px rgba(240,199,94,.12);
  font-size:22px;font-weight:800;color:#FFE9AE;
}
.roomview .rg-av.on{box-shadow:0 0 0 4px rgba(99,214,138,.18), 0 0 14px rgba(99,214,138,.35)}
.roomview .rg-pn{font-size:14px;font-weight:800;color:#FFF3D8}
.roomview .rg-sub{font-size:10px;color:rgba(255,240,210,.6)}
.roomview .rg-win{
  background:linear-gradient(180deg,#F7D77E,#E3AE3F); color:#2A1206; font-weight:800;
  border-radius:12px; padding:2px 10px; font-size:10px; margin-top:6px;
  box-shadow:0 3px 10px rgba(0,0,0,.3);
}
.roomview .rg-vs{color:#F2CE6A;font-weight:800;opacity:.8}
.roomview .rg-pill{
  background:linear-gradient(180deg,#F7D77E,#E3AE3F); color:#2A1206; font-weight:800;
  border-radius:999px; padding:9px 18px; box-shadow:0 6px 18px rgba(227,174,63,.35);
  border:0; font-size:13px;
}
.roomview .rg-pill .sp{color:#8A5A12}
.roomview .rg-area{
  background:linear-gradient(180deg, rgba(46,20,88,.9), rgba(24,10,50,.95));
  border:1.5px solid rgba(240,199,94,.45); border-radius:20px;
  box-shadow:inset 0 0 24px rgba(0,0,0,.45), 0 8px 22px rgba(0,0,0,.35);
  padding:12px 10px;
}
.roomview .rg-note{color:rgba(255,240,210,.75)}
.roomview .rg-btn, .roomview .btn{
  background:linear-gradient(180deg,#F9DC8A,#E0AA39); color:#2A1206;
  border:0; border-radius:16px; font-weight:800;
  box-shadow:0 6px 18px rgba(224,170,57,.32), inset 0 1px 0 rgba(255,255,255,.5);
}
.roomview .rg-btn.line, .roomview .btn.line{
  background:rgba(255,255,255,.05); color:#F2CE6A; border:1.5px solid rgba(240,199,94,.6); box-shadow:none;
}
.roomview .rg-leave{
  background:rgba(255,255,255,.04); color:#F2CE6A; border:1.5px solid rgba(240,199,94,.45); border-radius:16px;
}
/* \u062F\u0648\u0645\u064A\u0646\u0648: \u0623\u062D\u062C\u0627\u0631 \u0643\u0628\u064A\u0631\u0629 \u0663\u062F */
.roomview .dm-t{
  background:linear-gradient(160deg,#FFFDF4 0%,#F4E7C8 55%,#E7D3A8 100%);
  border:1px solid rgba(120,90,30,.35); border-radius:10px;
  box-shadow:0 6px 12px rgba(0,0,0,.45), inset 0 1px 0 #fff, inset 0 -3px 6px rgba(150,115,50,.25);
}
.roomview .rhand .dm-t{width:46px;height:76px}
.roomview .rhand .dm-t.playable{box-shadow:0 0 0 2px #F2CE6A, 0 8px 16px rgba(242,206,106,.35)}
.roomview .dm-t .dp{background:#3A1B4A;width:6px;height:6px;border-radius:50%;box-shadow:inset 0 -1px 1px rgba(0,0,0,.5)}
.roomview .dm-t .ddiv{background:linear-gradient(180deg, rgba(120,90,30,.05), rgba(120,90,30,.5), rgba(120,90,30,.05))}
.roomview .rboard{background:linear-gradient(180deg, rgba(20,8,42,.85), rgba(38,16,72,.85));border-radius:14px;padding:10px;border:1px solid rgba(240,199,94,.25)}
.roomview .rboard .dm-t.hz{width:92px;height:66px}
.roomview .sn-roll{background:linear-gradient(180deg,#F9DC8A,#E0AA39);color:#2A1206;font-weight:800}
.roomview .sn-info{color:rgba(255,240,210,.78)}
.roomview .rchat{background:rgba(20,8,42,.95);border:1px solid rgba(240,199,94,.35);border-radius:16px}
/* \u0634\u0631\u064A\u0637 \u0627\u0644\u0646\u062A\u064A\u062C\u0629 \u0648\u0627\u0644\u0645\u0624\u0642\u062A */
.rg-scorerow{display:flex;align-items:center;justify-content:center;gap:8px;font-size:11px;color:rgba(255,240,210,.8);margin-bottom:6px}
.rg-round{background:rgba(255,255,255,.07);border:1px solid rgba(240,199,94,.35);border-radius:999px;padding:2px 10px;color:#F2CE6A}
.rg-score{max-width:90px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rg-scoren{font-weight:800;color:#FFE9AE;font-size:14px}
.rg-colon{color:rgba(255,240,210,.5)}
.rg-timer{display:flex;justify-content:center;margin-bottom:8px}
.rg-tsec{
  background:linear-gradient(180deg,#F9DC8A,#E0AA39);color:#2A1206;font-weight:800;font-size:20px;
  border-radius:14px;padding:4px 18px;box-shadow:0 6px 18px rgba(224,170,57,.35);
  font-variant-numeric:tabular-nums;
}
.rg-timer.warn .rg-tsec{background:linear-gradient(180deg,#F6A08F,#D9534F);color:#2A0A06;animation:pulse 1s infinite}
@keyframes pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.06)}}
/* \u062A\u0631\u0627\u0628\u064A\u0632\u0629 \u0627\u0644\u062F\u0648\u0645\u064A\u0646\u0648: \u062C\u0648\u062E \u0623\u062E\u0636\u0631 \u0628\u0625\u0637\u0627\u0631 \u062E\u0634\u0628 */
.dm-table{
  position:relative;border-radius:28px;padding:14px 10px 10px;
  background:radial-gradient(120% 90% at 50% 0%, #2f9e57 0%, #1f7d43 45%, #145c30 100%);
  border:12px solid #6b3f1e;
  box-shadow:inset 0 0 0 3px rgba(255,255,255,.08), inset 0 12px 30px rgba(0,0,0,.35), 0 14px 30px rgba(0,0,0,.45);
  overflow:hidden;
}
.dm-seats{display:flex;justify-content:space-between;gap:6px;margin-bottom:6px;position:relative;z-index:2}
.dm-seat{display:flex;flex-direction:column;align-items:center;position:relative;min-width:64px}
.dm-av{width:42px;height:42px;border-radius:50%;display:grid;place-items:center;font-weight:800;color:#2A1206;background:radial-gradient(circle at 35% 30%,#FFE7A8,#E0AA39);border:2px solid rgba(255,255,255,.7);box-shadow:0 4px 10px rgba(0,0,0,.35)}
.dm-seat.team .dm-av{background:radial-gradient(circle at 35% 30%,#BFF3D3,#4FBF7C)}
.dm-badge{position:absolute;top:-4px;inset-inline-end:6px;min-width:20px;height:20px;border-radius:10px;background:#FFF3D8;color:#2A1206;font-size:11px;font-weight:800;display:grid;place-items:center;box-shadow:0 2px 6px rgba(0,0,0,.35)}
.dm-nm{font-size:10px;color:#EAF7EE;margin-top:2px;max-width:70px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dm-table .rboard{background:rgba(0,0,0,.18);border:1px solid rgba(255,255,255,.12);border-radius:14px;padding:10px 8px;min-height:96px;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:4px;position:relative;z-index:2}
.dm-table .rboard .dm-t.hz{width:70px;height:52px}
.dm-table .rhand{display:flex;gap:5px;justify-content:center;overflow-x:auto;padding:10px 4px 4px;background:linear-gradient(180deg, rgba(0,0,0,.05), rgba(0,0,0,.28));border-radius:14px;margin-top:8px;position:relative;z-index:2}
.dm-table .rhand .dm-t{width:48px;height:80px}
.dm-hud{display:flex;gap:6px;justify-content:center;margin-top:6px;position:relative;z-index:2}
.dm-chip{background:rgba(0,0,0,.35);color:#EAF7EE;border-radius:999px;padding:2px 10px;font-size:10px}
.dm-chip.gold{background:linear-gradient(180deg,#F9DC8A,#E0AA39);color:#2A1206;font-weight:800}
.dm-timer{position:absolute;top:8px;left:50%;transform:translateX(-50%);z-index:3;margin:0}
.dm-timer .rg-tsec{font-size:16px;padding:2px 12px;border-radius:12px}
.roomview .rg-acts{justify-content:flex-end;gap:8px;background:transparent;border:0;padding:0}
.roomview .rg-acts .rg-btn{width:auto;padding:8px 14px;border-radius:999px;font-size:12px}
/* \u062F\u0648\u0645\u064A\u0646\u0648: \u062A\u0641\u0627\u0635\u064A\u0644 \u0623\u062E\u064A\u0631\u0629 */
.roomview:has(.dm-table) .rg-players{display:none}
.roomview:has(.dm-table) .ropp{position:absolute;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none}
.roomview:has(.dm-table) .rg-area{padding:8px 6px}
.dm-table{min-height:430px;display:flex;flex-direction:column;justify-content:center}
.dm-table .rboard{flex:0 0 auto;min-height:110px}
.dm-table .rhand{margin-top:auto}
.roomview .rg-acts{display:flex;justify-content:center;gap:8px;flex-wrap:wrap}
.roomview .rg-acts .rg-btn{flex:0 0 auto !important;width:auto !important;min-width:0;padding:8px 16px;border-radius:999px;font-size:12px}
.roomview .rg-leave{max-width:240px;margin:6px auto 0}
/* \u062F\u0648\u0645\u064A\u0646\u0648: \u0628\u0627\u0646\u0644\u0627\u062A \u0627\u0644\u0644\u0627\u0639\u0628\u064A\u0646 + \u0633\u0644\u0633\u0644\u0629 \u0645\u062A\u0639\u0631\u062C\u0629 + \u0634\u0627\u062A \u0633\u0631\u064A\u0639 */
.dm-panels{display:flex;gap:6px;justify-content:space-between;margin-bottom:6px;position:relative;z-index:2}
.dm-panel{flex:1;display:flex;align-items:center;gap:6px;background:rgba(0,0,0,.32);border:1px solid rgba(255,255,255,.16);border-radius:12px;padding:5px 7px;min-width:0}
.dm-panel.me{border-color:#F2CE6A;background:rgba(0,0,0,.42)}
.dm-panel.team .dm-av{background:radial-gradient(circle at 35% 30%,#BFF3D3,#4FBF7C)}
.dm-pinfo{min-width:0;flex:1}
.dm-prow{display:flex;justify-content:space-between;gap:4px;font-size:9px;color:#DDEEDF}
.dm-sc{background:linear-gradient(180deg,#F9DC8A,#E0AA39);color:#2A1206;font-weight:800;border-radius:8px;padding:0 6px}
.dm-tl{opacity:.9}
.dm-table .rboard{flex-direction:column;gap:3px}
.dm-crow{display:flex;gap:3px;justify-content:center;align-items:center}
.dm-crow.rev{flex-direction:row-reverse}
.dm-quick{display:flex;gap:4px;justify-content:center;margin-top:6px;position:relative;z-index:2}
.dm-emo{background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.2);border-radius:10px;font-size:15px;line-height:1;padding:4px 6px;cursor:pointer}
.dm-timer{position:static;transform:none;margin:0}
.dm-hud{align-items:center}
.dm-emo{font-family:inherit;font-size:11px;font-weight:700;color:#EAF7EE;padding:5px 8px}
/* \u062A\u0648\u062D\u064A\u062F \u0627\u0644\u0647\u0648\u064A\u0629: \u0628\u0646\u0641\u0633\u062C\u064A \u0648\u0630\u0647\u0628\u064A \u0641\u064A \u0643\u0644 \u0634\u0627\u0634\u0627\u062A \u0627\u0644\u0623\u0644\u0639\u0627\u0628 (\u0645\u0641\u064A\u0634 \u0623\u062E\u0636\u0631) */
.dm-table{
  background:radial-gradient(120% 90% at 50% 0%, #4A2382 0%, #33165C 45%, #1E0C3A 100%);
  border:10px solid #C9A24A;
  box-shadow:inset 0 0 0 3px rgba(255,255,255,.06), inset 0 12px 30px rgba(0,0,0,.45), 0 14px 30px rgba(0,0,0,.5), 0 0 22px rgba(201,162,74,.25);
}
.dm-table::after{box-shadow:inset 0 0 46px rgba(0,0,0,.5)}
.dm-panel{background:linear-gradient(180deg, rgba(72,34,124,.95), rgba(38,17,70,.95));border:1px solid rgba(240,199,94,.45)}
.dm-panel.me{border-color:#F2CE6A;box-shadow:0 0 12px rgba(242,206,106,.35)}
.dm-panel.team .dm-av{background:radial-gradient(circle at 35% 30%,#D9C7FF,#8E6BD1);color:#2A1206}
.dm-table .rboard{background:rgba(20,8,42,.55);border:1px solid rgba(240,199,94,.3)}
.dm-table .rhand{background:linear-gradient(180deg, rgba(20,8,42,.25), rgba(20,8,42,.6))}
.dm-chip{background:rgba(20,8,42,.7);border:1px solid rgba(240,199,94,.3);color:#F3E7C8}
.dm-emo{background:rgba(240,199,94,.14);border:1px solid rgba(240,199,94,.4);color:#F6E3B4}
.dm-nm{color:#FFF3D8}
.dm-prow{color:#E8D9B8}
.dm-table .rhand{justify-content:safe center;padding-inline:8px}
.dm-panel .dm-pinfo{direction:rtl}
.dm-prow{flex-direction:row-reverse}
/* \u0625\u0643\u0633 \u0623\u0648: \u0634\u0628\u0643\u0629 \u0643\u0628\u064A\u0631\u0629 \u0645\u062A\u0648\u0647\u062C\u0629 \u0630\u0647\u0628\u064A/\u0628\u0646\u0641\u0633\u062C\u064A */
.roomview .xo-grid{
  display:grid;grid-template-columns:repeat(3,1fr);gap:8px;max-width:340px;margin:6px auto 10px;
  padding:10px;border-radius:22px;
  background:radial-gradient(120% 120% at 50% 0%, #3C1A6E, #1E0C3A 70%);
  border:2px solid rgba(240,199,94,.55);
  box-shadow:0 12px 28px rgba(0,0,0,.45), inset 0 0 26px rgba(240,199,94,.08);
}
.roomview .xo-cell{
  aspect-ratio:1/1;border-radius:16px;border:1.5px solid rgba(240,199,94,.35);
  background:linear-gradient(180deg, rgba(72,34,124,.9), rgba(38,17,70,.95));
  display:grid;place-items:center;font-size:44px;font-weight:800;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.06), 0 6px 14px rgba(0,0,0,.35);
}
.roomview .xo-cell.has{border-color:rgba(240,199,94,.7)}
.roomview .xo-cell .xo-m.x{color:#F2CE6A;text-shadow:0 0 14px rgba(242,206,106,.55)}
.roomview .xo-cell .xo-m.o{color:#CBB2FF;text-shadow:0 0 14px rgba(203,178,255,.5)}
.roomview .xo-cell.win{background:linear-gradient(180deg,#F9DC8A,#E0AA39);border-color:#FFF3D8}
.roomview .xo-cell.win .xo-m{color:#2A1206;text-shadow:none}
/* \u0644\u0648\u062F\u0648 \u0648\u0633\u0644\u0645 \u0648\u062A\u0639\u0628\u0627\u0646: \u0625\u0637\u0627\u0631 \u0630\u0647\u0628\u064A \u0639\u0644\u0649 \u0627\u0644\u0628\u0648\u0631\u062F */
.roomview .ludo-board, .roomview .sn-board{
  border-radius:18px;border:2px solid rgba(240,199,94,.5);
  box-shadow:0 10px 24px rgba(0,0,0,.4), inset 0 0 22px rgba(0,0,0,.35);
  background:radial-gradient(120% 120% at 50% 0%, #3C1A6E, #1E0C3A 75%);
}
/* \u062F\u0648\u0645\u064A\u0646\u0648: \u0627\u0644\u062A\u0631\u0627\u0628\u064A\u0632\u0629 \u062A\u0645\u0644\u0623 \u0627\u0644\u0634\u0627\u0634\u0629 \u0648\u0627\u0644\u0623\u0632\u0631\u0627\u0631 \u0639\u0644\u0649 \u0637\u0631\u0641\u0647\u0627 */
.roomview:has(.dm-table){display:flex;flex-direction:column;min-height:100dvh;position:relative;padding-bottom:6px}
.roomview:has(.dm-table) .rg-area{flex:1 1 auto;display:flex;min-height:0;padding:6px}
.roomview:has(.dm-table) .dm-table{flex:1 1 auto;min-height:0}
.roomview:has(.dm-table) .rg-note{display:none}
.roomview:has(.dm-table) .rg-acts{position:absolute;z-index:6;bottom:14px;inset-inline-end:12px;flex-direction:column;gap:8px;align-items:flex-end}
.roomview:has(.dm-table) .rg-acts .rg-btn{width:44px !important;height:44px;padding:0 !important;border-radius:50% !important;display:grid;place-items:center;font-size:0}
.roomview:has(.dm-table) .rg-acts .rg-btn .ci{font-size:16px;display:grid;place-items:center}
.roomview:has(.dm-table) .rg-acts .rg-btn span:not(.ci){display:none}
.roomview:has(.dm-table) .rg-leave{max-width:200px;margin:4px auto 0;font-size:12px;padding:8px 14px}
.roomview:has(.dm-table) .rg-acts{bottom:104px}
.dm-table .rhand{flex-wrap:wrap;justify-content:center;overflow:visible}
/* \u0627\u0644\u0623\u0632\u0631\u0627\u0631 \u0627\u0644\u0639\u0627\u0626\u0645\u0629 \u0627\u062A\u0634\u0627\u0644\u062A: \u0627\u0644\u062F\u0631\u062F\u0634\u0629 \u0648\u0627\u0644\u0645\u0643\u0627\u0644\u0645\u0629 \u0641\u064A \u0627\u0644\u0634\u0631\u064A\u0637 \u0627\u0644\u0639\u0644\u0648\u064A */
.roomview:has(.dm-table) .rg-acts{display:none !important}
.roomview:has(.dm-table) .rg-leave{margin-top:6px}
/* \u0634\u0637\u0631\u0646\u062C: \u0628\u0648\u0631\u062F \u0628\u0646\u0641\u0633\u062C\u064A/\u0630\u0647\u0628\u064A \u0648\u0642\u0637\u0639 \u0628\u0647\u0648\u064A\u062A\u0646\u0627 */
.roomview .ch-board{border:3px solid rgba(240,199,94,.75);border-radius:14px;overflow:hidden;box-shadow:0 14px 30px rgba(0,0,0,.5), inset 0 0 24px rgba(0,0,0,.35);background:#1E0C3A;padding:0}
.roomview .ch-sq.light{background:linear-gradient(160deg,#F4DFA8,#E4C87E)}
.roomview .ch-sq.dark{background:linear-gradient(160deg,#4A2382,#2C1150)}
.roomview .ch-sq.last{box-shadow:inset 0 0 0 3px #F2CE6A}
.roomview .ch-sq.sel{box-shadow:inset 0 0 0 3px #63D68A}
.roomview .ch-sq{position:relative;font-size:30px}
.roomview .ch-pc.w{color:#FFF6E0;text-shadow:0 2px 3px rgba(0,0,0,.55), 0 0 10px rgba(242,206,106,.35)}
.roomview .ch-pc.b{color:#1B0A33;text-shadow:0 1px 2px rgba(255,255,255,.35), 0 0 10px rgba(0,0,0,.6)}
.roomview .sn-info{background:rgba(20,8,42,.55);border:1px solid rgba(240,199,94,.28);border-radius:10px;padding:3px 10px;display:inline-block;margin:3px auto;font-size:11px}
.roomview .rg-area{text-align:center}
.roomview .rg-clock{margin-top:6px;background:linear-gradient(180deg,#F9DC8A,#E0AA39);color:#2A1206;font-weight:800;border-radius:12px;padding:2px 12px;font-size:14px;font-variant-numeric:tabular-nums;box-shadow:0 4px 12px rgba(224,170,57,.35)}
.roomview .rg-clock.low{background:linear-gradient(180deg,#F6A08F,#D9534F);color:#2A0A06}
.roomview .ch-board{width:100%;max-width:100%}
.roomview:has(.ch-board){display:flex;flex-direction:column;min-height:100dvh}
.roomview:has(.ch-board) .rg-area{flex:1 1 auto;display:flex;flex-direction:column;justify-content:center}
.roomview .tn-score, .roomview .ab-scores{color:#E8D9B8}
.roomview .tcard{background:linear-gradient(160deg,#FFFDF4,#EFDDB6);box-shadow:0 4px 10px rgba(0,0,0,.4)}
.roomview .tcard.play{box-shadow:0 0 0 2px #63D68A, 0 6px 14px rgba(99,214,138,.35)}
/* \u0637\u0631\u0646\u064A\u0628: \u062A\u0631\u0627\u0628\u064A\u0632\u0629 \u0643\u0627\u0645\u0644\u0629 + \u0643\u0631\u0648\u062A \u0623\u0643\u0628\u0631 */
.roomview:has(.tn-wrap){display:flex;flex-direction:column;min-height:100dvh}
.roomview:has(.tn-wrap) .rg-area{flex:1 1 auto;display:flex;min-height:0}
.tn-wrap{flex:1 1 auto;display:flex;flex-direction:column;gap:6px;min-height:0}
.roomview:has(.tn-wrap) .rg-win{display:none}
.roomview:has(.tn-wrap) .rg-players{gap:6px}
.roomview:has(.tn-wrap) .rg-pc{padding:8px 6px}
.roomview:has(.tn-wrap) .rg-av{width:44px;height:44px;font-size:18px}
.tn-table{flex:1 1 auto;min-height:170px;display:flex;gap:10px;justify-content:center;align-items:center;background:radial-gradient(120% 90% at 50% 0%, #4A2382 0%, #2C1150 55%, #1B0A33 100%);border:2px solid rgba(240,199,94,.55);border-radius:20px;box-shadow:inset 0 0 30px rgba(0,0,0,.45), 0 10px 24px rgba(0,0,0,.4)}
.tn-slot{gap:4px}
.tcard{min-width:46px;height:66px;border-radius:8px}
.tcard .tr{font-size:15px}
.tcard .ts{font-size:15px}
.tcard.sm{min-width:54px;height:78px}
.tcard.sm .tr,.tcard.sm .ts{font-size:17px}
.tn-hand{justify-content:center;flex-wrap:wrap;gap:4px;margin-top:auto;padding-bottom:4px}
.tn-score{font-size:10px;color:#E8D9B8;background:rgba(20,8,42,.5);border:1px solid rgba(240,199,94,.25);border-radius:10px;padding:3px 8px}
.tn-bids{justify-content:center}
.roomview .xo-grid{width:min(340px,92vw);min-height:0}
.roomview .xo-cell{width:100%;min-width:0}
.roomview .sn-grid{width:100%;border-radius:16px}
.roomview .sn-n{font-size:9px;opacity:.85}
.roomview .sn-gl{font-size:9px;font-weight:800;color:#F2CE6A;line-height:1}
.roomview .sn-gl.down{color:#F08A7E}
.roomview .sn-c{position:relative;padding:2px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px}
.roomview .sn-c.lad{border-color:rgba(242,206,106,.7);background:linear-gradient(180deg, rgba(242,206,106,.16), rgba(72,34,124,.9))}
.roomview .sn-c.snk{border-color:rgba(240,138,126,.6);background:linear-gradient(180deg, rgba(240,138,126,.14), rgba(72,34,124,.9))}
.roomview:has(.sn-grid){display:flex;flex-direction:column;min-height:100dvh}
.roomview:has(.sn-grid) .rg-area{flex:1 1 auto;display:flex;flex-direction:column;justify-content:center}
/* \u0644\u0648\u062F\u0648: \u0628\u064A\u0648\u062A \u0645\u0644\u0648\u0651\u0646\u0629 \u0648\u0642\u0637\u0639 \u0623\u0643\u0628\u0631 \u0648\u0645\u0631\u0643\u0632 */
.roomview .ld-grid{width:100%;max-width:100%;aspect-ratio:1;background:radial-gradient(120% 120% at 50% 0%, #3C1A6E, #180A30 75%);border:2px solid rgba(240,199,94,.55);border-radius:18px;padding:4px;gap:1px}
.roomview .ld-base{background:linear-gradient(180deg, rgba(255,255,255,.05), rgba(20,8,42,.85));border:1.5px solid rgba(240,199,94,.35);border-radius:14px;display:grid;place-items:center;opacity:.5}
.roomview .ld-base.on{opacity:1;border-color:var(--pc);box-shadow:inset 0 0 18px rgba(0,0,0,.45)}
.roomview .ld-yard{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:8px;background:rgba(255,255,255,.9);border-radius:10px;width:62%;height:62%}
.roomview .ld-yard i{border-radius:50%;background:#EDE3FF;border:1.5px solid var(--pc);display:block}
.roomview .ld-c{background:rgba(58,26,104,.85);border:1px solid rgba(240,199,94,.18);border-radius:4px}
.roomview .ld-c.home{background:rgba(242,206,106,.2)}
.roomview .ld-center{background:linear-gradient(135deg,#F9DC8A,#E0AA39);border-radius:10px;display:grid;place-items:center;color:#2A1206;font-size:16px;box-shadow:0 0 14px rgba(240,199,94,.5)}
.roomview .ld-tok i{width:min(5.4vw,24px);height:min(5.4vw,24px);border-radius:50%;background:radial-gradient(circle at 35% 30%, rgba(255,255,255,.65), var(--pc));border:2px solid rgba(20,8,42,.85);box-shadow:0 3px 8px rgba(0,0,0,.55)}
.roomview .ld-tok.mine i{border-color:#fff;box-shadow:0 0 0 2px rgba(255,255,255,.35), 0 3px 8px rgba(0,0,0,.55)}
/* \u0634\u0637\u0631\u0646\u062C: \u062A\u0628\u0627\u064A\u0646 \u0627\u0644\u0642\u0637\u0639 \u0639\u0644\u0649 \u0627\u0644\u0645\u0631\u0628\u0639\u0627\u062A */
.roomview .ch-pc.w{color:#FFFDF5;text-shadow:0 1px 0 #6B4E12, 1px 0 0 #6B4E12, -1px 0 0 #6B4E12, 0 -1px 0 #6B4E12, 0 3px 6px rgba(0,0,0,.75)}
.roomview .ch-pc.b{color:#160829;text-shadow:0 1px 0 rgba(255,214,120,.85), 1px 0 0 rgba(255,214,120,.85), -1px 0 0 rgba(255,214,120,.85), 0 -1px 0 rgba(255,214,120,.85), 0 2px 5px rgba(0,0,0,.6)}
/* \u0632\u0631\u0627\u0631 \u0627\u0644\u062F\u0631\u062F\u0634\u0629 \u0648\u0627\u0644\u0645\u0643\u0627\u0644\u0645\u0629: \u0646\u0633\u062E\u0629 \u0648\u0627\u062D\u062F\u0629 \u0628\u0633 (\u0641\u064A \u0627\u0644\u0634\u0631\u064A\u0637 \u0627\u0644\u0639\u0644\u0648\u064A) */
.roomview .rg-acts .rg-btn:not(.gold){display:none}
.roomview .ld-tok{position:relative;z-index:6;display:grid;place-items:center}
.roomview .ld-tok i{width:min(6vw,26px);height:min(6vw,26px)}

/* ---------- \u0637\u0627\u0648\u0644\u0629 \u0627\u0644\u0632\u0647\u0631: \u0645\u062B\u0644\u062B\u0627\u062A \u062D\u0642\u064A\u0642\u064A\u0629 \u0648\u0642\u0637\u0639 \u0648\u0627\u0636\u062D\u0629 ---------- */
.tw-pt{background:transparent!important;justify-content:flex-end;padding:0}
.tw-pt::before{content:'';position:absolute;inset:0;background:rgba(38,15,66,.92);clip-path:polygon(0 0,100% 0,50% 100%)}
.tw-wrap>.tw-row:nth-child(2n+1) .tw-pt::before{background:rgba(56,24,92,.92)}
.tw-pt.alt::before{background:rgba(24,9,44,.95)}
.tw-wrap>.tw-row:first-child .tw-pt{justify-content:flex-start}
.tw-wrap>.tw-row:first-child .tw-pt::before{clip-path:polygon(0 0,100% 0,50% 100%)}
.tw-wrap>.tw-row:last-child .tw-pt::before{clip-path:polygon(50% 0,100% 100%,0 100%)}
.tw-wrap>.tw-row:first-child .tw-stack{flex-direction:column;position:relative;z-index:2}
.tw-wrap>.tw-row:last-child .tw-stack{flex-direction:column-reverse;position:relative;z-index:2}
.tw-pt.live::after{content:'';position:absolute;inset:0;border-radius:6px;box-shadow:inset 0 0 0 2px rgba(247,208,98,.85);z-index:3;pointer-events:none}
.tw-ch{width:min(4.6vw,19px);height:min(4.6vw,19px);border:2px solid rgba(0,0,0,.55);box-shadow:0 1px 2px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.45)}
.tw-ch.p0{background:radial-gradient(circle at 32% 28%,#FFF0BF,#F7D062 60%,#C9A233)}
.tw-ch.p1{background:radial-gradient(circle at 32% 28%,#EBDCFF,#B98CF0 60%,#7B4FB0)}
.tw-no{z-index:2;color:rgba(248,241,231,.55)}
.tw-stack{flex-wrap:nowrap}
.tw-more{z-index:2}

/* ---------- \u0627\u0633\u062A\u0645\u064A\u0634 ---------- */
.es-wrap{display:flex;flex-direction:column;gap:8px}
.es-strip{display:flex;gap:6px;justify-content:center;flex-wrap:wrap}
.es-chip{font-size:12px;padding:3px 10px;border-radius:999px;background:rgba(0,0,0,.3);border:1px solid rgba(247,208,98,.35);color:#F8F1E7}
.es-chip.gold{background:rgba(247,208,98,.18);border-color:rgba(247,208,98,.7);color:#F7D062;font-weight:700}
.es-chip.warn{background:rgba(255,120,120,.18);border-color:rgba(255,120,120,.6);color:#FFB4B4;font-weight:700}
.es-seats{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
.es-seat{background:rgba(45,18,78,.75);border:1px solid rgba(247,208,98,.28);border-radius:14px;padding:6px 4px;text-align:center}
.es-seat.me{border-color:rgba(247,208,98,.85);background:rgba(70,28,120,.85)}
.es-seat.live{box-shadow:0 0 0 2px rgba(247,208,98,.75)}
.es-av{width:28px;height:28px;margin:0 auto 4px;border-radius:50%;display:grid;place-items:center;font-weight:800;color:#2A0F12;background:radial-gradient(circle at 32% 28%,#FFF0BF,#F7D062 60%,#C9A233)}
.es-nm{font-size:11px;color:#F8F1E7;opacity:.9}
.es-tk{font-size:13px;font-weight:800;color:#F7D062;margin-top:2px}
.es-sc{font-size:11px;color:rgba(248,241,231,.7)}
.es-prompt{text-align:center;font-size:13px;color:#F8F1E7;padding:6px 0}
.es-est{display:flex;flex-wrap:wrap;gap:6px;justify-content:center}
.es-e{min-width:38px;font-weight:700}
.es-trick{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;min-height:78px}
.es-slot{display:grid;place-items:center;border-radius:12px;background:rgba(0,0,0,.25);border:1px dashed rgba(247,208,98,.25);min-height:78px}
.es-slot.has{border-style:solid;border-color:rgba(247,208,98,.5);background:rgba(45,18,78,.6)}
.es-wait{font-size:12px;color:rgba(248,241,231,.45)}
.es-hand{display:flex;gap:5px;overflow-x:auto;padding:6px 2px}
.ecard{flex:0 0 auto;width:38px;height:54px;border-radius:8px;background:linear-gradient(160deg,#FFF9EC,#F3E3C4);color:#2A0F12;display:flex;flex-direction:column;align-items:center;justify-content:center;font-weight:800;box-shadow:0 2px 6px rgba(0,0,0,.45);border:1px solid rgba(0,0,0,.18)}
.ecard.red{color:#A2182A}
.ecard .er{font-size:15px;line-height:1}
.ecard .es{font-size:14px;line-height:1}
.ecard.playable{outline:2px solid #F7D062;transform:translateY(-4px);cursor:pointer}
.ecard.dim{opacity:.5}
.es-score{display:flex;flex-direction:column;gap:4px;background:rgba(0,0,0,.28);border:1px solid rgba(247,208,98,.3);border-radius:14px;padding:8px}
.es-srow{display:grid;grid-template-columns:1.4fr .8fr .8fr .9fr;gap:6px;font-size:13px;color:#F8F1E7;text-align:center}
.es-srow.me{color:#F7D062;font-weight:700}
.es-srow.es-sh{opacity:.6;font-size:11px}
.es-srow .up{color:#7CE0A2;font-weight:800}
.es-srow .down{color:#FF9C9C;font-weight:800}
.ld-seatrow{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;margin-bottom:8px}.ld-seat{display:grid;text-align:center;background:#301754;border:1px solid #9a77aa;border-radius:10px;padding:5px 3px;gap:3px}.ld-seat b{color:#fff1c8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px}.ld-seat span{color:#edce80;font-size:10px}.ld-seat.live{outline:2px solid #f7d062}.ld-choices{display:flex;flex-wrap:wrap;justify-content:center;gap:7px}.ld-choices .btn{min-height:44px}
.es-est select{font:inherit;padding:6px 12px;min-height:44px;color:#fff1c8;background:#301754;border:1px solid #a98652;border-radius:9px}.es-chip.warn{color:#ffdf8e;border-color:#b58b42;background:#3b2554}.ecard.red{color:#724697}.es-srow .up{color:#ffe193}.es-srow .down{color:#c6a7ed}
.roomview .ld-c.start,.roomview .ld-c.home{background:color-mix(in srgb,var(--pc,#cbb2ff) 37%,#301754)}
.roomview .ld-yard{width:67%;height:67%;gap:0;padding:0;background:color-mix(in srgb,var(--pc) 10%,#221137);border:1px solid color-mix(in srgb,var(--pc) 60%,transparent);box-shadow:0 2px 5px #160c2a}
.roomview .ld-yard i{width:68%;height:68%;place-self:center;background:#342055}
.ab-room-play .rg-players,.ab-room-play .rg-pill,.ab-room-play .rg-note,.ab-room-play .rg-acts{display:none}
.ab-room-play .ab-wrap{display:grid;gap:10px;min-width:0;padding:8px 3px}
.ab-room-play .ab-head{display:flex;align-items:center;justify-content:space-between;min-height:36px}
.ab-room-play .ab-clock{background:#f7d062;color:#231134;font-size:19px;font-weight:800;line-height:1;padding:8px 12px;border-radius:999px;font-variant-numeric:tabular-nums}
.ab-room-play .ab-clock.warn{background:#fff0ae;outline:2px solid #d99530}
.ab-room-play .ab-question,.ab-room-play .ab-nav{border:1px solid #a68153;background:linear-gradient(160deg,#36205b,#24113d);border-radius:15px;padding:12px}
.ab-room-play .ab-prompt{display:block;font-weight:800;color:#ffdb78;font-size:21px;margin-block-end:8px}
.ab-room-play .ab-inp{box-sizing:border-box;width:100%;min-height:54px;border:2px solid #a380b5;border-radius:999px;padding:6px 16px;color:#fef8e6;background:#180d2d;font-size:19px;line-height:1.45;scroll-margin-block:12px}
.ab-room-play .ab-inp::placeholder{color:#cfbce0}.ab-room-play .ab-inp:focus{outline:none;border-color:#f7d062}
.ab-room-play .ab-nav{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px;justify-items:center}
.ab-index{min-width:44px;min-height:44px;border-radius:50%;border:2px solid #a987b9;background:#211136;color:#fff4d4;font-family:inherit;font-size:18px;font-weight:800}
.ab-index.answered{border-color:#f6d179;color:#fce5a4}.ab-index.current{background:#f7d062;border-color:#fff0bf;color:#2b1643}.ab-index:focus-visible{outline:2px solid #fff0bf;outline-offset:2px}
.ab-room-play .ab-submit{min-height:44px}.ab-room-play .ab-wait{margin:0;text-align:center}
.ab-step{display:flex;align-items:center;justify-content:space-between;gap:8px}.ab-step .btn{min-height:44px}.ab-progress{color:#eecf85;font-weight:700}.ab-index:disabled{opacity:.75}.ab-room-play .ab-nav{row-gap:6px}
.ab-room-play .ab-head{position:sticky;top:0;z-index:2;gap:6px;padding-block:4px;background:#2d174f}
.ab-room-play .ab-head .btn{min-width:0;min-height:44px;padding-inline:9px;white-space:nowrap}
.ab-room-play .ab-step{padding-block-end:4px}
.roomview .ld-yard{width:100%;height:100%;background:transparent;border:0;box-shadow:none}
.roomview .ld-yard i{width:52%;height:52%;min-height:0}
.roomview .ld-tok i,.ld-mark{display:grid;place-items:center;font:900 12px/1 system-ui,sans-serif;font-style:normal;color:#1d0d27}
.roomview .ld-tok.p3 i,.ld-seat.p3 .ld-mark{color:#fff8e5;background:#604088;border-color:#dbc0ff}
.ld-seat b .ld-mark{display:inline-grid;border-radius:50%;width:17px;height:17px;background:#f7d777;border:1px solid #fff0bb;margin-inline-end:2px}
.ld-seat.p1 .ld-mark{background:#d9a243}.ld-seat.p2 .ld-mark{background:#d6baff;border-color:#efe4ff}
.ab-points-view .ab-index.spent{opacity:.38;text-decoration:line-through}
.ab-points-view .ab-round{color:#fbe6b0;text-align:center}
.ab-points-view .ab-points-summary{color:#f9e9c9}.ab-points-view .ab-points-summary li{margin-block:5px}
.ab-points-view .ab-index{box-sizing:border-box;width:44px;height:44px}
.ab-points-view .ab-wait{line-height:1.45;min-height:21px}
.ab-points-view [hidden]{display:none!important}
.ab-points-view:not(.scored) .ab-question{position:sticky;top:52px;z-index:1}
.ab-points-view .ab-results{list-style:none;padding:0;margin:0}.ab-points-view .ab-results li{border:1px solid #89639e;border-radius:12px;padding:10px;background:#2d174f}
.private-voice{padding:5px 0;border-block-end:1px solid #836657}.private-voice [hidden]{display:none!important}.ra-controls{display:flex;justify-content:center;gap:8px;flex-wrap:wrap}.ra-controls .btn{min-height:44px}.private-voice audio:not([controls]){display:none}
.ab-points-view:not(.scored) .ab-question{position:static}
.ab-room-play .ab-points-view .ab-nav{max-height:clamp(111px,calc(var(--ab-visible-height,100dvh) - 213px),222px);overflow-y:auto;overflow-x:hidden;overscroll-behavior-y:contain;scroll-padding:10px;scrollbar-gutter:stable;align-content:start}
.ab-points-view .ab-values-hint{margin:0;color:#dbbfec;font-size:12px;text-align:center}
.es-hand-label{color:#f5d891;font-size:13px;text-align:start;padding-inline:3px}
.es-hand{display:grid;grid-template-columns:repeat(auto-fill,minmax(44px,1fr));gap:5px;width:100%;overflow:visible;box-sizing:border-box;padding:3px 0}
.es-hand .ecard{width:100%;min-width:44px;box-sizing:border-box;padding:0;font-family:inherit}
.es-hand .ecard.playable{transform:none;outline:none;box-shadow:0 0 0 2px #f7d062 inset,0 2px 5px #180b28}
.es-hand .ecard.playable:focus-visible{outline:2px solid #f7d062;outline-offset:1px}

/* Numbers keep their own direction inside the RTL table so a negative
   score never renders as 92- or 64+ reversed. */
.es-tk[dir], .es-sc[dir], .es-score span[dir] { unicode-bidi: isolate; }
`;

// server/edge-page.mjs
var PILOT_HTML = `<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>\u0627\u0633\u062A\u064A\u0645\u064A\u0634\u0646 \u2014 \u063A\u0631\u0641\u0629 \u062A\u062C\u0631\u064A\u0628\u064A\u0629</title>
<style>${PILOT_CSS}</style></head>
<body>
<main class="roomview">
  <div class="rg-hdr"><div class="rg-t">\u0627\u0633\u062A\u064A\u0645\u064A\u0634\u0646</div></div>
  <div id="lobby" class="rg-area" style="padding:16px;display:flex;flex-direction:column;gap:10px">
    <label class="sn-info" for="name">\u0627\u0633\u0645\u0643</label>
    <input id="name" class="ab-inp" type="text" maxlength="24" autocomplete="off" placeholder="\u0627\u0643\u062A\u0628 \u0627\u0633\u0645\u0643">
    <button id="create" class="btn wide" type="button">\u0627\u0639\u0645\u0644 \u063A\u0631\u0641\u0629 \u062C\u062F\u064A\u062F\u0629</button>
    <label class="sn-info" for="code">\u0623\u0648 \u0643\u0648\u062F \u063A\u0631\u0641\u0629 \u0645\u0648\u062C\u0648\u062F</label>
    <input id="code" class="ab-inp" type="text" maxlength="8" autocomplete="off" placeholder="8 \u062D\u0631\u0648\u0641 \u0648\u0623\u0631\u0642\u0627\u0645" dir="ltr">
    <button id="join" class="btn wide" type="button">\u0627\u062F\u062E\u0644 \u0627\u0644\u063A\u0631\u0641\u0629</button>
    <p id="share" class="sn-info" dir="ltr"></p>
  </div>
  <div id="ta" class="rg-area" hidden></div>
  <p id="status" class="sn-info" aria-live="polite"></p>
</main>
<script type="module" src="/pilot.js"></script>
</body></html>`;

// server/edge-room-entry.mjs
var HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
var reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: HEADERS });
var error = (code, status) => reply({ error: code }, status);
var ROUTE = /^\/(private-table|private-lobby|private-chat)\/([A-HJ-NP-Z2-9]{8})(\/join)?$/;
var randomCode = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (v) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[v & 31]).join("");
async function readJson(req, max = 2048) {
  const type = req.headers.get("Content-Type")?.split(";")[0].trim();
  if (type !== "application/json") throw new Error("INVALID_CONTENT_TYPE");
  const text = await req.text();
  if (text.length > max) throw new Error("BODY_TOO_LARGE");
  return JSON.parse(text);
}
function buildEdgeRoomWorker({ authenticate, openStore, issueToken = null, expire = null, ttlMs: ttlMs2 = 6 * 60 * 60 * 1e3, allowlist = null, origins = [], randomRoomCode = randomCode, now = () => Date.now() }) {
  if (typeof authenticate !== "function" || typeof openStore !== "function") throw new Error("EDGE_ROOM_ADAPTER_REQUIRED");
  const allowed = new Set(origins.map((o) => String(o).trim()).filter(Boolean));
  const pilot = allowlist ? new Set(allowlist) : null;
  const cors = (origin) => origin && allowed.has(origin) ? { "Access-Control-Allow-Origin": origin, Vary: "Origin" } : {};
  return { async fetch(req) {
    const origin = req.headers.get("Origin");
    const raw = new URL(req.url).pathname;
    const routeMatch = raw.match(/\/(private-lobby|private-table|private-chat|pilot-session|pilot\.js|pilot\.css)(\/[A-Za-z0-9\/?=&._-]*)?$/);
    const path = routeMatch ? "/" + routeMatch[1] + (routeMatch[2] || "") : "/";
    if (origin && !allowed.has(origin)) return new Response(JSON.stringify({ error: "ORIGIN_NOT_ALLOWED" }), { status: 403, headers: HEADERS });
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...cors(origin), "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Max-Age": "600" } });
    if (req.method === "GET") {
      const staticPath = path;
      if (staticPath === "/" || staticPath === "/index.html") return new Response(PILOT_HTML, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
      if (staticPath === "/pilot.js") return new Response(PILOT_JS, { status: 200, headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-store" } });
      if (staticPath === "/pilot.css") return new Response(PILOT_CSS, { status: 200, headers: { "Content-Type": "text/css; charset=utf-8", "Cache-Control": "no-store" } });
    }
    if (req.method === "GET" && path === "/pilot-session") {
      if (typeof issueToken !== "function") return new Response(JSON.stringify({ error: "PILOT_SESSION_UNAVAILABLE" }), { status: 503, headers: { ...HEADERS, ...cors(origin) } });
      try {
        const made = await issueToken();
        return new Response(JSON.stringify(made), { status: 200, headers: { ...HEADERS, ...cors(origin) } });
      } catch {
        return new Response(JSON.stringify({ error: "PILOT_SESSION_FAILED" }), { status: 500, headers: { ...HEADERS, ...cors(origin) } });
      }
    }
    let uid = null;
    try {
      uid = await authenticate(req);
    } catch {
      uid = null;
    }
    if (!uid) return new Response(JSON.stringify({ error: "SIGN_IN_REQUIRED" }), { status: 401, headers: { ...HEADERS, ...cors(origin) } });
    if (pilot && !pilot.has(uid)) return new Response(JSON.stringify({ error: "PILOT_NOT_AVAILABLE" }), { status: 403, headers: { ...HEADERS, ...cors(origin) } });
    const url = new URL(req.url);
    const withCors = (res) => {
      const out = new Response(res.body, res);
      for (const [k, v] of Object.entries(cors(origin))) out.headers.set(k, v);
      return out;
    };
    try {
      if (path === "/private-lobby" && req.method === "POST") {
        const input = await readJson(req);
        const made = newRoom({ gameId: input?.gameId, name: input?.name, uid, now: now(), length: input?.length });
        if (made.error) return withCors(error(made.error, made.status));
        for (let attempt = 0; attempt < 4; attempt++) {
          const code2 = randomRoomCode();
          const store2 = openStore(code2);
          const outcome = await store2.transaction(code2, (current) => current ? { abort: "CODE_TAKEN" } : { record: made.record, out: "created" });
          if (outcome === "created") return withCors(reply(lobbyView({ table: made.record, uid, code: code2 }).body, 201));
        }
        return withCors(error("NO_ROOM_AVAILABLE", 503));
      }
      const m = ROUTE.exec(path);
      if (!m) return withCors(error("NOT_FOUND", 404));
      const [, kind, code, joining] = m;
      const store = openStore(code);
      const stale = expire ? await expire({ store, code }) : await expireRoomIfStale({ sql: store.sql, code, ttlMs: ttlMs2, now });
      if (stale === "expired") return withCors(error("ROOM_EXPIRED", 404));
      if (kind === "private-lobby") {
        if (joining && req.method === "POST") {
          const body = await readJson(req);
          if (!roomName(body?.name)) return withCors(error("NAME_REQUIRED", 400));
          const out = await store.transaction(code, (current) => {
            const joined = joinRoom({ table: current, name: body?.name, uid, code, now: now() });
            if (joined.error) return { abort: joined.error };
            return { record: joined.record, out: joined.status };
          });
          if (out?.aborted) return withCors(error(out.aborted, out.aborted === "NOT_FOUND" ? 404 : 409));
          const view = lobbyView({ table: await store.read(), uid, code });
          return withCors(view.error ? error(view.error, view.status) : reply(view.body, out));
        }
        if (!joining && req.method === "GET") {
          const view = lobbyView({ table: await store.read(), uid, code });
          return withCors(view.error ? error(view.error, view.status) : reply(view.body, view.status));
        }
        return withCors(error("METHOD_NOT_ALLOWED", 405));
      }
      if (kind === "private-chat") {
        const table = await store.read();
        const seat2 = chatSeat(table, uid);
        if (seat2 === null) return withCors(error("NOT_FOUND", 404));
        if (req.method === "GET") return withCors(reply({ messages: table.chat || [] }));
        if (req.method !== "POST") return withCors(error("METHOD_NOT_ALLOWED", 405));
        const body = await readJson(req);
        const out = await store.transaction(code, (current) => {
          const appended = appendChat({ messages: current?.chat, seat: seat2, table: current, text: body?.text, now: now() });
          if (appended.error) return { abort: appended.error };
          return { record: { ...current, chat: appended.messages }, out: appended.messages };
        });
        if (out?.aborted) return withCors(error(out.aborted, out.aborted === "CHAT_RATE_LIMIT" ? 429 : 422));
        return withCors(reply({ messages: out }, 201));
      }
      const tableHandler = privateTableHandler({
        authenticate: () => uid,
        store: {
          read: async () => (await store.read())?.room ?? null,
          transaction: async (_code, fn) => store.transaction(code, (current) => {
            const outcome = fn(current?.room ?? null);
            if (outcome?.abort) return outcome;
            return { record: { ...current, room: outcome.record }, out: outcome.out };
          })
        }
      });
      return withCors(await tableHandler(new Request(`https://edge.internal${path}${url.search}`, { method: req.method, headers: req.headers, body: req.method === "POST" ? await req.text() : void 0 })));
    } catch (e) {
      return withCors(reply({ error: e.message === "BODY_TOO_LARGE" ? "ACTION_TOO_LARGE" : "ROOM_REQUEST_FAILED", detail: String(e && e.message || e).slice(0, 220) }, e.message === "BODY_TOO_LARGE" ? 413 : 400));
    }
  } };
}

// server/room-store-rest.mjs
var ROOM_TABLE = "private_rooms";
function restRoomStore({ db: db2, code, retries = 5 }) {
  if (!db2 || typeof db2.read !== "function" || typeof db2.cas !== "function" || typeof db2.insert !== "function") throw new Error("REST_ROOM_ADAPTER_REQUIRED");
  if (typeof code !== "string" || !code) throw new Error("ROOM_CODE_REQUIRED");
  return {
    read: async () => (await db2.read(code))?.state ?? null,
    transaction: async (_code, fn) => {
      for (let attempt = 0; attempt < retries; attempt++) {
        const row = await db2.read(code);
        const outcome = fn(row?.state ?? null);
        if (outcome && typeof outcome === "object" && typeof outcome.abort === "string") return { aborted: outcome.abort };
        if (!outcome || typeof outcome !== "object" || !("record" in outcome)) throw new Error("INVALID_TRANSITION");
        const written = row ? await db2.cas(code, row.revision, outcome.record) : await db2.insert(code, outcome.record);
        if (written) return outcome.out;
      }
      throw new Error("ROOM_BUSY");
    },
    touch: async () => {
      await db2.touch(code);
    }
  };
}
async function restExpireRoomIfStale({ db: db2, code, ttlMs: ttlMs2, now = Date.now }) {
  const row = await db2.read(code);
  if (!row) return "missing";
  const last = new Date(row.last_active ?? row.created_at).getTime();
  if (Number.isFinite(last) && now() - last > ttlMs2) {
    await db2.remove(code);
    return "expired";
  }
  return "live";
}

// server/pilot-auth.mjs
var ISSUER = "hamlagaa-pilot";
var b64 = (s) => {
  const t = s.replace(/-/g, "+").replace(/_/g, "/");
  const b = atob(t);
  const out = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
};
function pilotAuthenticator({ publicJwk, audience, now = () => Date.now() }) {
  if (!publicJwk || !audience) throw new Error("PILOT_AUTH_REQUIRED");
  const jwk = typeof publicJwk === "string" ? JSON.parse(publicJwk) : publicJwk;
  if (jwk.kty !== "EC" || jwk.crv !== "P-256" || jwk.d) throw new Error("INVALID_PILOT_KEY");
  let keyPromise = null;
  const key = () => keyPromise ??= crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  return async function authenticate(req) {
    const token = /^Bearer ([A-Za-z0-9_.-]{20,2300})$/.exec(req.headers.get("Authorization") || "")?.[1];
    if (!token) return null;
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const header = JSON.parse(new TextDecoder().decode(b64(parts[0])));
    if (header.alg !== "ES256") return null;
    const signed = new TextEncoder().encode(parts[0] + "." + parts[1]);
    const good = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, await key(), b64(parts[2]), signed);
    if (!good) return null;
    const claims = JSON.parse(new TextDecoder().decode(b64(parts[1])));
    const seconds = Math.floor(now() / 1e3);
    if (claims.iss !== ISSUER || claims.aud !== audience) return null;
    if (!(claims.exp > seconds) || !(claims.iat <= seconds + 30)) return null;
    if (!/^pilot-[a-z0-9]{4,20}$/.test(claims.sub)) return null;
    return claims.sub;
  };
}
function pilotIssuer({ privateJwk, audience, ttlMs: ttlMs2 = 30 * 24 * 60 * 60 * 1e3, now = () => Date.now() }) {
  if (!privateJwk || !audience) throw new Error("PILOT_ISSUE_REQUIRED");
  const jwk = typeof privateJwk === "string" ? JSON.parse(privateJwk) : privateJwk;
  if (jwk.kty !== "EC" || jwk.crv !== "P-256" || !jwk.d) throw new Error("INVALID_PILOT_KEY");
  let keyPromise = null;
  const key = () => keyPromise ??= crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const enc = new TextEncoder();
  const b64u = (bytes) => {
    const a = new Uint8Array(bytes);
    let s = "";
    for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };
  return async function issue(uid) {
    const sub = uid || "pilot-" + b64u(crypto.getRandomValues(new Uint8Array(8))).replace(/[^a-z0-9]/gi, "").toLowerCase().slice(0, 10);
    if (!/^pilot-[a-z0-9]{4,20}$/.test(sub)) throw new Error("INVALID_PILOT_SUB");
    const seconds = Math.floor(now() / 1e3);
    const header = b64u(enc.encode(JSON.stringify({ alg: "ES256", typ: "JWT" })));
    const claims = b64u(enc.encode(JSON.stringify({ iss: ISSUER, aud: audience, sub, iat: seconds, exp: seconds + Math.floor(ttlMs2 / 1e3) })));
    const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, await key(), enc.encode(header + "." + claims));
    return { uid: sub, token: header + "." + claims + "." + b64u(sig) };
  };
}

// server/firebase-auth.mjs
var JWKS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
var b642 = (s) => {
  const t = s.replace(/-/g, "+").replace(/_/g, "/");
  const b = atob(t);
  const out = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
};
var decode = (part) => JSON.parse(new TextDecoder().decode(b642(part)));
function firebaseIdTokenAuthenticator({ projectId, now = () => Date.now(), fetchJwks = null, cacheMs = 60 * 60 * 1e3 }) {
  if (!projectId) throw new Error("FIREBASE_PROJECT_REQUIRED");
  const issuer = "https://securetoken.google.com/" + projectId;
  let keys = null, fetchedAt = 0;
  const load = async () => {
    if (keys && now() - fetchedAt < cacheMs) return keys;
    const get = fetchJwks || (async () => {
      const res = await fetch(JWKS_URL, { headers: { accept: "application/json" } });
      if (!res.ok) throw new Error("JWKS_UNAVAILABLE");
      return res.json();
    });
    const jwks = await get();
    const map = /* @__PURE__ */ new Map();
    for (const jwk of jwks.keys || []) {
      if (jwk.kty !== "RSA" || !jwk.kid) continue;
      map.set(jwk.kid, await crypto.subtle.importKey("jwk", { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: "RS256", ext: true }, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]));
    }
    if (!map.size) throw new Error("JWKS_EMPTY");
    keys = map;
    fetchedAt = now();
    return keys;
  };
  return async function authenticate(req) {
    const token = /^Bearer ([A-Za-z0-9_.-]{20,4000})$/.exec(req.headers.get("Authorization") || "")?.[1];
    if (!token) return null;
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    let header, claims;
    try {
      header = decode(parts[0]);
      claims = decode(parts[1]);
    } catch {
      return null;
    }
    if (header.alg !== "RS256" || !header.kid) return null;
    let key;
    try {
      key = (await load()).get(header.kid);
    } catch {
      return null;
    }
    if (!key) return null;
    const signed = new TextEncoder().encode(parts[0] + "." + parts[1]);
    let good = false;
    try {
      good = await crypto.subtle.verify({ name: "RSASSA-PKCS1-v1_5" }, key, b642(parts[2]), signed);
    } catch {
      return null;
    }
    if (!good) return null;
    const seconds = Math.floor(now() / 1e3);
    if (claims.iss !== issuer || claims.aud !== projectId) return null;
    if (!(claims.exp > seconds) || !(claims.iat <= seconds + 60)) return null;
    const uid = typeof claims.sub === "string" ? claims.sub : "";
    if (!uid || uid.length > 128 || claims.user_id !== uid) return null;
    return uid;
  };
}

// server/edge-room-main-rest.mjs
var supabase = createClient(Deno.env.get("SUPABASE_URL"), Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
var db = {
  read: async (code) => {
    const { data, error: error2 } = await supabase.from(ROOM_TABLE).select("state, revision, last_active").eq("code", code).maybeSingle();
    if (error2) throw new Error("ROOM_READ_FAILED:" + (error2.message || error2.code || "unknown"));
    return data ?? null;
  },
  insert: async (code, state) => {
    const { data, error: error2 } = await supabase.from(ROOM_TABLE).insert({ code, state }).select("code");
    if (error2) return false;
    return !!data?.length;
  },
  cas: async (code, revision, state) => {
    const { data, error: error2 } = await supabase.from(ROOM_TABLE).update({ state, revision: revision + 1, last_active: (/* @__PURE__ */ new Date()).toISOString() }).eq("code", code).eq("revision", revision).select("code");
    if (error2) return false;
    return !!data?.length;
  },
  touch: async (code) => {
    await supabase.from(ROOM_TABLE).update({ last_active: (/* @__PURE__ */ new Date()).toISOString() }).eq("code", code);
  },
  remove: async (code) => {
    await supabase.from(ROOM_TABLE).delete().eq("code", code);
  }
};
var pilotAuth = pilotAuthenticator({ publicJwk: Deno.env.get("PILOT_PUBLIC_JWK"), audience: Deno.env.get("PILOT_AUDIENCE") });
var firebaseAuth = firebaseIdTokenAuthenticator({ projectId: Deno.env.get("FIREBASE_PROJECT_ID") || "hamlagaa" });
var ttlMs = 6 * 60 * 60 * 1e3;
var worker = buildEdgeRoomWorker({
  authenticate: async (req) => await pilotAuth(req).catch(() => null) ?? await firebaseAuth(req).catch(() => null),
  issueToken: pilotIssuer({ privateJwk: Deno.env.get("PILOT_PRIVATE_JWK"), audience: Deno.env.get("PILOT_AUDIENCE") }),
  openStore: (code) => restRoomStore({ db, code }),
  expire: ({ code }) => restExpireRoomIfStale({ db, code, ttlMs }),
  origins: (Deno.env.get("APP_ORIGINS") || "").split(",").map((s) => s.trim()).filter(Boolean)
});
Deno.serve(worker.fetch);
