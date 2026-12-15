// بورد اللودو: ١٥×١٥ زي البورد الحقيقي، المسار ٥٢ خانة + ممر البيت
import { h } from './ui.js';
import { TRACK, DONE, START, legalTokens } from './ludo.js';

const PATH = [];
const push = (r, c) => PATH.push([r, c]);
for (let c = 1; c <= 5; c++) push(6, c);
for (let r = 5; r >= 0; r--) push(r, 6);
push(0, 7);
for (let r = 0; r <= 5; r++) push(r, 8);
for (let c = 9; c <= 14; c++) push(6, c);
push(7, 14);
for (let c = 14; c >= 9; c--) push(8, c);
for (let r = 9; r <= 14; r++) push(r, 8);
push(14, 7);
for (let r = 14; r >= 9; r--) push(r, 6);
for (let c = 5; c >= 0; c--) push(8, c);
push(7, 0);
push(6, 0);

const HOME_PATH = [
  [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
  [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
  [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
  [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]]
];
const BASE_BOX = [{ r: 0, c: 0 }, { r: 9, c: 9 }, { r: 0, c: 9 }, { r: 9, c: 0 }];
const COLORS = ['#F7D777', '#D9A243', '#D6BAFF', '#794BA9'];
export const LUDO_PIECE_MARK = ['١','٢','٣','٤'];

export function ludoBoard(st, seat, onMove) {
  const raw = st.tokens;
  const TK = Array.isArray(raw) ? raw : (raw && typeof raw === 'object' ? Object.keys(raw).sort((a, b) => Number(a) - Number(b)).map((k) => raw[k]) : []);
  const NP = st.players || TK.length || 2;
  const grid = h('div', { class: 'ld-grid' });
  const put = (r, c, cls) => {
    grid.appendChild(h('div', { class: 'ld-c ' + (cls || ''), style: 'grid-area:' + (r + 1) + '/' + (c + 1) + (cls?.includes(' p') ? ';--pc:' + COLORS[Number(cls.at(-1))] : '') }));
  };

  for (let p = 0; p < 4; p++) {
    const b = BASE_BOX[p];
    const active = p < NP;
    grid.appendChild(h('div', { class: 'ld-base' + (active ? ' on' : ''), style: 'grid-area:' + (b.r + 1) + '/' + (b.c + 1) + '/span 6/span 6;--pc:' + COLORS[p] },
      h('div', { class: 'ld-yard' }, h('i'), h('i'), h('i'), h('i'))));
  }
  grid.appendChild(h('div', { class: 'ld-center', style: 'grid-area:7/7/span 3/span 3' }, h('span', { text: '★' })));

  PATH.forEach(([r, c], i) => {
    const startOf = START.indexOf(i);
    put(r, c, 'track' + (startOf >= 0 && startOf < NP ? ' start p' + startOf : ''));
  });
  for (let p = 0; p < NP; p++) HOME_PATH[p].forEach(([r, c]) => put(r, c, 'home p' + p));

  for (let p = 0; p < NP; p++) {
    (TK[p] || []).forEach((pos, ti) => {
      let r, c;
      if (pos === -1) {
        const b = BASE_BOX[p];
        r = b.r + 1 + (ti % 2) * 3;
        c = b.c + 1 + Math.floor(ti / 2) * 3;
      } else if (pos === DONE) { r = 7; c = 7; }
      else if (pos < TRACK) { [r, c] = PATH[(START[p] + pos) % TRACK]; }
      else { [r, c] = HOME_PATH[p][pos - TRACK] || HOME_PATH[p][4]; }
      const el = h('div', {
        class: 'ld-tok p' + p + (p === seat ? ' mine' : '') + (pos === DONE ? ' done' : ''),
        style: 'grid-area:' + (r + 1) + '/' + (c + 1) + ';--pc:' + COLORS[p], title: 'لاعب ' + LUDO_PIECE_MARK[p] + ' · قطعة ' + (ti + 1)
      }, h('i', { text:LUDO_PIECE_MARK[p], 'aria-hidden':'true' }));
      if (p === seat && st.awaiting && st.turn === seat && legalTokens(st, seat).includes(ti)) {
        el.classList.add('pick');
        el.addEventListener('click', () => onMove(ti));
      }
      grid.appendChild(el);
    });
  }
  return grid;
}
