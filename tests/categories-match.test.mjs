import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answerKey,startCategories,categoriesAction,categoriesReview,resolveCategories,nextCategories,categoriesView } from '../server/categories-match.mjs';
const start=(length=10,players=3)=>startCategories({length,players,prompts:Array.from({length},()=>({category:'اسم',letter:'أ'}))});
const pick=(s,i,points,answer)=>categoriesAction(s,i,{t:'pickAndSubmit',points,answer});

test('one-use point value is personal and spent on wrong or duplicate answers',()=>{
 let s=start();
 s=pick(s,0,9,'أَحْمَد'); s=pick(s,1,9,'احمد'); s=pick(s,2,9,'سليم');
 assert.deepEqual(categoriesReview(s).map(r=>r.duplicate),[true,true,false]);
 s=resolveCategories(s,[true,true,true]);
 assert.deepEqual(s.scores,[0,0,0]);
 s=nextCategories(s);
 for(let i=0;i<3;i++) assert.throws(()=>pick(s,i,9,'أشرف'),/POINTS_ALREADY_USED/);
});
test('three duplicates all zero; a valid unique fourth answer gets its selected value',()=>{
 let s=start(10,4);
 for(let i=0;i<3;i++)s=pick(s,i,i+1,' أحمد ');
 s=pick(s,3,8,'أحمدي');
 assert.throws(()=>resolveCategories(s,[true,true,true]),/UNREVIEWED/);
 s=resolveCategories(s,[true,true,true,true]);
 assert.deepEqual(s.scores,[0,0,0,8]);
});
test('selected number stays fixed; incorrect category scores zero even when its letter is right',()=>{
 let s=start(15,2);
 s=categoriesAction(s,0,{t:'pick',points:15});
 assert.throws(()=>categoriesAction(s,0,{t:'pick',points:14}),/ALREADY_PICKED/);
 assert.doesNotMatch(JSON.stringify(categoriesView(s,1)),/15.*used.*15/);
 assert.deepEqual(categoriesView(s,1).own,{points:null,used:[],answer:null});
 s=categoriesAction(s,0,{t:'submit',answer:'أرنب'}); s=pick(s,1,15,'أمير');
 assert.equal(categoriesView(s,1).own.answer,'أمير');
 assert.ok(!JSON.stringify(categoriesView(s,1)).includes('أرنب'));
 s=resolveCategories(s,[false,true]);
 assert.deepEqual(s.scores,[0,15]);
});
for (const length of [10,15,20])test('pool and match finish agree at '+length+' questions',()=>{
 let s=start(length,2);
 for(let point=1;point<=length;point++){
  assert.throws(()=>pick(s,0,length+1,'أحمد'),/INVALID_POINTS/);
  s=pick(s,0,point,'أحمد'); s=pick(s,1,point,'آدم');
  s=resolveCategories(s,[true,true]);
  if(point<length)s=nextCategories(s);
 }
 assert.equal(s.phase,'done');
 assert.deepEqual(s.scores,Array(2).fill(length*(length+1)/2));
 assert.deepEqual(s.result.winners,[0,1]);
 assert.deepEqual(categoriesView(start(length,2),0).own.used,[]);
});
test('Arabic normalizer removes diacritics, tatweel and alef variants but not different letters',()=>{
 assert.equal(answerKey('  إِحْـسان '),'احسان');
 assert.notEqual(answerKey('لعبة'),answerKey('لعبه'));
});
