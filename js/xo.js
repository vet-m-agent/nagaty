// إكس أو أونلاين: قواعد اللعبة (٣×٣، ثلاثة في صف واحد)
export function init() {
  return { cells: ['', '', '', '', '', '', '', '', ''], turn: 0, result: null, wins: [0, 0], round: 1, moves: 0, line: null };
}

const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6]
];

function mark(seat) { return seat === 0 ? 'X' : 'O'; }

function check(cells) {
  for (const [a, b, c] of LINES) {
    if (cells[a] && cells[a] === cells[b] && cells[a] === cells[c]) return { line: [a, b, c], who: cells[a] === 'X' ? 0 : 1 };
  }
  return null;
}

export default {
  id: 'xo',
  title: 'إكس أو',
  players: 2,

  init,
  mark,

  apply(s, action, seat) {
    if (action && action.t === 'rematch') {
      if (!s.result) return { error: 'الجولة لسه شغالة' };
      const fresh = init();
      fresh.wins = (s.wins || [0, 0]).slice();
      fresh.round = (s.round || 1) + 1;
      fresh.turn = (s.round || 1) % 2; // البداية بتبدّل كل جولة
      return { state: fresh };
    }
    if (s.result) return { error: 'الجولة خلصت' };
    if (seat !== s.turn) return { error: 'دور الخصم' };
    if (!action || action.t !== 'play') return { error: 'حركة غير معروفة' };
    const i = Number(action.cell);
    if (!(i >= 0 && i <= 8)) return { error: 'خانة غلط' };
    if (s.cells[i]) return { error: 'الخانة مش فاضية' };

    const cells = s.cells.slice();
    cells[i] = mark(seat);
    const next = Object.assign({}, s, { cells, turn: 1 - seat, moves: (s.moves || 0) + 1 });

    const win = check(cells);
    if (win) {
      const wins = (s.wins || [0, 0]).slice();
      wins[win.who] += 1;
      return { state: Object.assign(next, { result: { winner: win.who }, wins, line: win.line, turn: seat }) };
    }
    if (cells.every((c) => c)) return { state: Object.assign(next, { result: { draw: true }, turn: seat }) };
    return { state: next };
  },

  status(s, names) {
    const nm = (i) => (names[i] && names[i].name) || (i === 0 ? 'الأول' : 'التاني');
    if (s.result) {
      if (s.result.draw) return { text: 'تعادل', over: true };
      return { text: nm(s.result.winner) + ' كسب الجولة', over: true, winner: s.result.winner };
    }
    return { text: 'دور ' + nm(s.turn), over: false };
  }
};
