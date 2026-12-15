import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeArabic, dictionaryKnows, knownFlags, canonicalCategory, DICTIONARY_CATEGORIES, dictionarySize } from '../server/categories-words.mjs';
import { startCategories, categoriesAction, categoriesReview, resolveCategories } from '../server/categories-match.mjs';

test('Egyptian and MSA spellings normalise to the same key',()=>{
 assert.equal(normalizeArabic('أَحْمَد'), 'احمد');
 assert.equal(normalizeArabic('إبراهيم'), 'ابراهيم');
 assert.equal(normalizeArabic('آدم'), 'ادم');
 assert.equal(normalizeArabic('مصطفى'), 'مصطفي');
 assert.equal(normalizeArabic('الترابيزة'), 'ترابيزه');
 assert.equal(normalizeArabic('شجرة'), 'شجره');
 assert.equal(normalizeArabic('مـحـمـد'), 'محمد');
 assert.equal(normalizeArabic('  أحمد  '), 'احمد');
});

test('a word is known only in its own category',()=>{
 assert.equal(dictionaryKnows('حيوان','أسد'), true);
 assert.equal(dictionaryKnows('نبات','أسد'), false);
 assert.equal(dictionaryKnows('بلد','مصر'), true);
 assert.equal(dictionaryKnows('اسم','مصر'), false);
 assert.equal(dictionaryKnows('جماد','التليفزيون'), true);
 assert.equal(dictionaryKnows('حيوان','ديناصور'), false);
});

test('definite article, diacritics and colloquial spellings still match',()=>{
 for (const [category, answer] of [['حيوان','الأسد'],['جماد','الشباك'],['اسم','عَلي'],['بلد','مِصْر'],['أكلة','كشري'],['جماد','عربية'],['جماد','شنطة']]) {
  assert.equal(dictionaryKnows(category, answer), true, category+' '+answer);
 }
});

test('unknown categories are left to the host instead of guessed',()=>{
 assert.equal(dictionaryKnows('مجال','كورة'), null);
 assert.equal(dictionaryKnows('','أي'), null);
 assert.equal(dictionaryKnows('اسم',''), false);
 assert.equal(dictionaryKnows('اسم','Ahmed'), false);
 assert.equal(dictionaryKnows('اسم','١٢٣'), false);
});

test('category aliases resolve, and the list covers the five live categories',()=>{
 assert.equal(canonicalCategory('بلاد'),'بلد');
 assert.equal(canonicalCategory('أسماء'),'اسم');
 for (const c of ['اسم','حيوان','نبات','جماد','بلد']) assert.ok(DICTIONARY_CATEGORIES.includes(c));
 for (const c of ['اسم','حيوان','نبات','جماد','بلد']) assert.ok(dictionarySize(c) >= 40, c);
});

test('the host reviews only what the list cannot settle',()=>{
 const prompts=Array.from({length:10},()=>({category:'حيوان',letter:'أ'}));
 let s=startCategories({players:3,length:10,prompts,host:1});
 const answers=['أسد','أرنب','أحصنة'];
 for (let i=0;i<3;i++) s=categoriesAction(s,i,{t:'pickAndSubmit',points:i+3,answer:answers[i]});
 const flags=knownFlags('حيوان',answers);
 assert.deepEqual(flags,[true,true,false]);
 const reviewed=categoriesReview(s,flags);
 assert.deepEqual(reviewed.map(r=>r.needsReview),[true,true,true]);
 assert.deepEqual(reviewed.map(r=>r.needsHost),[false,false,true]);
 const rejected=resolveCategories(s,[false,false,false],{judge:1,known:flags});
 assert.deepEqual(rejected.scores,[3,4,0]);
 assert.deepEqual(rejected.last.results.map(r=>r.accepted),[true,true,false]);
 const accepted=resolveCategories(s,[false,false,true],{judge:1,known:flags});
 assert.deepEqual(accepted.scores,[3,4,5]);
});
