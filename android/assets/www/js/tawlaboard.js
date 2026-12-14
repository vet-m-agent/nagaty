// بورد طاولة الزهر: ٢٤ نقطة، البار، والخارج
import { h } from './ui.js';
import { legalMoves } from './tawla.js';

export function tawlaBoard(s, seat, onMove) {
  const wrap = h('div', { class: 'tw-wrap' });
  const moves = legalMoves(s, seat);
  const top = h('div', { class: 'tw-row' });
  const bottom = h('div', { class: 'tw-row' });

  const pointEl = (i) => {
    const v = s.points[i];
    const n = Math.abs(v);
    const who = v > 0 ? 0 : v < 0 ? 1 : -1;
    const stack = h('div', { class: 'tw-stack' + (i < 12 ? ' up' : '') });
    for (let k = 0; k < Math.min(n, 5); k++) stack.appendChild(h('i', { class: 'tw-ch p' + who }));
    if (n > 5) stack.appendChild(h('span', { class: 'tw-more', text: '×' + n }));
    const targets = moves.filter((m) => String(m.from) === String(i));
    if (targets.length) {
      stack.classList.add('can');
      stack.addEventListener('click', () => {
        if (targets.length === 1) { onMove(targets[0]); return; }
        const pick = h('div', { class: 'tw-pick' });
        for (const t of targets) {
          pick.appendChild(h('button', { class: 'btn sm', text: (t.to === 'off' ? 'خروج' : '→ ' + (t.to + 1)) + ' · ' + t.die, onclick: () => { pick.remove(); onMove(t); } }));
        }
        wrap.appendChild(pick);
      });
    }
    return h('div', { class: 'tw-pt' + (targets.length ? ' live' : '') }, h('span', { class: 'tw-no', text: String(i + 1) }), stack);
  };

  for (let i = 23; i >= 12; i--) top.appendChild(pointEl(i));
  for (let i = 11; i >= 0; i--) bottom.appendChild(pointEl(i));
  wrap.appendChild(top);
  wrap.appendChild(h('div', { class: 'tw-mid' },
    h('div', { class: 'tw-bar' },
      h('span', { text: 'البار' }),
      h('b', { class: 'p0', text: String(s.bar[0]) }),
      h('b', { class: 'p1', text: String(s.bar[1]) })),
    h('div', { class: 'tw-dice' }, s.dice.map((d) => h('span', { class: 'tw-die', text: d ? String(d) : '·' }))),
    h('div', { class: 'tw-off' },
      h('span', { text: 'خرج' }),
      h('b', { class: 'p0', text: String(s.off[0]) }),
      h('b', { class: 'p1', text: String(s.off[1]) }))));
  wrap.appendChild(bottom);

  if (s.bar[seat] > 0) {
    const barMoves = moves.filter((m) => m.from === 'bar');
    if (barMoves.length) {
      const row = h('div', { class: 'tw-baract' });
      for (const t of barMoves) row.appendChild(h('button', { class: 'btn sm', text: 'دخول → ' + (t.to + 1) + ' · ' + t.die, onclick: () => onMove(t) }));
      wrap.appendChild(row);
    }
  }
  return wrap;
}
