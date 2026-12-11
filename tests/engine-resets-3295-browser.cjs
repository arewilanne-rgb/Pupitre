// 3.29.5 : le moteur audio n'est plus recréé pour le clavier ni au retour d'arrière-plan (moteur natif) ; transferts
// natifs par morceaux adaptés ; note sur un son pas encore transféré : envoyée sans bloquer l'interface.
// Pont Android simulé (coût par appel : 0,4 ms + 1 ms par 64 Kio), vrais sons de l'APK (build/base-assets/samples).
const fs=require('fs'),path=require('path'),http=require('http');
const {chromium}=require((process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES||process.env.NM)+'/playwright');
const root=path.resolve(process.env.PUPITRE_ROOT||path.join(__dirname,'..')),www=path.join(root,'app/src/main/assets/www'),base=path.resolve(__dirname,'../build/base-assets');
if(!fs.existsSync(path.join(base,'samples/manifest.json'))){console.log('SKIP moteur : sons de l’APK de base absents (build/base-assets/samples)');process.exit(0);}
const server=http.createServer((req,res)=>{const rel=decodeURIComponent(req.url.split('?')[0]);
 if(rel==='/test.html'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><body><div id="app"></div></body>');}
 const file=[path.join(www,rel),path.join(base,rel)].find(p=>fs.existsSync(p)&&fs.statSync(p).isFile());if(!file){res.statusCode=404;return res.end('missing');}
 res.setHeader('Content-Type',rel.endsWith('.js')?'text/javascript':rel.endsWith('.json')?'application/json':'application/octet-stream');fs.createReadStream(file).pipe(res);});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
 const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:'+server.address().port+'/test.html');
 const r=await page.evaluate(async()=>{
  const m={starts:0,calls:0,bytes:0,longest:0};const t0=performance.now();
  const spin=ms=>{const end=performance.now()+ms;while(performance.now()<end);};
  window.PupitreEngine={engineAvailable:()=>true,engineStart:()=>{m.starts++;return JSON.stringify({ok:true,sampleRate:48000,buffer:4800,burst:192});},
   engineSubmit:s=>{const b=s.length*.75;m.calls++;m.bytes+=b;const t=performance.now();spin(.4+b/65536);m.longest=Math.max(m.longest,performance.now()-t);return '';},
   engineState:()=>JSON.stringify({frames:Math.floor((performance.now()-t0)*48),ended:[],failed:false,xruns:0,convolutionLate:0}),engineNow:()=>performance.now()*1e6,engineAnalyser:(_,n)=>btoa('\0'.repeat(n*4)),engineCapture:()=>'',engineSuspend:()=>{},engineStop:()=>{}};
  const A=await import('/js/audio.js'),SM=await import('/js/samples.js'),P=await import('/js/performance.js');
  A.setNativeDsp(true);A.setEngine('hd');A.setNativeGraph(true);await SM.loadManifest();
  A.configureOutput({mode:'auto',route:'speaker',platform:'android',deviceModel:'SM-X906B'});
  const c=A.ensureAudio(),out={native:A.outputInfo().nativeGraph.active};
  const ev=[];for(const [inst,notes] of [['piano',[48,55,60,64,67,72]],['vc',[36,43,48,55]],['cor',[53,57,60]]])for(const midi of notes)ev.push({inst,midi,beat:0,dur:2,vel:.7,opts:{}});
  const load=async()=>{await SM.preloadEvents(A.ensureAudio(),ev,{},0,true,0,{pin:true});};
  const snap=()=>({...m}),lag=async fn=>{let worst=0;const po=new PerformanceObserver(l=>{for(const e of l.getEntries())worst=Math.max(worst,e.duration);});po.observe({entryTypes:['longtask']});await fn();await new Promise(r=>setTimeout(r,100));po.disconnect();return worst;}; // plus longue tâche bloquante (> 50 ms), 0 si aucune
  await load();const a=snap();out.songMiB=+(a.bytes/1048576).toFixed(1);out.firstCalls=a.calls;out.avgChunkKiB=Math.round(a.bytes/a.calls/1024);
  // 1. clavier ouvert puis fermé : aucun moteur recréé, aucun son renvoyé
  A.configureOutput({keyboard:true});await new Promise(r=>setTimeout(r,30));await load();A.configureOutput({keyboard:false});await new Promise(r=>setTimeout(r,30));await load();
  const b=snap();out.keyboardRestarts=b.starts-a.starts;out.keyboardResentMiB=+((b.bytes-a.bytes)/1048576).toFixed(1);
  // 2. passage en arrière-plan puis retour
  A.audioSuspend();await new Promise(r=>setTimeout(r,30));A.audioResume();await new Promise(r=>setTimeout(r,30));await load();
  const d=snap();out.resumeRestarts=d.starts-b.starts;out.resumeResentMiB=+((d.bytes-b.bytes)/1048576).toFixed(1);
  // 3. vrai changement de sortie (Bluetooth) : moteur recréé, puis note jouée tout de suite sur un son pas encore renvoyé
  A.configureOutput({route:'bluetooth'});await new Promise(r=>setTimeout(r,30));const e=snap();out.routeRestarts=e.starts-d.starts;
  // violoncelles « Réalisme » : sons de plusieurs Mio, note tenue (touche enfoncée)
  m.longest=0;let v=null;const before=snap(),worst=await lag(async()=>{v=A.playNote('vc',48,0,120,.7,{});for(let i=0;i<400&&!(A.activeVoices&&A.audioStats(false).resources.voices>0&&m.bytes-before.bytes>2e6&&!A.outputInfo().nativeStats.transfers.pending);i++)await new Promise(r=>setTimeout(r,20));await new Promise(r=>setTimeout(r,150));});
  const started=A.audioStats(false).resources.voices>0;out.coldMiB=+((m.bytes-before.bytes)/1048576).toFixed(1);
  out.longestSubmitMs=Math.round(m.longest);out.coldNoteStarted=started;out.sync=A.outputInfo().nativeStats.transfers.synchronousBuffers;out.coldNoteWorstBlockMs=Math.round(worst);out.coldNotes=A.audioStats(false).coldNotes||0;out.transfers=A.outputInfo().nativeStats?.transfers||null;
  return out;});
 console.log(JSON.stringify(r));
 const ok=r.native&&r.keyboardRestarts===0&&r.keyboardResentMiB===0&&r.resumeRestarts===0&&r.resumeResentMiB===0&&r.routeRestarts===1&&r.coldNoteStarted&&r.coldNotes>=1&&r.coldMiB>2&&r.coldNoteWorstBlockMs<50&&r.avgChunkKiB>100&&!errors.length;
 console.log(ok?'PASS moteur sans recréation inutile':'FAIL moteur sans recréation inutile',errors);await browser.close();server.close();process.exit(ok?0:1);
})().catch(e=>{console.log('FAIL',e.message);process.exit(1);});


