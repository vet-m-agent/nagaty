// لوحة أتوبيس بالنقاط: سؤال واحد في المرة، ٦٠ ثانية، رقم بيتستخدم مرة واحدة،
// والمضيف هو اللي يحكم على الإجابات اللي قائمة الكلمات ما تعرفهاش.
import { h } from './ui.js';

const ar = new Intl.NumberFormat('ar-EG', {useGrouping: false});

export function categoriesBoard(view, own, names, act) {
  own = own || view.own || {};
  view = {...view, own};
  const wrap = h('div', {class: 'cb-wrap abv2'});
  const head = h('div', {class: 'ab-head'});
  const clock = h('span', {class: 'ab-clock', role: 'timer', dir: 'ltr'});
  const count = h('span', {class: 'ab-round'});
  head.append(h('span', {class: 'cb-badge', text: 'أتوبيس كومبليت'}), count, clock);
  wrap.appendChild(head);

  if (view.phase === 'answer') {
    count.textContent = 'سؤال ' + ar.format(view.question) + ' من ' + ar.format(view.length);
    const prompt = h('div', {class: 'ab-question'},
      h('span', {class: 'ab-prompt', text: 'حرف (' + view.prompt.letter + ') · ' + view.prompt.category}));
    const input = h('input', {type: 'text', class: 'ab-inp', dir: 'rtl', maxlength: 60, autocomplete: 'off',
      spellcheck: 'false', placeholder: 'اكتب إجابتك', value: own.answer || ''});
    prompt.appendChild(input);
    wrap.appendChild(prompt);

    const picked = own.points;
    const values = h('div', {class: 'cb-points', role: 'group', 'aria-label': 'النقاط'});
    let pick = picked;
    const submit = h('button', {class: 'btn wide', type: 'button', text: 'سلّم الإجابة'});
    const paint = () => {
      values.replaceChildren();
      for (let n = 1; n <= view.length; n++) {
        const used = (own.used||[]).includes(n) && n !== picked;
        const b = h('button', {type: 'button', class: 'cb-num' + (n === pick ? ' on' : '') + (used ? ' off' : ''),
          text: ar.format(n), disabled: used || picked !== null, onclick: () => { pick = n; paint(); }});
        values.appendChild(b);
      }
      submit.disabled = picked !== null || pick === null || !input.value.trim();
    };
    input.addEventListener('input', paint);
    submit.addEventListener('click', () => {
      if (picked !== null || pick === null || !input.value.trim()) return;
      submit.disabled = true;
      act({t: 'pickAndSubmit', points: pick, answer: input.value});
    });
    paint();
    wrap.append(h('div', {class: 'cb-label', text: 'النقاط · كل رقم مرة واحدة'}), values, submit);

    const endAt = (view.questionStart || Date.now()) + (view.deadlineMs || 60000);
    let closed = false;
    const tick = () => {
      const left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
      clock.textContent = left > 0 ? left + 'ث' : 'خلص';
      if (left === 0 && !closed) { closed = true; act({t: 'close'}); }
      if (left === 0) { clearInterval(iv); }
    };
    const iv = setInterval(() => { if (!wrap.isConnected) { clearInterval(iv); return; } tick(); }, 1000);
    tick();
    return wrap;
  }

  if (view.phase === 'review') {
    count.textContent = 'حكم السؤال ' + ar.format(view.question);
    clock.textContent = '';
    const rows = view.review || [];
    const list = h('div', {class: 'cb-review'});
    const judgments = rows.map(() => null);
    const finish = h('button', {class: 'btn wide', type: 'button', text: 'خلّص النقاط'});
    const paint = () => {
      list.replaceChildren();
      rows.forEach((r, i) => {
        const verdict = r.duplicate ? 'مكررة · صفر' : !r.starts ? 'مش بحرف ' + view.prompt.letter + ' · صفر'
          : r.known ? 'صح · ' + ar.format(r.points) : (judgments[i] === null ? 'محتاج حكمك' : judgments[i] ? 'قبلتها' : 'رفضتها');
        const line = h('div', {class: 'cb-row' + (r.needsHost ? ' need' : '')},
          h('span', {class: 'cb-who', text: names[r.seat] || ('لاعب ' + (r.seat + 1))}),
          h('span', {class: 'cb-ans', text: r.answer || '—'}),
          h('span', {class: 'cb-num-pts', text: ar.format(r.points)}),
          h('span', {class: 'cb-verdict', text: verdict}));
        if (r.needsHost && own.isHost) {
          line.append(h('button', {type: 'button', class: 'btn sm' + (judgments[i] === true ? '' : ' line'), text: 'قبول',
            onclick: () => { judgments[i] = true; paint(); }}),
          h('button', {type: 'button', class: 'btn sm' + (judgments[i] === false ? '' : ' line'), text: 'رفض',
            onclick: () => { judgments[i] = false; paint(); }}));
        }
        list.appendChild(line);
      });
      const pending = rows.some((r, i) => r.needsHost && judgments[i] === null);
      finish.disabled = !own.isHost || pending;
      finish.textContent = own.isHost ? (pending ? 'فيه إجابات محتاجة حكمك' : 'خلّص النقاط') : 'المضيف بيحكم';
    };
    finish.addEventListener('click', () => {
      if (finish.disabled) return;
      act({t: 'resolve', judgments});
    });
    paint();
    wrap.append(list, finish);
    return wrap;
  }

  // result / done
  const last = view.last || {};
  count.textContent = view.phase === 'done' ? 'الماتش خلص' : 'نقاط السؤال ' + ar.format(view.question);
  clock.textContent = '';
  const table = h('div', {class: 'cb-table'});
  table.appendChild(h('div', {class: 'cb-tr cb-th'},
    h('span', {text: 'اللاعب'}), h('span', {text: 'النقاط'}), h('span', {text: 'المجموع'})));
  (last.results || []).forEach(r => {
    table.appendChild(h('div', {class: 'cb-tr'},
      h('span', {text: names[r.seat] || ('لاعب ' + (r.seat + 1))}),
      h('span', {class: r.awarded ? 'up' : 'down', text: (r.awarded ? '+' : '') + ar.format(r.awarded)}),
      h('span', {text: ar.format(view.scores[r.seat])})));
  });
  wrap.appendChild(table);
  if (view.phase === 'done') {
    const winners = (view.result?.winners || []).map(i => names[i] || ('لاعب ' + (i + 1)));
    wrap.appendChild(h('div', {class: 'cb-winners', text: winners.length ? 'الفايز: ' + winners.join(' · ') : 'مفيش فايز'}));
  } else {
    const next = h('button', {class: 'btn wide', type: 'button', text: 'السؤال اللي بعده'});
    next.disabled = !own.isHost;
    next.addEventListener('click', () => act({t: 'next'}));
    wrap.appendChild(next);
  }
  return wrap;
}
