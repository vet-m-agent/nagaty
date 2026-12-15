// دومينو مصرية: طقم دوبل-٦ (٢٨ حجر)، ٧ لكل لاعب، الباقي مخزن.
function makeSet() {
  const tiles = [];
  for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) tiles.push({ a, b });
  return tiles;
}
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const pips = (t) => t.a + t.b;
const isDouble = (t) => t.a === t.b;

const teamOf = (seat, n) => (n === 4 ? seat % 2 : seat);

function deal(n) {
  const count = n === 4 ? 4 : 2;
  const deck = shuffle(makeSet());
  const per = 7;
  const hands = [];
  for (let i = 0; i < count; i++) hands.push(deck.slice(i * per, (i + 1) * per));
  const stock = deck.slice(count * per);
  let starter = 0;
  let best = -1;
  for (let seat = 0; seat < count; seat++) {
    for (const t of hands[seat]) {
      const rank = isDouble(t) ? 100 + pips(t) : pips(t);
      if (rank > best) { best = rank; starter = seat; }
    }
  }
  // المضيف بيبدأ لو مفيش أحجار
  const firstTile = hands[starter].reduce((m, t) => {
    const r = isDouble(t) ? 100 + pips(t) : pips(t);
    return r > m.r ? { t, r } : m;
  }, { t: hands[starter][0], r: -1 }).t;
  const board = [firstTile];
  hands[starter] = hands[starter].filter((t) => t !== firstTile);
  const passed = new Array(count).fill(false);
  return { board, hands, stock, turn: (starter + 1) % count, passed, result: null, score: [0, 0], round: 1, n: count, turnStart: Date.now(), turnMs: 45000 };
}

function canPlay(state, tile) {
  const L = state.board[0].a;
  const R = state.board[state.board.length - 1].b;
  return tile.a === L || tile.b === L || tile.a === R || tile.b === R;
}

function endsOf(state) {
  return { left: state.board[0].a, right: state.board[state.board.length - 1].b };
}

function handPips(hand) { return hand.reduce((s, t) => s + pips(t), 0); }

function finish(state, winner, reason) {
  const n = state.n || 2;
  const wt = teamOf(winner, n);
  let pts = 0;
  for (let i = 0; i < n; i++) if (teamOf(i, n) !== wt) pts += handPips(state.hands[i]);
  const score = state.score.slice();
  score[wt] += pts;
  return Object.assign({}, state, { result: { winner, team: wt, points: pts, reason: reason || 'out' }, score });
}

export default {
  id: 'dominoes',
  title: 'دومينو',
  icon: '🁫',
  ready: true,
  players: 2,
  maxPlayers: 4,

  init(opts) {
    return deal((opts && opts.players) || 2);
  },

  apply(s, action, seat) {
    if (action && action.t === 'rematch') {
      if (!s.result) return { error: 'الجولة لسه شغالة' };
      const fresh = deal(s.n || 2);
      return { state: Object.assign(fresh, { score: s.score.slice(), round: s.round + 1, turn: 0 }) };
    }
    if (s.result) return { error: 'الجولة خلصت' };
    if (seat !== s.turn) return { error: 'دور الخصم' };

    if (!action || typeof action.t !== 'string') return { error: 'حركة غير معروفة' };
    if (action.t === 'play') {
      if (!Number.isInteger(action.tile?.a) || !Number.isInteger(action.tile?.b)) return { error: 'اختار حجر' };
      const hand = s.hands[seat];
      const idx = hand.findIndex((t) => t.a === action.tile.a && t.b === action.tile.b);
      if (idx < 0) return { error: 'الحجر مش في إيدك' };
      const tile = hand[idx];
      const { left, right } = endsOf(s);
      const canL = tile.a === left || tile.b === left;
      const canR = tile.a === right || tile.b === right;
      if (!canL && !canR) return { error: 'الحجر مش متطابق' };
      let end = action.end;
      if (end === 'left' && !canL) end = 'right';
      if (end === 'right' && !canR) end = 'left';
      if (!end) {
        if (canL && !canR) end = 'left';
        else if (canR && !canL) end = 'right';
        else return { error: 'اختار الناحية' };
      }
      const board = s.board.slice();
      if (end === 'left') {
        const v = tile.a === left ? tile.b : tile.a;
        board.unshift({ a: v, b: left });
      } else {
        const v = tile.a === right ? tile.b : tile.a;
        board.push({ a: right, b: v });
      }
      const hands = s.hands.map((x) => x.slice());
      hands[seat].splice(idx, 1);
      const n = s.n || 2;
      const next = Object.assign({}, s, { board, hands, passed: new Array(n).fill(false), turn: (seat + 1) % n, turnStart: Date.now() });
      if (hands[seat].length === 0) return { state: finish(next, seat) };
      return { state: next };
    }

    if (action.t === 'draw') {
      if (!s.stock.length) return { error: 'المخزن فاضي' };
      const stock = s.stock.slice();
      const tile = stock.shift();
      const hands = s.hands.map((x) => x.slice());
      hands[seat].push(tile);
      const next = Object.assign({}, s, { stock, hands, passed: new Array(s.n || 2).fill(false) });
      // لو الحجر اللي سحبه مش متطابق، يقدر يسحب تاني
      return { state: next };
    }

    if (action.t === 'timeout') {
      const left = Math.max(0, (s.turnMs || 45000) - (Date.now() - (s.turnStart || Date.now())));
      if (left > 1200) return { error: 'لسه في وقت، فاضل ' + Math.ceil(left / 1000) + ' ثانية' };
      const n = s.n || 2;
      const passed = s.passed.slice();
      passed[s.turn] = true;
      const next = Object.assign({}, s, { passed, turn: (s.turn + 1) % n, turnStart: Date.now() });
      if (passed.every((x) => x)) {
        const pipsPer = s.hands.map(handPips);
        const low = Math.min(...pipsPer);
        const lows = pipsPer.map((v, i) => (v === low ? i : -1)).filter((i) => i >= 0);
        if (n === 4 && lows.length > 1 && new Set(lows.map((i) => teamOf(i, n))).size === 1) return { state: finish(next, lows[0], 'block') };
        if (lows.length !== 1) return { state: Object.assign(next, { result: { draw: true, reason: 'block' } }) };
        return { state: finish(next, lows[0], 'block') };
      }
      return { state: next };
    }

    if (action.t === 'pass') {
      const playable = s.hands[seat].some((t) => canPlay(s, t));
      if (playable) return { error: 'عندك حجر ينفع' };
      if (s.stock.length) return { error: 'لسه في المخزن، اسحب الأول' };
      const n = s.n || 2;
      const passed = s.passed.slice();
      passed[seat] = true;
      const next = Object.assign({}, s, { passed, turn: (seat + 1) % n, turnStart: Date.now() });
      if (passed.every((x) => x)) {
        const pipsPer = s.hands.map(handPips);
        const low = Math.min(...pipsPer);
        const lows = pipsPer.map((v, i) => (v === low ? i : -1)).filter((i) => i >= 0);
        if (n === 4 && lows.length > 1 && new Set(lows.map((i) => teamOf(i, n))).size === 1) return { state: finish(next, lows[0], 'block') };
        if (lows.length !== 1) return { state: Object.assign(next, { result: { draw: true, reason: 'block' } }) };
        return { state: finish(next, lows[0], 'block') };
      }
      return { state: next };
    }

    return { error: 'حركة غير معروفة' };
  },

  status(s, seats) {
    const nm = (i) => (seats[i] && seats[i].name) || (i === 0 ? 'الأول' : 'التاني');
    if (s.result) {
      if (s.result.draw) return { text: 'تعادل', over: true };
      return { text: nm(s.result.winner) + ' كسب الجولة', over: true, winner: s.result.winner };
    }
    return { text: 'دور ' + nm(s.turn), over: false };
  },

  render(el, s, ctx) {
    const { left, right } = endsOf(s);
    const boardWrap = document.createElement('div');
    boardWrap.className = 'dom-board';
    s.board.forEach((t, i) => boardWrap.appendChild(tileEl(t, 'dom-tile small' + (i === 0 || i === s.board.length - 1 ? ' end' : ''))));
    el.appendChild(boardWrap);

    const ends = document.createElement('div');
    ends.className = 'row center small muted';
    ends.style.justifyContent = 'center';
    ends.textContent = 'الأطراف: ' + left + ' و ' + right + ' · المخزن: ' + s.stock.length;
    el.appendChild(ends);

    const myHand = s.hands[ctx.seat] || [];
    const hand = document.createElement('div');
    hand.className = 'dom-hand';
    const myTurn = ctx.seat === s.turn && !s.result;
    myHand.forEach((t) => {
      const playable = canPlay(s, t);
      const b = tileEl(t, 'dom-tile' + (playable && myTurn ? ' playable' : ''));
      if (playable && myTurn) {
        b.addEventListener('click', () => {
          const canL = t.a === left || t.b === left;
          const canR = t.a === right || t.b === right;
          if (canL && canR) ctx.chooseEnd(t);
          else ctx.act({ t: 'play', tile: { a: t.a, b: t.b }, end: canL ? 'left' : 'right' });
        });
      }
      hand.appendChild(b);
    });
    el.appendChild(hand);

    if (myTurn && !myHand.some((t) => canPlay(s, t))) {
      const row = document.createElement('div');
      row.className = 'row';
      if (s.stock.length) {
        const d = document.createElement('button');
        d.type = 'button';
        d.className = 'btn wide';
        d.textContent = 'اسحب حجر (' + s.stock.length + ')';
        d.addEventListener('click', () => ctx.act({ t: 'draw' }));
        row.appendChild(d);
      } else {
        const p = document.createElement('button');
        p.type = 'button';
        p.className = 'btn wide';
        p.textContent = 'باص';
        p.addEventListener('click', () => ctx.act({ t: 'pass' }));
        row.appendChild(p);
      }
      el.appendChild(row);
    }

    const info = document.createElement('div');
    info.className = 'row small muted';
    info.style.justifyContent = 'center';
    const opp = s.hands[1 - ctx.seat] || [];
    info.textContent = 'إيد الخصم: ' + opp.length + ' حجر · نتيجة ' + s.score[0] + ' : ' + s.score[1];
    el.appendChild(info);

    if (s.result) {
      const again = document.createElement('button');
      again.type = 'button';
      again.className = 'btn wide';
      again.style.marginTop = '10px';
      again.textContent = 'جولة جديدة';
      again.addEventListener('click', () => ctx.act({ t: 'rematch' }));
      el.appendChild(again);
    }
  }
};

function tileEl(t, cls) {
  const d = document.createElement('div');
  d.className = cls;
  const top = document.createElement('span');
  top.className = 'pip';
  top.textContent = String(t.a);
  const mid = document.createElement('span');
  mid.className = 'div';
  const bot = document.createElement('span');
  bot.className = 'pip';
  bot.textContent = String(t.b);
  d.appendChild(top); d.appendChild(mid); d.appendChild(bot);
  return d;
}
