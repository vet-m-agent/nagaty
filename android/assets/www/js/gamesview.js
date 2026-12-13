// شاشة اللعبة (ركن الترفيه) — بترسم أي لعبة من ألعاب هنجمة على نفس قناة الشات
import { h, ICON, toast } from './ui.js';
import { gameById } from './games.js';

export function gameView(host, deps) {
  const cur = host.cur;
  const root = h('div', { class: 'gameview' });
  const g = cur ? gameById(cur.gameId) : null;
  const title = g ? g.title : 'لعبة';

  root.appendChild(h('div', { class: 'hdr' },
    h('button', { class: 'iconbtn', onclick: () => deps.close(), html: ICON.back }),
    h('div', { class: 'who' },
      h('div', { class: 'n', text: title }),
      h('div', { class: 's', text: deps.nameOf(cur ? cur.pid : '') })
    ),
    h('div', { class: 'sp' })
  ));

  const body = h('div', { class: 'body' });
  root.appendChild(body);

  if (!cur) {
    body.appendChild(h('div', { class: 'empty', text: 'اختار لعبة وابعت دعوة.' }));
    return root;
  }

  if (cur.waiting) {
    body.appendChild(h('div', { class: 'empty', text: 'مستني الطرف التاني يقبل…' }));
    return root;
  }
  if (!cur.state) {
    body.appendChild(h('div', { class: 'empty', text: 'بنجهّز اللعبة…' }));
    return root;
  }

  const st = g.status(cur.state, cur.names.map((n) => ({ name: n })));
  const bar = h('div', { class: 'turnbar' },
    h('span', { text: st.text }),
    h('span', { class: 'role', text: cur.seat === 0 ? 'أنت الأول' : 'أنت التاني' })
  );
  body.appendChild(bar);

  const area = h('div', { class: 'gameArea' });
  body.appendChild(area);

  const act = (action) => host.act(action);

  g.render(area, cur.state, {
    seat: cur.seat,
    names: cur.names,
    over: st.over,
    act,
    rerender: () => deps.rerender(),
    chooseEnd: (tile) => {
      const row = h('div', { class: 'row', style: 'display:flex;gap:8px;margin-top:8px' },
        h('button', { class: 'btn sm', text: 'على الشمال', onclick: () => { row.remove(); act({ t: 'play', tile: { a: tile.a, b: tile.b }, end: 'left' }); } }),
        h('button', { class: 'btn sm', text: 'على اليمين', onclick: () => { row.remove(); act({ t: 'play', tile: { a: tile.a, b: tile.b }, end: 'right' }); } })
      );
      area.appendChild(row);
    },
    askPromotion: (from, to) => {
      const row = h('div', { style: 'display:flex;gap:8px;margin-top:8px' });
      [['q', '♕'], ['r', '♖'], ['b', '♗'], ['n', '♘']].forEach(([p, glyph]) => {
        row.appendChild(h('button', {
          class: 'btn sm', text: glyph,
          onclick: () => { row.remove(); act({ t: 'move', from, to, promotion: p }); }
        }));
      });
      area.appendChild(row);
    }
  });

  const foot = h('div', { style: 'display:flex;gap:8px;margin-top:14px' },
    h('button', { class: 'btn line wide', text: 'اخرج من اللعبة', onclick: () => { host.leave(); toast('خرجت من اللعبة'); } })
  );
  body.appendChild(foot);
  return root;
}
