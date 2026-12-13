// شاشة المحادثة (فردية أو جروب)
import { h, ICON, avatar, fmtTime, fmtWhen } from './ui.js';
import * as DB from './store.js';
import { STICKERS, stickerById, playStickerSound } from './stickers.js';

export function ChatScreen(deps) {
  let root = null, list = null, inp = null, sendBtn = null, subEl = null, pid = null, tray = null, trayBtn = null, nameEl = null;

  function build() {
    const c = DB.chatOf(pid) || { name: pid, msgs: [] };
    const grp = deps.isGroup(pid);
    subEl = h('div', { class: 's', text: deps.statusOf(pid) });
    nameEl = h('div', { class: 'n' });
    list = h('div', { class: 'msgs' });
    inp = h('input', {
      type: 'text', placeholder: 'رسالة', autocomplete: 'off',
      oninput: () => { deps.onTyping(pid); sendBtn.disabled = !inp.value.trim(); },
      onkeydown: (e) => { if (e.key === 'Enter') send(); }
    });
    sendBtn = h('button', { class: 'send', disabled: true, html: ICON.send, onclick: () => send() });
    trayBtn = h('button', { class: 'iconbtn smile', html: ICON.smile, onclick: () => toggleTray() });

    tray = h('div', { class: 'tray hidden' });
    for (const s of STICKERS) {
      tray.appendChild(h('button', { class: 'stk-pick', title: s.label, onclick: () => { hideTray(); deps.onSticker(pid, s.id); } },
        h('span', { class: 'em', text: s.emoji })));
    }

    const bar = DB.isBlocked(pid)
      ? h('div', { class: 'composer' }, h('div', { class: 'inp', style: 'justify-content:center;color:#ffb4bd', text: 'محظور' }))
      : h('div', { class: 'composer' }, trayBtn, h('div', { class: 'inp' }, inp), sendBtn);

    const head = grp
      ? h('div', { class: 'hdr' },
        h('button', { class: 'iconbtn', html: ICON.back, onclick: () => deps.onBack() }),
        avatar(c.name, 'grp'),
        h('div', { class: 'who', style: 'flex:1;min-width:0' },
          nameEl,
          subEl
        ),
        h('button', { class: 'iconbtn', html: ICON.users, onclick: () => deps.onMembers(pid) }),
        h('button', { class: 'iconbtn', html: ICON.ban, onclick: () => deps.onMenu(pid) })
      )
      : h('div', { class: 'hdr' },
        h('button', { class: 'iconbtn', html: ICON.back, onclick: () => deps.onBack() }),
        avatar(c.name, '', deps.photoOf(pid)),
        h('div', { class: 'who', style: 'flex:1;min-width:0' },
          nameEl,
          subEl
        ),
        h('button', { class: 'iconbtn', html: ICON.phone, onclick: () => deps.onCall(pid, false) }),
        h('button', { class: 'iconbtn', html: ICON.video, onclick: () => deps.onCall(pid, true) }),
        h('button', { class: 'iconbtn', html: ICON.game, onclick: () => deps.onGame(pid) }),
        h('button', { class: 'iconbtn', html: ICON.ban, onclick: () => deps.onMenu(pid) })
      );

    return h('div', { class: 'screen' }, head, list, tray, bar);
  }

  function toggleTray() {
    const hidden = tray.classList.toggle('hidden');
    trayBtn.classList.toggle('on', !hidden);
    if (!hidden) requestAnimationFrame(() => { list.scrollTop = list.scrollHeight; });
  }
  function hideTray() { tray.classList.add('hidden'); trayBtn.classList.remove('on'); }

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
    const st = m.sticker ? stickerById(m.sticker) : null;
    let body;
    if (st) body = h('div', { class: 'sticker', text: st.emoji, title: st.label, onclick: () => playStickerSound(m.sticker) });
    else if (m.sticker) body = h('div', { class: 'fbmsg', text: 'استيكر مش مدعوم' });
    else if (m.text) body = h('div', { text: m.text });
    else body = h('div', { class: 'fbmsg', text: 'رسالة مش مدعومة' });

    const wrap = h('div', { class: 'msg ' + (out ? 'out' : 'in') + (st ? ' stk' : ''), data: { mid: m.mid } }, body, meta);

    if (deps.isGroup(pid) && !out) {
      const info = deps.memberOf(pid, m.uid) || {};
      return h('div', { class: 'gline' },
        avatar(info.name || m.name || '؟', 'sm', info.photo || m.photo),
        h('div', { class: 'gcol' },
          h('div', { class: 'gnm', text: info.name || m.name || 'عضو' }),
          wrap));
    }
    return wrap;
  }

  function sync() {
    if (!root) return;
    const c = DB.chatOf(pid);
    if (!c) return;
    if (subEl) subEl.textContent = deps.statusOf(pid);
    if (nameEl) nameEl.textContent = c.name || pid;
    list.replaceChildren();
    list.appendChild(h('div', { class: 'sysline', text: deps.isGroup(pid)
      ? 'الرسايل بتوصل لكل أعضاء الجروب اللي معاهم المفتاح.'
      : 'الرسايل بتوصل مشفّرة من جهازك لجهازه ومش بتتخزن على سيرفر.' }));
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
      sync();
      setTimeout(() => { try { inp && inp.focus(); } catch (e) {} }, 120);
    },
    close() { if (root) root.remove(); root = null; },
    sync,
    pid: () => pid,
    alive: () => !!root
  };
}
