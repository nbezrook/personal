import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {WORDS} from './data.js';
import * as E from './engine.js';
const idx=E.buildIndex(WORDS);
const lcg=(s=7)=>()=>((s=(s*1664525+1013904223)>>>0)/2**32);
const html=await readFile(new URL('./index.html',import.meta.url),'utf8');

test('data: 1,999 sequential, complete, Cyrillic entries',()=>{
  assert.equal(WORDS.length,1999);
  WORDS.forEach((w,i)=>{assert.equal(w.id,i+1);assert.match(w.ru,/^[а-яё]+( [а-яё]+)*$/);assert.ok(w.meanings.length&&w.meanings.every(m=>/^[A-Za-z(][A-Za-z ,'’()\/.!-]*$/.test(m)),`bad meaning at ${w.id}: ${w.meanings}`);});
  assert.deepEqual([WORDS[0].ru,WORDS[0].meanings[0]],['и','and']);
  assert.deepEqual([WORDS[31].ru,WORDS[31].pos],['о об обо','prep']);   // PDF entry 32
  assert.deepEqual([WORDS[32].ru,WORDS[32].meanings[0]],['человек','person']); // PDF entry 33
  assert.equal(WORDS[1000].ru,'художник'); // first entry of the PDF's second half
});
test('normalisation and English checking',()=>{
  assert.equal(E.normalizeEn('To  Know!'),'know');assert.equal(E.normalizeEn('the Lord'),'lord');
  assert.equal(E.normalizeRu('Ёлка'),'елка');assert.equal(E.normalizeRu('вода́'),'вода');
  const pf=E.englishForms({meanings:['(for) a long time','(female) friend']});
  for(const a of ['long time','for a long time','friend','female friend'])assert.equal(E.checkEnglish(a,pf),'correct',a);
  const f=E.englishForms({meanings:['to know','person']});
  assert.equal(E.checkEnglish('know',f),'correct');assert.equal(E.checkEnglish('Person',f),'correct');
  assert.equal(E.checkEnglish('persan',f),'close');assert.equal(E.checkEnglish('cat',f),'wrong');assert.equal(E.checkEnglish('',f),'wrong');
  assert.equal(E.checkEnglish('knaw',f),'wrong'); // too short for typo tolerance
});
test('Russian checking is ё/е and case insensitive and accepts all listed forms',()=>{
  const w=WORDS[1],acc=E.acceptedFor(idx,w,'en-ru');
  for(const v of ['в','ВО'])assert.equal(E.checkRussian(v,acc.ruSet),'correct');
  assert.equal(E.checkRussian('на',acc.ruSet),'wrong');
});
test('every word yields valid questions in every direction and format',()=>{
  const rng=lcg();
  for(const w of WORDS)for(const dir of ['ru-en','en-ru']){
    const t=E.makeQuestion(idx,w,dir,'type',rng);
    const right=dir==='ru-en'?w.meanings[0]:w.ru.split(' ')[0];
    assert.notEqual(E.gradeAnswer(t,right),'wrong',`${dir} ${w.id} rejects its own answer`);
    assert.equal(E.gradeAnswer(t,'zzzxqj'),'wrong');
    const c=E.makeQuestion(idx,w,dir,'choice',rng);
    assert.equal(c.choices.length,4,`${dir} ${w.id}`);
    assert.equal(new Set(c.choices.map(x=>x.text)).size,4);
    assert.equal(c.choices.filter(x=>x.correct).length,1);
    assert.equal(c.choices.find(x=>x.correct).wordId,w.id);
    assert.equal(E.gradeAnswer(c,w.id),'correct');
    for(const x of c.choices.filter(x=>!x.correct)){assert.equal(E.gradeAnswer(c,x.wordId),'wrong');
      // a distractor must not itself be a valid answer to the prompt
      const d=idx.byId.get(x.wordId);
      if(dir==='ru-en')assert.ok(![...idx.forms.get(d.id)].some(f=>t.forms.has(f)),`ambiguous ru-en ${w.id}/${d.id}`);
      else assert.ok(!E.ruVariants(d).some(v=>t.ruSet.has(v)),`ambiguous en-ru ${w.id}/${d.id}`);}
  }
});
test('homonyms (same Russian spelling) accept the meanings of each entry',()=>{
  const dup=WORDS.filter(w=>w.ru==='что');assert.ok(dup.length>=2);
  const q=E.makeQuestion(idx,dup[0],'ru-en','type',lcg());
  for(const d of dup)assert.notEqual(E.gradeAnswer(q,d.meanings[0]),'wrong');
});
test('leitner boxes: right moves up, wrong resets, capped, levels',()=>{
  const p=E.emptyProgress();assert.equal(E.level(p.words[1]),'new');
  E.record(p,1,true,5);assert.deepEqual(p.words[1],{b:1,n:1,c:1,t:5});assert.equal(E.level(p.words[1]),'learning');
  for(let i=0;i<9;i++)E.record(p,1,true);assert.equal(p.words[1].b,5);assert.equal(E.level(p.words[1]),'mastered');
  E.record(p,1,false);assert.equal(p.words[1].b,0);assert.equal(p.words[1].n,11);assert.equal(p.words[1].c,10);
  assert.equal(E.validProgress(p),true);assert.equal(E.validProgress({v:1,words:{1:{b:9,n:1,c:1,t:0}}}),false);
  assert.equal(E.validProgress(null),false);assert.equal(E.validProgress({v:2,words:{}}),false);
});
test('scopes, sets and stats',()=>{
  assert.equal(E.setCount(1999),63);assert.deepEqual(E.setRange(1,1999),[1,32]);assert.deepEqual(E.setRange(63,1999),[1985,1999]);
  assert.equal(E.setOf(32),1);assert.equal(E.setOf(33),2);
  const p=E.emptyProgress();E.record(p,5,false);E.record(p,6,true);E.record(p,6,true);E.record(p,6,true);E.record(p,6,true);
  assert.equal(E.poolFor(WORDS,{type:'all'},p).length,1999);
  assert.equal(E.poolFor(WORDS,{type:'sets',from:2,to:3},p).length,64);
  assert.equal(E.poolFor(WORDS,{type:'sets',from:3,to:2},p).length,64);
  assert.deepEqual(E.poolFor(WORDS,{type:'weak'},p).map(w=>w.id),[5,6].filter(i=>p.words[i].b<3));
  assert.deepEqual(E.poolFor(WORDS,{type:'seen'},p).map(w=>w.id),[5,6]);
  assert.deepEqual(E.poolFor(WORDS,{type:'ids',ids:[9,10]},p).map(w=>w.id),[9,10]);
  const s=E.stats(p,WORDS);assert.equal(s.new+s.learning+s.familiar+s.mastered,1999);assert.equal(s.attempts,5);assert.equal(s.correct,4);
});
test('selection favours weak words, avoids immediate repeats, handles tiny pools',()=>{
  const p=E.emptyProgress(),pool=WORDS.slice(0,40);
  for(const w of pool.slice(0,20))for(let i=0;i<5;i++)E.record(p,w.id,true);   // mastered
  E.record(p,pool[20].id,false);                                               // missed
  const rng=lcg(3),cnt={};for(let i=0;i<4000;i++){const w=E.pickWord(pool,p,rng,[]);cnt[w.id]=(cnt[w.id]||0)+1;}
  assert.ok(cnt[pool[20].id]>cnt[pool[0].id]*8,'missed word should be drawn far more than a mastered one');
  const recent=pool.slice(0,10).map(w=>w.id);for(let i=0;i<300;i++)assert.ok(!recent.includes(E.pickWord(pool,p,rng,recent).id));
  assert.equal(E.pickWord([],p),null);assert.equal(E.pickWord([WORDS[0]],p,rng,[1]).id,1);
});
test('page ids used by the script exist',()=>{
  for(const id of ['app','storage-warning'])assert.ok(html.includes(`id="${id}"`),id);
});
