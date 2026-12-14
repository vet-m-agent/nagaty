// وسائط: تسجيل صوت + ضغط صور + base64 (كله في مستند الرسالة، مفيش Storage)

// أقصى طول لسلسلة base64 في مستند الرسالة.
// 700 كيلو حرف ≈ 525 كيلو بايت بايتات، والمستند بيفضل تحت حد Firestore (1 ميجا).
export const MAX_B64 = 700 * 1024;
export const MAX_AUDIO_SEC = 60;
export const AUDIO_BPS = 24000;

export function b64Of(blob) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => {
      const s = String(fr.result || '');
      resolve(s.slice(s.indexOf(',') + 1));
    };
    fr.onerror = () => reject(new Error('read'));
    fr.readAsDataURL(blob);
  });
}

export function audioMime() {
  const list = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/mp4;codecs=mp4a.40.2', 'audio/aac', 'audio/ogg;codecs=opus'];
  try {
    for (const m of list) if (window.MediaRecorder && MediaRecorder.isTypeSupported(m)) return m;
  } catch (e) {}
  return '';
}

export class Recorder {
  constructor() {
    this.rec = null;
    this.stream = null;
    this.chunks = [];
    this.mime = '';
    this.startAt = 0;
  }

  async start() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('nosupport');
    if (!window.MediaRecorder) throw new Error('nosupport');
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mime = audioMime();
    let rec;
    try {
      rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: AUDIO_BPS } : { audioBitsPerSecond: AUDIO_BPS });
    } catch (e) {
      rec = new MediaRecorder(stream);
    }
    this.stream = stream;
    this.rec = rec;
    this.chunks = [];
    this.mime = rec.mimeType || mime || 'audio/webm';
    rec.ondataavailable = (e) => { if (e.data && e.data.size) this.chunks.push(e.data); };
    rec.start(1000);
    this.startAt = Date.now();
  }

  get elapsed() { return this.startAt ? (Date.now() - this.startAt) / 1000 : 0; }

  stop() {
    return new Promise((resolve) => {
      const rec = this.rec;
      if (!rec) { this.cleanup(); return resolve(null); }
      const dur = this.elapsed;
      rec.onstop = () => {
        const blob = new Blob(this.chunks, { type: this.mime });
        this.cleanup();
        resolve({ blob, dur, mime: this.mime });
      };
      try { rec.stop(); } catch (e) { this.cleanup(); resolve(null); }
    });
  }

  cancel() {
    const rec = this.rec;
    if (rec) { try { rec.onstop = null; rec.stop(); } catch (e) {} }
    this.cleanup();
  }

  cleanup() {
    try { (this.stream || {}).getTracks().forEach((t) => t.stop()); } catch (e) {}
    this.stream = null;
    this.rec = null;
    this.chunks = [];
  }
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('decode')); };
    img.src = url;
  });
}

// ضغط الصورة: أقصى ضلع 1024، JPEG جودة 0.7، ولو عدّى الحد نقلل الجودة وبعدين الأبعاد
export async function compressImage(file, maxDim = 1024, startQ = 0.7) {
  const img = await loadImage(file);
  const w0 = img.naturalWidth || img.width;
  const h0 = img.naturalHeight || img.height;
  if (!w0 || !h0) throw new Error('decode');
  let dim = maxDim;
  let q = startQ;
  let out = null;
  for (let i = 0; i < 7; i++) {
    const sc = Math.min(1, dim / Math.max(w0, h0));
    const cw = Math.max(1, Math.round(w0 * sc));
    const ch = Math.max(1, Math.round(h0 * sc));
    const cv = document.createElement('canvas');
    cv.width = cw;
    cv.height = ch;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cw, ch);
    ctx.drawImage(img, 0, 0, cw, ch);
    const data = cv.toDataURL('image/jpeg', q);
    out = { b64: data.slice(data.indexOf(',') + 1), mime: 'image/jpeg', w: cw, h: ch };
    if (out.b64.length <= MAX_B64) return out;
    if (q > 0.45) q = Math.max(0.45, q - 0.1);
    else dim = Math.round(dim * 0.78);
  }
  if (out && out.b64.length <= MAX_B64) return out;
  throw new Error('too-big');
}
