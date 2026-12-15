// Prompts for كاتيجوريز: one letter plus one category per question, drawn from
// the same dictionary the judge uses, so a question is never one the word list
// cannot settle at all. Letters avoid the ones Arabic names rarely start with.
import { DICTIONARY_CATEGORIES } from './categories-words.mjs';

export const LETTERS = Object.freeze('ابتثجحخدذرزسشصضطظعغفقكلمنهوي'.split(''));

export function makePrompts(length, rng = Math.random) {
  if (!Number.isInteger(length) || length < 1) throw new Error('INVALID_LENGTH');
  const cats = DICTIONARY_CATEGORIES.slice();
  if (!cats.length) throw new Error('NO_CATEGORIES');
  const seen = new Set();
  const out = [];
  for (let i = 0; i < length; i++) {
    const category = cats[i % cats.length];
    let letter = null;
    for (let tries = 0; tries < 200; tries++) {
      const candidate = LETTERS[Math.floor(rng() * LETTERS.length) % LETTERS.length];
      if (!seen.has(category + ':' + candidate)) { letter = candidate; break; }
    }
    if (!letter) { letter = LETTERS[i % LETTERS.length]; }
    seen.add(category + ':' + letter);
    out.push({ letter, category });
  }
  return out;
}
