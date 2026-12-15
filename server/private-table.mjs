// Offline domain layer. Keep authoritative records in a store that clients cannot read.
// The caller verifies identity, passes only that UID, and applies mutations atomically.
import { WORDS, DISCUSS_MS, JROUNDS } from '../js/jasees.js';
import spyRules from '../js/jasees.js';
import estmish from '../js/estmish.js';
import { startCategories, categoriesAction, resolveCategories, nextCategories, categoriesReview, LENGTHS } from './categories-match.mjs';
import { knownFlags } from './categories-words.mjs';
import { makePrompts } from './categories-prompts.mjs';

export const privateGames = new Set(['jasees', 'estmish', 'categories']);
function seatOf(room, uid) {
  const seat = typeof uid === 'string' && uid ? room.seats.indexOf(uid) : -1;
  if (seat < 0) throw new Error('NOT_A_PLAYER');
  return seat;
}
function secureNumber(max) {
  const n = new Uint32Array(1);
  const bound = Math.floor(0x100000000 / max) * max;
  do { globalThis.crypto.getRandomValues(n); } while (n[0] >= bound);
  return n[0] % max;
}
function freshEstimationDeck(s) {
  const deck = Array.from({length:52}, (_,i)=>({s:Math.floor(i/13),r:2+i%13}));
  for (let i=51;i>0;i--) {
    const j=secureNumber(i+1); [deck[i],deck[j]]=[deck[j],deck[i]];
  }
  return {...s,hands:Array.from({length:4},(_,i)=>deck.slice(i*13,(i+1)*13).sort((a,b)=>a.s-b.s||b.r-a.r))};
}
function spyRound(n, round, scores, now) {
  return { n, round, scores, spy: secureNumber(n), word: WORDS[secureNumber(WORDS.length)],
    votes: Array(n).fill(null), phase: 'discuss', roundStart: now, lastRound: null, result: null };
}

export function startPrivateTable(gameId, players, now = Date.now(), opts = {}) {
  if (!privateGames.has(gameId) || !Array.isArray(players)) throw new Error('INVALID_GAME');
  const seats = players.map(p => p.uid);
  if (new Set(seats).size !== seats.length || seats.some(x => typeof x !== 'string' || !x)) throw new Error('INVALID_PLAYERS');
  if (seats.length !== (gameId === 'jasees' ? 6 : 4)) throw new Error('INCOMPLETE_TABLE');
  let state;
  if (gameId === 'jasees') state = spyRound(6, 1, { spy: 0, crew: 0 }, now);
  else if (gameId === 'categories') {
    const length = LENGTHS.includes(opts.length) ? opts.length : LENGTHS[0];
    state = { ...startCategories({ players: seats.length, length, prompts: makePrompts(length), host: 0 }), questionStart: now };
  } else state = freshEstimationDeck(estmish.init({ dealer: secureNumber(4) }));
  return { gameId, seats, names: players.map(p => String(p.name || '').slice(0,36)), state, version:0 };
}

function categoriesReviewAvailable(s, seat) {
  const publicState = { n:s.n, question:s.question, length:s.length, phase:s.phase, prompt:s.prompts[s.question-1],
    scores:s.scores, last:s.last, result:s.result, submitted:s.entries.map(Boolean), host:s.host,
    questionStart:s.questionStart ?? null, deadlineMs:CATEGORIES_MS };
  const own = { points:s.picks[seat], used:s.used[seat], answer:s.entries[seat]?.answer ?? null, isHost:seat === s.host };
  if (s.phase === 'review') {
    const known = knownFlags(s.prompts[s.question-1].category, s.entries.map(e => e?.answer ?? ''));
    publicState.review = categoriesReview(s, known).map(r => ({ seat:r.seat, answer:r.answer, points:r.points,
      duplicate:r.duplicate, starts:r.starts, known:r.known, needsHost:r.needsHost }));
    publicState.known = known;
  }
  return { public: publicState, own };
}

export function privateTableResponse(room, verifiedUid) {
  const seat = seatOf(room, verifiedUid);
  const { state:s } = room;
  const common = { seat, gameId:room.gameId, version:room.version, names:room.names.slice() };
  if (room.gameId === 'jasees') {
    const publicState = { n:s.n, round:s.round, phase:s.phase, scores:s.scores, roundStart:s.roundStart,
      voted:s.votes.map(v => v !== null), lastRound:s.lastRound, result:s.result };
    const own = { spy:s.spy === seat };
    if (!own.spy) own.word = s.word;
    return structuredClone({ ...common, publicState, own });
  }
  if (room.gameId === 'categories') {
    const v = categoriesReviewAvailable(s, seat);
    return structuredClone({ ...common, publicState:v.public, own:v.own });
  }
  const { n, round, dealer, trump, phase, redeals, dash, passed, call, superCall, estimates,
    estTurn, tricks, trick, leader, turn, scores, mult, last, result, delta } = s;
  return structuredClone({ ...common, publicState:{ n, round, dealer, trump, phase, redeals, dash, passed,
    call, superCall, estimates, estTurn, tricks, trick, leader, turn, scores, mult, last, result, delta,
    remaining:s.hands.map(h=>h.length) }, own:{ hand:s.hands[seat] } });
}

function spyAction(s, t, seat, now) {
  switch (t.t) {
    case 'startvote':
      if (s.phase !== 'discuss' || now - s.roundStart < DISCUSS_MS) throw new Error('DISCUSSION_NOT_OVER');
      return { ...s, phase:'vote' };
    case 'vote': {
      if (s.phase !== 'vote' || !Number.isInteger(t.target) || t.target < 0 || t.target >= s.n || t.target === seat) throw new Error('INVALID_VOTE');
      if (s.votes[seat] !== null) throw new Error('ALREADY_VOTED');
      const votes = s.votes.slice(); votes[seat] = t.target;
      const candidate = { ...s, votes };
      return votes.every(v => v !== null) ? spyRules.tally(candidate) : candidate;
    }
    case 'next':
      if (s.phase !== 'result' || s.round >= JROUNDS) throw new Error('ROUND_NOT_OVER');
      return spyRound(s.n, s.round + 1, s.scores, now);
    case 'rematch':
      if (s.phase !== 'done') throw new Error('MATCH_NOT_OVER');
      return spyRound(s.n, 1, { spy:0, crew:0 }, now);
    default: throw new Error('INVALID_ACTION');
  }
}

// 60 seconds a question, the number Hosam confirmed. When the clock runs out the
// round closes anyway: a seat that never answered scores nothing and the number
// it picked stays used up, which is his rule for a used number.
export const CATEGORIES_MS = 60000;

function categoriesClose(s, now) {
  if (s.phase !== 'answer') throw new Error('NOT_ANSWERING');
  if (now - (s.questionStart || 0) < CATEGORIES_MS) throw new Error('TIME_LEFT');
  const entries = s.entries.map((e, i) => e === null ? { answer: '', key: '' } : e);
  return { ...s, entries, phase: 'review' };
}

function categoriesAct(s, input, seat, now = Date.now()) {
  if (input.t === 'close') return categoriesClose(s, now);
  if (input.t === 'resolve') {
    const prompt = s.prompts[s.question-1];
    const known = knownFlags(prompt.category, s.entries.map(e => e?.answer ?? ''));
    return resolveCategories(s, input.judgments, { known, judge: seat });
  }
  if (input.t === 'next') return { ...nextCategories(s), questionStart: now };
  return categoriesAction(s, seat, input);
}

export function privateTableAct(room, verifiedUid, expectedVersion, input, now = Date.now()) {
  const seat = seatOf(room, verifiedUid);
  if (expectedVersion !== room.version) throw new Error('OUTDATED_ACTION');
  if (input == null || typeof input !== 'object' || typeof input.t !== 'string') throw new Error('INVALID_ACTION');
  let next;
  if (room.gameId === 'categories') next = categoriesAct(room.state, input, seat, now);
  else if (room.gameId === 'jasees') next = spyAction(room.state, input, seat, now);
  else {
    if (input.t === 'rematch' && room.state.result) next = freshEstimationDeck(estmish.init({ dealer:secureNumber(4) }));
    else {
      const r = estmish.apply(room.state, input, seat);
      if (!r.state) throw new Error(r.error || 'INVALID_ACTION');
      next = r.state;
      if (next.round !== room.state.round || next.redeals !== room.state.redeals) next = freshEstimationDeck(next);
    }
  }
  const record = { ...room, state:next, version:room.version + 1 };
  return { record, response:privateTableResponse(record, verifiedUid) };
}
