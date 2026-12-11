// 3.29.5 : garde de charge du moteur natif (pont simulé) : charge soutenue → lecture légère en mode Automatique ;
// charge brève ou au repos → rien ; coupure à charge moyenne → lecture légère ; lecture légère désactivée → un seul
// avertissement. Simulation : aucune mesure sur appareil.
const fs=require('fs'),path=require('path'),http=require('http');
const {chromium}=require((process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES||process.env.NM)+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www');
const server=http.createServer((q,r)=>{const n=decodeURIComponent(q.url.split('?')[0]);if(n==='/test.html')return r.end('<body>garde native</body>');r.setHeader('Content-Type',n.endsWith('.js')?'text/javascript':'application/json');fs.createReadStream(path.join(www,n)).on('error',()=>r.end('{}')).pipe(r)});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});const results=[];
 for(const scenario of ['sustained','brief','idle','xrun','off']){
  const page=await b.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:'+server.address().port+'/test.html');
  const r=await page.evaluate(async scenario=>{
   let wall=10000,load=.2,xruns=0;
   Object.defineProperty(performance,'now',{value:()=>wall});
   const snapshot=()=>({ok:true,sampleRate:48000,buffer:4800,frames:Math.floor(wall*48/128)*128,monotonicMs:wall+123456000,convolutionLate:0,xruns,load,callbackOverruns:0,failed:false,error:0,ended:[]});
   window.PupitreEngine={engineAvailable:()=>true,engineStart:()=>JSON.stringify(snapshot()),engineSubmit:()=>'',engineState:()=>JSON.stringify(snapshot()),engineAnalyser:(_,n)=>btoa('\0'.repeat(n*4)),engineCapture:()=>'',engineSuspend:()=>{},engineStop:()=>{}};
   const a=await import('/js/audio.js');a.setNativeDsp(true);a.setEngine('synth');a.setNativeGraph(true);a.setLightPlayback(scenario==='off'?'off':'auto');const c=a.ensureAudio();
   const light=[],over=[];document.addEventListener('audio-light',e=>light.push(e.detail));document.addEventListener('audio-overload',e=>over.push(e.detail));
   // une note tenue (sauf au repos) : le moteur est « occupé »
   if(scenario!=='idle')a.playNote('piano',60,0,30,.7,{});
   for(let i=1;i<=40;i++){wall+=250;
    if(scenario==='sustained'||scenario==='off'||scenario==='idle')load=i>=8?.9:.3;
    if(scenario==='brief')load=i===8||i===9?.95:.3;
    if(scenario==='xrun'){load=.6;if(i===8)xruns=1;}
    c.engineStats();a.playbackHealthForTests();await Promise.resolve();}
   const out={light:light.length,over:over.length,active:a.lightPlayback().active,guard:a.nativeGuardInfo(),native:a.nativeGraphInfo().active};
   await a.audioCtx().close();return out;},scenario);
  const want={sustained:[1,0,true],brief:[0,0,false],idle:[0,0,false],xrun:[1,0,true],off:[0,1,false]}[scenario];
  results.push({scenario,pass:r.light===want[0]&&r.over===want[1]&&r.active===want[2]&&r.native&&!errors.length,...r,errors});await page.close();}
 console.log(JSON.stringify(results));await b.close();server.close();const ok=results.every(r=>r.pass);console.log(ok?'PASS garde de charge native':'FAIL garde de charge native');process.exit(ok?0:1);
})().catch(e=>{console.log('FAIL',e.message);process.exit(1);});


