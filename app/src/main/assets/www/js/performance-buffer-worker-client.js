import {analyseSustain,makeSustainLoop} from './performance-buffer-data.js';
let worker=null,unavailable=false,serial=0;
const waiting=new Map(),stats={workerJobs:0,workerFailures:0,synchronousFallbacks:0};
function fail(){worker?.terminate();worker=null;unavailable=true;stats.workerFailures++;for(const job of waiting.values()){clearTimeout(job.timer);job.reject(Error('Preparation worker unavailable'));}waiting.clear();}
function getWorker(){
 if(unavailable||typeof Worker==='undefined')return null;if(worker)return worker;
 try{worker=new Worker(new URL('./performance-buffer-worker.js',import.meta.url),{type:'module'});
  worker.onmessage=({data})=>{const job=waiting.get(data.id);if(!job)return;waiting.delete(data.id);clearTimeout(job.timer);if(data.error)job.reject(Error(data.error));else job.resolve(data);};
  worker.onerror=e=>{e.preventDefault();fail();};return worker;
 }catch(_){unavailable=true;return null;}
}
export async function requestSustainData(buffer){
 const w=getWorker();
 if(w)try{
  // Transfer copies only: never detach the original PCM used by sounding notes.
  const planes=Array.from({length:buffer.numberOfChannels},(_,c)=>buffer.getChannelData(c).slice());
  const result=await new Promise((resolve,reject)=>{const id=++serial,timer=setTimeout(fail,30000);waiting.set(id,{resolve,reject,timer});try{w.postMessage({id,rate:buffer.sampleRate,planes},planes.map(d=>d.buffer));}catch(e){waiting.delete(id);clearTimeout(timer);reject(e);}});
  stats.workerJobs++;return result;
 }catch(_){/* Keep the identical PCM path on unsupported WebViews. */}
 stats.synchronousFallbacks++;const planes=Array.from({length:buffer.numberOfChannels},(_,c)=>buffer.getChannelData(c)),info=analyseSustain(buffer.sampleRate,planes);
 return {info,loop:makeSustainLoop(buffer.sampleRate,planes,info)};
}
export const sustainWorkerStats=()=>({...stats,worker:!!worker,pendingWorkerJobs:waiting.size});


