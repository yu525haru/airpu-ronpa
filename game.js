'use strict';
const $ = s => document.querySelector(s);
const feed = $('#feed'), lines = $('#lines'), next = $('#next'), dialog = $('dialog');
const members=[
 {name:'鯖缶＠MIX休止中',bio:'元録音係。もち子の初ライブの音源を徹夜で直した。今も「音、小さくない？」の一言で機材の話が朝まで続く。',
  counter:'「で、どこが間違い？ 具体的に。」'},
 {name:'もち子୨୧',bio:'元ボーカル。学祭で一度だけアンコールが起きた話を今もする。褒められると消したはずの音源が出てくる。',
  counter:'「え、ちゃんと聞いてた？笑」'},
 {name:'タイチ🍻',bio:'新歓の二次会から入部した後輩。アニメはだいたい主題歌しか知らない。卒業後も全員の休みを合わせられる唯一の男。',
  counter:'「今のは合ってるってｗ」'}
];
const names=members.map(m=>m.name);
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
options('#duration',[0.5,1,1.5,2,2.5,3,4,5],' 秒',2.5);
let blocks,deck,rows=[],idx,stats,phase='loading',clock,audio,muted=false;
let automatic=true,held=null,guardUntil=0,previous=[],notice;
// 新着直前に狙っていた座標が別の発言になった場合は、採点せず再タップを待つ。
function protectTap(e,row){
 if(performance.now()>guardUntil)return false;
 return previous.some(({r,box})=>r!==row && e.clientX>=box.left-4 && e.clientX<=box.right+4 &&
   e.clientY>=box.top-4 && e.clientY<=box.bottom+4);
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
// タップ → ヒットストップ解除 → 得点の順で、音を一つの時計に予約する。
const hitStop=85;
let noiseBuffer;
function hitSound(lie,combo){
 if(muted)return;
 initAudio();
 if(!audio)return;
 try{
  const now=audio.currentTime,impact=hitStop/1000;
  const step=Math.min(combo-1,5);
  const root=(lie?293.66:392)*2**([0,2,4,5,7,9][step]/12);
  function play(source,delay,length,level,attack=.003){
   const t=now+delay,amp=audio.createGain();
   amp.gain.setValueAtTime(0,t);
   amp.gain.linearRampToValueAtTime(level,t+attack);
   amp.gain.exponentialRampToValueAtTime(.0001,t+length);
   source.connect(amp).connect(audio.destination);
   source.start(t);source.stop(t+length);
  }
  function note(type,from,to,delay,length,level,slide=.035){
   const osc=audio.createOscillator();
   osc.type=type;
   osc.frequency.setValueAtTime(from,now+delay);
   osc.frequency.exponentialRampToValueAtTime(to,now+delay+slide);
   play(osc,delay,length,level);
  }
  if(!noiseBuffer){
   noiseBuffer=audio.createBuffer(1,Math.ceil(audio.sampleRate*.16),audio.sampleRate);
   const samples=noiseBuffer.getChannelData(0);
   for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
  }
  function crack(delay,level){
   const snap=audio.createBufferSource();
   snap.buffer=noiseBuffer;
   play(snap,delay,.135,level,.001);
  }
  crack(0,.12);
  if(lie){
   note('triangle',650,145,0,.18,.26);
   note('sine',215,87,0,.19,.22);
  }else{
   note('triangle',430,1680,0,.18,.15,.075);
   note('sine',990,1980,.035,.12,.08,.054);
  }
  crack(impact,.19);
  note('sine',lie?260:330,lie?58:76,impact,.36,.35,.073);
  note('triangle',lie?480:750,lie?122:184,impact,.21,.19,.048);
  // 嘘は二打目で和音、エアプは上昇音。コンボで音階と余韻を足す。
  const notes=lie?[[0,1],[0,1.5],[.103,2]]:[[0,1],[.053,1.5],[.104,2]];
  if(combo>=2)notes.push([.159,2.5]);
  if(combo>=4)notes.push([.212,3]);
  for(const [offset,ratio] of notes){
   const f=root*ratio,t=impact+.012+offset;
   note('triangle',f*.98,f,t,.34,.106/Math.sqrt(ratio),.009);
   note('sine',f*2,f*2,t,.22,.036/ratio);
   note('sine',f,f,t+.098,.27,.027/ratio);
  }
 }catch{ /* 効果音が使えない端末でも判定は進める */ }
}
$('#sound').onclick=()=>{
 muted=!muted;$('#sound').setAttribute('aria-pressed',String(!muted));
 if(!muted){initAudio();tone(640,990,.2)}
};
function reset(){
 clearTimeout(clock);clearTimeout(notice);held=null;guardUntil=0;previous=[];
 rows=[];idx=0;stats={score:0,combo:0,best:0,life:3,hits:0,miss:0,wrong:0};
 lines.replaceChildren();$('#results').hidden=true;
 hud();
}
function hud(){
 $('#score').textContent=String(stats.score).padStart(6,'0');
 $('#combo').textContent=stats.combo;
 $('#life').innerHTML=[0,1,2].map(n=>`<svg viewBox="0 0 13 11"><path fill="${stats.life>n?'#ff6599':'#514762'}" d="M2 0h3v1h1v1h1V1h1V0h3v1h2v5h-2v2H9v2H7v1H6v-1H4V8H2V6H0V1h2Z"/></svg>`).join('');
 $('#life').setAttribute('aria-label',stats.life+'/3');
}
function append([who,msg,answer,kind='air']){
 const node=document.createElement('article');
 node.className='row user'+who;
 node.innerHTML=portrait(who)+'<div><div class="name">'+names[who]+'</div><button class="bubble" disabled></button></div>';
 const button=node.querySelector('button');
 button.textContent=msg;
 const row={node,button,who,answer,kind};
 let blocked=false;
 button.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0||phase!=='play'||!available(row))return;
  blocked=protectTap(e,row);
  held={id:e.pointerId};
  clearTimeout(clock);
 };
 button.onclick=e=>{
  if(e.detail && blocked){
   blocked=false;
   $('#hint').textContent='誤タップ防止中・狙った発言をもう一度タップ';
   clearTimeout(notice);
   notice=setTimeout(()=>{if(phase==='play')refresh()},1050);
   return;
  }
  judge(row);
 };
 lines.append(node);rows.push(row);
}
function welcome(){
 reset();phase='ready';
 lines.innerHTML='<div class="intro">'+$('.logo').outerHTML+'今日</div>';
 append([2,'ここ全員古参ってマジ？ｗ']);
 append([1,'知ったかしてる人いそう笑']);
 append([0,'じゃあ怪しい発言をタップで論破。']);
 $('#hint').innerHTML='嘘・知ったかをタップ！ <em>誤射3回で終了</em>';
 $('#typing').textContent='3人がオンライン';
 next.textContent='チャットに参加する';next.disabled=false;
}
function shuffle(order){
 for(let i=order.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1));
  [order[i],order[j]]=[order[j],order[i]];
 }
 return order;
}
// 正誤違いの会話や同じ題材を一度のプレイに重ねない。
const families=[
 ['mhp01','mhp02'],['gold47','gold48'],['gold01','gold02','gold03','gold04'],
 ['gold05','gold06','gold08'],['gold37','gold38'],['meme20','meme26'],
 ['meme21','meme24'],['meme10','otaku2601','otaku2602'],['animeDeathNote','otaku2612'],
 ['otaku2624','otaku2625'],['gold09','meme13']
];
const family=id=>families.find(g=>g.includes(id))?.[0]||id;
let lastRound=new Set();
function drawRound(){
 const lies=Math.random()<.5?1:2;
 const quota={air:7-lies,lie:lies,pass:3};
 const pool=shuffle(blocks.filter(b=>b.pack));
 const used=new Set(),picked=[],counts={};
 // 直前の回を避け、同ジャンルは原則3問まで。
 for(const relaxed of [false,true]){
  for(const b of pool){
   const key=family(b.id),type=b.lines.find(l=>l[3])?.[3]||'pass';
   if(used.has(key)||!quota[type])continue;
   if(!relaxed&&(lastRound.has(key)||counts[b.pack]>=3))continue;
   used.add(key);picked.push(b);quota[type]--;
   counts[b.pack]=(counts[b.pack]||0)+1;
  }
  if(picked.length===10)break;
 }
 lastRound=used;
 return shuffle(picked);
}
function start(){
 initAudio();reset();
 const id=$('#block').value;
 const order=id?blocks.filter(b=>b.id===id):drawRound();
 deck=order.flatMap(b=>b.lines);
 phase='play';next.className='playing';
 advance();
}
function visible(r){
 const a=r.button.getBoundingClientRect(),b=feed.getBoundingClientRect();
 return a.bottom>b.top+Math.min(24,a.height/2) && a.top<b.bottom;
}
function available(r){
 return !r.done && rows.indexOf(r)>=rows.length-Number($('#limit').value) && visible(r);
}
function expire(r){
 if(!r.done && r.answer){stats.miss++;stats.combo=0}
 r.done=true;r.node.classList.add('old');r.button.disabled=true;
}
function refresh(){
 clearTimeout(notice);
 feed.scrollTop=feed.scrollHeight;
 for(const r of rows){
  if(!r.done && !available(r))expire(r);
  r.button.disabled=r.done||phase!=='play'||dialog.open;
 }
 hud();
 const more=idx<deck.length;
 $('#hint').innerHTML=more?'画面内の直近 <em>'+$('#limit').value+'件</em> までタップ可能':'最後のチャンス！ 怪しい発言をタップ';
 $('#auto').hidden=false;
 $('#auto').textContent=automatic?'自動 ON':'自動 OFF';
 $('#auto').setAttribute('aria-pressed',String(automatic));
 $('#typing').innerHTML=more?names[deck[idx][0]]+' が入力中 <i></i><i></i><i></i>':'会話が終了した';
 next.textContent=more?(automatic?'早送り':'次の発言'):'結果を見る';
 next.disabled=phase!=='play';
}
function schedule(){
 clearTimeout(clock);
 if(phase!=='play'||dialog.open||document.hidden||held||!automatic)return;
 const ms=idx===deck.length?5000:Math.min(3000,1500+deck[idx-1][1].length*38);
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
function burst(button,lie,combo){
 const b=button.getBoundingClientRect(),m=$('main').getBoundingClientRect();
 const count=14+Math.min(combo,5)*3;
 for(let i=0;i<count;i++){
  const s=document.createElement('i'),ang=i*Math.PI*2/count;
  s.className='shard';
  s.style.left=b.left-m.left+b.width/2+'px';s.style.top=b.top-m.top+b.height/2+'px';
  const distance=88+(i*53)%160;
  s.style.setProperty('--x',Math.cos(ang)*distance+'px');
  s.style.setProperty('--y',Math.sin(ang)*distance+'px');
  s.style.background=i%3===0?'white':lie?'#5ff3ff':'var(--lime)';
  $('main').append(s);s.onanimationend=()=>s.remove();
 }
 button.animate([{transform:'scale(1.1)'},{transform:'scale(.1)',opacity:0},{opacity:0},{opacity:1}],360);
}
function judge(r){
 if(phase!=='play'||dialog.open||!available(r))return;
 clearTimeout(clock);phase='effect';r.done=true;
 next.disabled=true;$('#settings').disabled=true;
 const ok=!!r.answer,lie=r.kind==='lie',fx=$('#effect'),reason=$('#reason');
 const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 fx.className=ok?(lie?'lie':'air'):'bad';
 $('#banner').textContent=ok?(lie?'嘘乙！':'エアプ乙！'):'お前がエアプ';
 const label=document.createElement('b');
 if(ok){
  stats.hits++;stats.combo++;stats.best=Math.max(stats.best,stats.combo);
  const points=1000+200*(stats.combo-1);
  stats.score+=points;
  hitSound(lie,stats.combo);
  if(stats.combo>=3)fx.classList.add('hot');
  label.textContent='+'+points;
  if(stats.combo>1){
   const chain=document.createElement('span');
   chain.textContent=stats.combo+' COMBO';
   label.append(chain);
  }
  reason.replaceChildren(label,r.answer);
 }else{
  stats.wrong++;stats.combo=0;stats.life--;
  label.textContent=names[r.who]+'　信用度 −1';
  reason.replaceChildren(label,members[r.who].counter);
  tone(250,76,.45,0,'square');
 }
 if(!reduced)r.button.style.transform='scale(.94)';
 if(ok)r.button.style.background=lie?'#5ff3ff':'var(--lime)';
 setTimeout(()=>{
  r.button.style.transform='';r.button.style.background='';
  r.node.classList.add(ok?'hit':'wrong');
  if(ok&&lie)r.node.classList.add('lie');
  if(ok&&!reduced){
   burst(r.button,lie,stats.combo);
   $('#score').animate([{color:lie?'#5ff3ff':'#cdff46',scale:'1.28'},{color:'white',scale:'1'}],420);
  }
  if(!reduced)$('main').classList.add(lie&&ok?'thump':'shake');
  fx.hidden=false;hud();
  setTimeout(()=>{
   $('main').classList.remove('shake','thump');fx.hidden=true;$('#settings').disabled=false;
   if(stats.life===0)return finish();
   phase='play';refresh();schedule();
  },Number($('#duration').value)*1000);
 },hitStop);
}
function finish(){
 clearTimeout(clock);phase='end';
 rows.forEach(expire);
 const {hits,wrong,miss,score,best,life}=stats,total=hits+wrong+miss;
 const title=!life?'追放されたエアプ':!miss&&!wrong?(hits?'インターネット長老':'沈黙の賢者'):hits>=5?'古参の番人':hits>=2?'スレの常連':'半年ROM専';
 const results=$('#results');
 results.innerHTML='<small>'+(life?'会話終了':'信用度ゼロ・強制退会')+' ／ オタク称号</small><h2>'+title+'</h2><strong>'+score+' pt</strong><dl></dl><button>リトライ</button>';
 for(const [key,val] of Object.entries({'論破数（エアプ＋嘘）':hits,'見逃し数':miss,'誤射数':wrong,'正答率':total?Math.round(100*hits/total)+'%':'—','最大コンボ':best})){
  results.querySelector('dl').insertAdjacentHTML('beforeend','<div><dt>'+key+'</dt><dd>'+val+'</dd></div>');
 }
 results.querySelector('button').onclick=start;results.hidden=false;
 results.insertAdjacentHTML('beforeend','<button class="debug">デバッグ設定</button>');
 results.querySelector('.debug').onclick=()=>$('#settings').click();
}
next.onclick=()=>phase==='ready'?start():advance();
$('#settings').onclick=()=>showPanel(false);
dialog.onclose=()=>{
 if(dialog.returnValue==='restart')start();
 else if(phase==='play'){refresh();schedule()}
};
window.addEventListener('resize',()=>{if(phase==='play')refresh()});
document.addEventListener('visibilitychange',schedule);
async function boot(){
 next.disabled=true;
 try{
  const live=location.protocol==='file:'?window.offlineChat:await (await fetch('./chat.json',{cache:'no-store'})).json();
  blocks=live.concat(window.offlineMock);
  const labels={anime:'アニメ',daily26:'日常',gold:'ニコニコ',meme:'ミーム',monhan:'モンハン',otaku26:'オタク文化'};
  blocks.forEach(b=>$('#block').add(new Option('【'+(b.pack?labels[b.pack]||b.pack:'試作')+'】'+b.title+' ('+b.id+')',b.id)));
  welcome();
 }catch(e){$('#hint').textContent='会話データの読み込み失敗。ファイルの配置を確認';console.error(e)}
}
boot();
