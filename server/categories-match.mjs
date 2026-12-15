// Offline authority layer for أتوبيس كومبليت. Category decisions are inputs from a
// trusted judge, never from the player who submits. Do not publish the room record.
export const LENGTHS = Object.freeze([10,15,20]);

export const answerKey = (input) => String(input || '').normalize('NFKC')
  .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/gu, '')
  .replace(/[أإآٱ]/gu,'ا').replace(/\s+/gu,' ').trim().toLowerCase();

export function startCategories({players,length,prompts,host=0}) {
  if (!LENGTHS.includes(length) || !Number.isInteger(players) || players<2 || players>6 || !Array.isArray(prompts) || prompts.length!==length) throw new Error('INVALID_MATCH');
  if (!Number.isInteger(host) || host<0 || host>=players) throw new Error('INVALID_HOST');
  if (prompts.some(p=>typeof p?.category!=='string'||!p.category.trim()||Array.from(answerKey(p.letter)).length!==1)) throw new Error('INVALID_PROMPTS');
  return {n:players,host,length,prompts:prompts.map(p=>({letter:p.letter,category:p.category})),question:1,phase:'answer',
    scores:Array(players).fill(0),used:Array.from({length:players},()=>[]),
    picks:Array(players).fill(null),entries:Array(players).fill(null),last:null,result:null};
}
function seat(s,i){if (!Number.isInteger(i)||i<0||i>=s.n)throw new Error('NOT_A_PLAYER');}
function review(s, knownFlags=null) {
  const count=new Map();
  for (const entry of s.entries) if (entry?.key) count.set(entry.key,(count.get(entry.key)||0)+1);
  return s.entries.map((entry,i)=>{
    const duplicate=!!entry?.key && count.get(entry.key)>1;
    const starts=!!entry?.key && entry.key.startsWith(answerKey(s.prompts[s.question-1].letter));
    const known=entry?.known===true || knownFlags?.[i]===true;
    return {seat:i,answer:entry?.answer ?? '',points:s.picks[i],duplicate,starts,known,needsReview:starts&&!duplicate,
      needsHost:starts&&!duplicate&&!known};
  });
}
export function categoriesAction(s, i, action) {
  seat(s,i);
  if (!action || s.phase!=='answer') throw new Error('NOT_ANSWERING');
  const {t, points, answer}=action;
  if(s.entries[i]!==null) throw new Error('ALREADY_SUBMITTED');
  if(t==='pick' || t==='pickAndSubmit') {
    if(s.picks[i]!==null) throw new Error('ALREADY_PICKED');
    if(!Number.isInteger(points)||points<1||points>s.length) throw new Error('INVALID_POINTS');
    if(s.used[i].includes(points)) throw new Error('POINTS_ALREADY_USED');
    s = {...s,picks:s.picks.map((v,j)=>j===i?points:v),used:s.used.map((v,j)=>j===i?v.concat(points):v)};
    if(t==='pick') return s;
  }
  if(t!=='submit' && t!=='pickAndSubmit') throw new Error('INVALID_ACTION');
  if(s.picks[i]===null) throw new Error('PICK_POINTS_FIRST');
  if(typeof answer!=='string'||Array.from(answer).length>60||!answerKey(answer)) throw new Error('INVALID_ANSWER');
  const entries=s.entries.map((v,j)=>j===i?{answer:answer.trim(),key:answerKey(answer)}:v);
  return {...s,entries,phase:entries.every(Boolean)?'review':'answer'};
}
export function categoriesReview(s, known=null) {
  if(s.phase!=='review') throw new Error('ROUND_NOT_READY');
  return review(s, Array.isArray(known)?known.map(v=>v===true):null);
}
// The room host is the reviewer for answers a dictionary does not recognise.
// Callers pass `known` per seat when a dictionary settles an answer; only the
// remaining seats need the host's judgement, and only the host may supply it.
export function resolveCategories(s, judgments, {known=null, judge=null}={}) {
  if (judge!==null && judge!==s.host) throw new Error('NOT_THE_HOST');
  const knownFlags = Array.isArray(known) ? known.map(v=>v===true) : null;
  const reviewed = categoriesReview(s, knownFlags);
  const pending = reviewed.map((r,i)=>r.needsReview && !(knownFlags?.[i]===true));
  if (!Array.isArray(judgments)||judgments.length!==s.n||reviewed.some((r,i)=>pending[i]&&typeof judgments[i]!=='boolean')) throw new Error('UNREVIEWED_ANSWER');
  const results=reviewed.map((r,i)=>{
    const accepted = pending[i] ? judgments[i]===true : r.needsReview;
    return {...r,awarded:accepted?r.points:0,accepted};
  });
  const scores=s.scores.map((n,i)=>n+results[i].awarded);
  const done=s.question===s.length;
  return {...s,scores,phase:done?'done':'result',last:{question:s.question,prompt:s.prompts[s.question-1],results},
    result:done?{ winners:scores.flatMap((n,i)=>n===Math.max(...scores)?[i]:[]) }:null};
}
export function nextCategories(s) {
  if(s.phase!=='result') throw new Error('NO_NEXT_QUESTION');
  return {...s,question:s.question+1,phase:'answer',picks:Array(s.n).fill(null),entries:Array(s.n).fill(null),last:null};
}
export function categoriesView(s,i) {
  seat(s,i);
  return structuredClone({question:s.question,length:s.length,phase:s.phase,prompt:s.prompts[s.question-1],
    scores:s.scores,last:s.last,result:s.result,submitted:s.entries.map(Boolean),
    own:{points:s.picks[i],used:s.used[i],answer:s.entries[i]?.answer ?? null}});
}
