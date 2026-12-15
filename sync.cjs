// questions/*.json と mock.json から chat.json と offline.js を作り直す。Node.js がなければ sync.ps1 を使う。
const fs=require('node:fs');
process.chdir(__dirname);
const read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^﻿/,''));
const KINDS=['air','lie','fact','claim'];
function check(b){
 if(!b.id||!b.title||!Array.isArray(b.lines))return 'id・title・lines';
 if(b.lines.length<2||b.lines.length>6)return '行数は2〜6';
 const all=[...(b.setup||[]),...b.lines];
 for(const l of all){
  if(![0,1,2].includes(l[0])||typeof l[1]!=='string'||!l[1])return '発言の形式';
  if(l.length>2&&!KINDS.includes(l[3]))return '種別 '+l[3];
  if(l[3]!=='claim'&&l.length>2&&!l[2])return '解説がない';
 }
 if((b.setup||[]).some(l=>l[3]!=='claim'))return 'setup は claim のみ';
 const ans=b.lines.filter(l=>l[3]==='air'||l[3]==='lie');
 if(ans.length>1)return '論破対象が複数';
 if(ans[0]?.[3]==='lie'&&!(b.setup||[]).length&&!b.lines.slice(0,b.lines.indexOf(ans[0])).some(l=>l[3]==='claim'))return '嘘の前に claim がない';
 return '';
}
const chat={},ids=new Set();
for(const f of fs.readdirSync('questions').filter(f=>f.endsWith('.json')).sort())chat[f.slice(0,-5)]=read('questions/'+f);
const mock=read('mock.json');
for(const b of [...Object.values(chat).flat(),...mock]){
 const err=check(b)||(ids.has(b.id)?'ID重複':'');
 if(err)throw Error(b.id+': '+err);
 ids.add(b.id);
}
fs.writeFileSync('chat.json',JSON.stringify(chat)+'\n');
fs.writeFileSync('offline.js','window.offlineChat='+JSON.stringify(chat)+';\nwindow.offlineMock='+JSON.stringify(mock)+';\n');
console.log('通常',Object.values(chat).flat().length,'試作',mock.length);
