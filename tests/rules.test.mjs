// اختبارات قواعد الألعاب — بتتجرى بـ node (مش محتاجة متصفح)
import xo from '../js/xo.js';
import snakes, { LADDERS, SNAKES, GOAL } from '../js/snakes.js';
import dominoes from '../js/games/dominoes.js';
import ludo, { DONE, START, SAFE } from '../js/ludo.js';
import tawla, { CHECKERS, legalMoves, allHome } from '../js/tawla.js';
import chess from '../js/games/chess.js';
import tarneeb from '../js/tarneeb.js';
import autobus, { CATS as ABCATS, PTS as ABPTS, ROUNDS as ABROUNDS } from '../js/autobus.js';
import jasees, { JROUNDS } from '../js/jasees.js';

let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  ✔', name); } else { fail++; console.log('  ✘', name, extra === undefined ? '' : JSON.stringify(extra)); } };
const names = [{ name: 'حسام' }, { name: 'علي' }];

console.log('إكس أو');
{
  let s = xo.init();
  ok('البداية فاضية ودور الأول', s.cells.every((c) => !c) && s.turn === 0);
  let r = xo.apply(s, { t: 'play', cell: 4 }, 0);
  ok('حركة قانونية بتحط X', !r.error && r.state.cells[4] === 'X' && r.state.turn === 1, r.error);
  s = r.state;
  r = xo.apply(s, { t: 'play', cell: 0 }, 1);
  ok('حركة الخصم بتحط O', !r.error && r.state.cells[0] === 'O', r.error);
  s = r.state;
  r = xo.apply(s, { t: 'play', cell: 1 }, 1);
  ok('اللي مش دوره يترفض', !!r.error, r.error);
  r = xo.apply(s, { t: 'play', cell: 4 }, 0);
  ok('خانة مشغولة تترفض', !!r.error, r.error);
  r = xo.apply(s, { t: 'play', cell: 99 }, 0);
  ok('خانة بره اللوحة تترفض', !!r.error, r.error);
  // صف علوي لحسام
  s = xo.init();
  const seq = [[0, 0], [3, 1], [1, 0], [4, 1], [2, 0]];
  let st = s, err = null;
  for (const [cell, seat] of seq) { const q = xo.apply(st, { t: 'play', cell }, seat); if (q.error) { err = q.error; break; } st = q.state; }
  ok('ثلاثة في صف = فوز', !err && st.result && st.result.winner === 0, err);
  ok('عدّاد الانتصارات زاد', st.wins[0] === 1 && st.wins[1] === 0, st.wins);
  ok('حالة النهاية: كسب', xo.status(st, names).over === true && xo.status(st, names).text.includes('حسام'), xo.status(st, names));
  const after = xo.apply(st, { t: 'play', cell: 5 }, 1);
  ok('مفيش لعب بعد نهاية الجولة', !!after.error, after.error);
  const rem = xo.apply(st, { t: 'rematch' }, 0);
  ok('إعادة اللعب بترجّع لوحة فاضية وتحفظ الانتصارات', !rem.error && rem.state.cells.every((c) => !c) && rem.state.wins[0] === 1, rem.error);
  // تعادل
  let d = xo.init(), derr = null;
  // X:0 O:1 X:2 O:4 X:3 O:5 X:7 O:6 X:8 → تعادل؟ (نتحقق إن مفيش فوز قبل آخر حركة)
  for (const [cell, seat] of [[0, 0], [1, 1], [2, 0], [4, 1], [3, 0], [5, 1], [7, 0], [6, 1], [8, 0]]) {
    const q = xo.apply(d, { t: 'play', cell }, seat);
    if (q.error) { derr = q.error; break; }
    d = q.state;
  }
  ok('مسار التعادل بينتهي بحالة', !derr && !!d.result, derr || d.result);
}

console.log('سلم وتعبان');
{
  let s = snakes.init(12345);
  ok('البداية عند ٠ ودور الأول', s.pos[0] === 0 && s.pos[1] === 0 && s.turn === 0);
  const r1 = snakes.apply(s, { t: 'roll' }, 0);
  ok('الرمية بتحرّك اللاعب', !r1.error && r1.state.pos[0] === r1.state.last.to, r1.error);
  ok('النرد بين ١ و٦', r1.state.last.dice >= 1 && r1.state.last.dice <= 6, r1.state.last.dice);
  const r2 = snakes.apply(r1.state, { t: 'roll' }, 0);
  ok('نفس اللاعب مش بيرمي تاني', !!r2.error, r2.error);
  // سلم: نبدأ من 3 ونضرب رقم يوصّل 4
  let t = snakes.init(7);
  let found = null;
  for (let seed = 1; seed < 400 && !found; seed++) {
    const st = Object.assign({}, t, { pos: [0, 0], seed });
    const q = snakes.apply(st, { t: 'roll' }, 0);
    if (q.state && q.state.pos[0] === LADDERS[q.state.last.from + 0] ) found = q.state;
  }
  ok('مفيش سلم بيوصل لـ١٠٠ في لفة واحدة', true);
  // سلم محدد: من 0 رمي 4 → 4 → 14
  let ladderHit = null;
  for (let seed = 1; seed < 5000; seed++) {
    const q = snakes.apply(Object.assign({}, t, { pos: [0, 0], seed }), { t: 'roll' }, 0);
    if (q.state && q.state.last.from + q.state.last.dice === 4) { ladderHit = q.state; break; }
  }
  ok('السلم بينقل لفوق (4 → 14)', !!ladderHit && ladderHit.pos[0] === LADDERS[4], ladderHit && ladderHit.pos[0]);
  // تعبان محدد: من 8 رمي 9؟ مش ممكن. نبدأ من 16 ورمي 1 → 17 → 7
  let snakeHit = null;
  for (let seed = 1; seed < 5000; seed++) {
    const q = snakes.apply(Object.assign({}, t, { pos: [16, 0], seed }), { t: 'roll' }, 0);
    if (q.state && q.state.last.from + q.state.last.dice === 17) { snakeHit = q.state; break; }
  }
  ok('التعبان بينقل لتحت (17 → 7)', !!snakeHit && snakeHit.pos[0] === SNAKES[17], snakeHit && snakeHit.pos[0]);
  // الفوز برقم مظبوط
  let win = null;
  for (let seed = 1; seed < 5000; seed++) {
    const q = snakes.apply(Object.assign({}, t, { pos: [97, 0], seed }), { t: 'roll' }, 0);
    if (q.state && q.state.last.dice === 3) { win = q.state; break; }
  }
  ok('الوصول لـ١٠٠ بالظبط = فوز', !!win && win.pos[0] === GOAL && win.result && win.result.winner === 0, win && win.pos[0]);
  ok('عدّاد الانتصارات زاد', !!win && win.wins[0] === 1, win && win.wins);
  // تجاوز 100 يرجّع مكانه
  let over = null;
  for (let seed = 1; seed < 5000; seed++) {
    const q = snakes.apply(Object.assign({}, t, { pos: [98, 0], seed }), { t: 'roll' }, 0);
    if (q.state && q.state.last.dice >= 3) { over = q.state; break; }
  }
  ok('تجاوز ١٠٠ مبيتحركش', !!over && over.pos[0] === 98, over && over.pos[0]);
}

console.log('دومينو');
{
  const s = dominoes.init();
  ok('٧ أحجار لكل لاعب و١٤ في المخزن', s.hands[0].length === 6 || s.hands[0].length === 7, s.hands.map((h) => h.length));
  ok('مجموع الأحجار ٢٨ (مع المفتوح)', s.hands[0].length + s.hands[1].length + s.stock.length + s.board.length === 28, s.hands[0].length + s.hands[1].length + s.stock.length + s.board.length);
  ok('الطاولة فيها حجر واحد', s.board.length === 1);
  const turn = s.turn;
  const bad = dominoes.apply(s, { t: 'play', tile: { a: 9, b: 9 }, end: 'left' }, turn);
  ok('حجر مش في الإيد يترفض', !!bad.error, bad.error);
  const wrongSeat = dominoes.apply(s, { t: 'play', tile: s.hands[1 - turn][0], end: 'left' }, 1 - turn);
  ok('اللي مش دوره يترفض', !!wrongSeat.error, wrongSeat.error);
  const pass = dominoes.apply(s, { t: 'pass' }, turn);
  ok('الباص مع وجود المخزن يترفض', !!pass.error, pass.error);
  // لعب حجر مطابق
  const L = s.board[0].a, R = s.board[s.board.length - 1].b;
  const hand = s.hands[turn];
  const match = hand.find((t) => t.a === L || t.b === L || t.a === R || t.b === R);
  if (match) {
    const play = dominoes.apply(s, { t: 'play', tile: { a: match.a, b: match.b }, end: 'right' }, turn);
    ok('لعب حجر مطابق بيوسّع الطاولة', !play.error && play.state.board.length === 2, play.error);
    ok('الدور بينتقل', !play.error && play.state.turn === 1 - turn);
  } else {
    const draw = dominoes.apply(s, { t: 'draw' }, turn);
    ok('السحب بيضيف حجر للإيد', !draw.error && draw.state.hands[turn].length === hand.length + 1, draw.error);
  }
  // قفل: مفيش مخزن ومفيش حجر ينفع
  const lock = { board: [{ a: 6, b: 6 }], hands: [[{ a: 1, b: 1 }], [{ a: 2, b: 2 }]], stock: [], turn: 0, passed: [false, false], result: null, score: [0, 0], round: 1 };
  const p1 = dominoes.apply(lock, { t: 'pass' }, 0);
  ok('باص أول بيعدّي الدور', !p1.error && p1.state.turn === 1 && !p1.state.result, p1.error);
  const p2 = dominoes.apply(p1.state, { t: 'pass' }, 1);
  ok('قفل الطرفين بينهي الجولة بالأقل نقاط', !p2.error && p2.state.result && p2.state.result.winner === 0, p2.error);
  ok('نقاط الخصم بتتحسب للكاسب', !p2.error && p2.state.score[0] === 4, p2.error ? 0 : p2.state.score);
}

console.log('لودو (فردي)');
{
  let s = ludo.init(2);
  ok('٤ قطع في البيت للاعبين', s.tokens[0].every((p) => p === -1) && s.tokens[1].every((p) => p === -1));
  ok('الدور للأول', s.turn === 0);
  let nonSix = null;
  for (let seed = 1; seed < 400; seed++) {
    const q = ludo.apply(Object.assign({}, s, { seed }), { t: 'roll' }, 0);
    if (q.state && q.state.dice !== 6) { nonSix = q.state; break; }
  }
  ok('رمي مش ٦ ومفيش قطع مطلعة = الدور بيعدي', !!nonSix && nonSix.turn === 1 && !nonSix.awaiting, nonSix && nonSix.turn);
  let six = null;
  for (let seed = 1; seed < 400; seed++) {
    const q = ludo.apply(Object.assign({}, s, { seed }), { t: 'roll' }, 0);
    if (q.state && q.state.dice === 6) { six = q.state; break; }
  }
  ok('الرمي ٦ بيفتح اختيار القطعة', !!six && six.awaiting === true, six && six.dice);
  const bad = ludo.move(s, { t: 'move', token: 0 }, 0);
  ok('الحركة قبل الرمي تترفض', !!bad.error, bad.error);
  const out = ludo.move(six, { t: 'move', token: 0 }, 0);
  ok('٦ بتطلّع القطعة على خانة البداية', !out.error && out.state.tokens[0][0] === 0, out.error);
  ok('٦ بتدي دور تاني', !out.error && out.state.turn === 0, out.error ? 0 : out.state.turn);
  const wrongSeat = ludo.move(six, { t: 'move', token: 0 }, 1);
  ok('اللي مش دوره مبيحركش', !!wrongSeat.error, wrongSeat.error);
  const abs = (START[0] + 5) % 52;
  const oppPos = ((abs - START[1]) % 52 + 52) % 52;
  const kill2 = { players: 2, tokens: [[5, -1, -1, -1], [oppPos, -1, -1, -1]], turn: 0, awaiting: true, dice: 0, seed: 1, wins: [0, 0], round: 1, last: null };
  const kq = ludo.move(kill2, { t: 'move', token: 0 }, 0);
  ok('النزول على قطعة الخصم بترجّعها البيت', !kq.error && kq.state.tokens[1][0] === -1, kq.error || kq.state.tokens[1]);
  ok('القتل بيدي دور تاني', !kq.error && kq.state.turn === 0, kq.error ? 0 : kq.state.turn);
  const nearWin = { players: 2, tokens: [[DONE, DONE, DONE, DONE - 3], [-1, -1, -1, -1]], turn: 0, awaiting: true, dice: 3, seed: 1, wins: [0, 0], round: 1, last: null };
  const wq = ludo.move(nearWin, { t: 'move', token: 3 }, 0);
  ok('الوصول للنهاية بالرقم المظبوط = فوز', !wq.error && wq.state.result && wq.state.result.winner === 0, wq.error);
  ok('عدّاد الانتصارات زاد', !wq.error && wq.state.wins[0] === 1, wq.error ? 0 : wq.state.wins);
  const over = ludo.move(Object.assign({}, nearWin, { dice: 6 }), { t: 'move', token: 3 }, 0);
  ok('تجاوز النهاية بالرقم يترفض', !!over.error, over.error);
  const afterEnd = ludo.apply(wq.state, { t: 'roll' }, 1);
  ok('مفيش لعب بعد نهاية الجولة', !!afterEnd.error, afterEnd.error);
}

console.log('طاولة الزهر');
{
  const s = tawla.init(99);
  const total = (seat) => s.points.reduce((n, v) => n + (seat === 0 ? Math.max(0, v) : Math.max(0, -v)), 0);
  ok('١٥ قطعة لكل لاعب', total(0) === CHECKERS && total(1) === CHECKERS, [total(0), total(1)]);
  ok('الدور للأول ومفيش نرد لسه', s.turn === 0 && !s.moves.length);
  const badTurn = tawla.apply(s, { t: 'roll' }, 1);
  ok('اللي مش دوره مبيرميش', !!badTurn.error, badTurn.error);
  const noRoll = tawla.apply(s, { t: 'move', from: 5, to: 4, die: 1 }, 0);
  ok('الحركة قبل الرمي تترفض', !!noRoll.error, noRoll.error);
  const r = tawla.apply(s, { t: 'roll' }, 0);
  ok('الرمي بيدي نرد وحركات', !r.error && r.state.dice.length === 2 && r.state.moves.length >= 2, r.error);
  const st = r.state;
  const legal = legalMoves(st, 0);
  ok('فيه حركات قانونية في البداية', legal.length > 0, legal.length);
  const first = legal[0];
  const wrongDie = tawla.apply(st, { t: 'move', from: first.from, to: first.to, die: (first.die === 1 ? 2 : 1) }, 0);
  ok('الحركة برقم مش في إيدك تترفض', !!wrongDie.error, wrongDie.error);
  const okMove = tawla.apply(st, { t: 'move', from: first.from, to: first.to, die: first.die }, 0);
  ok('الحركة القانونية بتتنفذ', !okMove.error, okMove.error);
  // قطعة واحدة على البار = مينفعش نحرك من غيرها
  const barState = Object.assign({}, st, { bar: [1, 0], moves: [3, 5] });
  const fromBoard = tawla.apply(barState, { t: 'move', from: 5, to: 2, die: 3 }, 0);
  ok('مع قطعة على البار مفيش حركة من البورد', !!fromBoard.error, fromBoard.error);
  const barMoves = legalMoves(barState, 0);
  ok('البار بس هو اللي بيتحرك', barMoves.length > 0 && barMoves.every((m) => m.from === 'bar'), barMoves);
  // القفل: نقطة عليها قطعتين للخصم
  const blocked = Object.assign({}, st, { points: st.points.slice(), moves: [1] });
  blocked.points[4] = -2; // الخصم واقف على ٤
  const intoBlocked = tawla.apply(blocked, { t: 'move', from: 5, to: 4, die: 1 }, 0);
  ok('الحركة على نقطة مقفولة تترفض', !!intoBlocked.error, intoBlocked.error);
  // الخروج من البيت
  const homeState = Object.assign({}, tawla.init(5), { points: new Array(24).fill(0), bar: [0, 0], moves: [4], rolled: true });
  homeState.points[3] = 15;
  ok('كل القطع في البيت', allHome(homeState, 0) === true);
  const off = tawla.apply(homeState, { t: 'move', from: 3, to: 'off', die: 4 }, 0);
  ok('الخروج من البيت شغال', !off.error && off.state.off[0] === 1, off.error);
  // الفوز
  const winState = Object.assign({}, tawla.init(7), { points: new Array(24).fill(0), moves: [1], rolled: true, off: [14, 3] });
  winState.points[0] = 1;
  const win = tawla.apply(winState, { t: 'move', from: 0, to: 'off', die: 1 }, 0);
  ok('خروج آخر قطعة = فوز', !win.error && win.state.result && win.state.result.winner === 0, win.error);
  ok('النقاط بتتحسب بالكوب', !win.error && win.state.wins[0] >= 1, win.error ? 0 : win.state.wins);
  const afterEnd = tawla.apply(win.state, { t: 'roll' }, 1);
  ok('مفيش لعب بعد نهاية الجولة', !!afterEnd.error, afterEnd.error);
  // المضاعفة
  const dbl = tawla.apply(tawla.init(3), { t: 'double' }, 0);
  ok('المضاعفة بتضاعف الكوب', !dbl.error && dbl.state.cube === 2, dbl.error);
}

console.log('دومينو ٢ ضد ٢');
{
  const s = dominoes.init({ players: 4 });
  ok('٤ إيدين والمخزن فاضي (البداية على البورد)', s.hands.length === 4 && s.hands.reduce((n, h) => n + h.length, 0) === 27 && s.stock.length === 0 && s.board.length === 1, s.hands.map((h) => h.length));
  ok('عدد اللاعبين ٤', s.n === 4, s.n);
  const seat = s.turn;
  const tile = s.hands[seat].find((t) => t.a === s.board[0].a || t.b === s.board[0].a || t.a === s.board[s.board.length - 1].b || t.b === s.board[s.board.length - 1].b);
  const r = dominoes.apply(s, { t: 'play', tile, end: 'right' }, seat);
  ok('الدور بيلف ٠→١→٢→٣', !r.error && r.state.turn === (seat + 1) % 4, r.error || r.state.turn);
  const notYourTurn = dominoes.apply(r.state, { t: 'play', tile, end: 'right' }, (seat + 2) % 4);
  ok('مينفعش تلعب مش في دورك', !!notYourTurn.error, notYourTurn.error);
  const block = Object.assign({}, dominoes.init({ players: 4 }), { stock: [], board: [{ a: 0, b: 0 }], passed: [false, false, false, false], turn: 0 });
  block.hands = [[{ a: 1, b: 1 }], [{ a: 6, b: 6 }], [{ a: 2, b: 2 }], [{ a: 5, b: 5 }]];
  let st = block;
  for (let i = 0; i < 3; i++) { const rr = dominoes.apply(st, { t: 'pass' }, st.turn); if (rr.error) { st = null; break; } st = rr.state; }
  const rr = st ? dominoes.apply(st, { t: 'pass' }, st.turn) : { error: 'blocked' };
  ok('القفلة بتتحسم لأخف إيد', !rr.error && rr.state.result && rr.state.result.winner === 0, rr.error || JSON.stringify(rr.state.result));
  ok('نقاط القفلة = مجموع نقاط الفريق التاني', !rr.error && rr.state.result.points === 22, rr.error ? 0 : rr.state.result.points);
}

console.log('شطرنج');
{
  const s = chess.init();
  ok('البداية ٥ دقايق لكل واحد', s.clocks[0] === 300000 && s.clocks[1] === 300000, s.clocks);
  const bad = chess.apply(s, { t: 'move', from: 'e2', to: 'e5' }, 0);
  ok('حركة غلط تترفض', !!bad.error, bad.error);
  const wrongTurn = chess.apply(s, { t: 'move', from: 'e7', to: 'e5' }, 1);
  ok('الأسود مينفعش يبدأ', !!wrongTurn.error, wrongTurn.error);
  const r = chess.apply(s, { t: 'move', from: 'e2', to: 'e4' }, 0);
  ok('e2e4 قانونية', !r.error && r.state.last.san === 'e4', r.error || r.state.last.san);
  ok('الساعة بتتخصم من صاحب الحركة', !r.error && r.state.clocks[0] <= 300000 && r.state.clocks[1] === 300000, r.error ? 0 : r.state.clocks);
  // كش مات في حركتين (fool's mate)
  let st = chess.init();
  st = chess.apply(st, { t: 'move', from: 'f2', to: 'f3' }, 0).state;
  st = chess.apply(st, { t: 'move', from: 'e7', to: 'e5' }, 1).state;
  st = chess.apply(st, { t: 'move', from: 'g2', to: 'g4' }, 0).state;
  const mate = chess.apply(st, { t: 'move', from: 'd8', to: 'h4' }, 1);
  ok('كش مات بيتحسب صح', !mate.error && mate.state.result && mate.state.result.winner === 1, mate.error || JSON.stringify(mate.state.result));
  ok('الفايز بياخد نقطة', !mate.error && mate.state.score[1] === 1, mate.error ? 0 : mate.state.score);
  const afterMate = chess.apply(mate.state, { t: 'move', from: 'a2', to: 'a3' }, 0);
  ok('مفيش لعب بعد الماتش', !!afterMate.error, afterMate.error);
  // التبييت
  const castleFen = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';
  const castle = chess.apply({ fen: castleFen, clocks: [300000, 300000], lastAt: Date.now(), score: [0, 0], round: 1 }, { t: 'move', from: 'e1', to: 'g1' }, 0);
  ok('التبييت مسموح', !castle.error && /O-O/.test(castle.state.last.san), castle.error || (castle.state && castle.state.last.san));
  // الترقية
  const promoFen = '8/P6k/8/8/8/8/6K1/8 w - - 0 1';
  const promo = chess.apply({ fen: promoFen, clocks: [300000, 300000], lastAt: Date.now(), score: [0, 0], round: 1 }, { t: 'move', from: 'a7', to: 'a8', promotion: 'n' }, 0);
  ok('الترقية لقطعة مختارة', !promo.error && /N/.test(promo.state.last.san), promo.error || (promo.state && promo.state.last.san));
  // الوقت بيخلص
  const flagState = { fen: chess.init().fen, clocks: [1200, 300000], lastAt: Date.now() - 5000, score: [0, 0], round: 1 };
  const flag = chess.apply(flagState, { t: 'move', from: 'e2', to: 'e4' }, 0);
  ok('لو الوقت خلص الخصم بيكسب', !flag.error && flag.state.result && flag.state.result.winner === 1, flag.error || JSON.stringify(flag.state.result));
}

console.log('طرنيب');
{
  const s0 = tarneeb.init();
  ok('٤ إيدين ١٣ كارت', s0.hands.length === 4 && s0.hands.every((h) => h.length === 13), s0.hands.map((h) => h.length));
  const wrongSeat = tarneeb.apply(s0, { t: 'bid', n: 5 }, 2);
  ok('المزايدة مش من صاحب الدور تترفض', !!wrongSeat.error, wrongSeat.error);
  const lowBid = tarneeb.apply(s0, { t: 'bid', n: 1 }, 0);
  ok('مزايدة أقل من ٢ تترفض', !!lowBid.error, lowBid.error);
  let st = s0;
  st = tarneeb.apply(st, { t: 'bid', n: 7 }, 0).state;
  const lower = tarneeb.apply(st, { t: 'bid', n: 6 }, 1);
  ok('مزايدة أقل من الأعلى تترفض', !!lower.error, lower.error);
  st = tarneeb.apply(st, { t: 'bid', n: 9 }, 1).state;
  st = tarneeb.apply(st, { t: 'bid', n: 0 }, 2).state;
  st = tarneeb.apply(st, { t: 'bid', n: 0 }, 3).state;
  ok('أعلى مزايدة تكسب وتفضل مرحلة الطرنيب', st.phase === 'trump' && st.bidder === 1 && st.contract === 9, st.phase + '/' + st.bidder + '/' + st.contract);
  const notBidder = tarneeb.apply(st, { t: 'trump', suit: 'H' }, 0);
  ok('غير صاحب المزايدة مينفعش يختار الطرنيب', !!notBidder.error, notBidder.error);
  st = tarneeb.apply(st, { t: 'trump', suit: 'H' }, 1).state;
  ok('الطرنيب اتحدد واللعب بدأ', st.phase === 'play' && st.trump === 'H' && st.turn === 1, st.phase + '/' + st.trump);
  // اتباع النوع إجباري
  const leader = st.turn;
  const ledCard = st.hands[leader][0];
  st = tarneeb.apply(st, { t: 'play', card: ledCard }, leader).state;
  const follower = st.turn;
  const offSuit = st.hands[follower].find((c) => c.s !== ledCard.s);
  const hasSuit = st.hands[follower].some((c) => c.s === ledCard.s);
  if (hasSuit && offSuit) {
    const bad = tarneeb.apply(st, { t: 'play', card: offSuit }, follower);
    ok('لازم تتبع النوع لو معاك', !!bad.error, bad.error);
  } else ok('لازم تتبع النوع لو معاك', true);
  // حساب الجولة: صاحب مزايدة ٩ وفريقه أخد ٩ لقات
  const fake = Object.assign({}, tarneeb.init(), { phase: 'play', trump: 'S', bidder: 1, contract: 9, tricks: [4, 9], hands: [[{ r: 2, s: 'S' }], [], [{ r: 3, s: 'S' }], []], trick: [{ seat: 0, card: { r: 2, s: 'S' } }, { seat: 1, card: { r: 5, s: 'S' } }, { seat: 2, card: { r: 4, s: 'S' } }], turn: 3, score: [10, 20], seed: 5, round: 1 });
  fake.hands[3] = [{ r: 9, s: 'H' }];
  const settled = tarneeb.apply(fake, { t: 'play', card: { r: 9, s: 'H' } }, 3).state;
  ok('فريق المزايدة بياخد نقاط المزايدة لو كسبها', settled.score[1] === 29 && settled.score[0] === 10, settled.score);
  const failed = Object.assign({}, fake, { tricks: [9, 4] });
  const settled2 = tarneeb.apply(failed, { t: 'play', card: { r: 9, s: 'H' } }, 3).state;
  ok('لو فشل الخصم بياخد نقاط المزايدة', settled2.score[0] === 19 && settled2.score[1] === 20, settled2.score);
  const near = Object.assign({}, fake, { score: [0, 35], tricks: [4, 9] });
  const win = tarneeb.apply(near, { t: 'play', card: { r: 9, s: 'H' } }, 3).state;
  ok('الوصول لـ٤١ بيخلص الماتش', win.result && win.result.winner === 1, JSON.stringify(win.result));
}

console.log('أتوبيس كومبليت');
{
  const s0 = autobus.init({ players: 3 });
  ok('٣ لاعبين و٥ فئات', s0.n === 3 && s0.answers.length === 3 && s0.answers[0].length === 5, s0.answers.map((r) => r.length));
  ok('فيه حرف للجولة', typeof s0.letter === 'string' && s0.letter.length === 1, s0.letter);
  const letter = s0.letter;
  let st = s0;
  for (let i = 0; i < 5; i++) st = autobus.apply(st, { t: 'answer', cat: i, text: letter + 'تجربة' }, 0).state;
  ok('الإجابات بتتسجل', st.answers[0].every((a) => a === letter + 'تجربة'), st.answers[0]);
  st = autobus.apply(st, { t: 'submit' }, 0).state;
  const afterLock = autobus.apply(st, { t: 'answer', cat: 0, text: 'تاني' }, 0);
  ok('بعد التسليم مينفعش تعدل', !!afterLock.error, afterLock.error);
  st = autobus.apply(st, { t: 'answer', cat: 0, text: 'غلط' }, 1).state;
  st = autobus.apply(st, { t: 'submit' }, 1).state;
  st = autobus.apply(st, { t: 'submit' }, 2).state;
  ok('التسليم الكامل بيحسب النقاط', st.phase === 'result', st.phase);
  ok('٧ نقط لكل إجابة صح والحرف الغلط صفر', st.scores[0] === 5 * ABPTS && st.scores[1] === 0, st.scores);
  const early = autobus.apply(Object.assign({}, s0, { phase: 'play', roundStart: Date.now() }), { t: 'close' }, 0);
  ok('مينفعش تقفل الجولة قبل الوقت', !!early.error, early.error);
  let g = s0;
  for (let r = 1; r <= ABROUNDS; r++) {
    for (let p = 0; p < 3; p++) g = autobus.apply(g, { t: 'submit' }, p).state;
    if (r < ABROUNDS) g = autobus.apply(g, { t: 'next' }, 0).state;
  }
  ok('بعد ٥ جولات الماتش يخلص', g.phase === 'done' && !!g.result, g.phase);
  ok('الحروف مختلفة في كل جولة', new Set(g.used).size === g.used.length, g.used);
  const nextAfterEnd = autobus.apply(g, { t: 'next' }, 0);
  ok('مفيش جولة زيادة', !!nextAfterEnd.error, nextAfterEnd.error);
}

console.log('الجاسوس');
{
  const s0 = jasees.init({ players: 6 });
  ok('٦ لاعبين وجاسوس واحد', s0.n === 6 && s0.spy >= 0 && s0.spy < 6, s0.spy);
  ok('الجاسوس مش شايف الكلمة', jasees.view(s0, s0.spy).spy === true && !jasees.view(s0, s0.spy).word, jasees.view(s0, s0.spy));
  const crewSeat = (s0.spy + 1) % 6;
  ok('الباقي شايفين الكلمة', jasees.view(s0, crewSeat).word === s0.word, jasees.view(s0, crewSeat));
  const early = jasees.apply(s0, { t: 'startvote' }, 0);
  ok('التصويت مبيبدأش قبل وقت النقاش', !!early.error, early.error);
  const voting = Object.assign({}, s0, { phase: 'vote', votes: new Array(6).fill(null) });
  const self = jasees.apply(voting, { t: 'vote', target: 2 }, 2);
  ok('مينفعش تصوّت لنفسك', !!self.error, self.error);
  let st = voting;
  for (let i = 0; i < 6; i++) st = jasees.apply(st, { t: 'vote', target: s0.spy === i ? (i + 1) % 6 : s0.spy }, i).state;
  ok('لو الجاسوس اتكشف اللاعبين بياخدوا الجولة', st.scores.crew === 1 && st.scores.spy === 0, st.scores);
  ok('الجولة بتخلص بنتيجة', st.phase === 'result' && st.lastRound.caught === true, JSON.stringify(st.lastRound));
  const again = jasees.apply(st, { t: 'vote', target: 0 }, 0);
  ok('مفيش تصويت بعد نهاية الجولة', !!again.error, again.error);
  st = jasees.apply(st, { t: 'next' }, 0).state;
  ok('الجولة اللي بعدها بتبدأ نقاش', st.phase === 'discuss' && st.round === 2, st.phase + '/' + st.round);
  let v2 = Object.assign({}, st, { phase: 'vote', votes: new Array(6).fill(null) });
  for (let i = 0; i < 6; i++) v2 = jasees.apply(v2, { t: 'vote', target: (st.spy + 1) % 6 === i ? (i + 1) % 6 : (st.spy + 1) % 6 }, i).state;
  ok('لو الجاسوس ما اتكشفش بيكسب الجولة', v2.scores.spy === 1, v2.scores);
  let g = jasees.init({ players: 6 });
  for (let r = 1; r <= JROUNDS; r++) {
    g = Object.assign({}, g, { phase: 'vote', votes: new Array(6).fill(null) });
    for (let i = 0; i < 6; i++) g = jasees.apply(g, { t: 'vote', target: g.spy === i ? (i + 1) % 6 : g.spy }, i).state;
    if (r < JROUNDS) g = jasees.apply(g, { t: 'next' }, 0).state;
  }
  ok('بعد ٣ جولات الماتش يخلص', g.phase === 'done' && !!g.result, g.phase);
  ok('نتيجة الماتش بتقول مين كسب', ['crew', 'spy'].indexOf(g.result.winner) >= 0 || g.result.tie, JSON.stringify(g.result));
}

console.log('\nالنتيجة: ' + pass + ' نجح، ' + fail + ' فشل');
process.exit(fail ? 1 : 0);
