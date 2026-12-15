// لودو: قواعد اللعبة (فردي ٢ لاعبين دلوقتي، والبنية جاهزة لـ٤)
// المسار ٥٢ خانة، وكل لاعب عنده ٤ قطع بتبدأ من بيته، وممر البيت ٥ خانات، والنهاية بالرقم المظبوط.
export const TRACK = 52;
export const HOME_LEN = 5;
export const DONE = TRACK + HOME_LEN + 1; // 58 = القطعة خلصت
export const START = [0, 26, 13, 39];     // بداية كل لاعب على المسار
export const SAFE = [0, 8, 13, 21, 26, 34, 39, 47]; // خانات الأمان (بدايات + نجوم)

export function init(n) {
  const players = (typeof n === 'object' ? n?.players : n) === 4 ? 4 : 2;
  const mode = players === 4 && n?.mode === 'teams' ? 'teams' : 'solo';
  return {
    players, mode,
    tokens: Array.from({ length: players }, () => [-1, -1, -1, -1]), // -1 = في البيت
    turn: 0, result: null, wins: new Array(players).fill(0), round: 1,
    seed: (Date.now() % 2147483647) || 11, last: null, dice: 0, rolls: 0
  };
}

function nextRoll(seed) {
  const s = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
  return { seed: s || 1, value: (s % 6) + 1 };
}

// موقع القطعة على المسار العام (بالنسبة لبداية اللاعب)
function trackOf(seat, pos) {
  return (START[seat] + pos) % TRACK;
}

const sameTeam = (s, a, b) => s.mode === 'teams' && Math.floor(a / 2) === Math.floor(b / 2);
const complete = (tokens, seat) => tokens[seat].every((p) => p === DONE);
const order = (s) => s.players === 4 ? [0, 2, 1, 3] : [0, 1];
function nextSeat(s, seat, tokens = s.tokens) {
  const seats = order(s);
  for (let i = 1; i <= seats.length; i++) {
    const pick = seats[(seats.indexOf(seat) + i) % seats.length];
    if (s.mode !== 'teams' || !complete(tokens, pick)) return pick;
  }
  return seat;
}
export function legalTokens(s, seat, dice = s.dice) {
  return (s.tokens[seat] || []).flatMap((p, i) => p === DONE || (p === -1 ? dice !== 6 : p + dice > DONE) ? [] : [i]);
}

export default {
  id: 'ludo',
  title: 'لودو',
  players: 2,
  init,
  DONE,
  START,

  apply(s, action, seat) {
    if (action && action.t === 'rematch') {
      if (!s.result) return { error: 'الجولة لسه شغالة' };
      const fresh = init({ players: s.players, mode: s.mode });
      fresh.wins = (s.wins || []).slice();
      fresh.round = (s.round || 1) + 1;
      fresh.turn = order(s)[(s.round || 1) % s.players];
      fresh.seed = s.seed + 1;
      return { state: fresh };
    }
    if (s.result) return { error: 'الجولة خلصت' };
    if (seat !== s.turn) return { error: 'دور الخصم' };
    if (!action || action.t !== 'roll') return { error: 'حركة غير معروفة' };

    if (s.awaiting) return { error: 'اختار قطعة قبل ما ترمي تاني' };
    const r = nextRoll(s.seed);
    const dice = r.value;
    const canMove = legalTokens(s, seat, dice).length > 0;
    if (!canMove) {
      return {
        state: Object.assign({}, s, {
          seed: r.seed, dice, rolls: (s.rolls || 0) + 1, turn: nextSeat(s, seat),
          last: { seat, dice, moved: false, reason: dice === 6 ? 'كل القطع خلصت' : 'مفيش حركة ممكنة' }
        })
      };
    }
    // اختيار الحركة لازم يجي من الواجهة، والدور بيفضل مستني لحد ما يختار
    return {
      state: Object.assign({}, s, {
        seed: r.seed, dice, rolls: (s.rolls || 0) + 1, awaiting: true,
        last: { seat, dice, moved: false, reason: 'مستني اختيار القطعة' }
      })
    };
  },

  // الحركة الفعلية: قطعة معينة
  move(s, action, seat) {
    if (!s.awaiting) return { error: 'ارم النرد الأول' };
    if (seat !== s.turn) return { error: 'دور الخصم' };
    const i = Number(action.token);
    if (!Number.isInteger(i) || i < 0 || i > 3) return { error: 'قطعة غلط' };
    const pos = s.tokens[seat][i];
    const dice = s.dice;
    if (pos === DONE) return { error: 'القطعة خلصت' };

    const tokens = s.tokens.map((t) => t.slice());
    let nextPos;
    if (pos === -1) {
      if (dice !== 6) return { error: 'محتاج ٦ عشان تطلع القطعة' };
      nextPos = 0;
    } else {
      nextPos = pos + dice;
      if (nextPos > DONE) return { error: 'محتاج رقم مظبوط للبيت' };
    }
    tokens[seat][i] = nextPos;

    // القتل: لو الخانة عليها خصم ومش خانة أمان
    let killed = null;
    if (nextPos < TRACK) {
      const abs = trackOf(seat, nextPos);
      if (SAFE.indexOf(abs) < 0) {
        for (let other = 0; other < s.players; other++) {
          if (other === seat || sameTeam(s, seat, other)) continue;
          for (let k = 0; k < 4; k++) {
            const op = tokens[other][k];
            if (op >= 0 && op < TRACK && trackOf(other, op) === abs) {
              tokens[other][k] = -1;
              killed = { seat: other, token: k };
            }
          }
        }
      }
    }

    const finishedOwn = complete(tokens, seat);
    const partner = s.mode === 'teams' ? (seat ^ 1) : null;
    const finished = finishedOwn && (partner === null || complete(tokens, partner));
    const next = Object.assign({}, s, {
      tokens, awaiting: false,
      last: { seat, dice, token: i, moved: true, killed },
      // ٦ أو قتل = دور تاني
      turn: !finishedOwn && (dice === 6 || killed) ? seat : nextSeat(s, seat, tokens)
    });
    if (finished) {
      const wins = (s.wins || []).slice();
      wins[seat] += 1;
      if (partner !== null) wins[partner] += 1;
      return { state: Object.assign(next, { result: { winner: seat, team: partner === null ? null : Math.floor(seat / 2) }, wins, turn: seat }) };
    }
    return { state: next };
  },

  status(s, names) {
    const nm = (i) => (names[i] && names[i].name) || ('لاعب ' + (i + 1));
    if (s.result) return { text: nm(s.result.winner) + ' خلّص كل قطعه', over: true, winner: s.result.winner };
    return { text: 'دور ' + nm(s.turn), over: false };
  }
};
