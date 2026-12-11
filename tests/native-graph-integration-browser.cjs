const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const {chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www');
const server=http.createServer((q,r)=>{const name=decodeURIComponent(q.url.split('?')[0]);if(name==='/test.html'){r.setHeader('Content-Type','text/html');return r.end('<body>Native graph tests</body>');}r.setHeader('Content-Type',name.endsWith('.js')?'text/javascript':'application/json');fs.createReadStream(path.join(www,name)).on('error',()=>{r.statusCode=404;r.end('{}')}).pipe(r)});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});const results=[];
try{for(const scenario of ['start_failure','submit_failure','stream_failure','repeated_xruns','capture_failure','convolution_failure']){
 const page=await b.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:'+server.address().port+'/test.html');
 const result=await page.evaluate(async scenario=>{
  let failed=false,xruns=0,convolutionLate=0,stopped=0,submitFail=false,elapsed=0;
  const realNow=performance.now.bind(performance);Object.defineProperty(performance,'now',{value:()=>realNow()+elapsed});
  window.PupitreEngine={engineAvailable:()=>true,engineStart:()=>JSON.stringify(scenario==='start_failure'?{ok:false,error:'start test'}:{ok:true,sampleRate:48000,buffer:768}),engineSubmit:()=>submitFail?'submit test':'',engineState:()=>JSON.stringify({frames:0,ended:[],failed,xruns,convolutionLate}),engineNow:()=>performance.now()*1e6,engineAnalyser:(_,n)=>btoa('\0'.repeat(n*4)),engineCapture:()=>'',engineSuspend:()=>{},engineStop:()=>stopped++};
  const a=await import('/js/audio.js');a.setNativeDsp(true);a.setEngine('synth');a.setNativeGraph(true);a.ensureAudio();await Promise.resolve();
  const initiallyNative=a.outputInfo().nativeGraph.active;
  const statuses=[];document.addEventListener('native-engine-fallback',e=>statuses.push(e.detail));
  if(scenario==='capture_failure')a.startCapture();
  if(scenario==='submit_failure'){submitFail=true;a.playNote('fl',60,.1,.2,.5);await Promise.resolve();}
  if(scenario==='stream_failure'||scenario==='capture_failure')failed=true;
  if(scenario==='repeated_xruns'||scenario==='convolution_failure')for(let i=0;i<3;i++){elapsed+=260;xruns+=4;convolutionLate+=scenario==='convolution_failure'?3:0;a.outputInfo();await Promise.resolve();}
  if(scenario!=='start_failure')a.outputInfo();await new Promise(r=>setTimeout(r,40));
  const recordingPreserved=a.isCapturing();if(scenario==='capture_failure'){a.stopCapture();await new Promise(r=>setTimeout(r,40));}
  const final=a.outputInfo();a.audioSuspend();return {initiallyNative,final:final.nativeGraph,stopped,statuses,recordingPreserved};
 },scenario);
 assert.equal(result.initiallyNative,scenario!=='start_failure',scenario);assert.equal(result.final.active,false,scenario);assert.equal(result.final.failed,true,scenario);
 if(scenario==='capture_failure')assert.equal(result.recordingPreserved,true);
 assert.deepEqual(errors,[]);results.push({scenario,pass:true,...result});await page.close();
 }

 const healthy=await b.newPage();await healthy.goto('http://127.0.0.1:'+server.address().port+'/test.html');
 const health=await healthy.evaluate(async()=>{
  let payload='';const start=performance.now();
  window.PupitreEngine={engineAvailable:()=>true,engineStart:()=>JSON.stringify({ok:true,sampleRate:48000,buffer:768}),engineSubmit:()=>'',engineState:()=>JSON.stringify({frames:Math.floor((performance.now()-start)*48/128)*128,ended:[],xruns:0}),engineNow:()=>performance.now()*1e6,engineAnalyser:(_,n)=>btoa('\0'.repeat(n*4)),engineCapture:()=>{const p=payload;payload='';return p;},engineSuspend:()=>{},engineStop:()=>{}};
  const a=await import('/js/audio.js');a.setNativeDsp(true);a.setEngine('synth');a.setNativeGraph(true);const c=a.ensureAudio();
  a.playNote('fl',60,c.currentTime+.1,.2,.5);await new Promise(r=>setTimeout(r,30));
  if(!(a.outputInfo().nativeStats.frames>0))throw Error('clock did not advance');
  a.startCapture();const floats=new Float32Array(1024);for(let i=0;i<512;i++){floats[i*2]=.25;floats[i*2+1]=-.25;}
  payload=btoa(String.fromCharCode(...new Uint8Array(floats.buffer)));const recording=a.stopCapture();
  if(recording.length!==512||recording.getChannelData(0)[0]!==.25||recording.getChannelData(1)[511]!==-.25)throw Error('partial capture lost');
  await c.suspend();if(c.state!=='suspended')throw Error('suspend');await c.resume();if(c.state!=='running')throw Error('resume');
  const active=a.nativeGraphInfo().active;await c.close();return {active,capturedFrames:recording.length,stereo:true};
 });assert.equal(health.active,true);results.push({scenario:'healthy_clock_and_capture',pass:true,...health});await healthy.close();
 // Android bridge methods that the JavaScript transport expects must exist on the compiled Java shell.
 console.log(JSON.stringify(results,null,2));if(process.env.RESULTS)fs.writeFileSync(process.env.RESULTS,JSON.stringify(results,null,2));
}finally{await b.close();server.close()}})().catch(e=>{console.error(e);process.exit(1)});


