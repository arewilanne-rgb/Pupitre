// 3.26.31 : écho Decent calé sur le tempo (musical_time) : converti (table 0…20 de Decent), réglable, temps au tempo
const fs=require('fs'),path=require('path'),http=require('http');const{chromium}=require((process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES||process.env.NM)+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www'),fixture=fs.readFileSync(path.join(__dirname,'fixtures/strands-ensemble.dspreset'),'utf8');
const server=http.createServer((req,res)=>{let u=decodeURIComponent(req.url.split('?')[0]);if(u==='/')u='/index.html';const f=path.join(www,u);if(!f.startsWith(www)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.statusCode=404;return res.end();}res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(f));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto('http://127.0.0.1:'+server.address().port+'/index.html');await page.waitForTimeout(1200);
const r=await page.evaluate(async(text0)=>{const D=await import('/js/decent.js'),X=await import('/js/dfx-runtime.js'),IP=await import('/js/inst-presets.js');const out={};
 const variant=(t,wet,idx)=>t.replace(/delayTime="[^"]*"/,`delayTime="${idx}"`).replace(/(type="delay"[^>]*?)wetLevel="[^"]*"/,`$1wetLevel="${wet}"`).replace(/(parameterName="Delay Amt"[^>]*?)value="[^"]*"/,`$1value="${wet}"`);
 for(const [idx,beats] of [[13,1],[12,.75],[7,.25],[10,.5],[19,4]]){const st=D.staticDecent(variant(text0,.21,idx),{});const d=st.fx.find(e=>e.type==='delay');out['i'+idx]=d&&Math.abs(d.beats-beats)<1e-9&&Math.abs(d.wet-.21)<1e-6;}
 const st=D.staticDecent(variant(text0,.21,13),{});out.note=/calé sur le tempo du morceau/.test(st.note?.text||'');out.echo=st.controls.find(c=>c.label==='Écho')||null;
 // moteur : temps d'écho = noires × 60 / tempo, et suit un changement de tempo
 let bpm=90;X.setDfxTempo(()=>bpm);const c=new OfflineAudioContext(2,48000,48000),dest=c.createGain();dest.connect(c.destination);
 const g=X.createDecentFx(c,dest,st.fx.map(e=>e.type==='conv'?{...e,mix:0}:e),[],st.controls,{});
 const delays=[];const orig=c.createDelay.bind(c);out.t90=null;
 // lire le temps : rendu d'une impulsion, premier écho
 const src=c.createBufferSource(),b=c.createBuffer(1,64,48000);b.getChannelData(0)[0]=1;src.buffer=b;src.connect(g.input);src.start(0);const o=await c.startRendering(),L=o.getChannelData(0);
 let first=-1;for(let i=200;i<L.length;i++)if(Math.abs(L[i])>.05){first=i;break;}out.echoMs=Math.round(first/48);
 bpm=120;out.retime=typeof g.retime==='function';
 out.presets=IP.presetsFor(st.controls).map(p=>p.name);
 return out;},fixture);
console.log(JSON.stringify(r));
const ok=['i13','i12','i7','i10','i19'].every(k=>r[k])&&r.note&&r.echo&&r.echo.fx&&/* 3.29.39 : stereoOffset=0,02 retire 10 ms à gauche (documentation Decent) */Math.abs(r.echoMs-657)<=3&&r.retime&&r.presets.includes('Écho de film')&&!errors.length;
console.log(ok?'PASS écho calé sur le tempo':'FAIL écho calé sur le tempo',errors);await browser.close();server.close();process.exit(ok?0:1);})().catch(e=>{console.log('FAIL',e.message);process.exit(1);});


