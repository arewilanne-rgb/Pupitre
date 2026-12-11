// 3.26.30 : historique visible (description des étapes, retour à une étape), assistant d'orchestration anti-boue
const fs=require('fs'),path=require('path'),http=require('http');const{chromium}=require((process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES||process.env.NM)+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www');
const server=http.createServer((req,res)=>{let u=decodeURIComponent(req.url.split('?')[0]);if(u==='/')u='/index.html';const f=path.join(www,u);if(!f.startsWith(www)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.statusCode=404;return res.end();}res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':f.endsWith('.css')?'text/css':'application/octet-stream');res.end(fs.readFileSync(f));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto('http://127.0.0.1:'+server.address().port+'/index.html');await page.waitForTimeout(1500);
const r=await page.evaluate(async()=>{const st=await import('/js/state.js'),S=await import('/js/daw/song.js'),O=await import('/js/daw/orchestra-check.js'),HU=await import('/js/daw/history-ui.js'),OU=await import('/js/daw/orchestra-ui.js');const out={};
 // morceau boueux : 4 tenues entre Do3 et Sol4, tierce dans le grave, alto qui couvre la mélodie, cor hors tessiture
 const hold=(ms,bars=4)=>Array.from({length:bars},(_,b)=>ms.map(m=>({m,t:b*4,d:4,v:.6}))).flat();
 st.update(pr=>{const s=S.emptySong(null);s.bars=8;
  const mel=S.newTrack('vln1','Violons I');mel.clips=[S.newClip(0,32,Array.from({length:28},(_,i)=>({m:[72,74,76,77][i%4],t:i,d:1,v:.8})))];
  const a=S.newTrack('vla','Altos');a.clips=[S.newClip(0,32,hold([60,64],8).concat(hold([73],8)))];
  const c=S.newTrack('vc','Violoncelles');c.clips=[S.newClip(0,32,hold([55],8))];
  const n=S.newTrack('nappe','Nappe');n.clips=[S.newClip(0,32,hold([52,57,62],8))];
  const p=S.newTrack('piano','Piano');p.clips=[S.newClip(0,32,hold([50,59],8))];
  const b=S.newTrack('cb','Contrebasses');b.clips=[S.newClip(0,32,hold([36,40],8))];
  const hn=S.newTrack('cor','Cors');hn.clips=[S.newClip(0,8,[{m:100,t:0,d:2,v:.7},{m:28,t:2,d:2,v:.7}])];
  s.tracks=[mel,a,c,n,p,b,hn];pr.song=s;});
 const res=O.orchestraCheck(st.state.project.song);out.levels=res.issues.map(i=>i.level+':'+(i.fix?.kind||'-'));out.map=res.map.length;
 const w=()=>new Promise(r=>setTimeout(r,520));await w();const mud=res.issues.find(i=>i.level==='boue'&&i.fix);if(mud){st.update(pr=>O.applyOrchestraFix(pr,mud.fix));}await w();
 const fold=res.issues.find(i=>i.fix?.kind==='fold');if(fold)st.update(pr=>O.applyOrchestraFix(pr,fold.fix));await w();
 const after=O.orchestraCheck(st.state.project.song);out.after=after.issues.map(i=>i.level+':'+(i.fix?.kind||'-'));
 const hn=st.state.project.song.tracks.find(t=>t.name==='Cors');out.horn=hn.clips[0].notes.map(n=>n.m);
 // historique : étapes décrites, retour en arrière et rétablissement
 const H=st.historySteps(10);out.steps=H.done.map(s=>HU.describeStep(s.before,s.after));
 const n=st.travel(2);out.travelled=n;out.undone=st.historySteps(10).undone.length;st.travel(-2);out.redone=st.historySteps(10).undone.length;
 OU.openOrchestraCheck();await new Promise(r=>setTimeout(r,200));out.sheet=!!document.querySelector('.orch-map');document.querySelector('.sheet-close,.sheet .close')?.click();
 HU.openHistory();await new Promise(r=>setTimeout(r,200));out.histButtons=document.querySelectorAll('.hist-step').length;
 return out;});
console.log(JSON.stringify(r,null,1));
const ok=r.levels.some(l=>l.startsWith('boue:octave'))&&r.levels.includes('conflit:fold')&&r.levels.some(l=>l.startsWith('attention'))&&!r.after.includes('conflit:fold')&&r.horn.every(m=>m>=40&&m<=80)&&r.steps.length>=3&&r.travelled===2&&r.undone===2&&r.redone===0&&r.sheet&&r.histButtons>=3&&!errors.length;
console.log(ok?'PASS orchestration et historique':'FAIL orchestration et historique',errors);await browser.close();server.close();process.exit(ok?0:1);})().catch(e=>{console.log('FAIL',e.message);process.exit(1);});


