// طاولة الزهر (بيك جاك جيمن): قواعد محسومة على السيرفر
// النقاط ٢٤ خانة: القيمة الموجبة = قطع اللاعب الأول، السالبة = قطع اللاعب التاني.
// اللاعب الأول بيمشي من ٢٣ لـ٠، والتاني من ٠ لـ٢٣.
export const POINTS = 24;
export const CHECKERS = 15;

export function init(seed) {
  const p = new Array(POINTS).fill(0);
  // الوضع الافتراضي: ٢ على ٢٣، ٥ على ١٢، ٣ على ٧، ٥ على ٥ للأول، ومعكوسها للتاني
  p[23] = 2; p[12] = 5; p[7] = 3; p[5] = 5;
  p[0] = -2; p[11] = -5; p[16] = -3; p[18] = -5;
  return {
    points: p, bar: [0, 0], off: [0, 0], turn: 0, dice: [0, 0], moves: [],
    result: null, wins: [0, 0], round: 1, cube: 1, cubeOwner: -1,
    seed: (seed || (Date.now() % 2147483647)) || 13, last: null, rolled: false
  };
}

function nextRoll(seed) {
  let s = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
  const d1 = (s % 6) + 1;
  s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
  const d2 = (s % 6) + 1;
  return { seed: s || 1, dice: [d1, d2] };
}

const mine = (v, seat) => (seat === 0 ? v > 0 : v < 0);
const count = (v) => Math.abs(v);

// كل قطع اللاعب في بيته؟
export function allHome(s, seat) {
  if (s.bar[seat] > 0) return false;
  const home = seat === 0 ? [0, 1, 2, 3, 4, 5] : [18, 19, 20, 21, 22, 23];
  for (let i = 0; i < POINTS; i++) {
    if (!mine(s.points[i], seat)) continue;
    if (home.indexOf(i) < 0) return false;
  }
  return true;
}

function dir(seat) { return seat === 0 ? -1 : 1; }

function canLand(points, seat, to) {
  if (to < 0 || to >= POINTS) return false;
  const v = points[to];
  if (v === 0) return true;
  if (mine(v, seat)) return true;
  return count(v) === 1; // خانة الخصم بقطعة واحدة = ممكن نضربها
}

// الحركات الممكنة بالنرد الحالي
export function legalMoves(s, seat) {
  const out = [];
  if (s.turn !== seat || s.result) return out;
  const seen = {};
  for (const die of s.moves) {
    if (seen[die]) continue;
    seen[die] = 1;
    if (s.bar[seat] > 0) {
      const to = seat === 0 ? POINTS - die : die - 1;
      if (canLand(s.points, seat, to)) out.push({ from: 'bar', to, die });
      continue;
    }
    const home = seat === 0 ? [0, 1, 2, 3, 4, 5] : [18, 19, 20, 21, 22, 23];
    const inHome = allHome(s, seat);
    for (let i = 0; i < POINTS; i++) {
      if (!mine(s.points[i], seat)) continue;
      const to = i + dir(seat) * die;
      if (inHome && (to < 0 || to >= POINTS)) {
        const exact = seat === 0 ? die === i + 1 : die === POINTS - i;
        const far = seat === 0
          ? Math.max(...home.filter((h) => mine(s.points[h], seat)))
          : Math.min(...home.filter((h) => mine(s.points[h], seat)));
        const overshoot = seat === 0 ? die > i + 1 : die > POINTS - i;
        if (exact) out.push({ from: i, to: 'off', die });
        else if (overshoot && i === far) out.push({ from: i, to: 'off', die });
        continue;
      }
      if (canLand(s.points, seat, to)) out.push({ from: i, to, die });
    }
  }
  return out;
}

export default {
  id: 'tawla',
  title: 'طاولة الزهر',
  players: 2,
  init,
  allHome,
  legalMoves,

  apply(s, action, seat) {
    if (action && action.t === 'rematch') {
      if (!s.result) return { error: 'الجولة لسه شغالة' };
      const fresh = init(s.seed + 1);
      fresh.wins = (s.wins || []).slice();
      fresh.round = (s.round || 1) + 1;
      fresh.turn = (s.round || 1) % 2;
      return { state: fresh };
    }
    if (s.result) return { error: 'الجولة خلصت' };
    if (seat !== s.turn) return { error: 'دور الخصم' };

    if (action && action.t === 'double') {
      if (s.cubeOwner !== -1 && s.cubeOwner !== seat) return { error: 'الكوب مش معاك' };
      if (s.cube >= 64) return { error: 'الكوب وصل آخره' };
      return { state: Object.assign({}, s, { cube: s.cube * 2, cubeOwner: 1 - seat, last: { seat, doubled: true } }) };
    }

    if (action && action.t === 'roll') {
      if (s.rolled && s.moves.length) return { error: 'عندك حركات لسه' };
      const r = nextRoll(s.seed);
      const [a, b] = r.dice;
      const moves = a === b ? [a, a, a, a] : [a, b];
      const st = Object.assign({}, s, { seed: r.seed, dice: [a, b], moves, rolled: true, last: { seat, dice: r.dice } });
      if (!legalMoves(st, seat).length) {
        return { state: Object.assign({}, st, { moves: [], turn: 1 - seat, rolled: false, last: { seat, dice: r.dice, passed: true } }) };
      }
      return { state: st };
    }

    if (action && action.t === 'move') {
      if (!s.moves.length) return { error: 'ارم النرد الأول' };
      const die = Number(action.die);
      if (s.moves.indexOf(die) < 0) return { error: 'الرقم ده مش معاك' };
      const ok = legalMoves(s, seat).some((m) => String(m.from) === String(action.from) && m.to === action.to && m.die === die);
      if (!ok) return { error: 'الحركة مش قانونية' };
      const points = s.points.slice();
      const bar = s.bar.slice();
      const off = s.off.slice();
      if (action.from === 'bar') bar[seat] -= 1;
      else points[Number(action.from)] -= (seat === 0 ? 1 : -1);
      let killed = false;
      if (action.to === 'off') off[seat] += 1;
      else {
        const to = Number(action.to);
        if (points[to] !== 0 && !mine(points[to], seat)) { points[to] = 0; bar[1 - seat] += 1; killed = true; }
        points[to] += (seat === 0 ? 1 : -1);
      }
      const moves = s.moves.slice();
      moves.splice(moves.indexOf(die), 1);
      const next = Object.assign({}, s, { points, bar, off, moves, last: { seat, from: action.from, to: action.to, die, killed } });
      if (off[seat] === CHECKERS) {
        const opp = off[1 - seat];
        let mult = 1;
        if (opp === 0) mult = bar[1 - seat] > 0 ? 3 : 2; // باك جيمن / جيمن
        const wins = (s.wins || [0, 0]).slice();
        wins[seat] += mult * (s.cube || 1);
        return { state: Object.assign(next, { result: { winner: seat, mult, points: mult * (s.cube || 1) }, wins, turn: seat }) };
      }
      if (!moves.length) return { state: Object.assign(next, { moves: [], turn: 1 - seat, rolled: false }) };
      // لو مفيش حركة ممكنة بالباقي، الدور بيخلص
      if (!legalMoves(next, seat).length) return { state: Object.assign(next, { moves: [], turn: 1 - seat, rolled: false }) };
      return { state: next };
    }
    return { error: 'حركة غير معروفة' };
  },

  status(s, names) {
    const nm = (i) => (names[i] && names[i].name) || ('لاعب ' + (i + 1));
    if (s.result) return { text: nm(s.result.winner) + ' كسب (' + s.result.mult + '×)', over: true, winner: s.result.winner };
    return { text: 'دور ' + nm(s.turn), over: false };
  }
};
