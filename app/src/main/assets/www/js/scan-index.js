import {installedPacks} from './packs.js';
const READER_REV='scan-3.15.1';
let database;
function db(){return database||(database=new Promise((resolve,reject)=>{const r=indexedDB.open('pupitre-scan-index',1);r.onupgradeneeded=()=>r.result.createObjectStore('sources');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);}));}
function stat(f){const time=f.modified??f.lastModified;return f.sourceId&&Number.isFinite(time)&&time>0&&f.size>=0?{key:f.sourceId,identity:f.size+':'+time}:null;}
async function op(mode,fn){const d=await db();return new Promise((resolve,reject)=>{const t=d.transaction('sources',mode),r=fn(t.objectStore('sources'));let result;r.onsuccess=()=>{result=r.result;};t.oncomplete=()=>resolve(result);t.onabort=t.onerror=()=>reject(t.error);});}
export async function unchangedSource(file,context){const s=stat(file);if(!s||context.forceFull||/\.(sfz|dspreset)$/i.test(file.name))return false;try{const r=await op('readonly',x=>x.get(s.key));if(!r||r.reader!==READER_REV||r.identity!==s.identity)return false;if(r.banks?.length)return r.banks.every(ref=>installedPacks().some(p=>p.id===ref.id&&p.contentHash===ref.hash));if(r.projects?.length)return r.projects.every(hash=>context.have?.has(hash));return false;}catch(_){return false;}}
export async function rememberSource(file,references){const s=stat(file);if(!s)return;try{await op('readwrite',x=>x.put({...references,...(references.bankIds?{banks:references.bankIds.map(id=>installedPacks().find(p=>p.id===id)).filter(Boolean).map(p=>({id:p.id,hash:p.contentHash}))}:{}),reader:READER_REV,identity:s.identity},s.key));}catch(_){/* no index: normal content-deduplicated scan remains available */}}
export async function clearScanIndex(){try{await op('readwrite',x=>x.clear());}catch(_){}}


