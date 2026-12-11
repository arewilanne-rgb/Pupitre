// 3.26.30 : tempo dessiné (tracé → points progressifs simplifiés) et respiration en fin de phrase
const fs=require('fs'),path=require('path'),http=require('http');const{chromium}=require((process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES||process.env.NM)+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www');
const server=http.createServer((req,res)=>{let u=decodeURIComponent(req.url.split('?')[0]);if(u==='/')u='/index.html';const f=path.join(www,u);if(!f.startsWith(www)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.statusCode=404;return res.end();}res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':f.endsWith('.css')?'text/css':'application/octet-stream');res.end(fs.readFileSync(f));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});const page=await browser.newPage({viewport:{width:1200,height:800}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto('http://127.0.0.1:'+server.address().port+'/index.html');await page.waitForTimeout(1500);
const r=await page.evaluate(async()=>{const st=await import('/js/state.js'),S=await import('/js/daw/song.js'),TC=await import('/js/daw/tempo-curve.js'),TU=await import('/js/daw/tempo-curve-ui.js'),T=await import('/js/daw/tempo.js'),PF=await import('/js/daw/projectfile.js');const out={};
 // mélodie en 4 phrases de 4 mesures séparées par des silences
 st.update(pr=>{pr.bpm=80;const s=S.emptySong(null);s.bars=16;const t=S.newTrack('vln1','Violons I');const ns=[];for(let ph=0;ph<4;ph++)for(let i=0;i<14;i++)ns.push({m:72+(i%5),t:ph*16+i,d:1,v:.7});t.clips=[S.newClip(0,64,ns)];s.tracks=[t];pr.song=s;});
 out.starts=TC.phraseStarts(st.state.project.song);
 const br=TC.breathTempo(st.state.project.song,80,.08);out.breath=br.length;
 st.update(pr=>{pr.song.tempo=TC.withTempo(pr.song,br);});
 const pts=T.tempoPoints(st.state.project.song,80),map=T.timeMap(pts);out.slow=+T.tempoAt(pts,16-.05).toFixed(1);out.atempo=T.tempoAt(pts,16.01);out.before=T.tempoAt(pts,13);
 out.longer=+(map.bt(64)-64*60/80).toFixed(3);
 // fichier projet : points fractionnaires acceptés
 const txt=new TextDecoder().decode(PF.projectBytes(st.state.project));out.file=PF.parseProject(txt).song.tempo.length;
 // tracé : accelerando de 80 à 120 sur tout le morceau, dessiné dans la zone
 const host=document.createElement('div');host.style.width='900px';document.body.append(host);let redraws=0;
 host.append(...TU.tempoCurveSection(()=>{redraws++;}).filter(Boolean));const svg=host.querySelector('svg.tempo-draw'),R=svg.getBoundingClientRect();
 const ev=(type,x,y)=>svg.dispatchEvent(new PointerEvent(type,{clientX:R.left+x*R.width,clientY:R.top+y*R.height,pointerId:1,bubbles:true}));
 ev('pointerdown',.0,.6);for(let i=1;i<=40;i++)ev('pointermove',i/40,.6-.35*i/40);ev('pointerup',1,.25);
 const s2=st.state.project.song;out.drawn=(s2.tempo||[]).filter(x=>x.drawn).length;out.breathLeft=(s2.tempo||[]).filter(x=>x.breath).length;
 const p2=T.tempoPoints(s2,st.state.project.bpm);out.startBpm=st.state.project.bpm;out.endBpm=Math.round(T.tempoAt(p2,63));out.redraws=redraws;
 out.monotonic=Array.from({length:60},(_,i)=>T.tempoAt(p2,i+1)).every((v,i,a)=>!i||v>=a[i-1]-0.7);
 return out;});
console.log(JSON.stringify(r));
const ok=r.starts.length===3&&r.breath===9&&r.slow<r.before&&r.slow>=r.before*0.9&&r.atempo===r.before&&r.longer>0&&r.file===9&&r.drawn>=1&&r.drawn<=250&&r.breathLeft===0&&r.endBpm>r.startBpm+15&&r.monotonic&&r.redraws===1&&!errors.length;
console.log(ok?'PASS tempo dessiné et respiration':'FAIL tempo dessiné et respiration',errors);await browser.close();server.close();process.exit(ok?0:1);})().catch(e=>{console.log('FAIL',e.message);process.exit(1);});


