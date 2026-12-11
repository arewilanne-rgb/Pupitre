// 3.26.27 : échos de musique de film : chaque préréglage rend des répétitions propres, retirées pendant les notes
const fs=require('fs'),path=require('path'),http=require('http');const{chromium}=require((process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES||process.env.NM)+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www');
const server=http.createServer((req,res)=>{let u=decodeURIComponent(req.url.split('?')[0]);if(u==='/')u='/index.html';const f=path.join(www,u);if(!f.startsWith(www)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.statusCode=404;return res.end();}res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(f));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto('http://127.0.0.1:'+server.address().port+'/index.html');await page.waitForTimeout(1500);
const r=await page.evaluate(async()=>{const F=await import('/js/fxrack.js'),PR=await import('/js/fx-presets.js');
 // une note de 0,3 s, puis du silence : énergie pendant la note (sec + écho retiré) et après (répétitions)
 const run=async(type,p,sustain=false)=>{const sr=44100,c=new OfflineAudioContext(2,sr*8,sr),src=c.createBufferSource(),n=sustain?sr*3:Math.floor(sr*.3),b=c.createBuffer(1,n,sr),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=.3*Math.sin(2*Math.PI*440*i/sr)*Math.min(1,i/400,(n-i)/400);src.buffer=b;
  const fx=F.createEffect(c,type,{...F.defaultParams(type),...p},{bpm:()=>90,sidechain:()=>null,origin:()=>0});src.connect(fx.input);fx.output.connect(c.destination);src.start(.05);const out=await c.startRendering(),L=out.getChannelData(0),R=out.getChannelData(1);
  let peak=0,after=0,nan=false;for(let i=0;i<L.length;i++){if(!Number.isFinite(L[i])||!Number.isFinite(R[i]))nan=true;peak=Math.max(peak,Math.abs(L[i]),Math.abs(R[i]));}const a0=Math.floor((sustain?3.1:.4)*sr);for(let i=a0;i<a0+sr*5;i++)after+=L[i]*L[i]+R[i]*R[i];return {peak:+peak.toFixed(3),after:+after.toFixed(4),nan};};
 const out={};const ids=['epic-wide','epic-ostinato','horn-call','trailer-hit','emotion','adagio-echo','piano-memory','choir-halo','dream'];
 for(const p of PR.effectPresets('studiodelay').filter(x=>ids.includes(x.id)))out[p.name]=await run('studiodelay',p.params);
 const nos=PR.effectPresets('echo').find(x=>x.id==='nostalgia');out[nos.name]=await run('echo',nos.params);
 // retrait pendant les notes : sur une note tenue, l'écho « Émotion » (10 dB) doit être plus discret que sans retrait
 const emo=PR.effectPresets('studiodelay').find(x=>x.id==='emotion').params;
 const held=async duck=>{const sr=44100,c=new OfflineAudioContext(2,sr*4,sr),src=c.createBufferSource(),b=c.createBuffer(1,sr*3,sr),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=.3*Math.sin(2*Math.PI*440*i/sr);src.buffer=b;const fx=F.createEffect(c,'studiodelay',{...F.defaultParams('studiodelay'),...emo,duck,mix:1},{bpm:()=>90,sidechain:()=>null,origin:()=>0});src.connect(fx.input);fx.output.connect(c.destination);src.start(0);const L=(await c.startRendering()).getChannelData(0);let e=0;for(let i=sr*1.5;i<sr*2.8;i++)e+=L[i]*L[i];return e;};
 out.duckDb=+(10*Math.log10((await held(10))/(await held(0)))).toFixed(1);
 return out;});
console.log(JSON.stringify(r));const v=Object.entries(r).filter(([k])=>k!=='duckDb').map(([,x])=>x);
const ok=v.length===10&&v.every(x=>!x.nan&&x.peak>0.05&&x.peak<1.2&&x.after>0.5)&&r.duckDb<-4&&!errors.length;
console.log(ok?'PASS échos de film':'FAIL échos de film',errors);await browser.close();server.close();process.exit(ok?0:1);})().catch(e=>{console.log('FAIL',e.message);process.exit(1);});


