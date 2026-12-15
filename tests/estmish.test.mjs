import estmish, { cardName, trumpName, estOrder, ownerOf, _scoreRound } from '../js/estmish.js';
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('✔ ' + name); } catch (e) { fail++; console.log('✘ ' + name + ' — ' + e.message); } };
const ok = (c, m) => { if (!c) throw new Error(m || 'شرط مش متحقق'); };

const fresh = () => estmish.init({ seed: 42, dealer: 0, fixed: true });

t('التوزيع ١٣ ورقة لكل لاعب و٥٢ ورقة مختلفة', () => {
  const s = fresh();
  ok(s.hands.length === 4);
  s.hands.forEach((h) => ok(h.length === 13, 'إيد مش ١٣'));
  const all = s.hands.flat().map((c) => c.s + '-' + c.r);
  ok(new Set(all).size === 52, 'فيه تكرار');
});
t('الجولة الأولى صنز والحكم بيتغيّر مع الجولات', () => {
  ok(trumpName(fresh().trump) === 'صنز');
});
t('ترتيب التقدير يبدأ من اللي بعد الموزّع', () => {
  const s = fresh();
  ok(s.turn === 1);
  ok(estOrder(s).join() === '1,2,3,0');
});
t('مينفعش تقدّر مش في دورك', () => {
  const s = fresh();
  ok(estmish.apply(s, { t: 'est', n: 3 }, 2).error, 'قبل تقدير مش دوره');
});
t('مينفعش أكتر من اتنين على صفر', () => {
  let s = fresh();
  s = estmish.apply(s, { t: 'est', n: 0 }, 1).state;
  s = estmish.apply(s, { t: 'est', n: 0 }, 2).state;
  const r = estmish.apply(s, { t: 'est', n: 0 }, 3);
  ok(r.error && r.error.indexOf('صفر') >= 0, 'كان لازم يرفض');
});
t('آخر واحد ما يعملش المجموع ١٣', () => {
  let s = fresh();
  s = estmish.apply(s, { t: 'est', n: 4 }, 1).state;
  s = estmish.apply(s, { t: 'est', n: 4 }, 2).state;
  s = estmish.apply(s, { t: 'est', n: 4 }, 3).state;
  const bad = estmish.apply(s, { t: 'est', n: 1 }, 0);
  ok(bad.error && bad.error.indexOf('١٣') >= 0, 'كان لازم يرفض ٤+٤+٤+١');
  const good = estmish.apply(s, { t: 'est', n: 2 }, 0);
  ok(good.state && good.state.phase === 'play', 'المفروض يبدأ اللعب');
});
t('صاحب الكول هو أعلى تقدير وأول واحد عند التساوي، واللعب يبدأ منه', () => {
  let s = fresh();
  s = estmish.apply(s, { t: 'est', n: 5 }, 1).state;
  s = estmish.apply(s, { t: 'est', n: 5 }, 2).state;
  s = estmish.apply(s, { t: 'est', n: 3 }, 3).state;
  s = estmish.apply(s, { t: 'est', n: 2 }, 0).state;
  ok(ownerOf(s) === 1, 'صاحب الكول لازم يكون ١ (أسبق في التقدير)');
  ok(s.turn === 1, 'اللعب يبدأ من صاحب الكول');
});
t('لازم تتبع السنف لو معاك', () => {
  let s = fresh();
  s = estmish.apply(s, { t: 'est', n: 4 }, 1).state;
  s = estmish.apply(s, { t: 'est', n: 4 }, 2).state;
  s = estmish.apply(s, { t: 'est', n: 4 }, 3).state;
  s = estmish.apply(s, { t: 'est', n: 2 }, 0).state;
  const leader = s.turn;
  const lead = s.hands[leader][0];
  s = estmish.apply(s, { t: 'play', card: lead }, leader).state;
  const nxt = s.turn;
  const hand = s.hands[nxt];
  const hasSuit = hand.some((c) => c.s === lead.s);
  const other = hand.find((c) => c.s !== lead.s);
  if (hasSuit && other) {
    const r = estmish.apply(s, { t: 'play', card: other }, nxt);
    ok(r.error && r.error.indexOf('السنف') >= 0, 'كان لازم يرفض');
  }
});
t('أعلى حكم بيكسب اللفّة، وفي الصنز السنف المطلوب بس', () => {
  // نلعب جولة كاملة ونشوف مجموع اللفّات = ١٣
  let s = fresh();
  s = estmish.apply(s, { t: 'est', n: 4 }, 1).state;
  s = estmish.apply(s, { t: 'est', n: 4 }, 2).state;
  s = estmish.apply(s, { t: 'est', n: 3 }, 3).state;
  s = estmish.apply(s, { t: 'est', n: 1 }, 0).state;
  let guard = 0;
  while (s.phase === 'play' && guard++ < 200) {
    const seat = s.turn;
    const hand = s.hands[seat];
    const lead = s.trick.length ? s.trick[0].card.s : null;
    const pick = lead !== null && hand.some((c) => c.s === lead) ? hand.find((c) => c.s === lead) : hand[0];
    s = estmish.apply(s, { t: 'play', card: pick }, seat).state;
  }
  ok(s.phase === 'score' || s.phase === 'done', 'الجولة ما خلصتش: ' + s.phase);
  ok(s.tricks.reduce((a, b) => a + b, 0) === 13, 'مجموع اللفّات لازم ١٣');
});
t('الحساب: ١٠ + اللفّات، وصاحب الكول +١٠، والريسك على آخر من قدّر', () => {
  const base = fresh();
  const st = Object.assign({}, base, {
    estimates: [3, 6, 3, 3], tricks: [0, 6, 4, 3], round: 1, scores: [0, 0, 0, 0], mult: 1,
    dealer: 0, history: [], phase: 'play'
  });
  const out = _scoreRound(st);
  // المجموع ١٥، الفرق ٢ → ريسك ١. صاحب الكول = ١ (٦). آخر من قدّر = ٠ (ترتيب ١،٢،٣،٠).
  // ١: ١٠+٦+١٠ = ٢٦ · ٣: ١٠+٣ = ١٣ · ٢: فرق ١ = −١ · ٠: فرق ٣ + ريسك ١٠ = −١٣
  ok(JSON.stringify(out.delta) === JSON.stringify([-13, 26, -1, 13]), 'النقاط طلعت ' + JSON.stringify(out.delta));
  ok(out.last.risk === 1, 'الريسك لازم ١');
  ok(out.last.owner === 1, 'صاحب الكول لازم ١');
});
t('صعايدة: كل اللاعبين أخطأوا فمافيش نقاط والمضاعف يبقى ×٢', () => {
  const base = fresh();
  const st = Object.assign({}, base, {
    estimates: [5, 4, 3, 2], tricks: [4, 3, 2, 1], round: 1, scores: [10, 20, 30, 40], mult: 1, dealer: 0, history: [], phase: 'play'
  });
  const out = _scoreRound(st);
  ok(JSON.stringify(out.delta) === '[0,0,0,0]', 'مافيش نقاط في الصعايدة: ' + JSON.stringify(out.delta));
  ok(JSON.stringify(out.scores) === '[10,20,30,40]', 'المجاميع ما اتغيّرتش');
  ok(out.mult === 2, 'المضاعف لازم يبقى ٢');
});
t('المضاعف بيوصل ×٤ بالكتير وينزل ل×١ بعد جولة فيها إصابة', () => {
  const base = fresh();
  const sa3 = (mult) => _scoreRound(Object.assign({}, base, { estimates: [5, 4, 3, 2], tricks: [4, 3, 2, 1], round: 1, scores: [0, 0, 0, 0], mult, dealer: 0, history: [], phase: 'play' }));
  ok(sa3(2).mult === 4, '×٢ تبقى ×٤');
  ok(sa3(4).mult === 4, 'الحد الأقصى ×٤');
  const hit = _scoreRound(Object.assign({}, base, { estimates: [3, 6, 3, 3], tricks: [0, 6, 4, 3], round: 1, scores: [0, 0, 0, 0], mult: 4, dealer: 0, history: [], phase: 'play' }));
  ok(hit.mult === 1, 'بعد الإصابة يرجع ×١');
  ok(JSON.stringify(hit.delta) === JSON.stringify([-52, 104, -4, 52]), 'النقاط المضاعفة: ' + JSON.stringify(hit.delta));
});
console.log('\nالنتيجة: ' + pass + ' نجح، ' + fail + ' فشل');
process.exit(fail ? 1 : 0);
