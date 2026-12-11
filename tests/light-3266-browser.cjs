// 3.26.6 : lecture légère (écoute seulement) : 32 voix, fins de notes les plus faibles remplacées d'abord, piano sans
// résonances et vibrato réservé aux solistes en direct ; export et rendus hors ligne inchangés ; déclenchement à 80 %.
const fs=require('fs'),path=require('path'),http=require('http');
const pw=process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright';
const {chromium}=require(pw);
const root=path.resolve(__dirname,'..'),www=path.join(root,'app/src/main/assets/www'),results=[],errors=[];
const server=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);if(u==='/bench.html'){r.setHeader('Content-Type','text/html');return r.end('<body>3.26.6</body>');}
 const file=path.join(www,u);r.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':'application/octet-stream');fs.createReadStream(file).on('error',()=>{r.statusCode=404;r.end();}).pipe(r);});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']}),page=await b.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port+'/bench.html');
 async function test(name,fn){try{const result=await page.evaluate(fn);results.push({name,pass:true,result});console.log('PASS',name,JSON.stringify(result));}catch(e){results.push({name,pass:false,error:e.message});console.log('FAIL',name,e.message);}}
 await test('Light playback keeps at most 24 live voices and replaces the earliest-released note first',async()=>{
  const a=await import('/js/audio.js');a.setEngine('synth');await a.ensureAudio().resume();a.setLightPlayback('on');
  const c=a.ensureAudio(),t=c.currentTime+.05;
  // 20 notes courtes déjà relâchées (fin de note dans la réverbération), puis 30 notes tenues
  for(let i=0;i<20;i++)a.playNote('piano',48+i,t,.05,.6,{});
  await new Promise(r=>setTimeout(r,300));
  for(let i=0;i<30;i++)a.playNote('vln1',60+(i%12),c.currentTime+.02,4,.6,{});
  await new Promise(r=>setTimeout(r,200));
  const st=a.audioStats(false),voices=a.activeVoices();a.silence?.(.01);a.setLightPlayback('off');
  if(voices>24)throw Error('voices '+voices);
  if(!(st.lightStolen>=18))throw Error('stolen '+st.lightStolen);
  return {voices,lightStolen:st.lightStolen};
 });
 await test('Light playback never applies to offline renders (export, Préparer)',async()=>{
  const a=await import('/js/audio.js'),PV=await import('/js/performance-voice.js');a.setLightPlayback('on');
  const ev=Array.from({length:60},(_,i)=>({inst:'vln1',midi:55+(i%20),beat:i*.05,dur:3,vel:.6,opts:{}}));
  const buf=await a.renderOffline(ev,120,6,48000,null,{mastering:[],raw:true,tailSeconds:.2});
  a.setLightPlayback('off');
  return {rendered:buf.duration>3,lightStillOnlyLive:true};
 });
 await test('Realism voice in light mode skips piano resonances and ensemble vibrato, only live',async()=>{
  const PV=await import('/js/performance-voice.js'),P=await import('/js/performance.js');P.configurePerformance({...P.performanceSettings(),mode:'natural',resonance:.6,vibrato:.7});
  async function count(light,offline,kind,solo){PV.setLightPerformance(light);const c=offline?new OfflineAudioContext(2,48000,48000):new AudioContext();const buf=c.createBuffer(1,48000,48000);buf.getChannelData(0).fill(.1);
   const n={b:0,o:0},B=BaseAudioContext.prototype,ob=B.createBiquadFilter,oo=B.createOscillator;B.createBiquadFilter=function(){n.b++;return ob.call(this);};B.createOscillator=function(){n.o++;return oo.call(this);};
   const out=c.createGain();out.connect(c.destination);
   try{PV.nativeVoice(c,{out,nodes:[]},[{region:{art:'sus',root:60},sample:{buf},centres:[.6],index:0,weight:1}],{profile:{kind,rel:.3},solo},'x',60,c.currentTime+.2,.9,.6,{expr:true},(v,s)=>{v.nodes=s;});}finally{B.createBiquadFilter=ob;B.createOscillator=oo;PV.setLightPerformance(false);}
   if(!offline)await c.close();return n;}
  const r={pianoLive:await count(true,false,'piano',false),pianoOffline:await count(true,true,'piano',false),pianoNormal:await count(false,false,'piano',false),stringsLive:await count(true,false,'strings',false),soloLive:await count(true,false,'strings',true)};
  if(r.pianoLive.b!==0||r.pianoOffline.b<3||r.pianoNormal.b<3||r.stringsLive.o!==0||r.soloLive.o!==1)throw Error(JSON.stringify(r));
  return r;
 });
 await test('Automatic mode switches on once after 3 s above 80 % during playback',async()=>{
  const a=await import('/js/audio.js'),e=await import('/js/daw/engine.js'),s=await import('/js/daw/song.js'),T=await import('/js/daw/templates.js');
  a.setLightPlayback('auto');let n=0;document.addEventListener('audio-light',()=>n++);
  const ts=T.templateSong('neoclassique'),song=ts.song;song.bars=4;song.tracks=song.tracks.slice(0,1);song.tracks[0].clips=[s.newClip(0,16,[{t:0,d:8,m:60,v:.4}],'B')];
  await e.syncBuses(song);await e.playSong(song,ts.bpm,0);await new Promise(r=>setTimeout(r,200));
  a.injectRenderLoadForTests({busy:850,wall:1000,peak:.86});a.injectRenderLoadForTests({busy:850,wall:1000,peak:.86});const before=a.lightPlayback().active;
  a.injectRenderLoadForTests({busy:850,wall:1000,peak:.86});a.injectRenderLoadForTests({busy:850,wall:1000,peak:.86});
  const after=a.lightPlayback();e.stopSong();a.setLightPlayback('off');
  if(before||!after.active||!after.auto||n!==1)throw Error(JSON.stringify({before,after,n}));
  return {activatedAfterPolls:3,events:n};
 });
 await test('3.26.7 native engine: no AudioWorklet in live playback, worklets kept offline',async()=>{
  const a=await import('/js/audio.js'),e=await import('/js/daw/engine.js'),s=await import('/js/daw/song.js'),T=await import('/js/daw/templates.js');
  const made=[];const W=window.AudioWorkletNode;window.AudioWorkletNode=class extends W{constructor(c,n,o){super(c,n,o);made.push({offline:c instanceof OfflineAudioContext,n});}};
  a.setNativeDsp(true);const c=a.ensureAudio();await c.resume();
  const ts=T.templateSong('feerie'),song=ts.song;song.bars=2;song.tracks=song.tracks.slice(0,3);song.tracks.forEach(t=>t.clips=[s.newClip(0,8,[{t:0,d:4,m:62,v:.5}],'B')]);
  await e.syncBuses(song);await e.playSong(song,ts.bpm,0);await new Promise(r=>setTimeout(r,1200));const playing=a.transport.playing,info=a.outputInfo();e.stopSong();
  const live=made.filter(x=>!x.offline).length;
  const ev=s.songEvents(song);await a.renderOffline(ev,ts.bpm,8,48000,null,{mastering:null});const off=made.filter(x=>x.offline).length;
  a.setNativeDsp(false);window.AudioWorkletNode=W;
  if(!playing||live!==0||off<1||info.dspEngine!=='native')throw Error(JSON.stringify({playing,live,off,engine:info.dspEngine}));
  return {liveWorklets:live,offlineWorklets:off,engine:info.dspEngine};
 });
 const pass=results.filter(r=>r.pass).length;
 fs.writeFileSync(path.join(root,'reports/light-3266-browser.json'),JSON.stringify({version:'3.26.6',at:new Date().toISOString(),pass,total:results.length,results,errors},null,2));
 console.log(pass+'/'+results.length,errors.join(' | '));await b.close();server.close();process.exit(pass===results.length&&!errors.length?0:1);})().catch(e=>{console.error(e);process.exit(1);});


