// أدوات واجهة صغيرة
export function h(tag, props, ...kids) {
  const n = document.createElement(tag);
  if (props) {
    for (const k in props) {
      const v = props[k];
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k === 'html') n.innerHTML = v;
      else if (k === 'data') { for (const d in v) n.dataset[d] = v[d]; }
      else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v);
    }
  }
  add(n, kids);
  return n;
}

function add(n, kids) {
  for (const k of kids) {
    if (k == null || k === false) continue;
    if (Array.isArray(k)) { add(n, k); continue; }
    n.appendChild(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}

const svg = (d, extra) =>
  '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" ' +
  'stroke-linecap="round" stroke-linejoin="round"' + (extra || '') + '>' + d + '</svg>';


// شعلة اللمة
export const FIRE = '<svg viewBox="0 0 120 140" fill="none" aria-hidden="true">' +
  '<defs><radialGradient id="fl" cx="50%" cy="72%" r="58%">' +
  '<stop offset="0%" stop-color="#FFEFB8"/><stop offset="42%" stop-color="#FFB43D"/><stop offset="100%" stop-color="#FF6A1F"/>' +
  '</radialGradient></defs>' +
  '<ellipse cx="60" cy="120" rx="36" ry="9" fill="#FF8A3D" opacity=".18"/>' +
  '<path d="M60 14c13 22 32 32 32 56 0 21-14 36-32 36S28 91 28 70c0-15 9-22 15-33 3 9 6 13 11 15-3-15 1-27 6-38z" fill="url(#fl)"/>' +
  '<path d="M60 54c7 11 16 16 16 27 0 11-7 19-16 19s-16-8-16-19c0-8 5-12 9-19 1 6 4 8 7 9-1-7 0-12 0-17z" fill="#FFEFC2" opacity=".92"/>' +
  '<rect x="32" y="102" width="56" height="7" rx="3.5" fill="#7A3A1C" transform="rotate(-9 60 106)"/>' +
  '<rect x="32" y="102" width="56" height="7" rx="3.5" fill="#93501F" transform="rotate(9 60 106)"/>' +
  '</svg>';

// مشهد اللمة: ناس حوالين النار
const person = (x, y, k) =>
  '<g transform="translate(' + x + ',' + y + ') scale(' + k + ')">' +
  '<circle cx="0" cy="-17" r="9.5" fill="#2A1350" stroke="rgba(247,208,98,.45)" stroke-width="1.3"/>' +
  '<path d="M-15 15 q0-16 15-16 q15 0 15 16 z" fill="#2A1350" stroke="rgba(247,208,98,.45)" stroke-width="1.3"/>' +
  '</g>';

export const FIRE_SCENE = '<svg viewBox="0 0 320 122" fill="none" aria-hidden="true">' +
  '<defs><radialGradient id="gl" cx="50%" cy="60%" r="55%">' +
  '<stop offset="0%" stop-color="#FF8A3D" stop-opacity=".40"/><stop offset="100%" stop-color="#FF8A3D" stop-opacity="0"/>' +
  '</radialGradient></defs>' +
  '<ellipse cx="160" cy="70" rx="120" ry="62" fill="url(#gl)"/>' +
  '<ellipse cx="160" cy="112" rx="118" ry="8" fill="rgba(247,208,98,.10)"/>' +
  person(74, 88, 1.15) + person(112, 96, .95) + person(208, 96, .95) + person(246, 88, 1.15) +
  '<g transform="translate(160,58) scale(.52) translate(-60,-70)">' +
  '<path d="M60 14c13 22 32 32 32 56 0 21-14 36-32 36S28 91 28 70c0-15 9-22 15-33 3 9 6 13 11 15-3-15 1-27 6-38z" fill="#FF8A3D"/>' +
  '<path d="M60 54c7 11 16 16 16 27 0 11-7 19-16 19s-16-8-16-19c0-8 5-12 9-19 1 6 4 8 7 9-1-7 0-12 0-17z" fill="#FFE9A8"/>' +
  '<rect x="32" y="102" width="56" height="7" rx="3.5" fill="#7A3A1C" transform="rotate(-9 60 106)"/>' +
  '<rect x="32" y="102" width="56" height="7" rx="3.5" fill="#93501F" transform="rotate(9 60 106)"/>' +
  '</g>' +
  '<circle cx="150" cy="30" r="1.6" fill="#F7D062" opacity=".8"/><circle cx="172" cy="22" r="1.2" fill="#F7D062" opacity=".6"/>' +
  '<circle cx="160" cy="40" r="1" fill="#FBBA59" opacity=".7"/>' +
  '</svg>';

export const ICON = {
  chats: svg('<path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H8l-4 3v-4.6A8.5 8.5 0 1 1 21 11.5z"/>'),
  phone: svg('<path d="M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.5.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.4c.6 0 1 .4 1 1 0 1.2.2 2.4.6 3.5.1.4 0 .8-.2 1z"/>'),
  game: svg('<rect x="2.5" y="7.5" width="19" height="10" rx="4.5"/><path d="M7.5 11v3M6 12.5h3M15.5 11.6h.01M17.6 13.6h.01"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  back: svg('<path d="M9 5l7 7-7 7"/>'),
  send: svg('<path d="M21 3L3 10.5l7 3 3 7z" fill="currentColor" stroke="none"/>'),
  clock: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  check: svg('<path d="M4.5 12.5l5 5L20 7"/>'),
  check2: svg('<path d="M1.5 12.5l5 5L15 8"/><path d="M8.5 14.5l2 2L22 7"/>'),
  video: svg('<rect x="2.5" y="6" width="12.5" height="12" rx="2.5"/><path d="M15 11l6-3.5v9L15 13z"/>'),
  mic: svg('<rect x="9" y="2.5" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>'),
  micOff: svg('<path d="M9 5.5a3 3 0 0 1 6 0V11M9 9v1.5a3 3 0 0 0 4.6 2.5M5.5 11a6.5 6.5 0 0 0 10 5.5M12 17.5V21M4 3l16 18"/>'),
  cam: svg('<rect x="2.5" y="6" width="12.5" height="12" rx="2.5"/><path d="M15 11l6-3.5v9L15 13z"/>'),
  camOff: svg('<path d="M15 11l6-3.5v9l-3-1.7M12.5 18H5a2.5 2.5 0 0 1-2.5-2.5V8.5A2.5 2.5 0 0 1 5 6h7.5M3 3l18 18"/>'),
  end: svg('<path d="M3.5 15.5c4-3.5 13-3.5 17 0l-2.5 2.5-3-1.5v-2c-2-.5-4-.5-6 0v2L6 18z" fill="currentColor" stroke="none"/>'),
  settings: svg('<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M4.5 4.5l1.7 1.7M17.8 17.8l1.7 1.7M2.8 12h2.4M18.8 12h2.4M4.5 19.5l1.7-1.7M17.8 6.2l1.7-1.7"/>'),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  shield: svg('<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>'),
  copy: svg('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'),
  share: svg('<path d="M12 16V4M8 8l4-4 4 4M4 14v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>'),
  user: svg('<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>'),
  lock: svg('<rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>'),
  trash: svg('<path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13"/>'),
  ban: svg('<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>'),
  smile: svg('<circle cx="12" cy="12" r="8.6"/><path d="M8.5 14.2a4.2 4.2 0 0 0 7 0"/><path d="M9 9.6h.01M15 9.6h.01"/>'),
  sticker: svg('<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v8.6L14.1 20H5.5A1.5 1.5 0 0 1 4 18.5z"/><path d="M20 14h-4.4A1.6 1.6 0 0 0 14 15.6V20"/><path d="M8.8 10.4h.01M15.2 10.4h.01M9.4 13.2a3.4 3.4 0 0 0 5.2 0"/>'),
  speaker: svg('<path d="M4 9.5h3L11.5 6v12L7 14.5H4z"/><path d="M15 9.2a4.2 4.2 0 0 1 0 5.6"/><path d="M17.8 6.6a8 8 0 0 1 0 10.8"/>'),
  users: svg('<circle cx="9" cy="8.5" r="3.2"/><path d="M2.8 19.5a6.2 6.2 0 0 1 12.4 0"/><path d="M16.2 6.2a3 3 0 0 1 0 5.6M17.6 14.4a5.6 5.6 0 0 1 3.6 5.1"/>'),
  camera: svg('<path d="M4 8.5h3l1.4-2h7.2l1.4 2h3v10.5H4z"/><circle cx="12" cy="13.5" r="3.4"/>'),
  flame: svg('<path d="M12 3c3 5 7 7 7 12a7 7 0 0 1-14 0c0-3 2-5 3-7 1 2 2 3 3 3-1-3 0-6 1-8z" fill="currentColor" stroke="none"/>'),
  play: svg('<path d="M8 5l11 7-11 7z" fill="currentColor" stroke="none"/>'),
  pause: svg('<path d="M7.5 5h3.5v14H7.5zM13 5h3.5v14H13z" fill="currentColor" stroke="none"/>'),
  warn: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5.6M12 16.2h.01"/>'),
  key: svg('<circle cx="8" cy="12" r="4"/><path d="M12 12h9M18 12v3M15.5 12v2.5"/>')
};

export function iconEl(name, size) {
  const w = h('span', { class: 'ic' });
  w.innerHTML = ICON[name] || '';
  const s = w.firstChild;
  if (s && size) { s.setAttribute('width', size); s.setAttribute('height', size); }
  return w;
}

export const initial = (name) => {
  const s = String(name || '?').trim();
  return s ? s[0] : '?';
};

export function avatar(name, cls, photo) {
  const n = h('div', { class: 'av' + (cls ? ' ' + cls : '') + (photo ? ' img' : '') });
  if (photo) n.style.backgroundImage = "url('" + photo + "')";
  else n.textContent = initial(name);
  return n;
}

const AR = 'ar-EG-u-nu-latn';
export function fmtTime(ts) {
  try { return new Date(ts).toLocaleTimeString(AR, { hour: '2-digit', minute: '2-digit' }); }
  catch (e) { return ''; }
}
export function fmtWhen(ts) {
  const d = new Date(ts), now = new Date();
  const same = d.toDateString() === now.toDateString();
  if (same) return fmtTime(ts);
  const y = new Date(now.getTime() - 864e5);
  if (d.toDateString() === y.toDateString()) return 'امبارح';
  try { return d.toLocaleDateString(AR, { day: '2-digit', month: '2-digit' }); } catch (e) { return ''; }
}
export function fmtDur(sec) {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  return m + ':' + String(s % 60).padStart(2, '0');
}

let toastT = null;
export function toast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = String(msg);
  el.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => { el.hidden = true; }, 2800);
}

export function sheet(title, ...kids) {
  const wrap = h('div', { class: 'sheet-wrap' });
  const box = h('div', { class: 'sheet' }, h('h2', { text: title }), ...kids);
  wrap.appendChild(box);
  wrap.addEventListener('click', (e) => { if (e.target === wrap) wrap.remove(); });
  return wrap;
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('اتنسخ');
    return true;
  } catch (e) {
    const ta = h('textarea', { style: 'position:fixed;opacity:0;top:0' });
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); toast('اتنسخ'); } catch (x) { toast('مش قادر أنسخ'); }
    ta.remove();
    return false;
  }
}
