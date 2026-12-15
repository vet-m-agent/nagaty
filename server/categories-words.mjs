// First-pass word list for أتوبيس كومبليت. The host only reviews what this
// list cannot settle, so the list stays deliberately conservative: a word is
// "known" only when it is an exact, normalised member of its category.
//
// Provenance: hand-compiled common Egyptian-Arabic nouns written for this app;
// nothing is copied from a dictionary or a word game. Expansion path is
// Wikidata (CC0, no redistribution restriction) and, for places only,
// GeoNames (CC BY 4.0, attribution required). See server/OFFLINE-STATUS.md.

const WORDS = {
  'اسم': `أحمد محمد محمود مصطفى إبراهيم يوسف عمر خالد طارق سامي هشام وليد شريف عادل
    سعيد حسن حسين علي فاطمة عائشة مريم زينب خديجة سلمى نورهان هند داليا رانيا مي منى
    ياسمين شيماء إيمان أمل سارة هبة نادية ليلى سعاد سميرة نجلاء رحاب صفاء وفاء أسماء
    كريم عمرو أنس زياد ياسين حاتم رامي تامر شادي باسم جمال كمال نبيل رأفت عاطف سامح
    ماجد فادي مروان رمزي عصام هاني أشرف عماد صلاح فتحي مجدي عايدة سناء علياء نهى`,
  'حيوان': `أسد نمر فهد ذئب ثعلب دب قرد فيل زرافة حصان حمار جمل خروف ماعز بقرة جاموس
    كلب قط أرنب فأر سنجاب غزال خنزير ديك دجاجة بطة أوزة حمامة عصفور غراب صقر نسر بوم
    تمساح ثعبان سلحفاة ضفدع سمكة قرش دلفين حوت أخطبوط جمبري كابوريا نملة نحلة ذبابة
    بعوضة عنكبوت عقرب صرصور فراشة جرادة خفاش قنفذ وعل ضبع كركدن فرس نهر
    قطة كلبة عصفورة نمله نحمله عنكبوت`,
  'نبات': `شجرة نخلة وردة ياسمين فل زهرة برتقال ليمون مانجو موز تفاح عنب تين رمان جوافة
    فراولة بطيخ شمام خيار طماطم بامية بصل ثوم جزر فجل بطاطس كوسة باذنجان فلفل شطة
    عدس فول حمص قمح شعير أرز ذرة قطن قصب برسيم نعناع شبت كزبرة بقدونس ريحان حبق
    صبار سنط كافور صفصاف توت زيتون عنب تفاح خس سبانخ ملوخية قرنبيط كرنب لفت
    شجر زرع حشيش`,
  'جماد': `كرسي ترابيزة سرير دولاب باب شباك مفتاح قلم كراسة كتاب كوب طبق معلقة سكينة
    شوكة طنجرة حلة تلاجة غسالة تليفزيون راديو تليفون موبايل لاب توب مروحة تكييف لمبة
    ساعة مراية شنطة جزمة شبشب فانلة بنطلون جاكيت طاقية كاب سلسلة خاتم ساعة محفظة
    فلوس كيس شماعة مكنسة سجادة ستارة مخدة بطانية كوباية كباية طبق صينية شوكة
    عربية موتوسيكل عجلة تكسى ميكروباص سلم مفتاح شاكوش مسطرة مقص دباسة`,
  'بلد': `مصر السودان ليبيا تونس الجزائر المغرب موريتانيا السعودية اليمن عمان الإمارات
    قطر البحرين الكويت العراق سوريا لبنان الأردن فلسطين تركيا إيران اليونان إيطاليا
    فرنسا إسبانيا ألمانيا إنجلترا بريطانيا روسيا الصين اليابان الهند باكستان إندونيسيا
    البرازيل الأرجنتين المكسيك كندا أمريكا أستراليا نيجيريا كينيا إثيوبيا السنغال
    غانا أوغندا تنزانيا جنوب أفريقيا النرويج السويد الدنمارك بولندا أوكرانيا`,
  'أكلة': `كشري فول طعمية ملوخية بامية محشي ورق عنب كباب كفتة حمام شاورما فسيخ رنجة
    سمك مشوي بط محشي كوارع فتة رز معمر مكرونة بشاميل مسقعة صيادية حواوشي سجق
    بيض عجة فطير مشلتت بلح شربات بسبوسة كنافة قطايف بختة أم علي مهلبية رز بلبن
    عيش فينو عيش بلدي جبنة بيضاء جبنة رومي زبادي لبنة عسل مربى طحينة حلاوة بليلة`
};

const CATEGORY_ALIASES = {
  'اسم': ['اسم', 'أسماء', 'اسماء'],
  'حيوان': ['حيوان', 'حيوانات'],
  'نبات': ['نبات', 'نباتات', 'زرع'],
  'جماد': ['جماد', 'جمادات', 'حاجة', 'شيء'],
  'بلد': ['بلد', 'بلاد', 'دولة', 'دول', 'بلدات'],
  'أكلة': ['أكلة', 'اكلة', 'أكل', 'اكل', 'طعام']
};

const STRIP = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/gu;
const ARABIC_ONLY = /^[\u0621-\u064A ]+$/u;

export function normalizeArabic(input) {
  const base = String(input || '').normalize('NFKC').replace(STRIP, '')
    .replace(/[أإآٱ]/gu, 'ا')
    .replace(/ى/gu, 'ي')
    .replace(/ة/gu, 'ه')
    .replace(/ؤ/gu, 'و')
    .replace(/ئ/gu, 'ي')
    .replace(/\s+/gu, ' ')
    .trim()
    .toLowerCase();
  return base.replace(/^ال(?=.{2,})/u, '');
}

function buildIndex() {
  const index = new Map();
  for (const [category, list] of Object.entries(WORDS)) {
    const set = new Set(String(list).split(/\s+/).map(normalizeArabic).filter(Boolean));
    index.set(category, set);
  }
  return index;
}
const INDEX = buildIndex();
const ALIAS_TO_CATEGORY = new Map();
for (const [category, aliases] of Object.entries(CATEGORY_ALIASES)) {
  for (const alias of aliases) ALIAS_TO_CATEGORY.set(normalizeArabic(alias), category);
}

export function canonicalCategory(category) {
  return ALIAS_TO_CATEGORY.get(normalizeArabic(category)) ?? null;
}

// true when the word is recognised for that category, false when it is not,
// and null when this list cannot settle the category at all (the host decides).
export function dictionaryKnows(category, answer) {
  const canonical = canonicalCategory(category);
  if (!canonical || !INDEX.has(canonical)) return null;
  const key = normalizeArabic(answer);
  if (!key || !ARABIC_ONLY.test(key)) return false;
  return INDEX.get(canonical).has(key);
}

// Convenience for the room server: per-seat flags for resolveCategories.
export function knownFlags(category, answers) {
  return answers.map(answer => dictionaryKnows(category, answer) === true);
}

export const DICTIONARY_CATEGORIES = Object.freeze([...INDEX.keys()]);
export function dictionarySize(category) {
  const canonical = canonicalCategory(category);
  return canonical ? INDEX.get(canonical).size : 0;
}
