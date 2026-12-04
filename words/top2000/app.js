import {WORDS} from './data.js';
import * as E from './engine.js';

const KEY='daily-words-top2000-v1',idx=E.buildIndex(WORDS),TOTAL=WORDS.length,SETS=E.setCount(TOTAL);
const $=s=>document.querySelector(s),app=$('#app');
let storageOK=true,progress=load(),view='learn',session=null,flash=null,learnSet=1;
const DEFAULTS={scope:'all',from:1,to:SETS,dir:'mixed',format:'choice',length:'0'};
const prefs=()=>({...DEFAULTS,...progress.prefs});

function load(){
  try{const v=localStorage.getItem(KEY);if(v){const p=JSON.parse(v);if(E.validProgress(p))return {prefs:{},...p};}}catch{storageOK=false;}
  return E.emptyProgress();
}
function save(){try{localStorage.setItem(KEY,JSON.stringify(progress));}catch{storageOK=false;$('#storage-warning').hidden=false;}}
if(!storageOK)$('#storage-warning').hidden=false;
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('show'),2600);}

function h(tag,attrs,...kids){
  const e=document.createElement(tag);
  for(const [k,v] of Object.entries(attrs||{})){
    if(v===false||v==null)continue;
    if(k==='on')for(const [ev,fn] of Object.entries(v))e.addEventListener(ev,fn);
    else if(k==='class')e.className=v;else if(k==='text')e.textContent=v;else e.setAttribute(k,v===true?'':v);
  }
  for(const k of kids.flat())if(k!=null&&k!==false)e.append(k.nodeType?k:document.createTextNode(k));
  return e;
}
const POS={noun:'noun',verb:'verb',adj:'adjective',adv:'adverb',pron:'pronoun',prep:'preposition',conj:'conjunction',particle:'particle',card:'number',ord:'ordinal',interj:'interjection',predicate:'predicate'};
const posName=p=>POS[p]||p;
const gloss=w=>w.meanings.join(', '),ruShow=w=>w.ru.split(' ').join(' / ');
const pct=(a,b)=>b?Math.round(100*a/b):0;

// ---------- header stats ----------
function renderStats(){
  const s=E.stats(progress,WORDS),seen=TOTAL-s.new;
  $('#t2k-stats').replaceChildren(
    stat('WORDS MET',seen,`/ ${TOTAL.toLocaleString()}`),
    stat('MASTERED',s.mastered,'words'),
    stat('ACCURACY',s.attempts?pct(s.correct,s.attempts)+'%':'—',s.attempts?`${s.attempts.toLocaleString()} answers`:'no answers yet'),
    stat('STILL LEARNING',s.learning,'words'));
}
function stat(label,val,small){return h('div',null,h('span',{class:'stat-label',text:label}),h('strong',null,String(val)+' ',h('small',{text:small})));}

// ---------- tabs ----------
function setView(v){
  view=v;
  for(const b of document.querySelectorAll('.tabs button'))b.setAttribute('aria-selected',String(b.dataset.view===v));
  render();
}
for(const b of document.querySelectorAll('.tabs button'))b.addEventListener('click',()=>setView(b.dataset.view)); // a running session stays resumable
function render(){
  renderStats();
  app.replaceChildren();
  if(view==='learn')renderLearn();else if(view==='test')session?renderSession():renderSetup();else renderProgress();
}

// ---------- Learn ----------
function setLabel(n){const [a,b]=E.setRange(n,TOTAL);return `Set ${n} · words ${a}–${b}`;}
function setWords(n){const [a,b]=E.setRange(n,TOTAL);return WORDS.slice(a-1,b);}
function renderLearn(){
  if(flash)return renderFlash();
  const ws=setWords(learnSet),s=E.stats(progress,ws);
  const sel=h('select',{id:'learn-set','aria-label':'Choose a set',on:{change:e=>{learnSet=+e.target.value;render();}}},
    Array.from({length:SETS},(_,i)=>h('option',{value:i+1,selected:i+1===learnSet,text:setLabel(i+1)})));
  const reveal=h('button',{class:'plain',on:{click:()=>{const all=[...app.querySelectorAll('.t2k-row')];const open=all.every(r=>r.classList.contains('open'));all.forEach(r=>r.classList.toggle('open',!open));reveal.textContent=open?'Reveal all meanings +':'Hide all meanings −';}},text:'Reveal all meanings +'});
  app.append(
    h('div',{class:'lesson-heading'},
      h('div',null,h('div',{class:'eyebrow',text:'STUDY'}),h('h2',{text:setLabel(learnSet)}),
        h('p',{text:`One set of 32 a day is a good pace. ${s.mastered} of ${ws.length} mastered · ${ws.length-s.new} met.`})),
      h('div',{class:'t2k-actions'},
        h('button',{class:'primary',on:{click:()=>startFlash(ws)},text:'Flashcards ↗'}),
        h('button',{class:'secondary',on:{click:()=>quickTest(learnSet,learnSet)},text:'Test this set'}))),
    h('div',{class:'t2k-nav'},
      h('button',{class:'plain',disabled:learnSet<=1,on:{click:()=>{learnSet--;render();}},text:'← Previous set'}),sel,
      h('button',{class:'plain',disabled:learnSet>=SETS,on:{click:()=>{learnSet++;render();}},text:'Next set →'})),
    h('div',{class:'t2k-list'},ws.map(w=>{
      const r=h('button',{class:'t2k-row','data-level':E.level(progress.words[w.id]),'aria-label':`${w.ru}, tap to reveal meaning`,on:{click:()=>r.classList.toggle('open')}},
        h('span',{class:'t2k-num',text:w.id}),
        h('span',{class:'t2k-ru',lang:'ru',text:ruShow(w)}),
        h('span',{class:'t2k-pos',text:posName(w.pos)}),
        h('span',{class:'t2k-mean'},h('span',{class:'t2k-hide',text:'tap to reveal'}),h('span',{class:'t2k-show',text:gloss(w)})));
      return r;})),
    h('div',{class:'lesson-footer'},h('span',{text:'Tap a row to reveal its meaning. Use Flashcards to mark what you know — it feeds your Test and Progress.'}),reveal));
}

// ---------- Flashcards ----------
function startFlash(ws){flash={deck:ws.slice(),i:0,flipped:false,again:[],got:0};render();}
function renderFlash(){
  const f=flash;
  if(f.i>=f.deck.length){
    const n=f.deck.length;
    app.append(h('div',{class:'t2k-done'},h('div',{class:'eyebrow',text:'SET COMPLETE'}),h('h2',{text:`${f.got} of ${n} known on the first look`}),
      f.again.length?h('p',{text:`${f.again.length} to revisit: ${f.again.map(w=>w.ru.split(' ')[0]).join(', ')}`}):h('p',{text:'Every card was a hit. Test yourself to lock it in.'}),
      h('div',{class:'t2k-actions'},
        f.again.length?h('button',{class:'primary',on:{click:()=>{flash={deck:f.again,i:0,flipped:false,again:[],got:0};render();}},text:'Review those again'}):null,
        h('button',{class:f.again.length?'secondary':'primary',on:{click:()=>{flash=null;quickTest(learnSet,learnSet);}},text:'Test this set'}),
        h('button',{class:'secondary',on:{click:()=>{flash=null;render();}},text:'Back to list'}))));
    return;
  }
  const w=f.deck[f.i];
  const answer=known=>{
    E.record(progress,w.id,known);save();
    if(known)f.got++;else f.again.push(w);
    f.i++;f.flipped=false;render();
  };
  const flip=()=>{f.flipped=!f.flipped;render();};
  app.append(
    h('div',{class:'quiz-meta'},h('span',{text:`Card ${f.i+1} of ${f.deck.length}`}),h('button',{class:'plain',on:{click:()=>{flash=null;render();}},text:'Exit flashcards ✕'})),
    h('div',{class:'lesson-progress'},h('div',{style:`width:${pct(f.i,f.deck.length)}%`})),
    h('button',{class:'t2k-card'+(f.flipped?' flipped':''),id:'flashcard','aria-label':f.flipped?'Hide meaning':'Reveal meaning',on:{click:flip}},
      h('span',{class:'t2k-big',lang:'ru',text:ruShow(w)}),h('span',{class:'t2k-sub',text:posName(w.pos)+` · #${w.id}`}),
      f.flipped?h('span',{class:'t2k-answer',text:gloss(w)}):h('span',{class:'t2k-hint',text:'Press Space or tap to reveal'})),
    h('div',{class:'t2k-actions center'},
      h('button',{class:'secondary',disabled:!f.flipped,on:{click:()=>answer(false)},text:'✕  Again (1)'}),
      h('button',{class:'primary',disabled:!f.flipped,on:{click:()=>answer(true)},text:'✓  Got it (2)'})));
  $('#flashcard')?.focus({preventScroll:true});
  f.keys=e=>{
    if(e.key===' '||e.key==='Enter'){if(document.activeElement?.id!=='flashcard'){e.preventDefault();flip();}} // focused card flips natively
    else if(f.flipped&&(e.key==='1'||e.key==='ArrowLeft'))answer(false);
    else if(f.flipped&&(e.key==='2'||e.key==='ArrowRight'))answer(true);
  };
}

// ---------- Test setup ----------
function quickTest(from,to){progress.prefs={...prefs(),scope:'sets',from,to};save();session=null;setView('test');startSession();}
function renderSetup(){
  const p=prefs(),ranges=(sel)=>Array.from({length:SETS},(_,i)=>h('option',{value:i+1,selected:i+1===sel,text:setLabel(i+1)}));
  const opts=(name,items,cur)=>h('div',{class:'t2k-seg',role:'radiogroup','aria-label':name},items.map(([v,l])=>h('label',{class:cur===v?'on':''},h('input',{type:'radio',name,value:v,checked:cur===v}),l)));
  const form=h('form',{class:'t2k-setup',on:{submit:e=>{e.preventDefault();progress.prefs=read();save();startSession();},change:()=>{const d=read();progress.prefs=d;save();updateCount();for(const l of form.querySelectorAll('.t2k-seg label'))l.classList.toggle('on',l.querySelector('input').checked);form.querySelector('.t2k-range').hidden=d.scope!=='sets';}}},
    h('div',{class:'lesson-heading'},h('div',null,h('div',{class:'eyebrow',text:'TEST YOURSELF'}),h('h2',{text:'Quiz me, as long as I like.'}),h('p',{text:'Sessions never run out. Words you miss are asked more often; words you keep getting right fade back.'}))),
    h('fieldset',null,h('legend',{text:'Which words?'}),
      opts('scope',[['all','All 1,999'],['sets','Study sets…'],['weak','My weak words'],['seen','Words I’ve met']],p.scope),
      h('div',{class:'t2k-range',hidden:p.scope!=='sets'},h('select',{name:'from','aria-label':'From set'},ranges(p.from)),h('span',{text:'to'}),h('select',{name:'to','aria-label':'To set'},ranges(p.to)))),
    h('fieldset',null,h('legend',{text:'Direction'}),opts('dir',[['ru-en','Russian → English'],['en-ru','English → Russian'],['mixed','Mixed']],p.dir)),
    h('fieldset',null,h('legend',{text:'Answer by'}),opts('format',[['choice','Multiple choice'],['type','Typing']],p.format)),
    h('fieldset',null,h('legend',{text:'Session length'}),opts('length',[['0','Endless'],['10','10'],['25','25'],['50','50']],p.length)),
    h('div',{class:'t2k-start'},h('button',{class:'primary',type:'submit',id:'begin',text:'Start testing ↗'}),h('span',{id:'pool-count'})));
  function read(){const f=new FormData(form),g=n=>f.get(n);return {scope:g('scope'),from:+g('from'),to:+g('to'),dir:g('dir'),format:g('format'),length:g('length')};}
  function updateCount(){const n=E.poolFor(WORDS,scopeOf(read()),progress).length;$('#pool-count').textContent=n?`${n.toLocaleString()} words in this test`:'No words match yet — study some first.';$('#begin').disabled=!n;}
  app.append(form);updateCount();
}
const scopeOf=d=>({type:d.scope,from:d.from,to:d.to});

// ---------- Test session ----------
function startSession(scope=null){
  const p=prefs(),pool=E.poolFor(WORDS,scope||scopeOf(p),progress);
  if(!pool.length){toast('No words match that selection.');return;}
  session={pool,scope:scope||scopeOf(p),cfg:p,n:0,correct:0,recent:[],missed:new Map(),q:null,answered:null,done:false,limit:+p.length};
  nextQuestion();render();
}
function nextQuestion(){
  const s=session,w=E.pickWord(s.pool,progress,Math.random,s.recent);
  s.recent.push(w.id);if(s.recent.length>30)s.recent.shift();
  const dir=s.cfg.dir==='mixed'?(Math.random()<.5?'ru-en':'en-ru'):s.cfg.dir;
  s.q=E.makeQuestion(idx,w,dir,s.cfg.format);s.answered=null;
}
function answer(input){
  const s=session;if(s.answered)return;
  const res=E.gradeAnswer(s.q,input),ok=res!=='wrong';
  E.record(progress,s.q.wordId,ok);save();
  s.n++;if(ok)s.correct++;else s.missed.set(s.q.wordId,(s.missed.get(s.q.wordId)||0)+1);
  s.answered={res,input};render();
}
function finish(){session.done=true;render();}
function renderSession(){
  const s=session;
  if(s.done)return renderSummary();
  const q=s.q,a=s.answered,w=idx.byId.get(q.wordId),last=s.limit&&s.n>=s.limit;
  const head=h('div',{class:'quiz-meta'},
    h('span',{text:s.limit?`Question ${Math.min(s.n+(a?0:1),s.limit)} of ${s.limit}`:`Question ${s.n+(a?0:1)}`}),
    h('span',{text:`${s.correct} correct${s.n?` · ${pct(s.correct,s.n)}%`:''}`}),
    h('button',{class:'plain',on:{click:finish},text:s.n?'End & see results ✕':'Cancel ✕'}));
  const prompt=h('div',{class:'t2k-prompt'},
    h('span',{class:'t2k-q-label',text:q.dir==='ru-en'?'What does this mean?':'How do you say this in Russian?'}),
    h('span',{class:'t2k-big',lang:q.promptLang,text:q.prompt}),
    h('span',{class:'t2k-sub',text:posName(q.pos)}));
  const body=[head,h('div',{class:'lesson-progress'},h('div',{style:`width:${s.limit?pct(s.n,s.limit):0}%`})),prompt];
  if(q.format==='choice'){
    body.push(h('div',{class:'quiz-options t2k-options',role:'group','aria-label':'Choices'},q.choices.map((c,i)=>{
      let cls='option';if(a){if(c.correct)cls+=' correct';else if(c.wordId===a.input)cls+=' incorrect';}
      return h('button',{class:cls,type:'button',lang:q.answerLang,disabled:!!a,on:{click:()=>answer(c.wordId)}},h('kbd',{text:i+1}),c.text);})));
  }else{
    const inp=h('input',{type:'text',id:'t2k-input',autocomplete:'off',autocapitalize:'off',autocorrect:'off',spellcheck:'false',lang:q.answerLang,placeholder:q.dir==='ru-en'?'Type the English meaning':'Введите по-русски',value:a?a.input:'',disabled:!!a,
      class:a?(a.res!=='wrong'?'ok':'bad'):null,'aria-label':'Your answer'});
    const kb=h('div',{class:'t2k-kb',hidden:q.dir==='ru-en'||!!a},[...'йцукенгшщзхъфывапролджэячсмитьбюё'].map(c=>h('button',{type:'button',tabindex:'-1',on:{mousedown:e=>e.preventDefault(),click:()=>{inp.setRangeText(c,inp.selectionStart,inp.selectionEnd,'end');inp.focus();}},text:c})));
    body.push(h('form',{class:'t2k-type',on:{submit:e=>{e.preventDefault();if(!a&&inp.value.trim())answer(inp.value);}}},inp,
      a?null:h('button',{class:'primary',type:'submit',text:'Check ↵'}),
      a?null:h('button',{class:'secondary',type:'button',on:{click:()=>answer('')},text:'I don’t know'})),kb);
  }
  if(a){
    const ok=a.res!=='wrong';
    body.push(h('div',{class:'quiz-feedback t2k-feedback '+(ok?'good':'miss')},
      h('strong',{text:a.res==='close'?'Correct — watch the spelling.':ok?'Correct.':'Not quite.'}),' ',
      h('span',null,'Answer: ',h('b',{lang:q.answerLang,text:q.answer}),a.res==='close'&&a.input?` (you typed “${a.input}”)`:''),
      h('span',{class:'t2k-meta',text:` · ${q.dir==='ru-en'?'':ruShow(w)+' · '}word #${w.id}, set ${E.setOf(w.id)}`})));
    body.push(h('button',{class:'primary quiz-next',id:'next',on:{click:()=>last?finish():(nextQuestion(),render())},text:last?'See results ↗':'Next question ↵'}));
  }
  app.append(...body);
  (a?$('#next'):$('#t2k-input'))?.focus({preventScroll:true});
  s.keys=e=>{
    if(a&&e.key==='Enter'&&document.activeElement?.id!=='next'){e.preventDefault();$('#next').click();}
    else if(!a&&q.format==='choice'&&/^[1-4]$/.test(e.key)){const c=q.choices[+e.key-1];if(c)answer(c.wordId);}
  };
}
function renderSummary(){
  const s=session,missed=[...s.missed.keys()].map(id=>idx.byId.get(id));
  app.append(h('div',{class:'t2k-done'},h('div',{class:'eyebrow',text:'SESSION RESULTS'}),
    h('div',{class:'result-score'},s.n?pct(s.correct,s.n):0,h('small',{text:'%'})),
    h('p',{text:s.n?`${s.correct} of ${s.n} correct.`:'No questions answered.'}),
    missed.length?h('div',{class:'result-review'},h('div',{class:'eyebrow',text:'MISSED'}),missed.map(w=>h('div',null,h('span',{lang:'ru',text:ruShow(w)}),h('span',{text:gloss(w)})))):null,
    h('div',{class:'t2k-actions'},
      h('button',{class:'primary',on:{click:()=>startSession(session.scope)},text:'Keep going ↗'}),
      missed.length?h('button',{class:'secondary',on:{click:()=>startSession({type:'ids',ids:missed.map(w=>w.id)})},text:`Practice ${missed.length} missed`}):null,
      h('button',{class:'secondary',on:{click:()=>{session=null;render();}},text:'Change settings'}))));
}
document.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(view==='learn'&&flash?.keys)flash.keys(e);
  else if(view==='test'&&session&&!session.done&&session.keys)session.keys(e);
});

// ---------- Progress ----------
function renderProgress(){
  const s=E.stats(progress,WORDS),bar=(n,c)=>n?h('span',{class:'seg '+c,style:`flex:${n}`,title:`${c}: ${n}`}):null;
  const weak=WORDS.filter(w=>{const r=progress.words[w.id];return r&&r.b<=1&&r.n>=1;}).sort((a,b)=>progress.words[b.id].n-progress.words[a.id].n||a.id-b.id).slice(0,12);
  app.append(
    h('div',{class:'lesson-heading'},h('div',null,h('div',{class:'eyebrow',text:'YOUR PROGRESS'}),h('h2',{text:`${s.mastered} mastered, ${TOTAL-s.new} met, ${s.new} still new`}),
      h('p',{text:'A word is mastered after it has been answered correctly four times in a row; one miss sends it back to the start.'}))),
    h('div',{class:'t2k-bar'},bar(s.mastered,'mastered'),bar(s.familiar,'familiar'),bar(s.learning,'learning'),bar(s.new,'new')),
    h('div',{class:'t2k-legend'},[['mastered','Mastered',s.mastered],['familiar','Familiar',s.familiar],['learning','Learning',s.learning],['new','New',s.new]].map(([c,l,n])=>h('span',null,h('i',{class:'seg '+c}),`${l} ${n}`))),
    h('div',{class:'eyebrow t2k-gap',text:'BY STUDY SET — TAP TO OPEN'}),
    h('div',{class:'t2k-sets'},Array.from({length:SETS},(_,i)=>{
      const n=i+1,ws=setWords(n),st=E.stats(progress,ws),score=(st.mastered*1+st.familiar*.6+st.learning*.25)/ws.length;
      const lvl=st.new===ws.length?'new':score>.8?'mastered':score>.4?'familiar':'learning';
      return h('button',{class:'t2k-set '+lvl,title:`${setLabel(n)} — ${st.mastered} mastered, ${ws.length-st.new} met`,on:{click:()=>{learnSet=n;setView('learn');}}},String(n));})),
    h('div',{class:'eyebrow t2k-gap',text:'WORDS GIVING YOU TROUBLE'}),
    weak.length?h('div',{class:'result-review t2k-trouble'},weak.map(w=>{const r=progress.words[w.id];return h('div',null,h('span',{lang:'ru',text:ruShow(w)}),h('span',{text:`${gloss(w)} · ${r.c}/${r.n}`}));})):h('p',{class:'empty-history',text:'Nothing yet. Words you miss will show up here.'}));
}

// ---------- backup ----------
$('#export').addEventListener('click',()=>{
  const a=h('a',{href:URL.createObjectURL(new Blob([JSON.stringify(progress)],{type:'application/json'})),download:'top2000-progress.json'});
  document.body.append(a);a.click();a.remove();URL.revokeObjectURL(a.href);toast('Progress exported.');
});
$('#restore').addEventListener('click',()=>$('#backup-file').click());
$('#backup-file').addEventListener('change',async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  try{const p=JSON.parse(await f.text());if(!E.validProgress(p))throw 0;progress={prefs:{},...p};save();session=null;flash=null;render();toast('Progress restored.');}
  catch{toast('That file is not a valid Top 2,000 backup.');}
});
$('#reset').addEventListener('click',()=>{
  if(!confirm('Erase all Top 2,000 progress on this device? Export a backup first if unsure.'))return;
  progress=E.emptyProgress();save();session=null;flash=null;render();toast('Progress reset.');
});
render();
