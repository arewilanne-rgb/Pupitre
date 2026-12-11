// Disposable native PCM only. Bank files, mappings and projects remain authoritative.
// Keys include the source digest and decoder revision; reads verify stored Float32 bits.
// 3.29.5 : budget 128 → 768 Mio, entrée 32 → 48 Mio : un morceau à 517 Mio de sons faisait tourner le cache à vide
// (rapport tablette : 178 évictions pour 60 succès) et redécodait presque tout à chaque démarrage.
let BUDGET=768*1048576;
export function setDecodedPCMBudgetForTests(bytes){BUDGET=bytes;}
const DB='pupitre-pcm-cache-v2',ENTRY_LIMIT=48*1048576,QUEUE_LIMIT=64*1048576,VERSION='native-pcm-2';
let opened=null,draining=null,queuedBytes=0,retryAfter=0;
let playbackBusy=()=>false;
export function setPcmPlaybackProbe(probe){playbackBusy=probe;}
const queued=new Map(),pending=new Map();
const stats={hits:0,misses:0,writes:0,evictions:0,errors:0,skippedDuringPlayback:0,skippedWrites:0,bytes:0,peakQueuedBytes:0};
const req=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
function db(){
 if(opened)return opened;
 opened=new Promise((ok,no)=>{const r=indexedDB.open(DB,1);
  r.onupgradeneeded=()=>{r.result.createObjectStore('pcm',{keyPath:'key'});r.result.createObjectStore('meta',{keyPath:'key'});};
  r.onsuccess=()=>{const d=r.result;d.onversionchange=()=>{d.close();opened=null;};
   const t=d.transaction('meta'),all=t.objectStore('meta').getAll();all.onsuccess=()=>{stats.bytes=all.result.reduce((n,e)=>n+e.bytes,0);};
   ok(d);};
  r.onerror=()=>{opened=null;no(r.error);};r.onblocked=()=>{opened=null;no(Error('Cache PCM occupé'));};
 });return opened;
}
async function tx(mode,fn){const d=await db();return new Promise((ok,no)=>{
 const t=d.transaction(['pcm','meta'],mode);let value;
 t.oncomplete=()=>Promise.resolve(value).then(ok,no);t.onerror=t.onabort=()=>no(t.error||Error('Cache PCM indisponible'));
 try{value=fn(t.objectStore('pcm'),t.objectStore('meta'));if(value?.catch)value.catch(()=>{try{t.abort();}catch(_){}});}catch(e){try{t.abort();}catch(_){}no(e);}
});}
function key(r){return /^[a-f0-9]{64}$/i.test(r?.sha256||'')&&Number.isInteger(r.sampleRate)&&r.sampleRate>=8000&&r.sampleRate<=192000&&[1,2].includes(r.channels)?[VERSION,r.sha256.toLowerCase(),r.channels,r.sampleRate,r.bitDepth??'native'].join(':'):null;}
const hex=bytes=>Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
const digest=async channels=>(await Promise.all(channels.map(a=>crypto.subtle.digest('SHA-256',a).then(hex)))).join(':');
function failure(){stats.errors++;retryAfter=Date.now()+30000;}
function valid(value,r){return value&&Number.isInteger(value.frames)&&value.frames>0&&value.frames*value.channelsCount*4<=ENTRY_LIMIT&&value.sampleRate===r.sampleRate&&value.channelsCount===r.channels&&(r.frames==null||value.frames===r.frames)&&value.channels?.length===r.channels&&value.channels.every(a=>a instanceof ArrayBuffer&&a.byteLength===value.frames*4);}
export async function readDecodedPCM(r){
 const k=key(r);if(!k||Date.now()<retryAfter)return null;
 try{const value=await tx('readonly',s=>req(s.get(k)));if(!value){stats.misses++;return null;}
  if(!valid(value,r)||await digest(value.channels)!==value.digest){await tx('readwrite',(s,m)=>{s.delete(k);m.delete(k);});stats.bytes=Math.max(0,stats.bytes-(value.bytes||0));stats.errors++;stats.misses++;return null;}
  const buffer=new AudioBuffer({numberOfChannels:r.channels,length:value.frames,sampleRate:r.sampleRate});value.channels.forEach((a,c)=>buffer.copyToChannel(new Float32Array(a),c));stats.hits++;
  // Refresh recency in a short transaction. Another window may have evicted it.
  void tx('readwrite',(_,m)=>{const get=m.get(k);get.onsuccess=()=>{if(get.result)m.put({...get.result,at:Date.now()});};}).catch(()=>{});
  return buffer;
 }catch(_){failure();return null;}
}
async function write(k,r,buffer){
 const channels=[];
 for(let c=0;c<buffer.numberOfChannels;c++)channels.push(buffer.getChannelData(c).slice().buffer);
 const size=buffer.length*buffer.numberOfChannels*4,hash=await digest(channels);
 await tx('readwrite',(s,m)=>{const all=m.getAll();all.onsuccess=()=>{
  const entries=all.result.filter(e=>e.key!==k).sort((a,b)=>a.at-b.at);let bytes=entries.reduce((n,e)=>n+e.bytes,0)+size;
  for(const old of entries){if(bytes<=BUDGET)break;s.delete(old.key);m.delete(old.key);bytes-=old.bytes;stats.evictions++;}
  const at=Date.now();s.put({key:k,channels,digest:hash,frames:buffer.length,channelsCount:buffer.numberOfChannels,sampleRate:buffer.sampleRate,bytes:size,at});m.put({key:k,bytes:size,at});stats.bytes=bytes;
 };});stats.writes++;
}
async function drain(){
 try{while(queued.size){
  // Yield before copying PCM so preparing a bank doesn't monopolize the UI thread.
  await new Promise(ok=>setTimeout(ok,0));
  const [k,item]=queued.entries().next().value;queued.delete(k);queuedBytes-=item.bytes;
  let saved=false;try{if(playbackBusy()){stats.skippedDuringPlayback++;stats.skippedWrites++;}else if(Date.now()>=retryAfter){await write(k,item.region,item.buffer);saved=true;}}catch(_){failure();}
  pending.delete(k);item.resolve(saved);
 }}finally{draining=null;}
}
export function rememberDecodedPCM(r,buffer){
 const k=key(r),size=buffer.length*buffer.numberOfChannels*4;
 if(!k||size>ENTRY_LIMIT||buffer.sampleRate!==r.sampleRate||buffer.numberOfChannels!==r.channels||r.frames!=null&&r.frames!==buffer.length||Date.now()<retryAfter){stats.skippedWrites++;return Promise.resolve(false);}
 if(playbackBusy()){stats.skippedDuringPlayback++;stats.skippedWrites++;return Promise.resolve(false);}
 if(pending.has(k))return pending.get(k);
 if(queuedBytes+size>QUEUE_LIMIT||queued.size>=32){stats.skippedWrites++;return Promise.resolve(false);}
 let resolve;const result=new Promise(ok=>{resolve=ok;});pending.set(k,result);queued.set(k,{region:{...r},buffer,bytes:size,resolve});queuedBytes+=size;stats.peakQueuedBytes=Math.max(stats.peakQueuedBytes,queuedBytes);
 if(!draining)draining=drain();return result;
}
export async function flushDecodedPCM(){while(draining)await draining;}
export const decodedPCMStats=()=>({...stats,budgetBytes:BUDGET,entryLimitBytes:ENTRY_LIMIT,queuedBytes,queueBudgetBytes:QUEUE_LIMIT,writeActive:!!draining,disposable:true,sourceFilesChanged:false});


