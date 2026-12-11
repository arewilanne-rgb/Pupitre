// 3.26.30 : accompagnement préparé automatiquement : pistes non modifiées calculées au repos, piste modifiée en direct,
// substitution à l'écoute, invalidation dès qu'une piste préparée change, rendu de fond en pause pendant la lecture
const fs=require('fs'),path=require('path'),http=require('http');const{chromium}=require((process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES||process.env.NM)+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www');
const server=http.createServer((req,res)=>{let u=decodeURIComponent(req.url.split('?')[0]);if(u==='/')u='/index.html';const f=path.join(www,u);if(!f.startsWith(www)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.statusCode=404;return res.end();}res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':f.endsWith('.css')?'text/css':'application/octet-stream');res.end(fs.readFileSync(f));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--autoplay-policy=no-user-gesture-required']});const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto('http://127.0.0.1:'+server.address().port+'/index.html');await page.waitForTimeout(1500);
const r=await page.evaluate(async()=>{const A=await import('/js/audio.js'),st=await import('/js/state.js'),E=await import('/js/daw/engine.js'),S=await import('/js/daw/song.js'),AP=await import('/js/daw/autoprep.js'),AC=await import('/js/daw/audioclip.js');const wait=ms=>new Promise(r=>setTimeout(r,ms));const out={};
 A.setEngine('synth');AP.initAutoPrep({context:()=>({bpm:st.state.project.bpm}),enabled:()=>true});
 const mk=(inst,name,base)=>{const t=S.newTrack(inst,name);t.clips=[S.newClip(0,16,Array.from({length:8},(_,i)=>({m:base+(i%3)*4,t:i*2,d:2,v:.7})))];return t;};
 st.update(pr=>{pr.bpm=90;const s=S.emptySong(null);s.bars=4;s.tracks=[mk('vc','Vc',48),mk('vla','Alt',55),mk('fl','Fl',72)];pr.song=s;});
 await wait(600);const flId=st.state.project.song.tracks[2].id;
 st.update(pr=>{pr.song.tracks[2].clips[0].notes[0].v=.8;});   // la flûte devient la piste en direct
 await wait(9000);out.state=AP.autoPrepState();out.stats={...AP.autoPrepStats};
 const L=E.listenSong(st.state.project.song);out.listen=L.__listen;out.listenTracks=L.tracks.map(t=>t.id==='__backing'?'backing':t.name);
 // niveau : rendu de l'écoute préparée contre le rendu en direct (mêmes pistes)
 const render=async song=>{const ev=S.songEvents(song).concat(AC.audioEvents(song,90));const b=await A.renderOffline(ev,90,16,48000,null,{mastering:[],raw:true});let e=0;for(let c=0;c<2;c++){const d=b.getChannelData(c);for(let i=0;i<d.length;i++)e+=d[i]*d[i];}return e;};
 const eLive=await render(st.state.project.song),eBack=await render(L);out.levelDb=+(10*Math.log10(eBack/eLive)).toFixed(2);
 await E.playSong(st.state.project.song,90,0);await wait(700);out.playing=A.transport.playing;E.stopSong();
 // modifier une piste préparée : l'accompagnement ne sert plus, tout repasse en direct
 st.update(pr=>{pr.song.tracks[0].clips[0].notes[0].m=50;});out.after=E.listenSong(st.state.project.song).__listen||'live';
 // rendu de fond en pause : 2 s de pause demandées
 let hold=true;setTimeout(()=>{hold=false;},2000);const t0=performance.now();await A.renderOffline([{inst:'vc',midi:48,beat:0,dur:8,vel:.7,opts:{bus:'x'}}],60,12,48000,null,{mastering:[],raw:true,yieldWhile:()=>hold});out.yieldMs=Math.round(performance.now()-t0);
 return out;});
console.log(JSON.stringify(r));
const ok=r.state.ready&&r.state.tracks===2&&r.listen==='backing'&&r.listenTracks.length===2&&r.listenTracks.includes('backing')&&r.listenTracks.includes('Fl')&&Math.abs(r.levelDb)<1.5&&r.playing&&r.after!=='backing'&&r.yieldMs>=1900&&!errors.length;
console.log(ok?'PASS accompagnement préparé':'FAIL accompagnement préparé',errors);await browser.close();server.close();process.exit(ok?0:1);})().catch(e=>{console.log('FAIL',e.message);process.exit(1);});


