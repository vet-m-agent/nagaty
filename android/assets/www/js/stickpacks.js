// باكات الاستيكرات: صور من الموبايل + صوت قصير + استيراد باك.
// كل حاجة بتتخزن في Firestore بتاع صاحب الحساب (مفيش Storage على الخطة المجانية).
import { db, doc, collection, getDocs, setDoc, deleteDoc } from './fb.js';
import { h, toast, ICON } from './ui.js';
import { Recorder, b64Of } from './media.js';

export const STK_PX = 320;              // مقاس صورة الاستيكر (مربع)
export const STK_MAX_B64 = 240000;      // أقصى طول لصورة استيكر (~180 كيلو بايت)
export const AUD_MAX_B64 = 60000;       // أقصى طول لصوت الاستيكر
export const STK_PER_PACK = 60;         // أقصى عدد استيكرات في الباك
export const SOUND_SEC = 3;             // أقصى طول صوت للاستيكر
export const IMPORT_MAX_BYTES = 8 * 1024 * 1024;

// استيكرات باك البداية: كلام مصري مرسوم على هوية التطبيق
const STARTER = ['يلا بينا', 'جامد', 'تمام', 'مساء النار', 'معاك', 'استنى', 'نار', 'صباح الفل'];
const STARTER_PACK = 'باك البداية';
const MY_PACK = 'استيكراتي';

let packs = null;
let packsUid = '';
let busy = false;

export function cachedPacks() { return packs || []; }
export function packById(id) { return (packs || []).find((p) => p.id === id) || null; }

/* ---------- قراءة الباكات ---------- */
export async function loadPacks(uid, force) {
  if (!uid) return [];
  if (packs && packsUid === uid && !force) return packs;
  packsUid = uid;
  const out = [];
  const snap = await getDocs(collection(db, 'users', uid, 'stickerPacks'));
  for (const d of snap.docs) {
    const v = d.data() || {};
    const items = {};
    let its = null;
    try { its = await getDocs(collection(db, 'users', uid, 'stickerPacks', d.id, 'items')); } catch (e) { its = null; }
    if (its) its.docs.forEach((x) => { items[x.id] = Object.assign({ id: x.id }, x.data()); });
    const order = (Array.isArray(v.order) ? v.order : []).filter((id) => items[id]);
    for (const id in items) if (order.indexOf(id) < 0) order.push(id);
    out.push({ id: d.id, name: v.name || 'باك', starter: !!v.starter, ts: v.ts || 0, order, items });
  }
  out.sort((a, b) => (b.starter ? 1 : 0) - (a.starter ? 1 : 0) || (a.ts || 0) - (b.ts || 0));
  packs = out;
  return out;
}

function newRef(uid, packId, itemId) {
  const packCol = collection(db, 'users', uid, 'stickerPacks');
  if (!packId) return doc(packCol);
  if (!itemId) return doc(collection(db, 'users', uid, 'stickerPacks', packId, 'items'));
  return doc(db, 'users', uid, 'stickerPacks', packId, 'items', itemId);
}

/* ---------- كتابة ---------- */
export async function createPack(uid, name, starter) {
  const ref = newRef(uid, null);
  await setDoc(ref, { name: name || MY_PACK, order: [], starter: !!starter, ts: Date.now() });
  if (packs) packs.push({ id: ref.id, name: name || MY_PACK, starter: !!starter, ts: Date.now(), order: [], items: {} });
  return ref.id;
}

export async function addSticker(uid, packId, stk) {
  const ref = newRef(uid, packId, null);
  const docData = {
    img: stk.img, mime: stk.mime || 'image/jpeg', w: stk.w || STK_PX, h: stk.h || STK_PX,
    aud: stk.aud || null, ts: Date.now()
  };
  await setDoc(ref, docData);
  const p = packById(packId);
  if (p) {
    p.items[ref.id] = Object.assign({ id: ref.id }, docData);
    p.order.push(ref.id);
    try {
      await setDoc(doc(db, 'users', uid, 'stickerPacks', packId), { order: p.order }, { merge: true });
    } catch (e) {}
  }
  return ref.id;
}

export async function removeSticker(uid, packId, itemId) {
  await deleteDoc(doc(db, 'users', uid, 'stickerPacks', packId, 'items', itemId));
  const p = packById(packId);
  if (p) {
    delete p.items[itemId];
    p.order = p.order.filter((x) => x !== itemId);
    try { await setDoc(doc(db, 'users', uid, 'stickerPacks', packId), { order: p.order }, { merge: true }); } catch (e) {}
  }
}

export async function renamePack(uid, packId, name) {
  await setDoc(doc(db, 'users', uid, 'stickerPacks', packId), { name }, { merge: true });
  const p = packById(packId);
  if (p) p.name = name;
}

/* ---------- باك البداية ---------- */
function roundRect(g, x, y, w, hh, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + hh, r);
  g.arcTo(x + w, y + hh, x, y + hh, r);
  g.arcTo(x, y + hh, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

const FLAME = 'M60 14c13 22 32 32 32 56 0 21-14 36-32 36S28 91 28 70c0-15 9-22 15-33 3 9 6 13 11 15-3-15 1-27 6-38z';
const FLAME_IN = 'M60 54c7 11 16 16 16 27 0 11-7 19-16 19s-16-8-16-19c0-8 5-12 9-19 1 6 4 8 7 9-1-7 0-12 0-17z';

async function fontsReady() {
  try {
    if (document.fonts && document.fonts.load) await document.fonts.load('800 46px "Baloo Bhaijaan 2"', 'نار');
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
  } catch (e) {}
}

function wrapLines(g, text, maxW) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (g.measureText(test).width <= maxW || !line) line = test;
    else { lines.push(line); line = w; }
  }
  if (line) lines.push(line);
  return lines.slice(0, 2);
}

async function drawStarter(phrase) {
  await fontsReady();
  const S = STK_PX;
  const cv = document.createElement('canvas');
  cv.width = S; cv.height = S;
  const g = cv.getContext('2d');
  const grad = g.createLinearGradient(0, 0, S, S);
  grad.addColorStop(0, '#3E1869');
  grad.addColorStop(1, '#1B0A34');
  g.fillStyle = grad;
  roundRect(g, 8, 8, S - 16, S - 16, 44);
  g.fill();
  g.lineWidth = 5;
  g.strokeStyle = '#F7D062';
  roundRect(g, 8, 8, S - 16, S - 16, 44);
  g.stroke();

  // الشعلة فوق، بنفس مسار الشعار
  g.save();
  g.translate(S / 2 - 25, 30);
  g.scale(50 / 120, 58 / 140);
  g.fillStyle = '#FF8A3D';
  g.fill(new Path2D(FLAME));
  g.fillStyle = '#FFEFC2';
  g.fill(new Path2D(FLAME_IN));
  g.restore();

  const maxW = S - 64;
  g.direction = 'rtl';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let size = 52;
  let lines = [];
  for (let i = 0; i < 5; i++) {
    g.font = '800 ' + size + 'px "Baloo Bhaijaan 2","Tajawal",Tahoma,Arial,sans-serif';
    lines = wrapLines(g, phrase, maxW);
    if (lines.length <= 1) break;
    size -= 6;
  }
  g.fillStyle = '#FFF3D8';
  const lh = size * 1.18;
  const baseY = S / 2 + 34 - ((lines.length - 1) * lh) / 2;
  lines.forEach((ln, i) => g.fillText(ln, S / 2, baseY + i * lh));

  // webp بيحفظ الشفافية فالزوايا تبان مدوّرة، ولو المتصفح مش بيدعمه نرجع لـpng
  let url = cv.toDataURL('image/webp', 0.9);
  let mime = 'image/webp';
  if (url.indexOf('data:image/webp') !== 0) {
    url = cv.toDataURL('image/png');
    mime = 'image/png';
  }
  return { b64: url.slice(url.indexOf(',') + 1), mime, w: S, h: S, aud: null };
}

export async function ensureStarter(uid) {
  if (!uid) return;
  const list = await loadPacks(uid);
  if (list.some((p) => p.starter)) return;
  const pid = await createPack(uid, STARTER_PACK, true);
  const order = [];
  for (const phrase of STARTER) {
    try {
      const stk = await drawStarter(phrase);
      const id = await addSticker(uid, pid, { img: stk.b64, mime: stk.mime, w: stk.w, h: stk.h, aud: null });
      order.push(id);
    } catch (e) { console.warn('starter-fail', e && (e.code || e.message)); }
  }
  const p = packById(pid);
  if (p) p.order = order;
  await loadPacks(uid, true);
}

/* ---------- قص مربّع ---------- */
export function pickFile(accept) {
  return new Promise((resolve) => {
    const inp = h('input', { type: 'file', accept: accept, style: 'display:none' });
    document.body.appendChild(inp);
    inp.onchange = () => {
      const f = inp.files && inp.files[0];
      inp.remove();
      resolve(f || null);
    };
    inp.click();
  });
}

export function cropSquare(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onerror = () => { URL.revokeObjectURL(url); toast('مش قادر أقرا الصورة دي'); resolve(null); };
    img.onload = () => buildCrop(img, url, resolve);
    img.src = url;
  });
}

function buildCrop(img, url, resolve) {
  const W = img.naturalWidth || img.width;
  const H = img.naturalHeight || img.height;
  const S = Math.max(180, Math.min(window.innerWidth, window.innerHeight) - 60);
  const pic = h('img', { class: 'crop-img', src: url, alt: '' });
  const stage = h('div', { class: 'crop-stage', style: 'width:' + S + 'px;height:' + S + 'px' }, pic);
  let minScale = Math.max(S / W, S / H);
  let scale = minScale;
  let tx = (S - W * scale) / 2;
  let ty = (S - H * scale) / 2;
  const apply = () => {
    pic.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + scale + ')';
  };
  const clamp = () => {
    tx = Math.min(0, Math.max(S - W * scale, tx));
    ty = Math.min(0, Math.max(S - H * scale, ty));
  };
  apply();

  const zoom = h('input', { class: 'crop-zoom', type: 'range', min: '100', max: '300', value: '100' });
  zoom.oninput = () => {
    const cx = S / 2, cy = S / 2;
    const before = scale;
    scale = minScale * (Number(zoom.value) / 100);
    tx = cx - ((cx - tx) / before) * scale;
    ty = cy - ((cy - ty) / before) * scale;
    clamp();
    apply();
  };

  let drag = null;
  stage.addEventListener('pointerdown', (e) => {
    drag = { x: e.clientX, y: e.clientY, tx, ty };
    try { stage.setPointerCapture(e.pointerId); } catch (x) {}
  });
  stage.addEventListener('pointermove', (e) => {
    if (!drag) return;
    tx = drag.tx + (e.clientX - drag.x);
    ty = drag.ty + (e.clientY - drag.y);
    clamp();
    apply();
  });
  const endDrag = () => { drag = null; };
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);

  const done = () => {
    const cv = document.createElement('canvas');
    cv.width = STK_PX; cv.height = STK_PX;
    const g = cv.getContext('2d');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, STK_PX, STK_PX);
    const sx = -tx / scale, sy = -ty / scale, sw = S / scale, sh = S / scale;
    try { g.drawImage(img, sx, sy, sw, sh, 0, 0, STK_PX, STK_PX); } catch (e) {}
    const data = cv.toDataURL('image/jpeg', 0.86);
    const b64 = data.slice(data.indexOf(',') + 1);
    URL.revokeObjectURL(url);
    ov.remove();
    if (b64.length > STK_MAX_B64) { toast('الصورة كبيرة — جرّب صورة أصغر'); resolve(null); return; }
    resolve({ b64, mime: 'image/jpeg', w: STK_PX, h: STK_PX, aud: null });
  };
  const cancel = () => { URL.revokeObjectURL(url); ov.remove(); resolve(null); };

  const ov = h('div', { class: 'crop-wrap' },
    h('div', { class: 'crop-hint', text: 'حرّك الصورة وكبّرها لحد ما المربع يطلع زي ما تحب' }),
    stage,
    zoom,
    h('div', { class: 'crop-btns' },
      h('button', { class: 'btn line', text: 'إلغاء', onclick: cancel }),
      h('button', { class: 'btn', text: 'استخدم', onclick: done })));
  document.body.appendChild(ov);
}

/* ---------- تسجيل صوت قصير ---------- */
export function recordShort() {
  return new Promise((resolve) => {
    const wrap = h('div', { class: 'crop-wrap' });
    const t = h('div', { class: 'crop-hint', text: 'سجّل لحد ' + SOUND_SEC + ' ثواني' });
    const time = h('div', { class: 'rec-time', text: '0:00' });
    const btn = h('button', { class: 'btn', text: 'ابدأ التسجيل' });
    const cancel = h('button', { class: 'btn line', text: 'إلغاء' });
    const box = h('div', { class: 'rec-box' }, t, time, btn, cancel);
    wrap.appendChild(box);
    document.body.appendChild(wrap);

    let r = null, timer = null;
    const finish = (val) => { clearInterval(timer); wrap.remove(); resolve(val); };

    const stop = async () => {
      clearInterval(timer);
      const out = await (r ? r.stop() : null);
      r = null;
      if (!out || !out.blob || out.blob.size < 600) { toast('التسجيل قصير جدًا'); finish(null); return; }
      let b64 = '';
      try { b64 = await b64Of(out.blob); } catch (e) { toast('مش قادر أقرا التسجيل'); finish(null); return; }
      if (b64.length > AUD_MAX_B64) { toast('الصوت كبير — جرّب تسجيل أقصر'); finish(null); return; }
      finish({ b64, mime: out.mime || 'audio/webm', dur: Math.max(1, Math.min(SOUND_SEC, Math.round(out.dur))) });
    };

    btn.onclick = async () => {
      if (r) { stop(); return; }
      const rec = new Recorder();
      try {
        await rec.start();
      } catch (e) {
        const denied = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
        toast(denied ? 'محتاج إذن المايك من المتصفح' : 'مش قادر أسجل صوت على الجهاز ده');
        return;
      }
      r = rec;
      btn.textContent = 'خلاص';
      cancel.textContent = 'إلغاء';
      timer = setInterval(() => {
        if (!r) return;
        const s = Math.min(SOUND_SEC, r.elapsed);
        time.textContent = Math.round(s) + ' / ' + SOUND_SEC + ' ث';
        if (r.elapsed >= SOUND_SEC) stop();
      }, 200);
    };
    cancel.onclick = () => { if (r) { r.cancel(); r = null; } finish(null); };
  });
}

/* ---------- شيت حفظ استيكر ---------- */
export async function saveStickerSheet(uid, stk, wantSound) {
  const list = await loadPacks(uid);
  if (!list.length) await ensureStarter(uid);
  let all = await loadPacks(uid, true);
  let mine = all.find((p) => !p.starter);
  if (!mine) {
    // أول استيكر من عند المستخدم: باك باسمه هو، مش باك البداية
    try { await createPack(uid, MY_PACK, false); all = await loadPacks(uid, true); mine = all.find((p) => !p.starter); } catch (e) {}
  }
  let packId = ((mine || all[0] || {}).id) || null;
  let aud = stk.aud || null;
  const sndRow = h('div', { class: 'snd-row' });
  const chips = h('div', { class: 'stkpacks' });

  const drawChips = () => {
    chips.replaceChildren();
    for (const p of (packs || [])) {
      chips.appendChild(h('button', {
        class: 'stkchip' + (p.id === packId ? ' on' : ''), text: p.name,
        onclick: () => { packId = p.id; drawChips(); }
      }));
    }
    chips.appendChild(h('button', {
      class: 'stkchip add', text: '＋ باك جديد',
      onclick: async () => {
        const name = prompt('اسم الباك', 'باك جديد');
        if (!name) return;
        try {
          const id = await createPack(uid, name.slice(0, 24), false);
          packId = id;
          drawChips();
        } catch (e) { toast('مش قادر أعمِل باك'); }
      }
    }));
  };
  drawChips();

  const drawSnd = () => {
    sndRow.replaceChildren();
    if (aud) {
      sndRow.appendChild(h('span', { class: 'snd-ok', text: 'صوت ' + aud.dur + ' ث' }));
      sndRow.appendChild(h('button', {
        class: 'btn line sm', text: 'اسمع',
        onclick: () => { try { new Audio('data:' + (aud.mime || 'audio/webm') + ';base64,' + aud.b64).play().catch(() => {}); } catch (e) {} }
      }));
      sndRow.appendChild(h('button', { class: 'btn line sm', text: 'امسح الصوت', onclick: () => { aud = null; drawSnd(); } }));
    } else {
      sndRow.appendChild(h('button', {
        class: 'btn line sm', text: '🎤 سجّل صوت (لحد ' + SOUND_SEC + ' ث)',
        onclick: async () => {
          const a = await recordShort();
          if (a) { aud = a; drawSnd(); }
        }
      }));
    }
  };
  drawSnd();

  const saveBtn = h('button', { class: 'btn', text: 'احفظ الاستيكر' });
  const box = h('div', { class: 'sheet' },
    h('h2', { text: 'استيكر جديد' }),
    h('div', { class: 'stk-prev' }, h('img', { src: 'data:' + (stk.mime || 'image/jpeg') + ';base64,' + stk.b64, alt: '' })),
    h('div', { class: 'note', text: 'الباك' }),
    chips,
    h('div', { class: 'note', text: 'صوت (اختياري) — بيشتغل لما حد يدوس على الاستيكر، مش لوحده' }),
    sndRow,
    saveBtn);
  const wrap = h('div', { class: 'sheet-wrap' }, box);
  wrap.addEventListener('click', (e) => { if (e.target === wrap) wrap.remove(); });
  document.body.appendChild(wrap);

  saveBtn.onclick = async () => {
    if (busy) return;
    if (!packId) { toast('اختار باك الأول'); return; }
    const p = packById(packId);
    if (p && p.order.length >= STK_PER_PACK) { toast('الباك مليان (' + STK_PER_PACK + ' استيكر)'); return; }
    busy = true;
    saveBtn.disabled = true;
    saveBtn.textContent = 'بحفظ…';
    try {
      await addSticker(uid, packId, { img: stk.b64, mime: stk.mime, w: stk.w, h: stk.h, aud });
      toast(aud ? 'الاستيكر اتحفظ بصوته' : 'الاستيكر اتحفظ');
      wrap.remove();
      refreshPanels();
    } catch (e) {
      console.warn('save-fail', e && (e.code || e.message));
      toast('مش قادر أحفظ — جرّب تاني');
      saveBtn.disabled = false;
      saveBtn.textContent = 'احفظ الاستيكر';
    }
    busy = false;
  };
}

/* ---------- استيراد باك ---------- */
function u16(dv, o) { return dv.getUint16(o, true); }
function u32(dv, o) { return dv.getUint32(o, true); }

function readZip(buf) {
  const dv = new DataView(buf);
  const len = buf.byteLength;
  let eocd = -1;
  for (let i = len - 22; i >= Math.max(0, len - 66000); i--) {
    if (u32(dv, i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('zip');
  const count = u16(dv, eocd + 10);
  let off = u32(dv, eocd + 16);
  const out = [];
  for (let i = 0; i < count; i++) {
    if (off + 46 > len || u32(dv, off) !== 0x02014b50) break;
    const method = u16(dv, off + 10);
    const csize = u32(dv, off + 20);
    const nlen = u16(dv, off + 28);
    const elen = u16(dv, off + 30);
    const clen = u16(dv, off + 32);
    const lho = u32(dv, off + 42);
    const name = new TextDecoder().decode(new Uint8Array(buf, off + 46, nlen));
    const lnlen = u16(dv, lho + 26);
    const lelen = u16(dv, lho + 28);
    const start = lho + 30 + lnlen + lelen;
    out.push({ name, method, data: new Uint8Array(buf, start, csize) });
    off += 46 + nlen + elen + clen;
  }
  return out;
}

async function inflateEntry(entry) {
  if (entry.method === 0) return entry.data;
  if (entry.method !== 8) throw new Error('method');
  if (typeof DecompressionStream === 'undefined') throw new Error('noinflate');
  const stream = new Blob([entry.data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

const isImageName = (n) => /\.(webp|png|jpe?g|gif)$/i.test(n || '');

function mimeOfName(n) {
  if (/\.webp$/i.test(n)) return 'image/webp';
  if (/\.png$/i.test(n)) return 'image/png';
  if (/\.gif$/i.test(n)) return 'image/gif';
  return 'image/jpeg';
}

async function blobToSticker(blob) {
  let src = null;
  try { src = await createImageBitmap(blob); } catch (e) { src = null; }
  if (!src) {
    src = await new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const im = new Image();
      im.onload = () => { URL.revokeObjectURL(url); resolve(im); };
      im.onerror = () => { URL.revokeObjectURL(url); reject(new Error('decode')); };
      im.src = url;
    });
  }
  const w0 = src.width || src.naturalWidth;
  const h0 = src.height || src.naturalHeight;
  for (const dim of [STK_PX, 256, 200, 160]) {
    const cv = document.createElement('canvas');
    cv.width = dim; cv.height = dim;
    const g = cv.getContext('2d');
    const sc = Math.min(dim / w0, dim / h0);
    const dw = Math.round(w0 * sc), dh = Math.round(h0 * sc);
    g.drawImage(src, Math.round((dim - dw) / 2), Math.round((dim - dh) / 2), dw, dh);
    for (const q of [0.9, 0.8]) {
      const data = cv.toDataURL('image/webp', q);
      const b64 = data.slice(data.indexOf(',') + 1);
      const mime = data.indexOf('data:image/webp') === 0 ? 'image/webp' : 'image/png';
      if (b64.length <= STK_MAX_B64) return { b64, mime, w: dim, h: dim, aud: null };
    }
  }
  return null;
}

export async function importPackFile(uid, file) {
  if (!file) return null;
  if (file.size > IMPORT_MAX_BYTES) {
    toast('الملف كبير — أقصى حجم ' + Math.round(IMPORT_MAX_BYTES / 1048576) + ' ميجا');
    return null;
  }
  const name = String(file.name || '');
  if (file.type && file.type.indexOf('image/') === 0) {
    const stk = await cropSquare(file);
    if (stk) await saveStickerSheet(uid, stk, false);
    return { kind: 'image' };
  }
  const buf = await file.arrayBuffer();
  const sig = new Uint8Array(buf, 0, 2);
  if (!(sig[0] === 0x50 && sig[1] === 0x4b)) {
    toast('الملف ده مش باك استيكرات — محتاج ملف .wastickers أو .zip أو صورة');
    return null;
  }
  let entries = [];
  try { entries = readZip(buf); } catch (e) { toast('الملف مش مقروء كـ zip'); return null; }
  if (!entries.length) { toast('الملف فاضي'); return null; }

  // المانيفست: .wastickers فيه manifest.json (أو contents.json في بعض الباكات)
  let manifest = null;
  const mEntry = entries.find((e) => /(^|\/)(manifest|contents)\.json$/i.test(e.name));
  if (mEntry) {
    try { manifest = JSON.parse(new TextDecoder().decode(await inflateEntry(mEntry))); } catch (e) { manifest = null; }
  }

  const files = entries.filter((e) => isImageName(e.name));
  if (!files.length) { toast('مفيش صور في الملف ده'); return null; }

  let order = files.slice();
  if (manifest && Array.isArray(manifest.stickers)) {
    const picked = [];
    for (const s of manifest.stickers) {
      const fn = s && (s.image_file || s.imageFile || s.fileName || s.file);
      if (!fn) continue;
      const hit = files.find((f) => f.name === fn || f.name.split('/').pop() === String(fn).split('/').pop());
      if (hit && picked.indexOf(hit) < 0) picked.push(hit);
    }
    if (picked.length) order = picked;
  }
  if (order.length > STK_PER_PACK) order = order.slice(0, STK_PER_PACK);

  const packName = (manifest && (manifest.name || manifest.packName || manifest.title)) ||
    (name.replace(/\.(wastickers|zip)$/i, '') || 'باك مستورد');

  const made = [];
  let skipped = 0;
  for (const f of order) {
    try {
      const bytes = await inflateEntry(f);
      const blob = new Blob([bytes], { type: mimeOfName(f.name) });
      const stk = await blobToSticker(blob);
      if (!stk) { skipped++; continue; }
      made.push({ img: stk.b64, mime: stk.mime, w: stk.w, h: stk.h, aud: null });
    } catch (e) {
      skipped++;
      console.warn('import-skip', f.name, e && e.message);
    }
  }
  if (!made.length) {
    toast('مفيش صورة اتقرأت في الباك ده');
    return { kind: 'pack', name: packName, count: 0, skipped };
  }
  const pid = await createPack(uid, String(packName).slice(0, 40), false);
  let done = 0;
  for (const stk of made) {
    try { await addSticker(uid, pid, stk); done++; } catch (e) { skipped++; console.warn('import-write', e && (e.code || e.message)); }
  }
  await loadPacks(uid, true);
  toast('اتعمل باك «' + String(packName).slice(0, 24) + '» — ' + done + ' استيكر' + (skipped ? '، ' + skipped + ' اتخطّى' : ''));
  return { kind: 'pack', name: packName, count: done, skipped, packId: pid };
}

/* ---------- لوحة الاستيكرات في الشات ---------- */
const panels = [];
export function refreshPanels() { panels.forEach((p) => { try { p.__refresh(); } catch (e) {} }); }

export function stickerPanel(uid, onPick) {
  const el = h('div', { class: 'stkpanel hidden' });
  let cur = null;

  const chipRow = h('div', { class: 'stkpacks' });
  const grid = h('div', { class: 'stkgrid' });
  const hint = h('div', { class: 'stk-empty hidden' });

  const fromImage = h('button', { class: 'btn line sm', text: '＋ استيكر من صورة' });
  const fromSound = h('button', { class: 'btn line sm', text: '＋ استيكر بصوت' });
  const importBtn = h('button', { class: 'btn line sm', text: 'استورد باك' });
  const acts = h('div', { class: 'stkacts' }, fromImage, fromSound, importBtn);

  el.appendChild(chipRow);
  el.appendChild(grid);
  el.appendChild(hint);
  el.appendChild(acts);

  function paint() {
    const list = packs || [];
    chipRow.replaceChildren();
    for (const p of list) {
      chipRow.appendChild(h('button', {
        class: 'stkchip' + (p.id === cur ? ' on' : ''), text: p.name,
        onclick: () => { cur = p.id; paint(); }
      }));
    }
    const p = packById(cur) || list[0] || null;
    if (p) cur = p.id;
    grid.replaceChildren();
    if (!p) { hint.classList.remove('hidden'); hint.textContent = 'لسه مفيش باكات.'; return; }
    if (!p.order.length) {
      hint.classList.remove('hidden');
      hint.textContent = 'الباك ده فاضي — اعمِل استيكر من صورة أو استورد باك.';
    } else hint.classList.add('hidden');
    for (const id of p.order) {
      const it = p.items[id];
      if (!it) continue;
      const cell = h('button', { class: 'stkcell' },
        h('img', { src: 'data:' + (it.mime || 'image/jpeg') + ';base64,' + it.img, alt: '' }),
        it.aud ? h('span', { class: 'snddot', text: '🔊' }) : null);
      let press = null;
      cell.addEventListener('pointerdown', () => {
        press = setTimeout(async () => {
          press = null;
          if (!confirm('تمسح الاستيكر ده من الباك؟')) return;
          try { await removeSticker(uid, p.id, id); paint(); refreshPanels(); } catch (e) { toast('مش قادر أمسح'); }
        }, 650);
      });
      const clearPress = () => { if (press) { clearTimeout(press); press = null; } };
      cell.addEventListener('pointerup', clearPress);
      cell.addEventListener('pointerleave', clearPress);
      cell.addEventListener('pointercancel', clearPress);
      cell.addEventListener('click', () => {
        if (press === null && cell.dataset.deleting === '1') return;
        onPick({ img: it.img, mime: it.mime || 'image/jpeg', w: it.w || STK_PX, h: it.h || STK_PX, aud: it.aud || null });
      });
      grid.appendChild(cell);
    }
  }

  async function refresh() {
    try { await loadPacks(uid); } catch (e) {}
    try { await ensureStarter(uid); } catch (e) {}
    try { await loadPacks(uid, true); } catch (e) {}
    paint();
  }

  el.__refresh = refresh;
  el.__open = async () => {
    el.classList.remove('hidden');
    await refresh();
  };
  el.__close = () => el.classList.add('hidden');
  el.__isOpen = () => !el.classList.contains('hidden');
  panels.push(el);

  fromImage.onclick = async () => {
    const f = await pickFile('image/*');
    if (!f) return;
    const stk = await cropSquare(f);
    if (stk) await saveStickerSheet(uid, stk, false);
  };
  fromSound.onclick = async () => {
    const f = await pickFile('image/*');
    if (!f) return;
    const stk = await cropSquare(f);
    if (!stk) return;
    const aud = await recordShort();
    if (!aud) return;
    stk.aud = aud;
    await saveStickerSheet(uid, stk, true);
  };
  importBtn.onclick = async () => {
    const f = await pickFile('.wastickers,.zip,image/*');
    if (!f) return;
    importBtn.disabled = true;
    importBtn.textContent = 'بستورد…';
    try { await importPackFile(uid, f); } catch (e) { toast('الاستيراد مِش كامل'); }
    importBtn.disabled = false;
    importBtn.textContent = 'استورد باك';
    await loadPacks(uid, true);
    paint();
  };

  return el;
}

/* ---------- تشغيل صوت الاستيكر (بالدوس بس) ---------- */
let curAudio = null;
export function playStickerAudio(aud) {
  if (!aud || !aud.b64) return;
  try {
    if (curAudio) { try { curAudio.pause(); } catch (e) {} }
    const a = new Audio('data:' + (aud.mime || 'audio/webm') + ';base64,' + aud.b64);
    curAudio = a;
    a.play().catch(() => toast('اضغط تاني عشان يشتغل الصوت'));
  } catch (e) {}
}
