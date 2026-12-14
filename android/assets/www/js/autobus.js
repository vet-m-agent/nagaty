// أتوبيس كومبليت: ٥ فئات، ٥ جولات، حرف كل جولة، ٧ نقط لكل إجابة صح
const CATS = ['اسم', 'حيوان', 'نبات', 'جماد', 'بلد'];
const LETTERS = ['ا', 'ب', 'ت', 'ج', 'ح', 'خ', 'د', 'ر', 'ز', 'س', 'ش', 'ص', 'ط', 'ع', 'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'و', 'ي'];
const ROUNDS = 5;
const PTS = 7;
const ROUND_MS = 45000;

const norm = (t) => String(t || '').trim().replace(/[أإآ]/g, 'ا').replace(/ة$/, 'ه');

function rng(seed) {
  let s = seed || 1;
  return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
}

function pickLetter(seed, used) {
  const rand = rng(seed);
  const pool = LETTERS.filter((l) => used.indexOf(l) < 0);
  return pool[Math.floor(rand() * pool.length)] || LETTERS[0];
}

function newRound(s) {
  const used = (s.used || []).slice();
  const seed = (s.seed || 1) + 3301;
  const letter = pickLetter(seed, used);
  used.push(letter);
  return Object.assign({}, s, {
    seed, letter, used, answers: s.scores.map(() => CATS.map(() => '')), locked: s.scores.map(() => false),
    phase: 'play', roundStart: Date.now(), lastRound: null
  });
}

export default {
  id: 'autobus',
  title: 'أتوبيس كومبليت',
  players: 2,
  maxPlayers: 6,
  CATS, ROUNDS, PTS, ROUND_MS,

  init(opts) {
    const n = Math.max(2, Math.min(6, (opts && opts.players) || 2));
    const base = { n, scores: new Array(n).fill(0), round: 1, phase: 'play', result: null, seed: (Date.now() % 1000000) + 17, used: [], letter: LETTERS[0], answers: [], locked: [], roundStart: Date.now(), lastRound: null, cats: CATS.slice() };
    return newRound(base);
  },

  apply(s, action, seat) {
    if (!action) return { error: 'حركة غير معروفة' };
    const n = s.n || 2;
    if (action.t === 'rematch') {
      if (!s.result) return { error: 'الماتش لسه شغال' };
      return { state: this.init({ players: n }) };
    }
    if (s.result) return { error: 'الماتش خلص' };
    if (seat < 0 || seat >= n) return { error: 'انت مش في اللعبة' };

    if (action.t === 'answer') {
      if (s.phase !== 'play') return { error: 'الجولة خلصت' };
      if (s.locked[seat]) return { error: 'انت سلّمت إجاباتك' };
      const cat = Number(action.cat);
      if (!(cat >= 0 && cat < CATS.length)) return { error: 'فئة غير معروفة' };
      const text = String(action.text || '').slice(0, 24);
      const answers = s.answers.map((row) => row.slice());
      answers[seat][cat] = text;
      return { state: Object.assign({}, s, { answers }) };
    }

    if (action.t === 'submit') {
      if (s.phase !== 'play') return { error: 'الجولة خلصت' };
      const locked = s.locked.slice();
      locked[seat] = true;
      let answers = s.answers;
      if (Array.isArray(action.answers) && action.answers.length === CATS.length) {
        answers = s.answers.map((row, i) => (i === seat ? action.answers.map((t) => String(t || '').slice(0, 24)) : row));
      }
      const next = Object.assign({}, s, { locked, answers });
      if (locked.every((x) => x)) return { state: this.score(next) };
      return { state: next };
    }

    if (action.t === 'close') {
      if (s.phase !== 'play') return { error: 'الجولة خلصت' };
      const left = Math.max(0, ROUND_MS - (Date.now() - (s.roundStart || 0)));
      if (left > 1500) return { error: 'لسه في وقت، فاضل ' + Math.ceil(left / 1000) + ' ثانية' };
      return { state: this.score(Object.assign({}, s, { locked: s.locked.map(() => true) })) };
    }

    if (action.t === 'next') {
      if (s.phase !== 'result') return { error: 'الجولة لسه ما خلصتش' };
      if (s.round >= ROUNDS) return { error: 'الماتش خلص' };
      const next = Object.assign({}, s, { round: s.round + 1 });
      return { state: newRound(next) };
    }

    return { error: 'حركة غير معروفة' };
  },

  score(s) {
    const n = s.n || 2;
    const scores = s.scores.slice();
    const per = [];
    const letter = norm(s.letter);
    for (let i = 0; i < n; i++) {
      let got = 0;
      for (let c = 0; c < CATS.length; c++) {
        const a = norm(s.answers[i][c]);
        if (a && a.charAt(0) === letter) got += PTS;
      }
      per.push(got);
      scores[i] += got;
    }
    const done = s.round >= ROUNDS;
    const best = Math.max(...scores);
    const winners = scores.map((v, i) => (v === best ? i : -1)).filter((i) => i >= 0);
    const result = done ? { winner: winners.length === 1 ? winners[0] : null, tie: winners.length > 1, scores } : null;
    return Object.assign({}, s, { scores, phase: done ? 'done' : 'result', result, lastRound: { per, letter: s.letter } });
  },

  status(s, seats) {
    const nm = (i) => ((seats && seats[i] && seats[i].name) || ('لاعب ' + (i + 1)));
    if (s.result) return { text: s.result.tie ? 'تعادل' : nm(s.result.winner) + ' كسب', over: true, winner: s.result.winner };
    if (s.phase === 'result') return { text: 'نتيجة الجولة ' + s.round, over: false };
    return { text: 'جولة ' + s.round + ' · حرف ' + s.letter + ' · دور ' + nm(0), over: false };
  }
};
export { CATS, LETTERS, ROUNDS, PTS, ROUND_MS };
