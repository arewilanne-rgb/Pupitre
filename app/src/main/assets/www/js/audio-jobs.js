import {markDuration} from './runtime-metrics.js';
// Limit expensive asynchronous jobs across all callers. Highest priority first, FIFO within a priority.
export class PriorityTaskQueue {
 constructor(limit=2,label='jobs'){this.label=label;this.limit=limit;this.active=0;this.peakActive=0;this.pending=[];this.jobs=new Map();this.sequence=0;this.started=0;this.completed=0;this.failed=0;this.cancelled=0;this.promotions=0;}
 run(key,task,priority=0){const old=this.jobs.get(key);if(old){this.promote(key,priority);return old.promise;}let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;}),job={key,task,priority,sequence:this.sequence++,promise,resolve,reject,started:false,enqueuedAt:performance.now()};this.jobs.set(key,job);this.pending.push(job);this.pump();return promise;}
 promote(key,priority){const job=this.jobs.get(key);if(job&&!job.started&&priority>job.priority){job.priority=priority;this.promotions++;}}
 pump(){while(this.active<this.limit&&this.pending.length){let index=0;for(let i=1;i<this.pending.length;i++)if(this.pending[i].priority>this.pending[index].priority)index=i;const job=this.pending.splice(index,1)[0];job.started=true;const startedAt=performance.now();markDuration(this.label+'.queueWait',job.enqueuedAt);this.active++;this.started++;this.peakActive=Math.max(this.peakActive,this.active);const done=(failed,value)=>{const cancelled=failed&&value?.name==='AbortError';markDuration(this.label+'.work',startedAt,failed&&!cancelled);this.active--;if(this.jobs.get(job.key)===job)this.jobs.delete(job.key);if(failed){if(cancelled)this.cancelled++;else this.failed++;job.reject(value);}else{this.completed++;job.resolve(value);}this.pump();};Promise.resolve().then(job.task).then(value=>done(false,value),error=>done(true,error));}}
 stats(){return{active:this.active,pending:this.pending.length,peakActive:this.peakActive,limit:this.limit,started:this.started,completed:this.completed,failed:this.failed,cancelled:this.cancelled,promotions:this.promotions};}
}
// One timer services all streaming voices; an async pump is never started twice concurrently.
export class AsyncPumpClock {
 constructor(interval=40,{setTimer=setTimeout,clearTimer=clearTimeout,onError=()=>{}}={}){this.interval=interval;this.setTimer=(fn,ms)=>setTimer(fn,ms);this.clearTimer=id=>clearTimer(id);this.onError=onError;this.items=new Set();this.timer=null;this.ticks=0;this.calls=0;}
 add(fn){const item={fn,busy:false};this.items.add(item);this.schedule();return()=>{this.items.delete(item);if(!this.items.size&&this.timer!==null){this.clearTimer(this.timer);this.timer=null;}};}
 schedule(){if(this.timer!==null||!this.items.size)return;this.timer=this.setTimer(()=>this.tick(),this.interval);}
 tick(){this.timer=null;this.ticks++;for(const item of this.items){if(item.busy)continue;item.busy=true;this.calls++;let run;try{run=item.fn();}catch(e){run=Promise.reject(e);}Promise.resolve(run).then(()=>{item.busy=false;},e=>{item.busy=false;this.onError(e);});}this.schedule();}
 stats(){return{voices:this.items.size,timerActive:this.timer!==null,ticks:this.ticks,calls:this.calls};}
}


