// 3.26.27 : garde de stabilité : coupures mesurées en mode Automatique (Android) → tampon 170 ms à l'arrêt, retenu ;
// déjà à 170 ms → lecture légère ; « Automatique » choisi à la main → retour à 100 ms
const fs=require('fs'),path=require('path'),http=require('http');const{chromium}=require((process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES||process.env.NM)+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www');
const server=http.createServer((req,res)=>{let u=decodeURIComponent(req.url.split('?')[0]);if(u==='/')u='/index.html';const f=path.join(www,u);if(!f.startsWith(www)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.statusCode=404;return res.end();}res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(f));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--autoplay-policy=no-user-gesture-required']});const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto('http://127.0.0.1:'+server.address().port+'/index.html');await page.waitForTimeout(1500);
const r=await page.evaluate(async()=>{const A=await import('/js/audio.js'),st=await import('/js/state.js'),E=await import('/js/daw/engine.js'),S=await import('/js/daw/song.js');const wait=ms=>new Promise(r=>setTimeout(r,ms));const out={};A.setEngine('synth');
 const fake=c=>{const box={n:0};Object.defineProperty(c,'playbackStats',{configurable:true,get:()=>({underrunDuration:box.n*.01,underrunEvents:box.n,totalDuration:10,averageLatency:.1,minimumLatency:.1,maximumLatency:.1})});return box;};
 let events=0;document.addEventListener('audio-stable',()=>events++);
 st.update(pr=>{const s=S.emptySong(null);const t=S.newTrack('vc','Vc');t.clips=[S.newClip(0,8,[{m:48,t:0,d:4,v:.8},{m:55,t:4,d:4,v:.8}])];s.tracks=[t];s.bars=8;pr.song=s;});
 const play=async()=>{await E.playSong(st.state.project.song,st.state.project.bpm,0);await wait(300);};
 A.configureOutput({platform:'android',mode:'auto',autoStable:false});let c=A.ensureAudio();out.start=A.outputInfo().requestedLatencyHint;
 let box=fake(c);await play();A.playbackHealthForTests();box.n=1;A.playbackHealthForTests();out.oneGlitch=A.outputInfo().autoStable;
 box.n=3;A.playbackHealthForTests();await wait(300);out.during={auto:A.outputInfo().autoStable,hint:A.outputInfo().requestedLatencyHint,playing:A.transport.playing,events,saved:st.state.settings.autoStable===true};
 E.stopSong();await wait(600);out.voicesAtCheck=A.activeVoices();A.playbackHealthForTests();await wait(150);out.afterStop=A.outputInfo().requestedLatencyHint;
 // déjà à 170 ms : de nouvelles coupures allègent la lecture
 c=A.ensureAudio();box=fake(c);A.setLightPlayback('off');A.setLightPlayback('auto');await play();A.playbackHealthForTests();box.n=5;A.playbackHealthForTests();out.light=A.lightPlayback().auto;E.stopSong();A.setLightPlayback('off');A.setLightPlayback('auto');
 // retour à Automatique : 100 ms
 await wait(100);A.configureOutput({mode:'auto',autoStable:false});A.ensureAudio();out.back=A.outputInfo().requestedLatencyHint;out.backAuto=A.outputInfo().autoStable;
 return out;});
console.log(JSON.stringify(r));
const ok=r.start===0.1&&r.oneGlitch===false&&r.during.auto===true&&r.during.hint===0.1&&r.during.playing===true&&r.during.events===1&&r.during.saved&&r.afterStop===0.17&&r.light===true&&r.back===0.1&&r.backAuto===false&&!errors.length;
console.log(ok?'PASS garde de stabilité':'FAIL garde de stabilité',errors);await browser.close();server.close();process.exit(ok?0:1);})().catch(e=>{console.log('FAIL',e.message);process.exit(1);});


