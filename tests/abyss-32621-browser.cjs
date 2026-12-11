// 3.26.21 : « Espace infini » : traîne qui suit la durée, stable (gel compris), préréglages valides, coût de calcul
const fs=require('fs'),path=require('path'),http=require('http');const{chromium}=require((process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES||process.env.NM)+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www');
const server=http.createServer((req,res)=>{let u=decodeURIComponent(req.url.split('?')[0]);if(u==='/')u='/index.html';const f=path.join(www,u);if(!f.startsWith(www)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.statusCode=404;return res.end();}res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(f));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});const page=await browser.newPage();
await page.goto('http://127.0.0.1:'+server.address().port+'/index.html');await page.waitForTimeout(1200);
const r=await page.evaluate(async()=>{const F=await import('/js/fxrack.js'),PR=await import('/js/fx-presets.js');
 const run=async(params,secs=12)=>{const c=new OfflineAudioContext(2,44100*secs,44100),fx=F.createEffect(c,'abyss',{...params,mix:1},{bpm:()=>120});const b=c.createBuffer(1,4410,44100),d=b.getChannelData(0);let sd=7;for(let i=0;i<4410;i++){sd=(sd*16807)%2147483647;d[i]=(sd/1073741823-1)*(1-i/4410)*.7;}const s=c.createBufferSource();s.buffer=b;s.connect(fx.input);fx.output.connect(c.destination);s.start(.05);const t0=performance.now(),out=await c.startRendering(),ms=performance.now()-t0;const L=out.getChannelData(0),R=out.getChannelData(1);const e=(a,z)=>{let q=0;for(let i=Math.floor(a*44100);i<z*44100;i++)q+=L[i]*L[i]+R[i]*R[i];return q;};let peak=0;for(let i=0;i<L.length;i++)peak=Math.max(peak,Math.abs(L[i]),Math.abs(R[i]));let corr=0,ll=0,rr=0;for(let i=44100;i<3*44100;i++){corr+=L[i]*R[i];ll+=L[i]*L[i];rr+=R[i]*R[i];}return {early:e(.2,1),late:e(5,6),end:e(10,11),peak,ms,corr:corr/Math.sqrt(ll*rr||1)};};
 const short=await run({decay:1}),long=await run({decay:20}),frozen=await run({decay:60}),echo=await run({mode:'écho cosmique',decay:6,density:.2});
 const presets=PR.effectPresets('abyss');const pres=[];for(const p of presets){const x=await run(p.params,4);pres.push([p.name,+x.peak.toFixed(3)]);}
 return {short,long,frozen,echo,presets:pres};});
console.log(JSON.stringify(r));
const ok=r.long.late>r.short.late*100&&r.frozen.end>r.frozen.early*.01&&r.frozen.peak<4&&r.long.peak<4&&Math.abs(r.long.corr)<.7&&r.presets.length>=10&&r.presets.every(p=>p[1]>1e-4&&p[1]<4)&&r.long.ms<12000;
console.log(ok?'PASS Espace infini':'FAIL Espace infini');await browser.close();server.close();process.exit(ok?0:1);})().catch(e=>{console.log('FAIL',e.message);process.exit(1);});


