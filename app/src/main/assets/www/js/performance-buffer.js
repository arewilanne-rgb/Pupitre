import {analyseSustain,makeSustainLoop} from './performance-buffer-data.js';
import {requestSustainData,sustainWorkerStats} from './performance-buffer-worker-client.js';
import {PriorityTaskQueue} from './audio-jobs.js';
// Source keys stay weak. The LRU retains loop copies only, never their original sample.
const analyses=new WeakMap(),loops=new WeakMap(),lru=new Map(),jobs=new PriorityTaskQueue(1,'sustain');
const BUDGET=96*1048576;let bytes=0,evictions=0,synchronous=0;
const planes=b=>Array.from({length:b.numberOfChannels},(_,c)=>b.getChannelData(c));
function remember(buffer,result){
 const size=result.buffer===buffer?0:result.buffer.length*result.buffer.numberOfChannels*4,entry={result,bytes:size};
 loops.set(buffer,entry);if(!size)return result;
 lru.set(entry,size);bytes+=size;
 while(bytes>BUDGET&&lru.size){const old=lru.keys().next().value;lru.delete(old);bytes-=old.bytes;old.result=null;evictions++;}
 return result;
}
function materialize(ctx,buffer,data){
 if(!data)return {buffer};const p=data.planes,out=ctx.createBuffer(p.length,p[0].length,buffer.sampleRate);
 p.forEach((d,c)=>out.getChannelData(c).set(d));return {buffer:out,start:data.start,end:data.end};
}
export function sustainAnalysis(buffer){let info=analyses.get(buffer);if(!info){info=analyseSustain(buffer.sampleRate,planes(buffer));analyses.set(buffer,info);}return info;}
function loopHit(buffer){const entry=loops.get(buffer);if(!entry?.result)return null;if(entry.bytes){lru.delete(entry);lru.set(entry,entry.bytes);}return entry.result;}
export function sustainedBuffer(ctx,buffer){const ready=loopHit(buffer);if(ready)return ready;synchronous++;return remember(buffer,materialize(ctx,buffer,makeSustainLoop(buffer.sampleRate,planes(buffer),sustainAnalysis(buffer))));}
export function preparedSustain(buffer){const info=analyses.get(buffer),loop=loopHit(buffer);return info&&loop?{info,loop}:null;}
export function prepareSustain(ctx,buffer,priority=10){
 const ready=preparedSustain(buffer);if(ready)return Promise.resolve(ready);
 return jobs.run(buffer,async()=>{
  const cached=preparedSustain(buffer);if(cached)return cached;
  const data=await requestSustainData(buffer);
  analyses.set(buffer,data.info);const loop=materialize(ctx,buffer,data.loop);remember(buffer,loop);
  return {info:data.info,loop};
 },priority);
}
export const sustainPreparationStats=()=>({bytes,budgetBytes:BUDGET,cachedLoops:lru.size,evictions,synchronousLoops:synchronous,queue:jobs.stats(),...sustainWorkerStats()});
export function canLinkNative(previous,time){return !!(previous&&!previous.ambiguous&&!previous.v.cancelled&&!previous.v.supersededByLegato&&previous.v.sampleStarted&&time>=previous.t&&time<Math.min(previous.off,previous.v.end)+.035&&(!Number.isFinite(previous.v.releasedAt)||time-previous.v.releasedAt<=.035));}


