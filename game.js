'use strict';
const $ = s => document.querySelector(s);
const feed = $('#feed'), lines = $('#lines'), next = $('#next'), dialog = $('dialog'), stage = $('#stage'), link = $('#link');
const members=[
 {name:'鯖缶＠MIX休止中',bio:'元録音係。もち子の初ライブの音源を徹夜で直した。今も「音、小さくない？」の一言で機材の話が朝まで続く。',
  counter:'「で、どこが間違い？ 具体的に。」'},
 {name:'もち子୨୧',bio:'元ボーカル。学祭で一度だけアンコールが起きた話を今もする。褒められると消したはずの音源が出てくる。',
  counter:'「え、ちゃんと聞いてた？笑」'},
 {name:'タイチ🍻',bio:'新歓の二次会から入部した後輩。アニメはだいたい主題歌しか知らない。卒業後も全員の休みを合わせられる唯一の男。',
  counter:'「今のは合ってるってｗ」'}
];
const names=members.map(m=>m.name);
const PACKS={anime:'アニメ',daily26:'日常',gold:'ニコニコ',meme:'ミーム',monhan:'モンハン',otaku26:'オタク文化',imas26:'アイマス',net10:'ネット・日常'};
const ANSWER=new Set(['air','lie']);
function portrait(i){
 return '<span aria-hidden="true" class="face person'+i+'"></span>';
}
$('#roster').innerHTML=members.map((m,i)=>'<article>'+portrait(i)+'<div><b>'+m.name+'</b><p>'+m.bio+'</p></div></article>').join('');
function showPanel(profiles){
 if(phase==='effect'||held)return;
 clearTimeout(clock);
 $('#profiles').hidden=!profiles;
 $('#tuning').hidden=profiles;
 dialog.returnValue='';
 dialog.showModal();
}
$('#members').onclick=()=>showPanel(true);
function options(id,values,unit,initial){
 const el=$(id);
 for(const v of values) el.add(new Option(v+unit,v));
 el.value=initial;
}
options('#speed',[0.5,0.75,1,1.25,1.5,2,3],' 倍',1);
options('#limit',[1,2,3,4,5,6,7,8],' 件',5);
options('#duration',[0.5,0.75,1,1.5,2],' 倍',1);
const reduced=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const fxScale=()=>Number($('#duration').value);

let blocks,order,deck,rows=[],idx,stats,phase='loading',clock,audio,muted=false;
let automatic=true,held=null,guardUntil=0,previous=[],notice,mode='random',dailyKey='',skipEffect=null;

// ---------- 入力 ----------
function inside(e,box){
 return e.clientX>=box.left-4&&e.clientX<=box.right+4&&e.clientY>=box.top-4&&e.clientY<=box.bottom+4;
}
// 新着で吹き出しが押し上げられた直後は、押す直前にその位置にあった発言を狙いとみなす。
function retarget(e,row){
 if(performance.now()>guardUntil)return row;
 const hit=previous.find(({r,box})=>r!==row&&!r.done&&inside(e,box));
 return hit?hit.r:row;
}
function release(e){
 if(!held||e.pointerId!==held.id)return;
 held=null;schedule();
}
window.addEventListener('pointerup',release);
window.addEventListener('pointercancel',release);
window.addEventListener('blur',()=>{held=null;schedule()});
$('#auto').onclick=()=>{
 if(phase!=='play')return;
 automatic=!automatic;
 refresh();schedule();
};

// ---------- 音 ----------
function initAudio(){
 try{
  audio ??= new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});
  if(audio.state==='suspended') audio.resume().catch(()=>{});
 }catch{}
}
function tone(hz,end,length,delay=0,type='sine'){
 if(!audio||muted)return;
 const osc=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime+delay;
 osc.type=type;
 osc.frequency.setValueAtTime(hz,t);
 osc.frequency.exponentialRampToValueAtTime(end,t+length);
 gain.gain.setValueAtTime(type==='sine'?.09:.05,t);
 gain.gain.exponentialRampToValueAtTime(.0001,t+length);
 osc.connect(gain).connect(audio.destination);
 osc.start(t);osc.stop(t+length);
}
$('#sound').onclick=()=>{
 muted=!muted;if(strikeBus)strikeBus.gain.value=muted?0:1;$('#sound').setAttribute('aria-pressed',String(!muted));
 if(!muted){initAudio();tone(640,990,.2)}
};

// ---------- 乱数・抽選 ----------
function seeded(text){
 let h=1779033703^text.length;
 for(const c of text){h=Math.imul(h^c.charCodeAt(0),3432918353);h=h<<13|h>>>19}
 let a=h>>>0;
 return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
}
function today(){
 return new Date(Date.now()+9*3600e3).toISOString().slice(0,10);
}
function shuffle(list,r=Math.random){
 for(let i=list.length-1;i>0;i--){
  const j=Math.floor(r()*(i+1));
  [list[i],list[j]]=[list[j],list[i]];
 }
 return list;
}
// 正誤違いの会話や同じ題材を一度のプレイに重ねない。
const families=[
 ['mhp01','mhp02'],['gold47','gold48'],['gold01','gold02','gold03','gold04'],
 ['gold05','gold06','gold08'],['gold37','gold38'],['meme20','meme26'],
 ['meme21','meme24'],['meme10','otaku2601','otaku2602'],['animeDeathNote','otaku2612'],
 ['otaku2624','otaku2625'],['gold09','meme13'],['imas2605','imas2606'],['netair2621','netair2622'],
 ['meme03','meme04','meme36']
];
const family=id=>families.find(g=>g.includes(id))?.[0]||id;
const typeOf=b=>b.lines.find(l=>ANSWER.has(l[3]))?.[3]||'pass';
let lastRound=new Set();
// 論破対象は毎回6〜8問。残りはスルー回。
function drawRound(r,avoid){
 const n=6+Math.floor(r()*3);
 const lies=n===8&&r()<.35?3:r()<.5?1:2;
 const quota={air:n-lies,lie:lies,pass:10-n};
 const pool=shuffle(blocks.filter(b=>b.pack),r);
 const used=new Set(),picked=[],counts={};
 for(const relaxed of [false,true]){
  for(const b of pool){
   const key=family(b.id),type=typeOf(b);
   if(used.has(key)||!quota[type])continue;
   if(!relaxed&&((avoid&&lastRound.has(key))||counts[b.pack]>=3))continue;
   used.add(key);picked.push(b);quota[type]--;
   counts[b.pack]=(counts[b.pack]||0)+1;
  }
  if(picked.length===10)break;
 }
 if(avoid)lastRound=used;
 return shuffle(picked,r);
}
// 会話を発言の列にする。前振り（setup）は前の話題の途中に差し込む。
function buildDeck(list,r){
 const chunks=list.map((b,bi)=>b.lines.map(l=>line(l,bi)));
 list.forEach((b,bi)=>{
  for(const l of b.setup||[]){
   const L=line(l,bi);L.setup=true;
   if(bi===0){chunks[0].unshift(L);continue}
   const host=bi>=2&&r()<.5?bi-2:bi-1,c=chunks[host];
   c.splice(1+Math.floor(r()*c.length),0,L);
  }
 });
 const flat=chunks.flat();
 // 嘘は同じ話題で直前の主張（claim）とつなぐ。
 for(const L of flat){
  if(L.kind!=='lie')continue;
  const before=flat.slice(0,flat.indexOf(L)).filter(c=>c.block===L.block&&c.kind==='claim');
  L.claim=before.at(-1)||null;
 }
 return flat;
}
function line([who,text,note='',kind=''],block){
 return {who,text,note,kind,block,row:null};
}

// ---------- 進行 ----------
function reset(){
 clearTimeout(clock);clearTimeout(notice);held=null;guardUntil=0;previous=[];
 rows=[];idx=0;stats={score:0,combo:0,best:0,life:3,hits:0,miss:0,wrong:0};
 lines.replaceChildren();link.replaceChildren();$('#results').hidden=true;
 hud();
}
function hud(){
 $('#score').textContent=String(stats.score).padStart(6,'0');
 $('#combo').textContent=stats.combo;
 $('#life').innerHTML=[0,1,2].map(n=>`<svg viewBox="0 0 13 11"><path fill="${stats.life>n?'#ff6599':'#514762'}" d="M2 0h3v1h1v1h1V1h1V0h3v1h2v5h-2v2H9v2H7v1H6v-1H4V8H2V6H0V1h2Z"/></svg>`).join('');
 $('#life').setAttribute('aria-label',stats.life+'/3');
}
function append(L){
 const node=document.createElement('article');
 node.className='row user'+L.who;
 node.innerHTML=portrait(L.who)+'<div class="body"><div class="name">'+names[L.who]+'</div><button class="bubble" disabled></button></div>';
 const button=node.querySelector('button');
 button.textContent=L.text;
 const row={node,button,L,who:L.who};
 L.row=row;
 if(order)order[L.block].state.shown=true;
 let target=null;
 button.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0||phase!=='play')return;
  target=retarget(e,row);
  if(!available(target)){target=null;return}
  held={id:e.pointerId};
  clearTimeout(clock);
 };
 button.onclick=e=>{
  const t=(e.detail&&target)||row;
  target=null;
  judge(t);
 };
 lines.append(node);rows.push(row);
 return row;
}
// 吹き出しの下に添える一言（解説・反論・見逃し）。
function annotate(row,cls,label,text,extra){
 const note=document.createElement('div');
 note.className='note '+cls;
 const b=document.createElement('b');b.textContent=label;
 note.append(b,document.createTextNode(text));
 if(extra){const q=document.createElement('q');q.textContent=extra;note.append(q)}
 row.node.querySelector('.body').append(note);
}
function welcome(){
 reset();phase='ready';order=null;
 lines.innerHTML='<div class="intro">'+$('.logo').outerHTML+'今日</div>';
 append(line([2,'ここ全員古参ってマジ？ｗ']));
 append(line([1,'知ったかしてる人いそう笑']));
 append(line([0,'知ったかぶりはその発言をタップ。']));
 append(line([0,'前の話と矛盾したら、後の発言をタップ。']));
 $('#hint').innerHTML='エアプ・嘘をタップ！ <em>誤射3回で終了</em>';
 $('#typing').textContent='3人がオンライン';
 next.textContent='チャットに参加する';next.disabled=false;next.className='';
 $('#auto').hidden=true;
 const daily=$('#daily');daily.hidden=false;
 daily.textContent=localStorage.getItem('airpu:daily:'+today())?'今日のお題 ✓':'今日のお題';
}
const MAX_SCORE=10000;
function comboPoints(combo){
 return 1000+200*(combo-1);
}
function prepareScore(list){
 stats.targets=list.filter(b=>typeOf(b)!=='pass').length;
 stats.rawScore=0;
 stats.rawMax=0;
 for(let i=1;i<=stats.targets;i++)stats.rawMax+=comboPoints(i);
}
function awardHit(){
 const previous=stats.score;
 stats.rawScore+=comboPoints(stats.combo);
 // 累計を換算してから差を取ると、端数があっても加点の合計と表示が一致する。
 stats.score=mode==='single'||!stats.rawMax
  ? stats.rawScore
  : Math.round(MAX_SCORE*stats.rawScore/stats.rawMax);
 return stats.score-previous;
}
function start(m=mode){
 initAudio();reset();mode=m;
 const id=$('#block').value;
 let list,r=Math.random;
 if(id){list=blocks.filter(b=>b.id===id);mode='single'}
 else if(mode==='daily'){dailyKey=today();r=seeded('airpu'+dailyKey);list=drawRound(r,false)}
 else list=drawRound(Math.random,true);
 prepareScore(list);
 order=list.map(b=>({b,state:{shown:false,hit:false,miss:false,wrong:0}}));
 deck=buildDeck(list,r);
 phase='play';next.className='playing';$('#daily').hidden=true;
 advance();
}
function visible(r){
 if(!r.node.isConnected)return false;
 const a=r.button.getBoundingClientRect(),b=feed.getBoundingClientRect();
 return a.bottom>b.top+Math.min(24,a.height/2) && a.top<b.bottom;
}
function available(r){
 return !!r&&!r.done && rows.indexOf(r)>=rows.length-Number($('#limit').value) && visible(r);
}
function expire(r){
 if(!r.done && ANSWER.has(r.L.kind)){
  stats.miss++;stats.combo=0;order[r.L.block].state.miss=true;
  r.node.classList.add('missed');
  if(phase!=='end')annotate(r,'miss','見逃し',r.L.note,r.L.kind==='lie'&&r.L.claim?'前の発言：'+r.L.claim.text:'');
 }
 r.done=true;r.node.classList.add('old');r.node.classList.remove('can','edge');r.button.disabled=true;
}
function refresh(){
 clearTimeout(notice);
 feed.scrollTop=feed.scrollHeight;
 const lim=Number($('#limit').value),more=idx<deck.length;
 for(const r of rows){
  if(!r.done && !available(r))expire(r);
  const ok=!r.done&&phase==='play'&&!dialog.open;
  r.button.disabled=!ok;
  r.node.classList.toggle('can',ok);
  // 次の発言で流れる吹き出し
  r.node.classList.toggle('edge',ok&&more&&rows.indexOf(r)===rows.length-lim);
 }
 hud();
 $('#hint').innerHTML=more?'光っている吹き出しをタップ ／ <em>点滅</em>はまもなく流れる':'最後のチャンス！ 怪しい発言をタップ';
 $('#auto').hidden=false;
 $('#auto').textContent=automatic?'自動 ON':'自動 OFF';
 $('#auto').setAttribute('aria-pressed',String(automatic));
 $('#typing').innerHTML=more?names[deck[idx].who]+' が入力中 <i></i><i></i><i></i>':'会話が終了した';
 next.textContent=more?(automatic?'早送り':'次の発言'):'結果を見る';
 next.disabled=phase!=='play';
}
function schedule(){
 clearTimeout(clock);
 if(phase!=='play'||dialog.open||document.hidden||held||!automatic)return;
 const ms=idx===deck.length?5000:Math.min(3000,1500+deck[idx-1].text.length*38);
 clock=setTimeout(()=>advance(true),ms/Number($('#speed').value));
}
function advance(auto=false){
 if(phase!=='play'||dialog.open||held)return;
 clearTimeout(clock);
 if(idx===deck.length)return finish();
 previous=auto?rows.filter(available).map(r=>({r,box:r.button.getBoundingClientRect()})):[];
 guardUntil=auto?performance.now()+320:0;
 append(deck[idx++]);tone(680,940,.11);
 if(rows.length>10){const first=rows.shift();expire(first);first.node.remove()}
 refresh();schedule();
}

// ---------- 判定と演出 ----------
const wait=ms=>new Promise(res=>setTimeout(res,ms));
function judge(r){
 if(phase!=='play'||dialog.open||!available(r))return;
 clearTimeout(clock);phase='effect';r.done=true;held=null;
 next.disabled=true;$('#settings').disabled=true;
 for(const x of rows)x.node.classList.remove('can','edge');
 r.button.disabled=true;
 (ANSWER.has(r.L.kind)?hit(r):wrong(r)).catch(console.error);
}
function resume(){
 $('#settings').disabled=false;
 if(phase!=='effect')return;
 phase='play';refresh();schedule();
}
async function hit(r){
 const L=r.L,lie=L.kind==='lie',kind=lie?'lie':'air';
 stats.hits++;stats.combo++;stats.best=Math.max(stats.best,stats.combo);
 order[L.block].state.hit=true;
 const points=awardHit();
 const big=stats.combo===3||stats.combo===5||stats.combo>=7;
 r.node.classList.add('pop',kind);
 await wait(hitStop);
 r.node.classList.add('hit');
 hud();
 if(!reduced())$('#score').animate([{color:lie?'#5ff3ff':'#cdff46',scale:'1.28'},{color:'white',scale:'1'}],420);
 if(lie){
  await connect(r);
  // 論破済みの前の発言は押せないようにして、誤射を防ぐ。
  const c=L.claim?.row;
  if(c){c.done=true;c.button.disabled=true;c.node.classList.add('claimed')}
 }
 strikeSound(kind+level(stats.combo));
 await cutin(kind,stats.combo,big,points,L.note,lie&&L.claim?'前の発言：「'+L.claim.text+'」':'');
 unlink();
 r.node.classList.remove('pop');
 resume();
}
async function wrong(r){
 stats.wrong++;stats.combo=0;stats.life--;
 order[r.L.block].state.wrong++;
 r.node.classList.add('wrong','shake');
 strikeSound('miss0');tone(300,140,.25,0,'square');
 hud();
 if(!reduced())$('#life').animate([{translate:'0 0',scale:'1.3'},{translate:'-4px 0'},{translate:'4px 0'},{translate:'0 0',scale:'1'}],380);
 const fact=r.L.kind==='fact'?r.L.note:'';
 annotate(r,'counter',names[r.who].replace(/[＠@].*/,'')+'：',members[r.who].counter,fact?'本当：'+fact:'');
 refresh();
 for(const x of rows)x.button.disabled=true;
 await wait(reduced()?300:650*fxScale());
 r.node.classList.remove('shake');
 if(stats.life===0)return finish();
 resume();
}
// 嘘：押した発言から、矛盾する前の発言へ線を引く。
function connect(r){
 const c=r.L.claim?.row;
 if(!c||!visible(c))return Promise.resolve();
 c.node.classList.add('claimed');
 const s=stage.getBoundingClientRect(),a=c.button.getBoundingClientRect(),b=r.button.getBoundingClientRect();
 const x1=a.right-s.left,y1=a.top+a.height/2-s.top,x2=b.right-s.left,y2=b.top+b.height/2-s.top;
 const bx=Math.min(s.width-6,Math.max(x1,x2)+44);
 link.setAttribute('viewBox',`0 0 ${s.width} ${s.height}`);
 link.innerHTML=`<path d="M${x1} ${y1}C${bx} ${y1} ${bx} ${y2} ${x2} ${y2}"/><circle cx="${x1}" cy="${y1}" r="5"/><circle cx="${x2}" cy="${y2}" r="5"/>`;
 link.classList.remove('fade');
 const path=link.querySelector('path'),len=path.getTotalLength();
 if(reduced())return Promise.resolve();
 path.style.strokeDasharray=len;
 path.animate([{strokeDashoffset:-len},{strokeDashoffset:0}],{duration:340*fxScale(),easing:'cubic-bezier(.2,.8,.2,1)',fill:'forwards'});
 tone(900,1500,.3,0,'triangle');
 return wait(420*fxScale());
}
function unlink(){
 link.classList.add('fade');
 setTimeout(()=>{if(link.classList.contains('fade'))link.replaceChildren()},300);
}
// カットインと解説を同時に出す。3・5・7コンボ以上は演出が派手になる。
// 表示時間は解説の長さに合わせ、タップで飛ばせる。
function cutin(kind,n,big,points,note,quote){
 const fx=$('#effect'),reason=$('#reason');
 fx.className=kind+(big?' big':' light')+(n>=7?' finish':'');
 const label=document.createElement('b');
 label.textContent='+'+points;
 if(n>1){const chain=document.createElement('span');chain.textContent=n+' COMBO';label.append(chain)}
 const text=document.createElement('p');text.textContent=note;
 reason.replaceChildren(label,text);
 if(quote){const q=document.createElement('q');q.textContent=quote;reason.append(q)}
 fx.hidden=false;
 playCutin(kind,n,reduced());
 const read=Math.min(4200,1500+(note.length+quote.length*.5)*55);
 const ms=Math.max(big?1250:720,read)*fxScale();
 return new Promise(res=>{
  const done=()=>{clearTimeout(t);skipEffect=null;cancelAnimationFrame(frame);fx.hidden=true;res()};
  const t=setTimeout(done,ms);
  // 出た直後の連打で消えないよう、少し待ってからスキップを受け付ける。
  setTimeout(()=>{if(!fx.hidden)skipEffect=done},350);
 });
}
$('#effect').addEventListener('pointerdown',()=>skipEffect?.());

// ---------- 結果 ----------
const MARK={air:'🟩',lie:'🟦',miss:'⬛',pass:'⬜',wrong:'🟥',none:'▫️'};
function outcome({b,state}){
 if(!state.shown)return 'none';
 if(state.wrong)return 'wrong';
 if(state.hit)return typeOf(b);
 if(state.miss)return 'miss';
 return 'pass';
}
function sources(check=''){
 return check.split(/\s*;\s*|\s+/).filter(s=>/^https?:\/\//.test(s)).slice(0,2);
}
function reviewItem(o){
 const {b}=o,res=outcome(o),li=document.createElement('li');
 li.className='st-'+res;
 const ans=b.lines.find(l=>ANSWER.has(l[3])),fact=b.lines.find(l=>l[3]==='fact');
 const say=l=>names[l[0]].replace(/[＠@୨].*/,'')+'「'+l[1]+'」';
 const label={air:'論破',lie:'論破',miss:'見逃し',pass:'スルー成功',wrong:'誤射あり',none:'未表示'}[res];
 let html='<span class="mark">'+MARK[res]+'</span><div><small>'+label+' ・ '+(typeOf(b)==='pass'?'正しい会話':typeOf(b)==='lie'?'嘘':'エアプ')+'</small><b></b>';
 li.innerHTML=html+'</div>';
 const box=li.querySelector('div');
 box.querySelector('b').textContent=b.title;
 const add=(cls,text)=>{const p=document.createElement('p');p.className=cls;p.textContent=text;box.append(p)};
 if(ans){
  if(ans[3]==='lie'){
   const claim=[...(b.setup||[]),...b.lines.slice(0,b.lines.indexOf(ans))].filter(l=>l[3]==='claim').at(-1);
   if(claim)add('said',say(claim));
  }
  add('said bad',say(ans));
  add('why',ans[2]);
 }else if(fact){
  add('said',say(fact));
  add('why','本当：'+fact[2]);
 }else add('why','誰も間違えていない会話。');
 const src=sources(b.check);
 if(src.length){
  const p=document.createElement('p');p.className='src';
  src.forEach((u,i)=>{const a=document.createElement('a');a.href=u;a.target='_blank';a.rel='noopener';a.textContent='出典'+(src.length>1?i+1:'');p.append(a)});
  box.append(p);
 }
 return li;
}
function titleOf({hits,wrong,miss,life}){
 return !life?'追放されたエアプ':!miss&&!wrong?(hits?'インターネット長老':'沈黙の賢者'):hits>=5?'古参の番人':hits>=2?'スレの常連':'半年ROM専';
}
function finish(){
 clearTimeout(clock);phase='end';
 rows.forEach(expire);
 unlink();
 const {hits,wrong,miss,score,best,life}=stats,total=hits+wrong+miss;
 const title=titleOf(stats);
 const grid=order.map(o=>MARK[outcome(o)]).join('');
 const results=$('#results');
 results.innerHTML='<small>'+(life?'会話終了':'信用度ゼロ・強制退会')+' ／ オタク称号</small><h2 class="stamp"></h2><strong>0 pt</strong><div class="grid"></div><dl></dl><div class="share" hidden></div><button class="retry">リトライ</button><section class="review"><h3>答え合わせ</h3><ol></ol></section><button class="debug">デバッグ設定</button>';
 results.querySelector('h2').textContent=title;
 results.querySelector('.grid').textContent=grid;
 for(const [key,val] of Object.entries({'論破数（エアプ＋嘘）':hits,'見逃し数':miss,'誤射数':wrong,'正答率':total?Math.round(100*hits/total)+'%':'—','最大コンボ':best})){
  results.querySelector('dl').insertAdjacentHTML('beforeend','<div><dt>'+key+'</dt><dd>'+val+'</dd></div>');
 }
 const ol=results.querySelector('ol');
 order.forEach(o=>ol.append(reviewItem(o)));
 if(mode==='daily')dailyShare(results.querySelector('.share'),{title,score,grid,maxScore:MAX_SCORE});
 results.querySelector('.retry').textContent=mode==='daily'?'もう一度（練習）':'リトライ';
 results.querySelector('.retry').onclick=()=>start(mode==='single'?'random':mode);
 results.querySelector('.debug').onclick=()=>$('#settings').click();
 results.hidden=false;results.scrollTop=0;
 countUp(results.querySelector('strong'),score);
}
// スコアを数え上げてから称号のハンコを押す。
function countUp(el,score){
 const stamp=$('#results .stamp');
 if(reduced()){el.textContent=score+' pt';stamp.classList.add('on');return}
 const t0=performance.now(),len=900;
 (function tick(){
  if($('#results').hidden)return;
  const f=Math.min(1,(performance.now()-t0)/len),v=Math.round(score*(1-(1-f)**3));
  el.textContent=v.toLocaleString()+' pt';
  if(f<1){requestAnimationFrame(tick);if(Math.random()<.35)tone(1200,1300,.03)}
  else setTimeout(()=>{stamp.classList.add('on');tone(160,60,.35,0,'triangle');tone(90,45,.4,.02,'square')},180);
 })();
}
function dailyShare(box,now){
 const key='airpu:daily:'+dailyKey;
 let rec=JSON.parse(localStorage.getItem(key)||'null'),first=false;
 if(!rec){rec=now;first=true;try{localStorage.setItem(key,JSON.stringify(rec))}catch{}}
 const url=/^https?:/.test(location.protocol)?location.href.split(/[?#]/)[0]:'';
 const scale=rec.maxScore?' / '+rec.maxScore.toLocaleString():'（旧採点）';
 const text='エアプ論破！ 今日のお題 '+dailyKey+'\n「'+rec.title+'」 '+rec.score.toLocaleString()+'pt'+scale+'\n'+rec.grid+'\n#エアプ論破'+(url?'\n'+url:'');
 box.innerHTML='<p></p><pre></pre><div><button class="copy">結果をコピー</button><a class="post" target="_blank" rel="noopener">Xでポスト</a></div>';
 box.querySelector('p').textContent=first?'今日のお題 '+dailyKey+'（記録しました）':'今日のお題 '+dailyKey+'（2回目以降は練習。シェアは1回目の記録）';
 box.querySelector('pre').textContent=text;
 box.querySelector('.post').href='https://twitter.com/intent/tweet?text='+encodeURIComponent(text);
 box.querySelector('.copy').onclick=async e=>{
  const btn=e.currentTarget;
  try{await navigator.clipboard.writeText(text)}
  catch{const ta=document.createElement('textarea');ta.value=text;document.body.append(ta);ta.select();document.execCommand('copy');ta.remove()}
  btn.textContent='コピーしました';setTimeout(()=>btn.textContent='結果をコピー',1500);
 };
 box.hidden=false;
}

// ---------- 起動 ----------
next.onclick=()=>phase==='ready'?start('random'):advance();
$('#daily').onclick=()=>{if(phase==='ready'){$('#block').value='';start('daily')}};
$('#settings').onclick=()=>showPanel(false);
dialog.onclose=()=>{
 if(dialog.returnValue==='restart')start('random');
 else if(phase==='play'){refresh();schedule()}
};
window.addEventListener('resize',()=>{if(phase==='play')refresh()});
document.addEventListener('visibilitychange',schedule);
function validate(b){
 if(!b.id||!b.title||!Array.isArray(b.lines))return 'id・title・lines';
 if(b.lines.length<2||b.lines.length>6)return '行数は2〜6';
 const all=[...(b.setup||[]),...b.lines];
 for(const l of all){
  if(![0,1,2].includes(l[0])||typeof l[1]!=='string'||!l[1])return '発言の形式';
  if(l.length>2&&!['air','lie','fact','claim'].includes(l[3]))return '種別 '+l[3];
  if(l[3]!=='claim'&&l.length>2&&!l[2])return '解説がない';
 }
 if((b.setup||[]).some(l=>l[3]!=='claim'))return 'setup は claim のみ';
 const ans=b.lines.filter(l=>ANSWER.has(l[3]));
 if(ans.length>1)return '論破対象が複数';
 if(ans[0]?.[3]==='lie'){
  const i=b.lines.indexOf(ans[0]);
  if(!(b.setup||[]).length&&!b.lines.slice(0,i).some(l=>l[3]==='claim'))return '嘘の前に claim がない';
 }
 return '';
}
function normalize(live){
 const list=Array.isArray(live)?live:Object.entries(live).flatMap(([pack,items])=>items.map(b=>({...b,pack})));
 const ids=new Set();
 return list.filter(b=>{
  const err=validate(b)||(ids.has(b.id)?'ID重複':'');
  ids.add(b.id);
  if(err)console.warn('会話データを除外',b.id,err);
  return !err;
 });
}
async function boot(){
 next.disabled=true;
 try{
  const live=location.protocol==='file:'?window.offlineChat:await (await fetch('./chat.json',{cache:'no-store'})).json();
  await preloadStrikes();
  blocks=normalize(live).concat(normalize(window.offlineMock||[]).map(b=>({...b,pack:undefined})));
  blocks.forEach(b=>$('#block').add(new Option('【'+(b.pack?PACKS[b.pack]||b.pack:'試作')+'】'+b.title+' ('+b.id+')',b.id)));
  welcome();
 }catch(e){$('#hint').textContent='会話データの読み込み失敗。ファイルの配置を確認';console.error(e)}
}
boot();
