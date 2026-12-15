import { h } from './ui.js';

import { ROUND_MS, ROUNDS } from './autobus.js';

// Typed answers must survive a redraw: the room view re-renders on every state
// push, and a poll landing mid-typing used to wipe what the player had written.
const drafts = new Map();
const DRAFT_LIMIT = 24;

export function autobusBoard(st, seat, names, act) {
  const wrap = h('div', { class: 'ab-wrap' });
  const header = h('div', { class: 'ab-head' },
    h('span', { class: 'ab-round', text: 'جولة ' + st.round + ' / ' + ROUNDS }));
  wrap.appendChild(header);

  if (st.phase === 'play') {
    const locked = st.locked[seat];
    const draftKey = st.round + ':' + seat + ':' + (st.letter || '');
    const vals = st.cats.map((_, i) => st.answers[seat]?.[i] || '');
    const saved = drafts.get(draftKey);
    if (saved) for (let i = 0; i < vals.length; i++) if (!vals[i] && saved[i]) vals[i] = saved[i];
    if (locked) drafts.delete(draftKey);
    let current = 0;
    let pending = false;
    let state = st;
    const clock = h('span', { class: 'ab-clock', role: 'timer', 'aria-label': 'الوقت المتبقي', dir: 'ltr' });
    header.prepend(clock);
    const prompt = h('label', { class: 'ab-prompt', for: 'ab-current-answer' });
    const input = h('input', { type: 'text', id: 'ab-current-answer', class: 'ab-inp', dir: 'rtl', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'next', maxlength: 24, placeholder: 'اكتب إجابتك' });
    input.disabled = locked;
    const nums = new Intl.NumberFormat('ar-EG');
    const progress = h('span', { class:'ab-progress' });
    const prev = h('button', {type:'button',class:'btn line sm',text:'السابق', onclick:()=> go(current - 1,!locked)});
    const next = h('button', {type:'button',class:'btn line sm',text:'التالي', onclick:()=> go(current + 1,!locked)});
    const nav = h('div', {class:'ab-step'}, prev, progress, next);
    const values = h('div', {class:'ab-nav',role:'group','aria-label':'اختيار نقاط الإجابة'});
    // Offline layout only. Do not consume or award points until the rule is confirmed.
    for (let n = 1; n <= 10; n++) values.appendChild(h('button', {
      type:'button',class:'ab-index',text:nums.format(n),'aria-label':nums.format(n)+' نقاط',disabled:true
    }));
    const updateNav = () => {
      prev.disabled = current <= 0;
      next.disabled = current >= st.cats.length - 1;
      progress.textContent = nums.format(current + 1) + ' / ' + nums.format(st.cats.length);
    };
    function go(i, focus = false) {
      if (i < 0 || i >= vals.length) return;
      current = i;
      prompt.textContent = st.cats[i] + ' بحرف (' + st.letter + ')';
      input.value = vals[i];
      input.setAttribute('enterkeyhint', i === vals.length - 1 ? 'done' : 'next');
      updateNav();
      if (focus) { input.focus({preventScroll:true}); input.setSelectionRange(input.value.length, input.value.length); }
    }
    input.addEventListener('input', () => {
      vals[current] = input.value;
      drafts.set(draftKey, vals.slice());
      if (drafts.size > DRAFT_LIMIT) drafts.delete(drafts.keys().next().value);
      updateNav();
    });
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing) return;
      e.preventDefault();
      if (current < vals.length - 1) go(current + 1, true);
      else input.blur();
    });
    nav.addEventListener('pointerdown', (e) => {
      if (document.activeElement === input && e.target.closest('button')) e.preventDefault();
    });
    go(0);
    const waiting = h('div', { class: 'sn-info ab-wait' });
    const close = h('button', { type:'button', class: 'btn line sm hidden', text: 'اقفل الجولة', onclick: () => act({ t: 'close' }) });
    const submit = h('button', { type:'button', class: 'btn sm ab-submit', text: 'سلّم الإجابات', onclick: async () => {
      if (pending) return;
      pending = true; submit.disabled = true;
      try { await act({ t: 'submit', answers: vals.slice() }); }
      finally { pending = false; submit.disabled = false; }
    } });
    header.append(locked ? close : submit);
    wrap.append(h('div', { class:'ab-question' }, prompt, input), values, nav, waiting);
    const tick = () => {
      const left = Math.max(0, Math.ceil((ROUND_MS - (Date.now() - state.roundStart)) / 1000));
      const text = '0:' + String(left).padStart(2, '0');
      if (clock.textContent !== text) clock.textContent = text;
      clock.classList.toggle('warn', left <= 10);
      if (locked) close.classList.toggle('hidden', left > 0);
    };
    wrap.__update = (next, nm) => {
      state = next;
      const rest = next.locked.flatMap((l, i) => l ? [] : [nm[i] || ('لاعب ' + (i + 1))]);
      waiting.textContent = (locked ? 'إجاباتك اتسلّمت' : '') + (rest.length ? ((locked ? ' · ' : '') + 'مستني: ' + rest.join(' · ')) : '');
      tick();
    };
    wrap.__update(st, names);
    requestAnimationFrame(() => {
      if (!wrap.isConnected) return;
      const interval = setInterval(() => { if (wrap.isConnected) tick(); else clearInterval(interval); }, 250);
    });
  }

  if (st.phase === 'result' || st.phase === 'done') {
    const lr = st.lastRound || { per: [] };
    wrap.appendChild(h('div', { class: 'ab-scores' },
      ...st.scores.map((v, i) => h('span', { class: 'ab-sc' + (i === seat ? ' me' : ''), text: (names[i] || ('ل' + (i + 1))) + ' ' + v + (lr.per && lr.per[i] !== undefined ? ' (+' + lr.per[i] + ')' : '') }))));
    if (st.round < ROUNDS) wrap.appendChild(h('button', { class: 'btn wide', text: 'الجولة الجاية', onclick: () => act({ t: 'next' }) }));
    else wrap.appendChild(h('button', { class: 'btn wide', text: 'ماتش جديد', onclick: () => act({ t: 'rematch' }) }));
  }
  return wrap;
}
