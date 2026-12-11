// Seek into an archive; never materialize the whole vendor download in RAM.
import {crcTable} from './packs.js';
const MAX_DIRECTORY=32*1048576,MAX_ENTRY=128*1048576;
export function safeExternalPath(value){
 const s=String(value).replace(/\\/g,'/');if(!s||s.includes('\0')||/^(?:\/|[a-z]+:)/i.test(s))throw Error('Chemin externe invalide');
 const parts=[];for(const p of s.split('/')){if(!p||p==='.')continue;if(p==='..'){if(!parts.length)throw Error('Chemin hors du dossier choisi');parts.pop();}else parts.push(p);}return parts.join('/');
}
export function resolveExternalPath(relative,base=''){return safeExternalPath((base?base+'/':'')+relative);}
const u64=(v,p)=>{const n=Number(v.getBigUint64(p,true));if(!Number.isSafeInteger(n)||n<0)throw Error('ZIP64 : taille hors limites');return n;};
async function bytes(blob,start,length){if(!Number.isSafeInteger(start)||start<0||length<0||start+length>blob.size)throw Error('Archive tronquée');return blob.slice(start,start+length).arrayBuffer();}
async function checkedBlob(stream,size,crc,name){
 if(size>MAX_ENTRY)throw Error('Échantillon trop volumineux (128 Mio maximum par fichier) : '+name);
 const reader=stream.getReader(),parts=[];let total=0,sum=0xffffffff;
 try{for(;;){const r=await reader.read();if(r.done)break;total+=r.value.length;if(total>size||total>MAX_ENTRY)throw Error('ZIP : taille décompressée incohérente');for(const b of r.value)sum=crcTable[(sum^b)&255]^(sum>>>8);parts.push(r.value);}}
 catch(e){await reader.cancel().catch(()=>{});throw e;}
 if(total!==size||((sum^0xffffffff)>>>0)!==crc)throw Error('Fichier ZIP corrompu : '+name);return new Blob(parts);
}
export async function openExternalZip(blob){
 if(blob.size<22)throw Error('ZIP tronqué');const tailStart=Math.max(0,blob.size-65557),tail=new DataView(await bytes(blob,tailStart,blob.size-tailStart));let e=-1;
 for(let i=tail.byteLength-22;i>=0;i--)if(tail.getUint32(i,true)===0x06054b50&&i+22+tail.getUint16(i+20,true)===tail.byteLength){e=i;break;}
 if(e<0)throw Error('Archive ZIP non reconnue');if(tail.getUint16(e+4,true)||tail.getUint16(e+6,true))throw Error('ZIP multipart non pris en charge');
 let count=tail.getUint16(e+10,true),length=tail.getUint32(e+12,true),offset=tail.getUint32(e+16,true);
 if(count===65535||length===0xffffffff||offset===0xffffffff){
  const locatorAt=tailStart+e-20,loc=new DataView(await bytes(blob,locatorAt,20));if(loc.getUint32(0,true)!==0x07064b50||loc.getUint32(4,true)||loc.getUint32(16,true)!==1)throw Error('ZIP64 multipart ou invalide');
  const z=new DataView(await bytes(blob,u64(loc,8),56));if(z.getUint32(0,true)!==0x06064b50||z.getUint32(16,true)||z.getUint32(20,true))throw Error('ZIP64 invalide');count=u64(z,32);length=u64(z,40);offset=u64(z,48);
 }
 if(count>100000||length>MAX_DIRECTORY||offset+length>tailStart+e)throw Error('Répertoire ZIP trop grand ou invalide');
 const cd=new DataView(await bytes(blob,offset,length)),entries=[],names=new Set(),decoder=new TextDecoder('utf-8',{fatal:true});let p=0;
 for(let i=0;i<count;i++){
  if(p+46>cd.byteLength||cd.getUint32(p,true)!==0x02014b50)throw Error('Répertoire ZIP tronqué');
  const flags=cd.getUint16(p+8,true),method=cd.getUint16(p+10,true),crc=cd.getUint32(p+16,true),nl=cd.getUint16(p+28,true),xl=cd.getUint16(p+30,true),cl=cd.getUint16(p+32,true);if(flags&1)throw Error('Archive chiffrée : choisis des fichiers audio accessibles');
  if(p+46+nl+xl+cl>cd.byteLength)throw Error('Répertoire ZIP invalide');
  const rawName=decoder.decode(new Uint8Array(cd.buffer,p+46,nl)),name=safeExternalPath(rawName);if(names.has(name))throw Error('Chemin ZIP répété : '+name);names.add(name);
  let csize=cd.getUint32(p+20,true),size=cd.getUint32(p+24,true),local=cd.getUint32(p+42,true),disk=cd.getUint16(p+34,true);let extra=p+46+nl;
  while(extra+4<=p+46+nl+xl){const tag=cd.getUint16(extra,true),len=cd.getUint16(extra+2,true),end=extra+4+len;if(end>p+46+nl+xl)throw Error('Champ ZIP invalide');if(tag===1){let q=extra+4;const read=()=>{if(q+8>end)throw Error('Champ ZIP64 tronqué');const n=u64(cd,q);q+=8;return n;};if(size===0xffffffff)size=read();if(csize===0xffffffff)csize=read();if(local===0xffffffff)local=read();if(disk===65535){if(q+4>end)throw Error('ZIP64 disque absent');disk=cd.getUint32(q,true);}}extra=end;}
  if(disk||[size,csize,local].some(n=>n===0xffffffff||!Number.isSafeInteger(n)))throw Error('ZIP64 incomplet ou multipart');
  if(!rawName.endsWith('/'))entries.push({name,size,method,crc,csize,local});p+=46+nl+xl+cl;
 }
 return {entries,async read(entry){
  if(!entries.includes(entry))throw Error('Entrée ZIP inconnue');if(entry.size>MAX_ENTRY)throw Error('Fichier de plus de 128 Mio : '+entry.name);
  const h=new DataView(await bytes(blob,entry.local,30));if(h.getUint32(0,true)!==0x04034b50||h.getUint16(6,true)&1||h.getUint16(8,true)!==entry.method)throw Error('En-tête ZIP incohérent');
  const start=entry.local+30+h.getUint16(26,true)+h.getUint16(28,true);if(start+entry.csize>offset)throw Error('Données ZIP hors limites');
  let stream=blob.slice(start,start+entry.csize).stream();if(entry.method===8){try{stream=stream.pipeThrough(new DecompressionStream('deflate-raw'));}catch(_){throw Error('Ce WebView ne lit pas ce ZIP compressé. Utilise un ZIP sans compression.');}}else if(entry.method!==0)throw Error('Méthode ZIP non prise en charge : '+entry.method);
  return checkedBlob(stream,entry.size,entry.crc,entry.name);
 }};
}
export async function externalSource(files){
 if(!files.length)throw Error('Aucun fichier choisi');
 if(files.length===1&&/\.(zip|dslibrary)$/i.test(files[0].name)){const archive=await openExternalZip(files[0]);return {entries:archive.entries,read:e=>archive.read(e),label:files[0].name};}
 const entries=files.map(file=>({name:safeExternalPath(file.webkitRelativePath||file.name),size:file.size,file}));if(new Set(entries.map(e=>e.name)).size!==entries.length)throw Error('Noms de fichiers répétés : conserve les dossiers dans un ZIP');
 return {entries,read:async e=>e.file,label:files.length===1?files[0].name:'Fichiers choisis'};
}
const sourceIndexes=new WeakMap();
export function findExternalEntry(source,path){
 let index=sourceIndexes.get(source);if(!index){const exact=new Map(),lower=new Map();for(const e of source.entries){exact.set(e.name,e);const key=e.name.toLowerCase();lower.set(key,lower.has(key)?null:e);}index={exact,lower};sourceIndexes.set(source,index);}
 if(index.exact.has(path))return index.exact.get(path);const key=path.toLowerCase(),entry=index.lower.get(key);if(!entry)throw Error((index.lower.has(key)?'Chemin ambigu : ':'Fichier manquant : ')+path);return entry;
}


