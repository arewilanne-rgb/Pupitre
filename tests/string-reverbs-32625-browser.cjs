// 3.26.25 : salles de cordes : chaque préréglage et chaque recette se construit et rend une traîne propre
const fs=require('fs'),path=require('path'),http=require('http');const{chromium}=require((process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES||process.env.NM)+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www');
const server=http.createServer((req,res)=>{let u=decodeURIComponent(req.url.split('?')[0]);if(u==='/')u='/index.html';const f=path.join(www,u);if(!f.startsWith(www)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.statusCode=404;return res.end();}res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(f));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});const page=await browser.newPage();
await page.goto('http://127.0.0.1:'+server.address().port+'/index.html');await page.waitForTimeout(1500);
const r=await page.evaluate(async()=>{const F=await import('/js/fxrack.js'),PR=await import('/js/fx-presets.js'),S=await import('/js/fx-studio.js');
 const run=async chain=>{const c=new OfflineAudioContext(2,44100*8,44100);let node=c.createGain();const src=c.createBufferSource(),b=c.createBuffer(1,44100,44100),d=b.getChannelData(0);let sd=3;for(let i=0;i<44100;i++){sd=(sd*16807)%2147483647;d[i]=(sd/1073741823-1)*.3*Math.sin(Math.PI*i/44100);}src.buffer=b;src.connect(node);
  for(const [type,p] of chain){const params={...F.defaultParams(type),...p};if(type==='spaceverb')await S.prepareStudioReverb(c,params);const fx=F.createEffect(c,type,params,{bpm:()=>100,sidechain:()=>null,origin:()=>0});node.connect(fx.input);node=fx.output;}
  node.connect(c.destination);src.start(.05);const out=await c.startRendering(),L=out.getChannelData(0);let peak=0,tail=0;for(let i=0;i<L.length;i++)peak=Math.max(peak,Math.abs(L[i]));for(let i=Math.floor(1.4*44100);i<2*44100;i++)tail+=L[i]*L[i];return {peak:+peak.toFixed(3),tail:+tail.toFixed(6)};};
 const out={};for(const p of PR.effectPresets('spaceverb').filter(x=>x.id.startsWith('strings-')))out[p.name]=await run([['spaceverb',p.params]]);
 const halo=PR.effectPresets('abyss').find(x=>x.id==='strings-halo');out[halo.name]=await run([['abyss',halo.params]]);
 return out;});
console.log(JSON.stringify(r));const v=Object.values(r);const ok=v.length===7&&v.every(x=>x.peak>0.02&&x.peak<2&&x.tail>0);console.log(ok?'PASS salles de cordes':'FAIL salles de cordes');await browser.close();server.close();process.exit(ok?0:1);})().catch(e=>{console.log('FAIL',e.message);process.exit(1);});


