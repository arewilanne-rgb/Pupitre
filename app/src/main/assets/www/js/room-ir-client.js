import {cooperativeRoomIR} from './room-ir-data.js';
import {PriorityTaskQueue} from './audio-jobs.js';
let worker=null,unavailable=false,serial=0;const waiting=new Map(),queue=new PriorityTaskQueue(1,'roomIR'),stats={workerJobs:0,workerFailures:0,cooperativeFallbacks:0};
function fail(){worker?.terminate();worker=null;unavailable=true;for(const p of waiting.values()){clearTimeout(p.timer);p.reject(Error('Worker de salle indisponible'));}waiting.clear();}
function getWorker(){if(unavailable||typeof Worker==='undefined')return null;if(worker)return worker;try{worker=new Worker(new URL('./room-ir-worker.js',import.meta.url),{type:'module'});worker.onmessage=e=>{const p=waiting.get(e.data.id);if(!p)return;waiting.delete(e.data.id);clearTimeout(p.timer);e.data.error?p.reject(Error(e.data.error)):p.resolve(e.data.data);};worker.onerror=e=>{e.preventDefault();fail();};return worker;}catch(_){unavailable=true;return null;}}
export function requestRoomIR(kind,rate,args){return queue.run(JSON.stringify([kind,rate,args]),async()=>{const w=getWorker();if(w){try{const result=await new Promise((resolve,reject)=>{const id=++serial,timer=setTimeout(fail,30000);waiting.set(id,{resolve,reject,timer});try{w.postMessage({id,kind,rate,args});}catch(e){waiting.delete(id);clearTimeout(timer);reject(e);}});stats.workerJobs++;return result;}catch(_){stats.workerFailures++;}}stats.cooperativeFallbacks++;return cooperativeRoomIR(kind,rate,args);});}
export const roomWorkerStats=()=>({...stats,worker:!!worker,queue:queue.stats()});


