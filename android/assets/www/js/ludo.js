// لودو: قواعد اللعبة (فردي ٢ لاعبين دلوقتي، والبنية جاهزة لـ٤)
// المسار ٥٢ خانة، وكل لاعب عنده ٤ قطع بتبدأ من بيته، وممر البيت ٥ خانات، والنهاية بالرقم المظبوط.
export const TRACK = 52;
export const HOME_LEN = 5;
export const DONE = TRACK + HOME_LEN + 1; // 58 = القطعة خلصت
export const START = [0, 26, 13, 39];     // بداية كل لاعب على المسار
export const SAFE = [0, 8, 13, 21, 26, 34, 39, 47]; // خانات الأمان (بدايات + نجوم)

export function init(n) {
  const players = (n && typeof n === 'object' ? n.players : n) || 2;
  return {
    players,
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
      const fresh = init(s.players);
      fresh.wins = (s.wins || []).slice();
      fresh.round = (s.round || 1) + 1;
      fresh.turn = (s.round || 1) % s.players;
      fresh.seed = s.seed + 1;
      return { state: fresh };
    }
    if (s.result) return { error: 'الجولة خلصت' };
    if (seat !== s.turn) return { error: 'دور الخصم' };
    if (!action || action.t !== 'roll') return { error: 'حركة غير معروفة' };

    const r = nextRoll(s.seed);
    const dice = r.value;
    const mine = s.tokens[seat].slice();

    // لو مفيش حركة ممكنة، الدور بيعدي
    const canMove = mine.some((p) => {
      if (p === DONE) return false;
      if (p === -1) return dice === 6;
      return p + dice <= DONE;
    });
    if (!canMove) {
      return {
        state: Object.assign({}, s, {
          seed: r.seed, dice, rolls: (s.rolls || 0) + 1, turn: (seat + 1) % s.players,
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
    if (!(i >= 0 && i <= 3)) return { error: 'قطعة غلط' };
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
          if (other === seat) continue;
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

    const finished = tokens[seat].every((p) => p === DONE);
    const next = Object.assign({}, s, {
      tokens, awaiting: false,
      last: { seat, dice, token: i, moved: true, killed },
      // ٦ أو قتل = دور تاني
      turn: (dice === 6 || killed) ? seat : (seat + 1) % s.players
    });
    if (finished) {
      const wins = (s.wins || []).slice();
      wins[seat] += 1;
      return { state: Object.assign(next, { result: { winner: seat }, wins, turn: seat }) };
    }
    return { state: next };
  },

  status(s, names) {
    const nm = (i) => (names[i] && names[i].name) || ('لاعب ' + (i + 1));
    if (s.result) return { text: nm(s.result.winner) + ' خلّص كل قطعه', over: true, winner: s.result.winner };
    return { text: 'دور ' + nm(s.turn), over: false };
  }
};
