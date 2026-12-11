// 3.26.22 : « Faire ressortir la mélodie » : effets ajoutés et marqués, déclenchement par la mélodie, projet relu, retrait
const fs=require('fs'),path=require('path'),http=require('http');const{chromium}=require((process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES||process.env.NM)+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www');
const server=http.createServer((req,res)=>{let u=decodeURIComponent(req.url.split('?')[0]);if(u==='/')u='/index.html';const f=path.join(www,u);if(!f.startsWith(www)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.statusCode=404;return res.end();}res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(f));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});const page=await browser.newPage();const errs=[];page.on('pageerror',e=>errs.push(e.message));
await page.goto('http://127.0.0.1:'+server.address().port+'/index.html');await page.waitForTimeout(2000);
const r=await page.evaluate(async()=>{const M=await import('/js/daw/melody-focus.js'),S=await import('/js/daw/song.js'),st=await import('/js/state.js'),pf=await import('/js/daw/projectfile.js'),A=await import('/js/audio.js'),E=await import('/js/daw/engine.js');
 const notes=(m,n=8)=>Array.from({length:n},(_,i)=>({m:m+(i%3),t:i,d:1,v:.8}));
 const I=await import('/js/instruments.js'),pick=re=>I.INSTRUMENTS.find(i=>re.test(i.id+' '+i.nom)&&!i.drum&&!i.hits)?.id||I.INSTRUMENTS[0].id;
 st.update(p=>{const s=S.emptySong(null);const mk=(id,re,m)=>{const t=S.newTrack(pick(re),id);t.id=id;t.clips=[S.newClip(0,8,notes(m))];return t;};const mel=mk('mel',/flû|flute/i,76);mel.fx=[{id:'fxu',type:'reverb',on:true,params:{size:2,tone:.5,pre:20,mix:.2}}];s.tracks=[mel,mk('pad',/violon|cordes/i,67),mk('bas',/contreb|basse/i,36)];p.song=s;});
 let plan;st.update(p=>{plan=M.applyMelodyFocus(p.song,'mel');});
 const song=st.state.project.song,fx=Object.fromEntries(song.tracks.map(t=>[t.id,t.fx.map(f=>f.id.slice(0,3)+':'+f.type)]));
 const pad=song.tracks.find(t=>t.id==='pad').fx,bass=song.tracks.find(t=>t.id==='bas').fx[0].params;
 const round=pf.parseProject(new TextDecoder().decode(pf.projectBytes(st.state.project)));const kept=round.song.tracks.every(t=>t.fx.some(M.isMelodyFx));
 // les effets se construisent et la lecture tourne
 A.ensureAudio();E.syncBuses(song);
 const again=(()=>{let n;st.update(p=>{M.applyMelodyFocus(p.song,'mel');n=p.song.tracks.reduce((a,t)=>a+t.fx.filter(M.isMelodyFx).length,0);});return n;})();
 let removed;st.update(p=>{removed=M.removeMelodyFocus(p.song);});const left=st.state.project.song.tracks.find(t=>t.id==='mel').fx.map(f=>f.id);
 return {fx,presence:plan.presence,padSource:pad.find(f=>f.type==='studiocomp')?.params.source,padCut:pad[0].params.g3,bassLowcut:bass.lowcut,kept,again,removed,left};});
console.log(JSON.stringify(r),errs.slice(0,3));
const ok=r.padSource==='mel'&&r.padCut<0&&!r.bassLowcut&&r.kept&&r.again===r.removed&&r.left.join()==='fxu'&&!errs.length;
console.log(ok?'PASS faire ressortir la mélodie':'FAIL faire ressortir la mélodie');await browser.close();server.close();process.exit(ok?0:1);})().catch(e=>{console.log('FAIL',e.message);process.exit(1);});


