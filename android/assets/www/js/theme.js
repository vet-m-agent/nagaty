// خلفيات الشات: كل مستخدم يختار اللي يعجبه، والاختيار محفوظ على الجهاز
const KEY = 'nagaty.theme';

export const THEMES = [
  { id: 'lama', name: 'اللمّة' },
  { id: 'night', name: 'ليل' },
  { id: 'sand', name: 'رمل' },
  { id: 'fire', name: 'نار' }
];

let cur = 'lama';
try { const v = localStorage.getItem(KEY); if (THEMES.some((t) => t.id === v)) cur = v; } catch (e) {}

export function getTheme() { return cur; }
export function setTheme(id) {
  if (!THEMES.some((t) => t.id === id)) return;
  cur = id;
  try { localStorage.setItem(KEY, id); } catch (e) {}
  try { document.body.dataset.theme = id; } catch (e) {}
}
export function applyTheme() { setTheme(cur); }
