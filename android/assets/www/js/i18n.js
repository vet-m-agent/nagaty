// اللغة: عربي (افتراضي) وإنجليزي، والاختيار بيتحفظ على الجهاز
const KEY = 'nagaty.lang';
const DICT = {
  ar: {
    'nav.chats': 'الشات', 'nav.lama': 'اللمة', 'nav.calls': 'الكول', 'nav.play': 'الألعاب',
    'hdr.tag': 'لمة الصحاب',
    'empty.chats': 'مفيش محادثات. اضغط + واكتب كود اللي عايز تكلمه.',
    'empty.calls': 'مفيش مكالمات.',
    'set.title': 'الإعدادات',
    'set.lang': 'اللغة',
    'set.lang.hint': 'التطبيق هيتغير فورًا، والاختيار محفوظ على الجهاز.',
    'set.card': 'بطاقتي',
    'set.mycard': 'بطاقتي',
    'newchat.title': 'محادثة جديدة',
    'newchat.group': '＋ لمّة جديدة (جروب)',
    'newchat.code': 'كود المحادثة',
    'newchat.connect': 'اتصال',
    'ver': function (v, b) { return '7amlagaa · نسخة ' + v + ' · بناء ' + b; }
  },
  en: {
    'nav.chats': 'Chats', 'nav.lama': 'Lama', 'nav.calls': 'Calls', 'nav.play': 'Games',
    'hdr.tag': 'Friends gather here',
    'empty.chats': 'No chats yet. Tap + and enter the code of the person you want to talk to.',
    'empty.calls': 'No calls yet.',
    'set.title': 'Settings',
    'set.lang': 'Language',
    'set.lang.hint': 'Changes apply instantly and the choice is saved on this device.',
    'set.card': 'My card',
    'set.mycard': 'My card',
    'newchat.title': 'New chat',
    'newchat.group': '＋ New gathering (group)',
    'newchat.code': 'Chat code',
    'newchat.connect': 'Connect',
    'ver': function (v, b) { return '7amlagaa · v' + v + ' · build ' + b; }
  }
};
let lang = 'ar';
try { const v = localStorage.getItem(KEY); if (v === 'ar' || v === 'en') lang = v; } catch (e) {}
export function getLang() { return lang; }
export function setLang(v) {
  if (v !== 'ar' && v !== 'en') return;
  lang = v;
  try { localStorage.setItem(KEY, v); } catch (e) {}
  const el = document.documentElement;
  el.lang = v;
  el.dir = v === 'ar' ? 'rtl' : 'ltr';
  document.body.classList.toggle('lang-en', v === 'en');
}
export function t(key, fallback) {
  const d = DICT[lang] || {};
  if (d[key] != null) return d[key];
  const a = DICT.ar;
  if (a[key] != null) return a[key];
  return fallback != null ? fallback : key;
}
export function applyLang() { setLang(lang); }
