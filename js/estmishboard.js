// لوحة استيميشن: تقدير → لعب ١٣ لفّة → حساب. كل لاعب لنفسه.
import { h } from './ui.js';
import { cardName, trumpName, estOrder, EROUNDS } from './estmish.js';

const SUIT_GLYPH = ['♣', '♦', '♥', '♠'];
const rankTxt = (r) => ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A' }[r] || String(r));
const red = (s) => s === 1 || s === 2;

function cardEl(c, cls, onclick) {
  return h(onclick ? 'button' : 'div', { type:onclick ? 'button' : null, 'aria-label': cardName(c), class: 'ecard' + (red(c.s) ? ' red' : '') + (cls ? ' ' + cls : ''), onclick },
    h('span', { class: 'er', text: rankTxt(c.r) }), h('span', { class: 'es', text: SUIT_GLYPH[c.s] }));
}

export function estmishBoard(st, seat, myTurn, names, act) {
  const wrap = h('div', { class: 'es-wrap' });
  const nm = (i) => names[i] || ('لاعب ' + (i + 1));

  wrap.appendChild(h('div', { class: 'es-strip' },
    h('span', { class: 'es-chip gold', text: 'جولة ' + st.round + ' / ' + EROUNDS }),
    h('span', { class: 'es-chip', text: 'حكم ' + trumpName(st.trump) }),
    st.mult > 1 ? h('span', { class: 'es-chip warn', text: 'مضاعف ×' + st.mult }) : null));

  const seatsRow = h('div', { class: 'es-seats' });
  for (let i = 0; i < st.n; i++) {
    const est = st.estimates[i];
    const tk = st.tricks[i];
    const me = i === seat;
    const turnNow = st.turn === i;
    seatsRow.appendChild(h('div', { class: 'es-seat' + (me ? ' me' : '') + (turnNow ? ' live' : '') },
      h('div', { class: 'es-av', text: String(nm(i)).slice(0, 1) }),
      h('div', { class: 'es-nm', text: me ? 'أنت' : nm(i) }),
      h('div', { class: 'es-tk', dir: 'ltr', text: (est === null ? '—' : tk + ' / ' + est) }),
      h('div', { class: 'es-sc', dir: 'ltr', text: String(st.scores[i] || 0) })));
  }
  wrap.appendChild(seatsRow);

  if (st.call) wrap.appendChild(h('div', { class: 'es-prompt', text: 'الكول: ' + nm(st.call.seat) + ' · ' + st.call.n + ' ' + trumpName(st.call.trump) }));
  if (st.phase === 'dash') {
    wrap.appendChild(h('div', { class: 'es-prompt', text: myTurn ? 'هتعلن داش كول؟' : 'مستني إعلان ' + nm(st.turn) }));
    if (myTurn) wrap.appendChild(h('div', { class: 'es-est' },
      st.dash.filter(Boolean).length < 2 ? h('button', { class: 'btn sm', text: 'داش كول', onclick: () => act({ t: 'dash', take: true }) }) : null,
      h('button', { class: 'btn line sm', text: 'عدّي', onclick: () => act({ t: 'dash', take: false }) })));
  }
  if (st.phase === 'bid') {
    wrap.appendChild(h('div', { class: 'es-prompt', text: myTurn ? 'زايد على الكول أو عدّي' : 'مستني مزايدة ' + nm(st.turn) }));
    if (myTurn) {
      const number = h('select', { 'aria-label': 'عدد اللفات' });
      const suit = h('select', { 'aria-label': 'الحكم' });
      for (let n = st.call?.n ?? 4; n <= 13; n++) number.appendChild(h('option', { value: n, text: n }));
      const weight = (t) => t === -1 ? 4 : t;
      const bid = h('button', { class: 'btn sm', text: 'زايد', onclick: () => act({ t: 'bid', n: Number(number.value), trump: Number(suit.value) }) });
      const fillSuits = () => {
        suit.replaceChildren();
        for (const t of [0, 1, 2, 3, -1]) {
          if (st.call && Number(number.value) === st.call.n && weight(t) <= weight(st.call.trump)) continue;
          suit.appendChild(h('option', { value: t, text: trumpName(t) }));
        }
        bid.disabled = !suit.options.length;
      };
      number.addEventListener('change', fillSuits);
      fillSuits();
      wrap.appendChild(h('div', { class: 'es-est' }, number, suit, bid,
        h('button', { class: 'btn line sm', text: 'باس', onclick: () => act({ t: 'pass' }) })));
    }
  }
  if (st.phase === 'est') {
    const ord = estOrder(st);
    const who = ord[st.estTurn];
    wrap.appendChild(h('div', { class: 'es-prompt', text: st.turn === seat ? 'قدّر كام لفّة هتاخد' : 'بستنى تقدير ' + nm(who) }));
    if (st.turn === seat) {
      const zeros = st.estimates.filter((e) => e === 0).length;
      const isLast = st.estTurn === ord.length - 1;
      const sumOthers = st.estimates.reduce((a, b) => a + (b || 0), 0);
      const row = h('div', { class: 'es-est' });
      for (let n = 0; n <= (st.call?.n ?? 13); n++) {
        if (n === 0 && zeros >= 2) continue;
        if (isLast && sumOthers + n === 13) continue;
        row.appendChild(h('button', { class: 'btn sm es-e', text: String(n), onclick: () => act({ t: 'est', n }) }));
      }
      wrap.appendChild(row);
    }
  }

  if (st.phase === 'play') {
    const trick = h('div', { class: 'es-trick' });
    for (let i = 0; i < st.n; i++) {
      const played = (st.trick || []).find((t) => t.seat === i);
      trick.appendChild(h('div', { class: 'es-slot' + (played ? ' has' : '') },
        played ? cardEl(played.card) : h('span', { class: 'es-wait', text: nm(i).slice(0, 1) })));
    }
    wrap.appendChild(trick);
    const last = st.last;
    if (last && last.won !== undefined) {
      wrap.appendChild(h('div', { class: 'sn-info', text: 'اللفّة راحت لـ' + nm(last.won) }));
    }
  }

  if (st.phase === 'score' || st.phase === 'done') {
    const L = st.last || {};
    const tbl = h('div', { class: 'es-score' });
    tbl.appendChild(h('div', { class: 'es-srow es-sh' },
      h('span', { text: 'اللاعب' }), h('span', { text: 'قدّر' }), h('span', { text: 'أخد' }), h('span', { text: 'النقاط' })));
    for (let i = 0; i < st.n; i++) {
      const d = (st.delta || [])[i] || 0;
      tbl.appendChild(h('div', { class: 'es-srow' + (i === seat ? ' me' : '') },
        h('span', { text: i === seat ? 'أنت' : nm(i) }),
        h('span', { dir: 'ltr', text: String((L.estimates || [])[i] ?? '—') }),
        h('span', { dir: 'ltr', text: String((L.tricks || [])[i] ?? '—') }),
        h('span', { dir: 'ltr', class: d > 0 ? 'up' : d < 0 ? 'down' : '', text: (d > 0 ? '+' : '') + d })));
    }
    wrap.appendChild(tbl);
    const extra = [];
    if (L.sa3ayda) extra.push('صعايدة — مافيش نقاط والجولة الجاية ×' + st.mult);
    if (L.risk) extra.push('ريسك ' + L.risk);
    if (L.sum !== undefined) extra.push('المجموع ' + L.sum);
    if (extra.length) wrap.appendChild(h('div', { class: 'sn-info', text: extra.join(' · ') }));
    if (st.phase === 'score') {
      wrap.appendChild(h('button', { class: 'btn wide', text: 'الجولة اللي بعدها', onclick: () => act({ t: 'next' }) }));
    }
  }

  if (['dash', 'bid', 'est', 'play'].includes(st.phase)) {
    const hand = h('div', { class: 'es-hand' });
    const lead = (st.trick && st.trick.length) ? st.trick[0].card.s : null;
    const mine = st.hands?.[seat] || [];
    const mustSuit = lead !== null && mine.some((c) => c.s === lead);
    for (const c of mine) {
      const canPlay = st.phase === 'play' && myTurn && (lead === null || !mustSuit || c.s === lead);
      hand.appendChild(cardEl(c, canPlay ? 'playable' : (st.phase === 'play' && myTurn ? 'dim' : ''), canPlay ? () => act({ t: 'play', card: { r: c.r, s: c.s } }) : null));
    }
    wrap.append(h('div', { class:'es-hand-label', text:'ورقك · ' + new Intl.NumberFormat('ar-EG').format(mine.length) }), hand);
  }

  return wrap;
}
