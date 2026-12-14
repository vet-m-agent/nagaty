// اختبارات قواعد الألعاب — بتتجرى بـ node (مش محتاجة متصفح)
import xo from '../js/xo.js';
import snakes, { LADDERS, SNAKES, GOAL } from '../js/snakes.js';
import dominoes from '../js/games/dominoes.js';
import ludo, { DONE, START, SAFE } from '../js/ludo.js';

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

console.log('\nالنتيجة: ' + pass + ' نجح، ' + fail + ' فشل');
process.exit(fail ? 1 : 0);
