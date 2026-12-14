import { h } from './ui.js';

const SUIT_GLYPH = { S: '♠', H: '♥', D: '♦', C: '♣' };
const SUIT_AR = { S: 'سِبيت', H: 'قلب', D: 'ديناري', C: 'سباتي' };
const rankTxt = (r) => ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A' }[r] || String(r));

export function cardEl(c, cls, onclick) {
  const red = c.s === 'H' || c.s === 'D';
  return h('div', { class: 'tcard' + (red ? ' red' : '') + (cls ? ' ' + cls : ''), onclick },
    h('span', { class: 'tr', text: rankTxt(c.r) }), h('span', { class: 'ts', text: SUIT_GLYPH[c.s] }));
}

export function tarneebBoard(st, seat, myTurn, names, act) {
  const wrap = h('div', { class: 'tn-wrap' });
  const teamOf = (i) => i % 2;

  wrap.appendChild(h('div', { class: 'tn-score' },
    h('span', { text: 'فريقك: ' + st.score[teamOf(seat)] }),
    h('span', { text: 'خصمك: ' + st.score[1 - teamOf(seat)] }),
    st.trump ? h('span', { text: 'الطرنيب ' + SUIT_GLYPH[st.trump] }) : null,
    st.contract ? h('span', { text: 'المزايدة ' + st.contract }) : null,
    h('span', { text: 'لقات ' + st.tricks[teamOf(seat)] + ' : ' + st.tricks[1 - teamOf(seat)] })));

  if (st.phase === 'bid') {
    const high = Math.max(0, ...st.bids.map((b) => b || 0));
    wrap.appendChild(h('div', { class: 'tn-bids' },
      h('span', { text: 'المزايدات: ' }),
      ...st.bids.map((b, i) => h('span', { class: 'tn-b' + (i === seat ? ' me' : ''), text: (names[i] || ('ل' + (i + 1))) + ' ' + (b === null ? '—' : b === 0 ? 'باص' : b) }))));
    if (myTurn) {
      const row = h('div', { class: 'tn-bidrow' });
      for (let n = 2; n <= 13; n++) {
        if (n <= high) continue;
        row.appendChild(h('button', { class: 'btn sm', text: String(n), onclick: () => act({ t: 'bid', n }) }));
      }
      row.appendChild(h('button', { class: 'btn line sm', text: 'باص', onclick: () => act({ t: 'bid', n: 0 }) }));
      wrap.appendChild(row);
    } else {
      wrap.appendChild(h('div', { class: 'sn-info', text: 'بستنى ' + (names[st.turn] || 'لاعب') + ' يزايد' }));
    }
  }

  if (st.phase === 'trump') {
    if (st.bidder === seat) {
      const row = h('div', { class: 'tn-suits' });
      for (const s of ['S', 'H', 'D', 'C']) {
        row.appendChild(h('button', { class: 'btn sm' + (s === 'H' || s === 'D' ? ' red' : ''), text: SUIT_GLYPH[s] + ' ' + SUIT_AR[s], onclick: () => act({ t: 'trump', suit: s }) }));
      }
      wrap.appendChild(h('div', { class: 'sn-info', text: 'انت مزاد ' + st.contract + ' — اختار الطرنيب' }));
      wrap.appendChild(row);
    } else {
      wrap.appendChild(h('div', { class: 'sn-info', text: 'بستنى ' + (names[st.bidder] || 'لاعب') + ' يختار الطرنيب' }));
    }
  }

  if (st.phase === 'play' || st.phase === 'done') {
    const table = h('div', { class: 'tn-table' });
    for (const p of st.trick) {
      table.appendChild(h('div', { class: 'tn-slot' }, h('span', { class: 'tn-who', text: names[p.seat] || ('ل' + (p.seat + 1)) }), cardEl(p.card, 'sm')));
    }
    wrap.appendChild(table);
  }

  const mine = st.hands[seat] || [];
  const ledSuit = st.trick.length ? st.trick[0].card.s : null;
  const mustFollow = ledSuit && mine.some((c) => c.s === ledSuit);
  const hand = h('div', { class: 'tn-hand' });
  for (const c of mine) {
    const playable = st.phase === 'play' && myTurn && (!mustFollow || c.s === ledSuit);
    hand.appendChild(cardEl(c, playable ? 'play' : (st.phase === 'play' && myTurn ? 'dim' : ''), playable ? () => act({ t: 'play', card: { r: c.r, s: c.s } }) : null));
  }
  wrap.appendChild(hand);

  if (st.result) {
    wrap.appendChild(h('button', { class: 'btn wide', text: 'ماتش جديد', onclick: () => act({ t: 'rematch' }) }));
  }
  return wrap;
}
