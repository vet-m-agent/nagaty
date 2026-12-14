// علامة 7amlagaa الحيّة: كلمة + لهب بيطلع من الحروف + شرر طاير + وهج بيتنفس
// كلها SVG + CSS، مفيش فيديو ولا صور.
const FLAMES = [  // أطوال وأماكن متفاوتة عشان تبان نار حقيقية
  [66, 160, 1.0, -0.2], [104, 148, 1.7, -1.1], [148, 162, 0.8, -0.6],
  [190, 146, 1.5, -1.7], [236, 164, 0.9, -0.35], [276, 142, 1.9, -1.35],
  [318, 160, 1.1, -0.8], [364, 148, 1.55, -1.55], [408, 163, 0.85, -0.15],
  [452, 144, 1.8, -1.25], [498, 161, 0.95, -0.5], [544, 150, 1.45, -1.05]
];
const EMBERS = [
  [70, 168, 2.4, -0.4], [120, 176, 1.8, -2.1], [168, 170, 2.8, -3.4],
  [214, 178, 2.0, -1.2], [262, 172, 2.6, -4.2], [312, 180, 1.9, -2.8],
  [360, 172, 2.7, -0.9], [408, 176, 2.1, -3.9], [458, 170, 2.5, -1.8],
  [508, 178, 1.9, -4.6], [552, 172, 2.3, -2.4]
];
// الموضع في g الخارجي (attribute) والحركة في g الداخلي (CSS)
function flame(x, y, s, d) {
  return '<g transform="translate(' + x + ',' + y + ') scale(' + s + ')"><g class="fl" style="animation-delay:' + d + 's">' +
    '<path d="M0 0 C-9 -16 -6 -40 0 -60 C6 -40 9 -16 0 0 Z" fill="url(#brandFlame)"/>' +
    '<path d="M0 0 C-5 -11 -3 -21 0 -29 C3 -21 5 -11 0 0 Z" fill="#FFE9B8" opacity=".8"/></g></g>';
}
function ember(x, y, r, d) {
  return '<g transform="translate(' + x + ',' + y + ')"><circle class="em" r="' + r + '" fill="#FFC070" style="animation-delay:' + d + 's"/></g>';
}
export const BRAND_SVG = '<svg viewBox="0 0 600 300" aria-hidden="true" preserveAspectRatio="xMidYMid meet">' +
  '<defs>' +
  '<radialGradient id="brandGlow" cx="50%" cy="70%" r="55%">' +
  '<stop offset="0%" stop-color="#FF8A2B" stop-opacity=".75"/>' +
  '<stop offset="55%" stop-color="#FF5A00" stop-opacity=".26"/>' +
  '<stop offset="100%" stop-color="#FF5A00" stop-opacity="0"/>' +
  '</radialGradient>' +
  '<linearGradient id="brandGold" x1="0" y1="0" x2="0" y2="1">' +
  '<stop offset="0%" stop-color="#FFE3B0"/><stop offset="55%" stop-color="#FFB25A"/><stop offset="100%" stop-color="#FF7A18"/>' +
  '</linearGradient>' +
  '<linearGradient id="brandFlame" x1="0" y1="1" x2="0" y2="0">' +
  '<stop offset="0%" stop-color="#FF4D00"/><stop offset="55%" stop-color="#FF9A2E"/><stop offset="100%" stop-color="#FFE7B0"/>' +
  '</linearGradient>' +
  '</defs>' +
  '<ellipse class="glow" cx="300" cy="205" rx="270" ry="95" fill="url(#brandGlow)"/>' +
  '<g class="word">' +
  '<text x="300" y="200" text-anchor="middle" font-family="Baloo Bhaijaan 2, Tajawal, sans-serif" font-weight="800" ' +
  'font-size="104" letter-spacing="-2" fill="url(#brandGold)" fill-opacity=".62">7amlagaa</text>' +
  '</g>' +
  FLAMES.map((f) => flame(f[0], f[1], f[2], f[3])).join('') +
  EMBERS.map((e) => ember(e[0], e[1], e[2], e[3])).join('') +
  '</svg>';
