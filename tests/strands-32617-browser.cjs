// 3.26.17 : Strands (Venus Theory) réel : vélocité → filtre, bouton d'activation, 11 presets
const fs=require('fs'),path=require('path'),http=require('http');const{chromium}=require((process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES||process.env.NM)+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www'),LIB=process.env.STRANDS||'/tmp/strands.dslibrary';
if(!fs.existsSync(LIB)){console.log('SKIP Strands absent');process.exit(0);}
const server=http.createServer((req,res)=>{let u=decodeURIComponent(req.url.split('?')[0]);if(u==='/lib'){res.setHeader('Content-Type','application/octet-stream');return fs.createReadStream(LIB).pipe(res);}if(u==='/')u='/index.html';const f=path.join(www,u);if(!f.startsWith(www)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.statusCode=404;return res.end();}res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':f.endsWith('.css')?'text/css':'application/octet-stream');res.end(fs.readFileSync(f));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--js-flags=--max-old-space-size=4096']});const page=await browser.newPage();let fail=0;
await page.goto('http://127.0.0.1:'+server.address().port+'/index.html');await page.waitForTimeout(1500);
const r=await page.evaluate(async()=>{const imp=await import('/js/bank-import.js'),a=await import('/js/audio.js'),P=await import('/js/inst-presets.js');
 const blob=await (await fetch('/lib')).blob(),file=new File([blob],'VT - Strands.dslibrary');const res=await imp.installAnyBank(file);
 const ins=res.meta.instruments,I=ins[0],e=res.meta.manifest[I.sample].regions;
 const pick=ins.find(i=>/Long Bow Solo/.test(i.nom))||I;const reg=res.meta.manifest[pick.sample].regions;const mid=reg[Math.floor(reg.length/2)].root;
 const render=async(v,vel)=>{a.setTrackControls('tstr',v);const out=await a.renderOffline([{inst:pick.id,midi:mid,beat:0,dur:3,vel,opts:{bus:'tstr'}}],60,4,44100,null,{raw:true,mastering:[]}),d=out.getChannelData(0);let e1=0,e2=0;for(let i=44100;i<3*44100;i++){e1+=d[i]*d[i];const df=d[i]-d[i-1];e2+=df*df;}return {rms:Math.sqrt(e1/88200),bright:e2/(e1||1)};};
 const fv=pick.controls.find(c=>c.kind==='fvel');const soft=await render(null,.2),hard=await render(null,1),softOff=await render(fv?{[fv.id]:0}:null,.2);a.setTrackControls('tstr',null);
 if(P.presetsFor(pick.controls,{}).length!==7)throw Error('préréglages Strands');
 const dfx=res.meta.manifest[pick.sample].dfx;if(!dfx?.chain?.some(x=>x.type==='conv'))throw Error('réverbération Strands '+JSON.stringify(dfx));
 return {programs:ins.length,names:ins.map(i=>i.nom),controls:pick.controls.map(c=>c.label+':'+c.d),regions:reg.length,vf:reg[0].vf,soft,hard,softOff};});
console.log(JSON.stringify(r));
const ok=r.programs===11&&r.soft.rms>1e-4&&r.hard.bright>r.soft.bright*1.05&&r.softOff.bright>r.soft.bright*1.05&&r.controls.some(c=>c.startsWith('Filtre selon la vélocité'));
console.log(ok?'PASS Strands réel':'FAIL Strands réel');await browser.close();server.close();process.exit(ok?0:1);})().catch(e=>{console.log('FAIL',e.message);process.exit(1);});


