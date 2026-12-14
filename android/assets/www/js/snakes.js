// سلم وتعبان: قواعد محسومة على السيرفر (النرد بيتحسب جوه الحركة مش من الواجهة)
export const LADDERS = { 4: 14, 9: 31, 20: 38, 28: 84, 40: 59, 51: 67, 63: 81, 71: 91 };
export const SNAKES = { 17: 7, 54: 34, 62: 19, 64: 60, 87: 24, 93: 73, 95: 75, 99: 78 };
export const GOAL = 100;

function nextRoll(seed) {
  // مولّد أرقام ثابت النتيجة (نفس البذرة = نفس النرد) عشان الاختبارات تكون قابلة للتكرار
  const s = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
  return { seed: s || 1, value: (s % 6) + 1 };
}

export function init(seed) {
  return {
    pos: [0, 0], turn: 0, result: null, wins: [0, 0], round: 1,
    seed: (seed || (Date.now() % 2147483647)) || 7, last: null, rolls: 0
  };
}

function land(pos) {
  if (LADDERS[pos]) return { to: LADDERS[pos], kind: 'ladder' };
  if (SNAKES[pos]) return { to: SNAKES[pos], kind: 'snake' };
  return { to: pos, kind: 'plain' };
}

export default {
  id: 'snakes',
  title: 'سلم وتعبان',
  players: 2,
  init,

  apply(s, action, seat) {
    if (action && action.t === 'rematch') {
      if (!s.result) return { error: 'الجولة لسه شغالة' };
      const fresh = init(s.seed + 1);
      fresh.wins = (s.wins || [0, 0]).slice();
      fresh.round = (s.round || 1) + 1;
      fresh.turn = (s.round || 1) % 2;
      return { state: fresh };
    }
    if (s.result) return { error: 'الجولة خلصت' };
    if (seat !== s.turn) return { error: 'دور الخصم' };
    if (!action || action.t !== 'roll') return { error: 'حركة غير معروفة' };

    const r = nextRoll(s.seed);
    const from = s.pos[seat];
    let to = from + r.value;
    if (to > GOAL) to = from; // لازم رقم مظبوط للوصول لـ100
    const l = land(to);
    const pos = s.pos.slice();
    pos[seat] = l.to;
    const next = Object.assign({}, s, {
      pos, seed: r.seed, rolls: (s.rolls || 0) + 1, turn: 1 - seat,
      last: { seat, dice: r.value, from, to: l.to, kind: l.kind }
    });
    if (l.to === GOAL) {
      const wins = (s.wins || [0, 0]).slice();
      wins[seat] += 1;
      return { state: Object.assign(next, { result: { winner: seat }, wins, turn: seat }) };
    }
    return { state: next };
  },

  status(s, names) {
    const nm = (i) => (names[i] && names[i].name) || (i === 0 ? 'الأول' : 'التاني');
    if (s.result) return { text: nm(s.result.winner) + ' وصل ١٠٠', over: true, winner: s.result.winner };
    return { text: 'دور ' + nm(s.turn), over: false };
  }
};
