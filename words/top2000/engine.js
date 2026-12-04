// Pure logic for the Top 2,000 trainer: answer checking, question building,
// spaced-repetition boxes and word selection. No DOM access, so it is testable in Node.
export const SET_SIZE=32, BOX_MAX=5, CHOICES=4;

export const normalizeRu=s=>String(s).toLowerCase().normalize('NFD').replace(/́/g,'').normalize('NFC').replace(/ё/g,'е').replace(/\s+/g,' ').trim();
export function normalizeEn(s){
  return String(s).toLowerCase().replace(/\([^)]*\)/g,' ').replace(/[’']/g,'').replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim()
    .replace(/^(to|the|a|an) (?=\S)/,'').trim();
}
export const ruVariants=w=>w.ru.split(' ').map(normalizeRu).filter(Boolean);
export function englishForms(w){
  const out=new Set();
  for(const g of w.meanings){
    out.add(normalizeEn(g));out.add(normalizeEn(g.replace(/[()]/g,' ')));
    if(/[,\/]/.test(g))for(const p of g.split(/[,\/]/))if(normalizeEn(p))out.add(normalizeEn(p));
  }
  out.delete('');return out;
}
export function lev(a,b){
  if(a===b)return 0;const m=a.length,n=b.length;let prev=Array.from({length:n+1},(_,j)=>j);
  for(let i=1;i<=m;i++){const cur=[i];for(let j=1;j<=n;j++)cur[j]=Math.min(prev[j]+1,cur[j-1]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));prev=cur;}
  return prev[n];
}
// → 'correct' | 'close' (one typo in a longer word; counts as correct) | 'wrong'
export function checkEnglish(input,forms){
  const x=normalizeEn(input);if(!x)return 'wrong';
  if(forms.has(x))return 'correct';
  if(x.length>=6)for(const f of forms)if(f.length>=6&&lev(x,f)<=1)return 'close';
  return 'wrong';
}
export const checkRussian=(input,accepted)=>accepted.has(normalizeRu(input))?'correct':'wrong';

export const setOf=id=>Math.ceil(id/SET_SIZE);
export const setRange=(n,total)=>[(n-1)*SET_SIZE+1,Math.min(n*SET_SIZE,total)];
export const setCount=total=>Math.ceil(total/SET_SIZE);

export function buildIndex(words){
  const byId=new Map(words.map(w=>[w.id,w])),forms=new Map(words.map(w=>[w.id,englishForms(w)]));
  const byRu=new Map();
  for(const w of words){const k=normalizeRu(w.ru);(byRu.get(k)||byRu.set(k,[]).get(k)).push(w);}
  return {words,byId,forms,byRu};
}
const shares=(idx,a,b)=>{for(const f of idx.forms.get(a.id))if(idx.forms.get(b.id).has(f))return true;return false;};
const gloss=w=>w.meanings.join(', ');
const ruShow=w=>w.ru.split(' ').join(' / ');

// Everything that is an acceptable answer to this prompt.
export function acceptedFor(idx,w,dir){
  if(dir==='ru-en'){
    const group=idx.byRu.get(normalizeRu(w.ru))||[w],set=new Set();
    for(const g of group)for(const f of idx.forms.get(g.id))set.add(f);
    return {forms:set,group};
  }
  const group=idx.words.filter(e=>e.pos===w.pos&&shares(idx,e,w)),set=new Set();
  for(const e of group)for(const v of ruVariants(e))set.add(v);
  return {ruSet:set,group};
}
function shuffle(a,rng){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}

export function makeQuestion(idx,word,dir,format,rng=Math.random){
  const acc=acceptedFor(idx,word,dir);
  const q={wordId:word.id,dir,format,pos:word.pos,
    prompt:dir==='ru-en'?ruShow(word):gloss(word),
    answer:dir==='ru-en'?gloss(word):ruShow(word),
    promptLang:dir==='ru-en'?'ru':'en',answerLang:dir==='ru-en'?'en':'ru'};
  if(dir==='ru-en')q.forms=acc.forms;else q.ruSet=acc.ruSet;
  if(format==='choice'){
    const text=w=>dir==='ru-en'?gloss(w):ruShow(w);
    const groupIds=new Set(acc.group.map(g=>g.id));
    const ok=e=>!groupIds.has(e.id)&&!acc.group.some(g=>shares(idx,g,e))&&!acc.group.some(g=>normalizeRu(g.ru)===normalizeRu(e.ru));
    const pool=shuffle(idx.words.filter(ok),rng),seen=new Set([text(word)]),picks=[];
    for(const e of [...pool.filter(e=>e.pos===word.pos),...pool.filter(e=>e.pos!==word.pos)]){
      if(picks.length===CHOICES-1)break;
      if(!seen.has(text(e))){seen.add(text(e));picks.push(e);}
    }
    q.choices=shuffle([word,...picks],rng).map(w=>({wordId:w.id,text:text(w),correct:w.id===word.id}));
  }
  return q;
}
export function gradeAnswer(q,input){
  if(q.format==='choice')return input===q.wordId?'correct':'wrong';
  return q.dir==='ru-en'?checkEnglish(input,q.forms):checkRussian(input,q.ruSet);
}

// ---- progress: Leitner boxes 0..5 per word; absent = never practiced ----
export const emptyProgress=()=>({v:1,words:{},prefs:{}});
export function record(progress,id,ok,now=Date.now()){
  const r=progress.words[id]||(progress.words[id]={b:0,n:0,c:0,t:0});
  r.n++;if(ok)r.c++;r.b=ok?Math.min(BOX_MAX,r.b+1):0;r.t=now;return r;
}
export const level=r=>!r?'new':r.b<=1?'learning':r.b<=3?'familiar':'mastered';
export function validProgress(p){
  if(!p||typeof p!=='object'||p.v!==1||typeof p.words!=='object'||!p.words)return false;
  for(const r of Object.values(p.words))if(!r||![r.b,r.n,r.c,r.t].every(Number.isFinite)||r.b<0||r.b>BOX_MAX||r.c>r.n||r.c<0)return false;
  return true;
}
export function stats(progress,words){
  const s={total:words.length,new:0,learning:0,familiar:0,mastered:0,attempts:0,correct:0};
  for(const w of words){const r=progress.words[w.id];s[level(r)]++;if(r){s.attempts+=r.n;s.correct+=r.c;}}
  return s;
}
export function poolFor(words,scope,progress){
  switch(scope.type){
    case 'sets':{const lo=Math.min(scope.from,scope.to),hi=Math.max(scope.from,scope.to);return words.filter(w=>setOf(w.id)>=lo&&setOf(w.id)<=hi);}
    case 'weak':return words.filter(w=>{const r=progress.words[w.id];return r&&r.b<3;});
    case 'seen':return words.filter(w=>progress.words[w.id]);
    case 'ids':{const s=new Set(scope.ids);return words.filter(w=>s.has(w.id));}
    default:return words;
  }
}
const WEIGHT=[8,5,3,2,1.2,.6],NEW_WEIGHT=2;
export function pickWord(pool,progress,rng=Math.random,recent=[]){
  if(!pool.length)return null;
  const skip=new Set(recent.slice(-Math.min(10,pool.length-1)));
  const c=pool.filter(w=>!skip.has(w.id)),list=c.length?c:pool;
  const wt=list.map(w=>{const r=progress.words[w.id];return r?WEIGHT[r.b]:NEW_WEIGHT;});
  let x=rng()*wt.reduce((a,b)=>a+b,0);
  for(let i=0;i<list.length;i++){x-=wt[i];if(x<0)return list[i];}
  return list[list.length-1];
}
