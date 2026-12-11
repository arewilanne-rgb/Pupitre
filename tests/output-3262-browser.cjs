// 3.26.2–3.26.3 : tampon de sortie Android demandé en secondes, avance de programmation, charge du moteur audio.
// Chromium/Linux : le profil Android est forcé par configureOutput({ platform: 'android' }). La taille de tampon
// réellement obtenue sur la tablette n'est pas mesurable ici ; elle apparaît dans le diagnostic (baseLatencyMs).
const fs=require('fs'),path=require('path'),http=require('http');
const pw=process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright';
const {chromium}=require(pw);
const root=path.resolve(__dirname,'..'),www=path.join(root,'app/src/main/assets/www'),results=[],errors=[];
const server=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);if(u==='/bench.html'){r.setHeader('Content-Type','text/html');return r.end('<body>Sortie 3.26.2</body>');}
 const file=path.join(www,u);if(!file.startsWith(www)){r.statusCode=403;return r.end();}
 r.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.json')?'application/json':'application/octet-stream');fs.createReadStream(u==='/js/audio.js'&&process.env.AUDIO_BASELINE?process.env.AUDIO_BASELINE:file).on('error',()=>{r.statusCode=404;r.end();}).pipe(r);});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
 const page=await b.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port+'/bench.html');
 async function test(name,fn,arg){try{const result=await page.evaluate(fn,arg);results.push({name,pass:true,result});console.log('PASS',name,JSON.stringify(result));}catch(e){results.push({name,pass:false,error:e.message});console.log('FAIL',name,e.message);}}
 await test('Android automatic output asks for a 100 ms buffer, 170 ms in Bluetooth or stable, interactive in quick mode',async()=>{
  const a=await import('/js/audio.js');a.setEngine('synth');
  a.configureOutput({platform:'android',deviceModel:'samsung SM-X906B',route:'speaker',mode:'auto'});await a.ensureAudio().resume();
  const auto=a.outputInfo();if(auto.requestedLatencyHint!==0.1||!auto.stable||auto.rate!==48000||auto.platform!=='android')throw Error(JSON.stringify(auto));
  a.configureOutput({route:'bluetooth'});const bt=a.outputInfo();if(bt.requestedLatencyHint!==0.17)throw Error('bt '+bt.requestedLatencyHint);
  a.configureOutput({route:'speaker',mode:'stable'});const st=a.outputInfo();if(st.requestedLatencyHint!==0.17)throw Error('stable '+st.requestedLatencyHint);
  a.configureOutput({mode:'rapide'});const quick=a.outputInfo();if(quick.requestedLatencyHint!=='interactive'||quick.stable)throw Error('quick '+quick.requestedLatencyHint);
  a.configureOutput({mode:'auto'});
  return {auto:auto.requestedLatencyHint,bluetooth:bt.requestedLatencyHint,stable:st.requestedLatencyHint,quick:quick.requestedLatencyHint,baseLatencyMs:a.outputInfo().baseLatencyMs};
 });
 await test('Playback with the Android buffer schedules one buffer further ahead, without late notes, and measures engine load',async()=>{
  const a=await import('/js/audio.js'),e=await import('/js/daw/engine.js'),s=await import('/js/daw/song.js'),T=await import('/js/daw/templates.js');
  const ts=T.templateSong('neoclassique'),song=ts.song;song.bars=4;
  song.tracks.forEach((t,i)=>{const notes=[];for(let q=0;q<16;q++)notes.push({t:q,d:.9,m:55+((i*3+q*2)%14),v:.55});t.clips=[s.newClip(0,16,notes,'B')];});
  await e.syncBuses(song);await e.playSong(song,ts.bpm,0);
  await new Promise(r=>setTimeout(r,7000));
  const st=a.audioStats(false),out=st.output;e.stopSong();
  if(st.scheduler.lateEvents||st.scheduler.missedEvents)throw Error('late '+JSON.stringify(st.scheduler));
  if(st.scheduler.lookAheadMs<300)throw Error('lookahead '+st.scheduler.lookAheadMs);
  const L=out.renderLoad;if(!(L.polls>=3&&L.now>0&&L.now<1.5&&L.peak>=L.now))throw Error('load '+JSON.stringify(L));
  if(out.recoveries.length)throw Error('recovery '+JSON.stringify(out.recoveries));
  return {lookAheadMs:Math.round(st.scheduler.lookAheadMs),load:L,clock:out.clock.status};
 });
 await test('Sustained engine load above 90 % during playback raises one overload notice per playback',async()=>{
  const a=await import('/js/audio.js'),e=await import('/js/daw/engine.js'),s=await import('/js/daw/song.js'),T=await import('/js/daw/templates.js');
  let notices=0;document.addEventListener('audio-overload',()=>notices++);
  const ts=T.templateSong('neoclassique'),song=ts.song;song.bars=4;song.tracks=song.tracks.slice(0,1);song.tracks[0].clips=[s.newClip(0,16,[{t:0,d:8,m:60,v:.4}],'B')];
  await e.syncBuses(song);await e.playSong(song,ts.bpm,0);await new Promise(r=>setTimeout(r,300));
  a.injectRenderLoadForTests({busy:500,wall:1000,peak:.5});
  for(let i=0;i<3;i++)a.injectRenderLoadForTests({busy:970,wall:1000,peak:.98});
  const beforeFourth=notices;
  for(let i=0;i<4;i++)a.injectRenderLoadForTests({busy:970,wall:1000,peak:.98});
  await new Promise(r=>setTimeout(r,50));e.stopSong();
  if(beforeFourth!==0||notices!==1)throw Error(JSON.stringify({beforeFourth,notices}));
  return {notices,load:a.renderLoad()};
 });
 await test('3.26.3 display clock never moves backwards and stays within one buffer of the audio clock',async()=>{
  const a=await import('/js/audio.js'),e=await import('/js/daw/engine.js'),s=await import('/js/daw/song.js'),T=await import('/js/daw/templates.js');
  a.configureOutput({platform:'android',deviceModel:'samsung SM-X906B',route:'speaker',mode:'auto'});
  const ts=T.templateSong('neoclassique'),song=ts.song;song.bars=4;song.tracks=song.tracks.slice(0,2);song.tracks.forEach(t=>t.clips=[s.newClip(0,16,[{t:0,d:12,m:60,v:.4}],'B')]);
  await e.syncBuses(song);await e.playSong(song,ts.bpm,0);await new Promise(r=>setTimeout(r,500));
  const c=a.ensureAudio();let back=0,rawFlat=0,prev=-1,prevRaw=-1,maxLead=0,n=0;
  // ancienne méthode (currentTime brut) : la tête recalée sur une valeur qui stagne puis saute
  for(let i=0;i<240;i++){await new Promise(r=>setTimeout(r,16));const raw=c.currentTime,d=a.displayTime(),p=e.songPosition();n++;
   if(p<prev-1e-9)back++;prev=p;if(raw===prevRaw)rawFlat++;prevRaw=raw;maxLead=Math.max(maxLead,d-raw);}
  e.stopSong();
  if(back)throw Error('backward '+back);
  if(maxLead>Math.min(.25,c.baseLatency)+.002)throw Error('lead '+maxLead);
  return {samples:n,backwardSteps:back,rawUnchangedSamples:rawFlat,baseLatencyMs:Math.round(c.baseLatency*1000),maxLeadMs:Math.round(maxLead*1000)};
 });
 await test('Desktop profile keeps the previous categories (tablet profile → playback)',async()=>{
  const a=await import('/js/audio.js');
  a.transport.stop();a.silence(0);for(let i=0;i<50&&a.activeVoices();i++)await new Promise(r=>setTimeout(r,40));a.playbackHealthForTests();await new Promise(r=>setTimeout(r,30));
  a.configureOutput({platform:'other',deviceModel:'samsung SM-X906B',mode:'auto',route:'speaker'});
  const o=a.outputInfo();if(o.requestedLatencyHint!=='playback'||o.platform!=='other')throw Error(JSON.stringify(o));
  return {hint:o.requestedLatencyHint};
 });
 const pass=results.filter(r=>r.pass).length;
 fs.mkdirSync(path.join(root,'reports'),{recursive:true});
 fs.writeFileSync(process.env.RESULTS||path.join(root,'reports/output-3262-browser.json'),JSON.stringify({version:'3.26.3',at:new Date().toISOString(),browser:await b.version(),physicalAndroid:false,pass,total:results.length,results,errors},null,2));
 console.log(pass+'/'+results.length,errors.length?'page errors: '+errors.join(' | '):'');
 await b.close();server.close();process.exit(pass===results.length&&!errors.length?0:1);
})().catch(e=>{console.error(e);server.close();process.exit(1);});


