import {generateStudioIR} from './studio-ir-data.js';
let worker=null,unavailable=false,serial=0;const waiting=new Map(),counters={workerJobs:0,synchronousFallbacks:0};
export const studioIRStats=()=>({...counters,pending:waiting.size,worker:!!worker});
function fail(){worker?.terminate();worker=null;unavailable=true;for(const item of waiting.values()){clearTimeout(item.timer);item.reject(new Error('IR worker unavailable'));}waiting.clear();}
function getWorker(){if(unavailable||typeof Worker==='undefined')return null;if(worker)return worker;try{worker=new Worker(new URL('./studio-ir-worker.js',import.meta.url),{type:'module'});worker.onmessage=e=>{const item=waiting.get(e.data.id);if(!item)return;waiting.delete(e.data.id);clearTimeout(item.timer);if(e.data.error)item.reject(new Error(e.data.error));else item.resolve(e.data.data);};worker.onerror=e=>{e.preventDefault();fail();};return worker;}catch(_){unavailable=true;return null;}}
export async function requestStudioIR(rate,p){const w=getWorker();if(w){try{const data=await new Promise((resolve,reject)=>{const id=++serial,timer=setTimeout(fail,10000);waiting.set(id,{resolve,reject,timer});try{w.postMessage({id,rate,p});}catch(e){waiting.delete(id);clearTimeout(timer);reject(e);}});counters.workerJobs++;return data;}catch(_){/* Same PCM fallback on unsupported WebViews. */}}counters.synchronousFallbacks++;return generateStudioIR(rate,p);}


