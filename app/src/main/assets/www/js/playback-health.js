// A small rolling window survives closing the diagnostic panel. No PCM or song data.
const samples=[],longTasks=[];let timer=null,peakVoices=0,previous=0,observer=null;
const WINDOW=60000,INTERVAL=250;
function prune(list,now){while(list.length&&(list[0].wallMs<now-WINDOW||list.length>240))list.shift();}
export function observePlayback(read,voices=0){
 peakVoices=Math.max(peakVoices,voices);if(timer!==null)return;
 if(!observer&&typeof PerformanceObserver!=='undefined')try{observer=new PerformanceObserver(list=>{for(const e of list.getEntries())longTasks.push({wallMs:e.startTime,durationMs:e.duration});prune(longTasks,performance.now());});observer.observe({type:'longtask',buffered:false});}catch(_){observer=null;}
 previous=performance.now();
 const tick=()=>{
  timer=null;const now=performance.now(),s=read();
  if(!s)return;
  samples.push({wallMs:now,mainThreadLagMs:Math.max(0,now-previous-INTERVAL),...s,peakVoices:Math.max(peakVoices,s.voices)});prune(samples,now);peakVoices=0;previous=now;
  if(s.playing||s.voices)timer=setTimeout(tick,INTERVAL);
 };
 timer=setTimeout(tick,INTERVAL);
}
export function playbackHistory(){const now=performance.now();prune(samples,now);prune(longTasks,now);return {windowMs:WINDOW,intervalMs:INTERVAL,monitorActive:timer!==null,hardwareXrunsMeasured:false,samples:samples.map(s=>({...s,ageMs:now-s.wallMs})),longTasks:longTasks.map(s=>({...s,ageMs:now-s.wallMs}))};}

function distribution(values){const a=values.filter(Number.isFinite).sort((a,b)=>a-b),p=k=>a.length?a[Math.ceil(a.length*k)-1]:null;return{count:a.length,p50Ms:p(.5),p95Ms:p(.95),p99Ms:p(.99),maxMs:a.length?a.at(-1):null};}
export function playbackWindowSummary(){const h=playbackHistory(),last=h.samples.at(-1);if(!last)return{windowMs:WINDOW,samples:0};const rows=h.samples.filter(s=>s.contextId===last.contextId),first=rows[0],delta={};for(const key of ['lateSamples','lateEvents','missedEvents','stolen'])delta[key]=Math.max(0,(last[key]||0)-(first[key]||0));return{windowMs:WINDOW,observedMs:last.wallMs-first.wallMs,contextId:last.contextId,samples:rows.length,mainThreadLag:distribution(rows.map(r=>r.mainThreadLagMs)),longTasks:distribution(h.longTasks.map(r=>r.durationMs)),counterDeltas:delta,peakVoices:Math.max(...rows.map(r=>r.peakVoices||0)),hardwareXrunsMeasured:false};}


