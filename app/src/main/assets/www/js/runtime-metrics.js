// Bounded software timings; no PCM, song data or invented hardware metrics.
const stages=new Map(),CAP=256,WINDOW=60000;
export function markDuration(name,start,failed=false){const end=performance.now(),duration=Math.max(0,end-start);if(!Number.isFinite(duration))return;let s=stages.get(name);if(!s){if(stages.size>=48)return;s={count:0,failed:0,totalMs:0,maxMs:0,samples:[],next:0};stages.set(name,s);}s.count++;s.failed+=failed?1:0;s.totalMs+=duration;s.maxMs=Math.max(s.maxMs,duration);s.samples[s.next]={at:end,ms:duration};s.next=(s.next+1)%CAP;}
export function timingSummary(){const t=performance.now(),out={};for(const[name,s]of stages){const a=s.samples.filter(x=>x.at>=t-WINDOW).map(x=>x.ms).sort((a,b)=>a-b),p=k=>a.length?a[Math.ceil(k*a.length)-1]:null;out[name]={cumulative:{count:s.count,failed:s.failed,totalMs:s.totalMs,maxMs:s.maxMs},recent:{windowMs:WINDOW,retained:a.length,capacity:CAP,possiblyTruncated:a.length===CAP,p50Ms:p(.5),p95Ms:p(.95),p99Ms:p(.99),maxMs:a.length?a.at(-1):null}};}return out;}


