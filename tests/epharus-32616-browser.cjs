// 3.26.16 : Epharus (Venus Theory) réel : molette → bouton d'interface, filtre de couche + enveloppe, 10 presets
const fs=require('fs'),path=require('path'),http=require('http');const{chromium}=require((process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES||process.env.NM)+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www'),LIB=process.env.EPHARUS||'/tmp/epharus.dslibrary';
if(!fs.existsSync(LIB)){console.log('SKIP Epharus absent');process.exit(0);}
const server=http.createServer((req,res)=>{let u=decodeURIComponent(req.url.split('?')[0]);if(u==='/lib'){res.setHeader('Content-Type','application/octet-stream');return fs.createReadStream(LIB).pipe(res);}if(u==='/')u='/index.html';const f=path.join(www,u);if(!f.startsWith(www)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.statusCode=404;return res.end();}res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':f.endsWith('.css')?'text/css':'application/octet-stream');res.end(fs.readFileSync(f));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--js-flags=--max-old-space-size=4096']});const page=await browser.newPage();let fail=0;
await page.goto('http://127.0.0.1:'+server.address().port+'/index.html');await page.waitForTimeout(1500);
const r=await page.evaluate(async()=>{const imp=await import('/js/bank-import.js'),a=await import('/js/audio.js'),P=await import('/js/inst-presets.js');
 const blob=await (await fetch('/lib')).blob(),file=new File([blob],'VT - Epharus.dslibrary');const res=await imp.installAnyBank(file);
 const ins=res.meta.instruments,I=ins[0],e=res.meta.manifest[I.sample].regions;
 const render=async(v,secs=7)=>{a.setTrackControls('teph',v);const out=await a.renderOffline([{inst:I.id,midi:62,beat:0,dur:secs-1,vel:.8,opts:{bus:'teph'}}],60,secs,44100,null,{raw:true,mastering:[]}),d=out.getChannelData(0);const win=(s0,s1)=>{let e1=0,e2=0;for(let i=Math.floor(s0*44100)+1;i<s1*44100;i++){e1+=d[i]*d[i];const df=d[i]-d[i-1];e2+=df*df;}return {rms:Math.sqrt(e1/((s1-s0)*44100)),bright:e2/(e1||1)};};return {early:win(.3,1.3),late:win(4.5,5.5)};};
 const def=await render(null),closed=await render({c11:0}),open=await render({c11:0,c5:1});a.setTrackControls('teph',null);
 const dfx=res.meta.manifest[I.sample].dfx,fxc=I.controls.filter(c=>c.kind==='fx');
 const tailE=async v=>{a.setTrackControls('teph2',v);const out=await a.renderOffline([{inst:I.id,midi:62,beat:0,dur:1,vel:.8,opts:{bus:'teph2'}}],60,1,44100,null,{raw:true,mastering:[]}),d=out.getChannelData(0);let e=0;const s0=Math.floor(4.5*44100);for(let i=s0;i<Math.min(d.length,s0+44100);i++)e+=d[i]*d[i];return {e,len:d.length/44100};};
 const wetT=await tailE(Object.fromEntries(fxc.map(c=>[c.id,1]))),dryT=await tailE(Object.fromEntries(fxc.map(c=>[c.id,0])));a.setTrackControls('teph2',null);
 return {dfx,fxc:fxc.map(c=>c.label+':'+c.d),wetT,dryT,programs:ins.length,names:ins.map(i=>i.nom).slice(0,3),controls:I.controls.map(c=>c.label),presets:P.presetsFor(I.controls,{}).map(p=>p.name),regions:e.length,fenv:e[0].fenv,ftab:!!e[0].ftab,def,closed,open,notices:(res.meta.notices||[]).length};});
console.log(JSON.stringify(r));
const ok=r.dfx?.chain?.some(x=>x.type==='conv'&&x.irId)&&r.fxc.length>=3&&r.wetT.e>r.dryT.e*3&&r.programs===10&&r.presets.length===6&&r.def.early.rms>1e-4&&r.def.late.bright>r.closed.late.bright*1.3&&r.open.late.bright>r.closed.late.bright*1.3;
console.log(ok?'PASS Epharus réel':'FAIL Epharus réel');await browser.close();server.close();process.exit(ok?0:1);})().catch(e=>{console.log('FAIL',e.message);process.exit(1);});


