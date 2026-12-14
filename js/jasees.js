// الجاسوس: ٦ لاعبين، واحد منهم جاسوس، كلمة سرية للجميع ما عدا الجاسوس، نقاش وتصويت، ٣ جولات
const WORDS = ['قهوة', 'شمس', 'بحر', 'مدرسة', 'موبايل', 'عربية', 'شاي', 'قمر', 'مطبخ', 'سفر',
  'مستشفى', 'ملعب', 'كورة', 'مطر', 'صحرا', 'نيل', 'فطار', 'مولد', 'شارع', 'بلكونة',
  'تليفزيون', 'مفتاح', 'شنطة', 'جزمة', 'ساعة', 'مراية', 'سجادة', 'لمبة', 'كوباية', 'طبق'];
const ROUNDS = 3;
const PLAYERS = 6;
const DISCUSS_MS = 90000;

function rng(seed) {
  let s = seed || 1;
  return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
}

function newRound(s) {
  const seed = (s.seed || 1) + 4271;
  const rand = rng(seed);
  const n = s.n || PLAYERS;
  const spy = Math.floor(rand() * n);
  const word = WORDS[Math.floor(rand() * WORDS.length)];
  return Object.assign({}, s, {
    seed, spy, word, phase: 'discuss', votes: new Array(n).fill(null),
    roundStart: Date.now(), lastRound: null
  });
}

export default {
  id: 'jasees',
  title: 'الجاسوس',
  players: PLAYERS,
  maxPlayers: PLAYERS,
  fixedPlayers: PLAYERS,
  ROUNDS, WORDS,

  init(opts) {
    const n = Math.max(3, Math.min(PLAYERS, (opts && opts.players) || PLAYERS));
    const base = { n, round: 1, scores: { spy: 0, crew: 0 }, result: null, seed: (Date.now() % 1000000) + 29, lastRound: null, phase: 'discuss', votes: [], spy: 0, word: WORDS[0], roundStart: Date.now() };
    return newRound(base);
  },

  view(s, seat) {
    if (s.spy === seat) return { spy: true, text: 'انت الجاسوس — مش عارف الكلمة، اسمع كلامهم وخمّن' };
    return { spy: false, word: s.word, text: 'الكلمة: ' + s.word };
  },

  apply(s, action, seat) {
    if (!action) return { error: 'حركة غير معروفة' };
    const n = s.n || PLAYERS;
    if (action.t === 'rematch') {
      if (!s.result) return { error: 'الماتش لسه شغال' };
      return { state: this.init({ players: n }) };
    }
    if (s.result) return { error: 'الماتش خلص' };
    if (action.t === 'next') return this.next(s);

    if (action.t === 'startvote') {
      if (s.phase !== 'discuss') return { error: 'التصويت بدأ خلاص' };
      const left = Math.max(0, DISCUSS_MS - (Date.now() - (s.roundStart || 0)));
      if (left > 1500) return { error: 'لسه في وقت للنقاش، فاضل ' + Math.ceil(left / 1000) + ' ثانية' };
      return { state: Object.assign({}, s, { phase: 'vote', votes: new Array(n).fill(null) }) };
    }

    if (action.t === 'vote') {
      if (s.phase !== 'vote') return { error: 'مش وقت التصويت' };
      const t = Number(action.target);
      if (!(t >= 0 && t < n)) return { error: 'اختر لاعب' };
      if (t === seat) return { error: 'مينفعش تصوّت لنفسك' };
      const votes = s.votes.slice();
      if (votes[seat] !== null) return { error: 'انت صوّتت خلاص' };
      votes[seat] = t;
      const next = Object.assign({}, s, { votes });
      if (votes.every((v) => v !== null)) return { state: this.tally(next) };
      return { state: next };
    }

    return { error: 'حركة غير معروفة' };
  },

  tally(s) {
    const n = s.n || PLAYERS;
    const counts = new Array(n).fill(0);
    for (const v of s.votes) if (v !== null) counts[v] += 1;
    const top = Math.max(...counts);
    const tops = counts.map((c, i) => (c === top ? i : -1)).filter((i) => i >= 0);
    const out = tops.length === 1 ? tops[0] : null;
    const caught = out === s.spy;
    const scores = { spy: s.scores.spy + (caught ? 0 : 1), crew: s.scores.crew + (caught ? 1 : 0) };
    const done = s.round >= ROUNDS;
    const result = done ? { winner: scores.crew > scores.spy ? 'crew' : scores.spy > scores.crew ? 'spy' : null, tie: scores.crew === scores.spy, scores } : null;
    return Object.assign({}, s, {
      counts, phase: done ? 'done' : 'result', scores, result,
      lastRound: { out, spy: s.spy, caught, word: s.word, tie: tops.length > 1 }
    });
  },

  status(s, seats) {
    const nm = (i) => ((seats && seats[i] && seats[i].name) || ('لاعب ' + (i + 1)));
    if (s.result) return { text: s.result.tie ? 'تعادل' : (s.result.winner === 'crew' ? 'اللاعبين كسبوا' : 'الجاسوس كسب'), over: true };
    if (s.phase === 'discuss') return { text: 'نقاش · جولة ' + s.round, over: false };
    if (s.phase === 'vote') return { text: 'تصويت · جولة ' + s.round, over: false };
    return { text: 'النتيجة · جولة ' + s.round, over: false };
  },

  next(s) {
    if (s.phase !== 'result') return { error: 'الجولة لسه ما خلصتش' };
    if (s.round >= ROUNDS) return { error: 'الماتش خلص' };
    return { state: newRound(Object.assign({}, s, { round: s.round + 1 })) };
  }
};
export { WORDS, ROUNDS as JROUNDS, PLAYERS as JPLAYERS, DISCUSS_MS };
