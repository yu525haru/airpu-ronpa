'use strict';
const canvas = document.querySelector('#cutin');
const ctx = canvas.getContext('2d');
let frame;
const words = strikeWordData.map(data => {
 const image = new Image();
 image.src = 'data:image/png;base64,' + data;
 return image;
});
const level = n => n >= 7 ? 4 : n >= 6 ? 3 : n >= 4 ? 2 : n >= 2 ? 1 : 0;
const hitStop = 64;
const strikeClips = new Map();
let strikeBus;
let strikeReady;

function preloadStrikes() {
 if (strikeReady) return strikeReady;
 strikeReady = Promise.resolve().then(async () => {
  const Decoder = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const preload = words.map(image => image.decode());
  if (Decoder) {
   const decoder = new Decoder(1, 1, 44100);
   preload.push(...Object.entries(strikeAudioData).map(async ([key,data]) => {
    const bytes = Uint8Array.from(atob(data), char => char.charCodeAt(0));
    strikeClips.set(key, await decoder.decodeAudioData(bytes.buffer));
   }));
  }
  await Promise.allSettled(preload);
 });
 return strikeReady.catch(() => {});
}
function strikeSound(key) {
 if (muted || !audio || !strikeClips.has(key)) return;
 if (!strikeBus) {
  strikeBus = audio.createGain();
  strikeBus.connect(audio.destination);
 }
 const source = audio.createBufferSource();
 source.buffer = strikeClips.get(key);
 source.connect(strikeBus);
 source.start();
}

const cache=new Map();
function lettering(i,color){
 const key=i+color;
 if(cache.has(key))return cache.get(key);
 const image=words[i];if(!image.naturalWidth)return null;
 const art=document.createElement('canvas');
 art.width=image.naturalWidth;art.height=image.naturalHeight;
 const c=art.getContext('2d');c.drawImage(image,0,0);
 const p=c.getImageData(0,0,art.width,art.height),rgb=color.slice(1).match(/../g).map(v=>parseInt(v,16));
 for(let j=0;j<p.data.length;j+=4)if(p.data[j+1]<124&&p.data[j+3])p.data.set(rgb,j);
 c.putImageData(p,0,0);cache.set(key,art);return art
}
function paint(kind,n,ms){
 const g=ctx,bad=kind==='bad',lie=kind==='lie',lv=level(n),max=lv===4;
 const color=bad?'#ff385c':max?'#ffcf32':lie?'#49faff':'#c7ff22',ink='#0c091b';
 const clamp=x=>Math.min(1,Math.max(0,x)),ease=(d,l)=>1-(1-clamp((ms-d)/l))**4;
 g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,1200,1560);g.setTransform(1.2,0,0,1.2,600,780);
 function poly(c,...p){g.beginPath();g.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)g.lineTo(p[i],p[i+1]);g.closePath();g.fillStyle=c;g.fill()}
 let seed=982;function rnd(){seed=seed*16807%2147483647;return seed/2147483647}
 const impact=bad?150:max?297:lie?91:0;
 const dt=ms<impact?ms:ms-impact;
 const j=Math.exp(-dt/57)*(max?22:12);
 g.translate(j*Math.sin(dt*.25),j*Math.cos(dt*.186));g.rotate(bad?.084:lie?-.042:-.125);
 const travel=ease(-10,136);
 g.save();g.translate((1-travel)*(bad?1:-1)*1600,0);
 const h=(bad?200:lie?185:158)*(1+.12*Math.exp(-dt/48));
 poly(color,-900,-h+36,830,-h-20,730,h-16,-870,h+18);
 poly(ink,-820,-h+54,810,-h-9,720,h-42,-852,h+8);
 for(let i=0;i<102;i++){
  let y=(i%2?-1:1)*(h-22+rnd()*124),x=(rnd()*1900+Math.min(ms,620)*(i%4+1)*1.2)%1900-950;
  let w=rnd()*680;g.globalAlpha=.14+rnd()*.77;
  poly(i%4?color:'#fff',x-w,y,x,y-2-rnd()*8,x+50,y);
 }
 g.restore();
 function word(i,w,ht,x,y,mode,d){
  let v=lettering(i,color);if(!v)return;
  const f=1-ease(d,148),kick=1+.14*Math.exp(-dt/60)*Math.cos(dt*.068);
  for(let half of (f>0?[-1,1]:[1])){
   g.save();g.translate(x,y);g.scale(kick,kick);
   let drift=mode===0?half*1040*f:mode===1?0:Math.sign(mode)*1080*f;
   g.translate(drift,mode===1?half*540*f:0);g.transform(1,0,-.2,1,0,0);
   g.beginPath();g.moveTo(-700,54);g.lineTo(700,-54);g.lineTo(700,half*480);g.lineTo(-700,half*480);g.closePath();if(f>0)g.clip();
   if(f<.9){
    for(let [t,opacity] of [[34,.15],[12,.42],[0,1]]){
     g.globalAlpha=opacity;g.drawImage(v,-w/2+Math.sign(drift)*t*(f*4+.18),-ht/2+t*.21,w,ht)
    }
   }
   g.restore()
  }
 }
 if(bad){word(2,505,139,-138,-98,-1,-15);word(3,825,217,28,67,2,108)}
 else if(lie)word(1,755,266,0,0,1,-16);
 else word(0,895,210,0,0,0,-31);
 if(!bad&&n>1){
  g.save();g.translate(15,-h-77);g.transform(1,0,-.2,1,0,0);g.globalAlpha=ease(60,95);
  g.fillStyle=ink;g.fillRect(-168,-35,336,69);g.fillStyle=color;g.font='italic 1000 51px Arial,sans-serif';g.textAlign='center';g.fillText(n===stats.targets&&n>1?'MAX × '+n:n+' COMBO',0,18);g.restore()
 }
 for(let k=0;k<(max?3:lie||bad||lv>1?2:1);k++){
  const elapsed=ms-[0,bad?150:lie?91:150,297][k],f=clamp(elapsed/139);
  if(f<=0||f>=1)continue;
  g.save();g.rotate(k===1?.24:-.08);g.translate((f*2-1)*910*(bad?-1:1),0);g.shadowBlur=18;g.shadowColor=color;
  poly('#fff',-890,1,-14,-6,0,-100,15,-5,890,0,14,5,0,100,-13,5);g.restore()
 }
 if(max&&ms>297&&ms<392){g.globalAlpha=(392-ms)/190;g.fillStyle='#ffde6c';g.fillRect(-800,-700,1600,1400);g.globalAlpha=1}
}

function playCutin(kind,n,reduced){
 cancelAnimationFrame(frame);
 const start=performance.now();
 canvas.setAttribute('aria-label',kind==='bad'?'お前がエアプ！':kind==='lie'?'嘘乙！':'エアプ乙！');
 function loop(){
  if($('#effect').hidden)return;
  const ms=reduced?1050:performance.now()-start;
  paint(kind,n,ms);
  if(ms<1050)frame=requestAnimationFrame(loop);
 }
 loop();
}

