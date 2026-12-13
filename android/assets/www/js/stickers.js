// استيكرات ثابتة جوه التطبيق + أصواتها.
// كل الأصوات مولّدة بكود (موجات جيبية وضوضاء) — مفيش أي ملف محمي بحقوق.
export const STICKERS = [
  { id: 'laugh', emoji: '😂', label: 'ضحك', sound: 'laugh.wav' },
  { id: 'clap', emoji: '👏', label: 'تصفيق', sound: 'clap.wav' },
  { id: 'drums', emoji: '🥁', label: 'درامز', sound: 'drums.wav' },
  { id: 'alert', emoji: '🔔', label: 'تنبيه', sound: 'alert.wav' },
  { id: 'whoosh', emoji: '💨', label: 'ووش', sound: 'whoosh.wav' },
  { id: 'boom', emoji: '💥', label: 'بوم', sound: 'boom.wav' }
];

export const stickerById = (id) => STICKERS.find((s) => s.id === id) || null;

let last = null;
export function playStickerSound(id) {
  const s = stickerById(id);
  if (!s) return;
  try {
    if (last) { try { last.pause(); } catch (e) {} }
    const a = new Audio('sounds/' + s.sound);
    a.volume = 0.85;
    last = a;
    const p = a.play();
    if (p && p.catch) p.catch(() => {});
  } catch (e) {}
}
