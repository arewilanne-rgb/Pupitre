const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const {chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www');
const server=http.createServer((q,r)=>{const n=decodeURIComponent(q.url.split('?')[0]);if(n==='/test.html')return r.end('<body>Native buffer recovery</body>');r.setHeader('Content-Type',n.endsWith('.js')?'text/javascript':'application/json');const f=n==='/js/native-audio.js'&&process.env.BEFORE_JS?process.env.BEFORE_JS:path.join(www,n);fs.createReadStream(f).on('error',()=>r.end('{}')).pipe(r)});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});const results=[];
try{for(const scenario of ['recovered_stream','exhausted_capacity','refused_resize','fatal_during_recovery','convolution_during_recovery']){
 const page=await b.newPage();await page.goto('http://127.0.0.1:'+server.address().port+'/test.html');
 const result=await page.evaluate(async scenario=>{
  let wall=10000,xruns=0,late=0,failed=false;Object.defineProperty(performance,'now',{value:()=>wall});
  const recovering=()=>wall>=10250&&wall<12000&&!['refused_resize'].includes(scenario);
  const snapshot=()=>({ok:true,sampleRate:48000,buffer:scenario==='refused_resize'?384:wall>=10250?8064:4800,bufferCapacity:scenario==='refused_resize'?384:14400,bufferRequested:4800,bufferAdjustments:wall>=10250?1:0,bufferRecovering:recovering(),bufferTuneError:scenario==='refused_resize'?-1:0,frames:Math.floor(wall*48/128)*128,monotonicMs:wall+123456000,convolutionLate:late,xruns,failed,error:failed?-899:0,ended:[]});
  window.PupitreEngine={engineAvailable:()=>true,engineStart:()=>JSON.stringify(snapshot()),engineSubmit:()=>'',engineState:()=>JSON.stringify(snapshot()),engineAnalyser:(_,n)=>btoa('\0'.repeat(n*4)),engineCapture:()=>'',engineSuspend:()=>{},engineStop:()=>{}};
  const a=await import('/js/audio.js');a.setNativeDsp(true);a.setEngine('synth');a.setNativeGraph(true);const c=a.ensureAudio();const notices=[];
  document.addEventListener('native-engine-fallback',e=>notices.push(e.detail));
  for(let i=1;i<=240&&!notices.length;i++){
   wall+=25;
   if(i%10===0&&(scenario!=='recovered_stream'||wall<12000))xruns+=4;
   if(scenario==='fatal_during_recovery'&&i===10)failed=true;
   if(scenario==='convolution_during_recovery'&&i%10===0)late+=3;
   c.engineStats();await Promise.resolve();
  }
  const info=a.nativeGraphInfo(),expectedNative=scenario==='recovered_stream';const failedAt=notices.length?wall:null;
  await a.audioCtx().close();return {pass:expectedNative?info.active&&notices.length===0:!info.active&&notices.length===1,failedAt,info,notices};
 },scenario);
 results.push({scenario,...result});await page.close();
 }
 console.log(JSON.stringify(results,null,2));if(process.env.RESULTS)fs.writeFileSync(process.env.RESULTS,JSON.stringify(results,null,2));
 if(!process.env.ALLOW_FAILURE){assert.ok(results.every(r=>r.pass));assert.ok(results[1].failedAt>=12700);assert.equal(results[3].failedAt,10250);assert.equal(results[4].failedAt,10750);assert.equal(results[2].info.lastFailure.snapshot.bufferCapacity,384);}
}finally{await b.close();server.close()}})().catch(e=>{console.error(e);process.exit(1)});


