// شاشة المحادثة
import { h, ICON, avatar, fmtTime, fmtWhen } from './ui.js';
import * as DB from './store.js';

export function ChatScreen(deps) {
  let root = null, list = null, inp = null, sendBtn = null, subEl = null, pid = null, lastCount = -1;

  function build() {
    const c = DB.chatOf(pid) || { name: pid, msgs: [] };
    subEl = h('div', { class: 's', text: deps.statusOf(pid) });
    list = h('div', { class: 'msgs' });
    inp = h('input', {
      type: 'text', placeholder: 'رسالة', autocomplete: 'off',
      oninput: () => { deps.onTyping(pid); sendBtn.disabled = !inp.value.trim(); },
      onkeydown: (e) => { if (e.key === 'Enter') send(); }
    });
    sendBtn = h('button', { class: 'send', disabled: true, html: ICON.send, onclick: () => send() });

    const bar = DB.isBlocked(pid)
      ? h('div', { class: 'composer' }, h('div', { class: 'inp', style: 'justify-content:center;color:#ffb4bd', text: 'محظور' }))
      : h('div', { class: 'composer' }, h('div', { class: 'inp' }, inp), sendBtn);

    return h('div', { class: 'screen' },
      h('div', { class: 'hdr' },
        h('button', { class: 'iconbtn', html: ICON.back, onclick: () => deps.onBack() }),
        avatar(c.name),
        h('div', { class: 'who', style: 'flex:1;min-width:0' },
          h('div', { class: 'n', text: c.name || pid }),
          subEl
        ),
        h('button', { class: 'iconbtn', html: ICON.phone, onclick: () => deps.onCall(pid, false) }),
        h('button', { class: 'iconbtn', html: ICON.video, onclick: () => deps.onCall(pid, true) }),
        h('button', { class: 'iconbtn', html: ICON.game, onclick: () => deps.onGame(pid) }),
        h('button', { class: 'iconbtn', html: ICON.ban, onclick: () => deps.onMenu(pid) })
      ),
      list,
      bar
    );
  }

  function send() {
    const text = (inp.value || '').trim();
    if (!text) return;
    inp.value = '';
    sendBtn.disabled = true;
    deps.onSend(pid, text);
    sync();
  }

  function bubble(m) {
    const out = m.from === 'me';
    const meta = h('div', { class: 'meta' }, h('span', { text: fmtTime(m.ts) }));
    if (out) {
      const tick = h('span', { class: 'tick' + (m.state === 'read' ? ' read' : '') });
      tick.innerHTML = m.state === 'pending' ? ICON.clock : m.state === 'read' ? ICON.check2 : ICON.check;
      meta.appendChild(tick);
    }
    return h('div', { class: 'msg ' + (out ? 'out' : 'in'), data: { mid: m.mid } },
      h('div', { text: m.text }), meta);
  }

  function sync() {
    if (!root) return;
    const c = DB.chatOf(pid);
    if (!c) return;
    if (subEl) subEl.textContent = deps.statusOf(pid);
    list.replaceChildren();
    list.appendChild(h('div', { class: 'sysline', text: 'الرسايل بتوصل مشفّرة من جهازك لجهازه ومش بتتخزن على سيرفر.' }));
    let day = '';
    const today = new Date().toDateString();
    for (const m of c.msgs) {
      const d = new Date(m.ts).toDateString();
      if (d !== day) {
        day = d;
        list.appendChild(h('div', { class: 'sysline', text: d === today ? 'النهاردة' : fmtWhen(m.ts) }));
      }
      list.appendChild(bubble(m));
    }
    if (deps.isTyping(pid)) list.appendChild(h('div', { class: 'typing', text: 'بيكتب…' }));
    requestAnimationFrame(() => { list.scrollTop = list.scrollHeight; });
  }

  return {
    open(p) {
      pid = p;
      root = build();
      document.getElementById('app').appendChild(root);
      lastCount = -1;
      sync();
      setTimeout(() => { try { inp && inp.focus(); } catch (e) {} }, 120);
    },
    close() { if (root) root.remove(); root = null; },
    sync,
    pid: () => pid,
    alive: () => !!root
  };
}
