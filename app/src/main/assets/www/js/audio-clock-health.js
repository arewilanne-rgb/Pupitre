// Compare clocks over long windows, never confuse a single render quantum with drift.
export class AudioClockHealth {
 constructor(){this.reset(null);}
 reset(contextId){this.contextId=contextId;this.anchor=null;this.previous=null;this.ratio=null;this.windowMs=0;this.badWindows=0;this.direction=0;this.status='warming';this.resyncs=0;this.lastResync=null;}
 observe({contextId,wallMs,contextTime,state,visible=true}){
  if(contextId!==this.contextId)this.reset(contextId);
  if(!visible||state!=='running'||!Number.isFinite(wallMs)||!Number.isFinite(contextTime)){this.anchor=null;this.previous=null;this.badWindows=0;this.status='paused';return this.snapshot();}
  const point={wallMs,contextTime};
  if(this.previous&&(wallMs<=this.previous.wallMs||wallMs-this.previous.wallMs>2000||contextTime<this.previous.contextTime)){this.anchor=null;this.badWindows=0;this.status='warming';}
  this.previous=point;
  if(!this.anchor){this.anchor=point;return this.snapshot();}
  const elapsed=wallMs-this.anchor.wallMs;if(elapsed<5000)return this.snapshot();
  this.ratio=(contextTime-this.anchor.contextTime)/(elapsed/1000);this.windowMs=elapsed;this.anchor=point;
  const direction=this.ratio>1.05?1:this.ratio<.95?-1:0;
  if(direction){this.badWindows=direction===this.direction?this.badWindows+1:1;this.direction=direction;const required=this.ratio>1.2||this.ratio<.8?2:3;this.status=this.badWindows>=required?'unstable':'suspect';}
  else{this.badWindows=0;this.direction=0;this.status='healthy';}
  return this.snapshot();
 }
 resynchronising(wallMs){this.resyncs++;this.lastResync={wallMs,result:'pending'};this.anchor=null;this.previous=null;this.badWindows=0;this.status='resynchronising';}
 resynchronised(wallMs,error=null){this.lastResync={wallMs,result:error?'failed':'completed',error:error?String(error):null};this.anchor=null;this.previous=null;this.badWindows=0;this.status=error?'unstable':'rechecking';}
 snapshot(){return {contextId:this.contextId,status:this.status,ratio:this.ratio,windowMs:this.windowMs,consecutiveBadWindows:this.badWindows,resyncs:this.resyncs,lastResync:this.lastResync?{...this.lastResync}:null,hardwareXrunsMeasured:false};}
}
function finite(value){return Number.isFinite(value)?value:null;}
export function readPlaybackStats(context){
 try{
  const s=context.playbackStats;
  if(s)return {supported:true,api:'playbackStats',unit:'seconds',underrunDuration:finite(s.underrunDuration),underrunEvents:finite(s.underrunEvents),totalDuration:finite(s.totalDuration),averageLatency:finite(s.averageLatency),minimumLatency:finite(s.minimumLatency),maximumLatency:finite(s.maximumLatency),scope:'browser playback path',hardwareXrunsMeasured:false};
  const old=context.playoutStats;
  if(old)return {supported:true,api:'playoutStats',unit:'seconds',underrunDuration:finite(old.fallbackFramesDuration/1000),underrunEvents:finite(old.fallbackFramesEvents),totalDuration:finite(old.totalFramesDuration/1000),averageLatency:finite(old.averageLatency/1000),minimumLatency:finite(old.minimumLatency/1000),maximumLatency:finite(old.maximumLatency/1000),scope:'browser playback path',hardwareXrunsMeasured:false};
 }catch(_){/* Optional WebView API. Never substitute invented zero counters. */}
 return {supported:false,api:null,hardwareXrunsMeasured:false};
}
export function readOutputTimestamp(context,now=performance.now()){
 try{
  const t=context.getOutputTimestamp?.();
  if(!t || !Number.isFinite(t.contextTime) || !Number.isFinite(t.performanceTime) || t.performanceTime<=0)return null;
  const ageMs=now-t.performanceTime;
  const leadMs=(context.currentTime-t.contextTime)*1000;
  return {contextTime:t.contextTime,performanceTime:t.performanceTime,renderAheadMs:leadMs,ageMs,
   reliable:ageMs>=-100 && ageMs<=1000 && leadMs>=-100 && leadMs<=1000,
   scope:'browser timestamp pair; renderAheadMs is not measured physical latency'};
 }catch{return null;}
}

// Read audio time first: a synchronous Android bridge may block. Native snapshots
// carry their own paired monotonic timestamp, independent of WebView scheduling.
export function readAudioClock(context){
 if(typeof context.clockSnapshot==='function')return context.clockSnapshot();
 const contextTime=context.currentTime;
 return {contextTime,wallMs:performance.now(),state:context.state};
}


// A stalled UI advances both clocks together. A burst of the audio clock alone
// must be handled before the transport walks through overdue events.
export class ClockDiscontinuityGuard {
 constructor(){this.previous=null;}
 reset(){this.previous=null;}
 observe(wallMs,audioTime,state){
  if(state!=='running' || !Number.isFinite(wallMs) || !Number.isFinite(audioTime)){
   this.reset();return false;
  }
  const previous=this.previous;
  this.previous={wallMs,audioTime};
  if(!previous || wallMs<previous.wallMs)return false;
  const wallDelta=(wallMs-previous.wallMs)/1000;
  const audioDelta=audioTime-previous.audioTime;
  return audioDelta<0 || Math.abs(audioDelta-wallDelta)>.5;
 }
}


