import { h } from './ui.js';

export function jaseesBoard(st, seat, names, act, view) {
  const wrap = h('div', { class: 'js-wrap' });
  const me = view || {};

  wrap.appendChild(h('div', { class: 'js-role' + (me.spy ? ' spy' : '') },
    h('span', { class: 'js-rl', text: me.spy ? 'الجاسوس' : 'الكلمة' }),
    h('span', { class: 'js-rv', text: me.spy ? '؟' : (me.word || '') }),
    h('span', { class: 'js-rt', text: me.spy ? 'اسمعلهم وخمّن الكلمة' : 'متعرفش الجاسوس مين' })));

  wrap.appendChild(h('div', { class: 'sn-info', text: 'جولة ' + st.round + ' / 3 · اللاعبين ' + st.scores.crew + ' · الجاسوس ' + st.scores.spy }));

  if (st.phase === 'discuss') {
    const info = h('div', { class: 'sn-info' });
    const start = h('button', { class: 'btn wide', text:'ابدأ التصويت', onclick: () => act({ t: 'startvote' }) });
    const serverOffset = Number.isFinite(st.serverNow) ? st.serverNow - Date.now() : 0;
    const tick = () => {
      const left = Math.max(0, Math.ceil((90000 - (Date.now() + serverOffset - (st.roundStart || 0))) / 1000));
      info.textContent = left ? 'نقاش · فاضل ' + left + ' ثانية' : 'وقت التصويت';
      start.disabled = left > 0;
    };
    tick();
    wrap.append(info, start);
    requestAnimationFrame(() => {
      if (!wrap.isConnected) return;
      const iv = setInterval(() => { if (wrap.isConnected) tick(); else clearInterval(iv); }, 300);
    });
  }

  if (st.phase === 'vote') {
    const flags = st.voted ?? st.votes?.map(v=>v !== null) ?? Array(names.length).fill(false);
    const voted = flags[seat];
    wrap.appendChild(h('div', { class: 'sn-info', text: voted ? 'صوّتت · مستني الباقي' : 'صوّت لمين تحس إنه الجاسوس' }));
    const row = h('div', { class: 'js-votes' });
    names.forEach((n, i) => {
      if (i === seat) return;
      const b = h('button', { class: 'btn sm' + (voted ? ' line' : ''), text: n, onclick: () => { if (!voted) act({ t: 'vote', target: i }); } });
      row.appendChild(b);
    });
    wrap.appendChild(row);
    const waiting = flags.map((v, i) => (!v ? names[i] : null)).filter(Boolean);
    if (waiting.length) wrap.appendChild(h('div', { class: 'sn-info', text: 'مستني تصويت: ' + waiting.join(' · ') }));
  }

  if (st.phase === 'result' || st.phase === 'done') {
    const lr = st.lastRound || {};
    wrap.appendChild(h('div', { class: 'js-res' },
      h('span', { text: 'الجاسوس كان: ' + (names[lr.spy] || '؟') }),
      h('span', { text: 'الكلمة: ' + (lr.word || '') }),
      h('span', { text: lr.tie ? 'تصويت متعادل — الجاسوس كسب' : (lr.caught ? 'اتكشف — اللاعبين كسبوا' : 'ما اتكشفش — الجاسوس كسب') })));
    if (st.round < 3) wrap.appendChild(h('button', { class: 'btn wide', text: 'الجولة الجاية', onclick: () => act({ t: 'next' }) }));
    else wrap.appendChild(h('button', { class: 'btn wide', text: 'ماتش جديد', onclick: () => act({ t: 'rematch' }) }));
  }
  return wrap;
}
