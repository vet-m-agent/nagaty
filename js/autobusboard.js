import { h } from './ui.js';

export function autobusBoard(st, seat, names, act, myTurn) {
  const wrap = h('div', { class: 'ab-wrap' });
  wrap.appendChild(h('div', { class: 'ab-head' },
    h('span', { class: 'ab-round', text: 'جولة ' + st.round + ' / 5' }),
    h('span', { class: 'ab-letter', text: st.letter })));

  const left = Math.max(0, Math.round((45000 - (Date.now() - (st.roundStart || 0))) / 1000));
  wrap.appendChild(h('div', { class: 'sn-info', text: st.phase === 'play' ? ('فاضل ' + left + ' ثانية' + (st.locked[seat] ? ' · إجاباتك اتسلمت' : '')) : '' }));

  if (st.phase === 'play') {
    const mine = st.answers[seat] || [];
    st.cats.forEach((cat, i) => {
      const inp = h('input', { type: 'text', class: 'ab-inp', value: mine[i] || '', placeholder: cat + ' بـ' + st.letter, autocomplete: 'off', maxlength: '24' });
      if (st.locked[seat]) inp.disabled = true;
      else inp.addEventListener('change', () => act({ t: 'answer', cat: i, text: inp.value }));
      wrap.appendChild(h('div', { class: 'ab-row' }, h('span', { class: 'ab-cat', text: cat }), inp));
    });
    if (!st.locked[seat]) {
      wrap.appendChild(h('button', { class: 'btn wide', text: 'سلّم إجاباتك', onclick: () => {
        const vals = [...wrap.querySelectorAll('.ab-inp')].map((x) => x.value);
        act({ t: 'submit', answers: vals });
      } }));
    }
    else if (left === 0) wrap.appendChild(h('button', { class: 'btn line wide', text: 'اقفل الجولة', onclick: () => act({ t: 'close' }) }));
    const waiting = st.locked.map((l, i) => (l ? null : names[i] || ('لاعب ' + (i + 1)))).filter(Boolean);
    if (waiting.length) wrap.appendChild(h('div', { class: 'sn-info', text: 'مستني: ' + waiting.join(' · ') }));
  }

  if (st.phase === 'result' || st.phase === 'done') {
    const lr = st.lastRound || { per: [] };
    wrap.appendChild(h('div', { class: 'ab-scores' },
      ...st.scores.map((v, i) => h('span', { class: 'ab-sc' + (i === seat ? ' me' : ''), text: (names[i] || ('ل' + (i + 1))) + ' ' + v + (lr.per && lr.per[i] !== undefined ? ' (+' + lr.per[i] + ')' : '') }))));
    if (st.round < 5) wrap.appendChild(h('button', { class: 'btn wide', text: 'الجولة الجاية', onclick: () => act({ t: 'next' }) }));
    else wrap.appendChild(h('button', { class: 'btn wide', text: 'ماتش جديد', onclick: () => act({ t: 'rematch' }) }));
  }
  return wrap;
}
