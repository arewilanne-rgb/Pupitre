// 3.26.19 : tous les rythmes de départ se posent sans erreur dans chaque mesure (4/4, 3/4, 2/4, 5/4, 6/8, 12/8)
const fs=require('fs'),path=require('path'),http=require('http');const{chromium}=require((process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES||process.env.NM)+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www');
const server=http.createServer((req,res)=>{let u=decodeURIComponent(req.url.split('?')[0]);if(u==='/')u='/index.html';const f=path.join(www,u);if(!f.startsWith(www)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.statusCode=404;return res.end();}res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(f));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});const page=await browser.newPage();
await page.goto('http://127.0.0.1:'+server.address().port+'/index.html');await page.waitForTimeout(1500);
const r=await page.evaluate(async()=>{const R=await import('/js/daw/rhythm.js'),S=await import('/js/daw/song.js'),I=await import('/js/instruments.js');
 const kit=I.INSTRUMENTS.find(i=>i.drumNames)?.id,out={};
 for(const m of ['4/4','3/4','2/4','5/4','6/8','12/8']){S.syncMeter({meter:m});const st=R.stylesForMeter();let ok=0,err=[];for(const s of st){try{const p=R.applyStyle(R.emptyPattern(kit),s,kit);if(R.patternNotes(p)>0&&R.totalSteps(p)===R.stepsPerBar(4)*p.bars)ok++;else err.push(s.id);}catch(e){err.push(s.id+':'+e.message);}}out[m]={kind:R.meterKind(),styles:st.length,ok,err};}
 S.syncMeter({meter:'4/4'});return {kit,out,total:R.RHYTHM_STYLES.length};});
console.log(JSON.stringify(r));const ok=Object.values(r.out).every(x=>x.styles>=5&&x.err.length===0);console.log(ok?'PASS rythmes de départ':'FAIL rythmes de départ');await browser.close();server.close();process.exit(ok?0:1);})().catch(e=>{console.log('FAIL',e.message);process.exit(1);});


