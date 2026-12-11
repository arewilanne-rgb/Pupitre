const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const {chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www');
const server=http.createServer((q,r)=>{const n=decodeURIComponent(q.url.split('?')[0]);if(n==='/test.html')return r.end('<body>Native fallback</body>');r.setHeader('Content-Type',n.endsWith('.js')?'text/javascript':'application/json');fs.createReadStream(path.join(www,n)).on('error',()=>r.end('{}')).pipe(r)});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});const results=[];
try{for(const scenario of ['isolated_convolution','spaced_convolution','sustained_convolution','isolated_xruns','sustained_xruns','unobserved_gap','stream_error']){
 const page=await b.newPage();await page.goto('http://127.0.0.1:'+server.address().port+'/test.html');
 const result=await page.evaluate(async scenario=>{
  let wall=10000,late=0,xruns=0,failed=false;
  Object.defineProperty(performance,'now',{value:()=>wall});
  const snapshot=()=>({ok:true,sampleRate:48000,buffer:4800,frames:Math.floor(wall*48/128)*128,monotonicMs:wall+123456000,convolutionLate:late,xruns,failed,error:failed?-899:0,ended:[]});
  window.PupitreEngine={engineAvailable:()=>true,engineStart:()=>JSON.stringify(snapshot()),engineSubmit:()=>'',engineState:()=>JSON.stringify(snapshot()),engineAnalyser:(_,n)=>btoa('\0'.repeat(n*4)),engineCapture:()=>'',engineSuspend:()=>{},engineStop:()=>{}};
  const a=await import('/js/audio.js');a.setNativeDsp(true);a.setEngine('synth');a.setNativeGraph(true);const c=a.ensureAudio();
  const notices=[];document.addEventListener('native-engine-fallback',e=>notices.push(e.detail));
  for(let i=1;i<=800&&!notices.length;i++){
   wall+=25;
   if(i===10){if(scenario==='isolated_convolution')late=8;if(scenario==='isolated_xruns')xruns=14;if(scenario==='unobserved_gap'){wall+=20000;late=50;xruns=50;}if(scenario==='stream_error')failed=true;}
   if(scenario==='spaced_convolution'&&i%120===0)late++;
   if(scenario==='sustained_convolution'&&i%10===0)late+=3;
   if(scenario==='sustained_xruns'&&i%10===0)xruns+=4;
   c.engineStats();await Promise.resolve();
  }
  const info=a.nativeGraphInfo(),expectedStop=['sustained_convolution','sustained_xruns','stream_error'].includes(scenario);
  await a.audioCtx().close();return {pass:expectedStop?!info.active&&notices.length===1:info.active&&notices.length===0,info,notices};
 },scenario);
 if(result.notices.length){await page.reload();result.persisted=await page.evaluate(async()=>{const a=await import('/js/audio.js');return a.nativeGraphInfo().lastFailure||null});if(!process.env.ALLOW_FAILURE)assert.ok(result.persisted?.error&&result.persisted?.snapshot,'failure snapshot lost after reload');}
 results.push({scenario,...result});await page.close();
 }
 console.log(JSON.stringify(results,null,2));if(process.env.RESULTS)fs.writeFileSync(process.env.RESULTS,JSON.stringify(results,null,2));
 if(!process.env.ALLOW_FAILURE)assert.ok(results.every(r=>r.pass),'native fallback regression');
}finally{await b.close();server.close()}})().catch(e=>{console.error(e);process.exit(1)});


