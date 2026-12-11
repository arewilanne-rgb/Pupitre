// Exercise the production transport with quantised callbacks and a slow Android bridge.
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const {chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www');
const server=http.createServer((q,r)=>{const n=decodeURIComponent(q.url.split('?')[0]);if(n==='/test.html')return r.end('<body>Clock regression</body>');r.setHeader('Content-Type',n.endsWith('.js')?'text/javascript':'application/json');fs.createReadStream(path.join(www,n)).on('error',()=>r.end('{}')).pipe(r)});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});const results=[];
try{for(const scenario of ['sample_clock','slow_poll','slow_return','ui_stall','long_ui_stall','bursty_callbacks','stopped_engine','forward_jump','backward_jump','suspend_resume']){
 const page=await b.newPage();await page.goto('http://127.0.0.1:'+server.address().port+'/test.html');
 const result=await page.evaluate(async scenario=>{
  let wall=10000,delay=0,frozen=false,paused=false,offset=0,pauseAt=0,pausedMs=0;
  Object.defineProperty(performance,'now',{value:()=>wall});
  const frames=()=>Math.ceil(Math.floor(((paused?pauseAt:wall)-pausedMs+offset)/4)*192/128)*128;
  const snapshot=()=>({ok:true,sampleRate:48000,buffer:4800,frames:frames(),monotonicMs:wall+123456000,ended:[],xruns:0});
  let last=snapshot();
  window.PupitreEngine={engineAvailable:()=>true,engineStart:()=>JSON.stringify(snapshot()),engineSubmit:()=>'',engineState:()=>{if(scenario!=='slow_return')wall+=delay;if(!frozen)last=snapshot();const s={...last,monotonicMs:wall+123456000};if(scenario==='slow_return')wall+=delay;delay=0;return JSON.stringify(s)},engineNow:()=>wall*1e6,engineAnalyser:(_,n)=>btoa('\0'.repeat(n*4)),engineCapture:()=>'',engineSuspend:on=>{if(on&&!paused){pauseAt=wall;paused=true;}else if(!on&&paused){pausedMs+=wall-pauseAt;paused=false;}},engineStop:()=>{}};
  const a=await import('/js/audio.js');a.setNativeDsp(true);a.setEngine('synth');a.setNativeGraph(true);const c=a.ensureAudio();
  const errors=[];document.addEventListener('audio-error',e=>errors.push(e.detail));
  let failure='';c.addEventListener('enginefailure',e=>failure=e.detail.error);
  if(scenario==='sample_clock'){
   const expected=frames()/48000,initial=c.currentTime;wall+=1;
   const unchanged=c.currentTime;return {pass:initial===expected&&unchanged===expected,initial,unchanged,expected};
  }
  if(scenario==='suspend_resume'){
   const before=c.currentTime;await c.suspend();wall+=5000;const during=c.currentTime;await c.resume();const after=c.currentTime;wall+=100;c.engineStats();
   return {pass:before===during&&during===after&&!failure,before,during,after,failure};
  }
  a.transport.play(Array.from({length:64},(_,i)=>({beat:i/4,click:true})),{bpm:120,length:16,loop:true});
  let minDelta=Infinity,previous=c.currentTime,scheduledCycles=0;const schedule=a.transport.scheduleAutomation;
  a.transport.scheduleAutomation=function(...args){scheduledCycles++;return schedule.apply(this,args);};
  const stopCase=['stopped_engine','forward_jump','backward_jump'].includes(scenario);
  for(let i=0;i<2400&&a.transport.playing;i++){
   wall+=25;
   if(i===2){if(scenario.startsWith('slow_'))delay=650;if(scenario==='ui_stall')wall+=1200;if(scenario==='long_ui_stall')wall+=28800000;if(scenario==='bursty_callbacks')wall+=180;if(scenario==='stopped_engine')frozen=true;if(scenario==='forward_jump')offset+=3000;if(scenario==='backward_jump')offset-=3000;}
   if(scenario==='bursty_callbacks'&&i%13===0)wall+=35;
   a.transport.tick();await Promise.resolve();const t=c.currentTime;minDelta=Math.min(minDelta,t-previous);previous=t;
  }
  const playing=a.transport.playing,recoveries=a.outputInfo().recoveries;
  a.transport.stop();await a.audioCtx().close();
  return {pass:stopCase?!playing:(playing&&errors.length===0&&minDelta>=0&&scheduledCycles<12),playing,errors,failure,minDelta,recoveries,scheduledCycles};
 },scenario);
 results.push({scenario,...result});await page.close();
 }
 console.log(JSON.stringify(results,null,2));if(process.env.RESULTS)fs.writeFileSync(process.env.RESULTS,JSON.stringify(results,null,2));
 if(!process.env.ALLOW_FAILURE)assert.ok(results.every(r=>r.pass),'native clock regression failed');
}finally{await b.close();server.close()}})().catch(e=>{console.error(e);process.exit(1)});


