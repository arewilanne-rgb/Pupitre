import { crc32 } from './packs.js';
const decoder=new TextDecoder();
export async function openZipBlob(file,{maxBytes=1073741824,maxEntries=4096}={}){
 const blob=file instanceof Blob?file:file.blob?await file.blob():new Blob([await file.arrayBuffer()]);if(blob.size<22||blob.size>maxBytes)throw Error('Taille d’archive invalide');
 const tail=await blob.slice(Math.max(0,blob.size-66000)).arrayBuffer(),v=new DataView(tail);let end=-1;
 for(let i=tail.byteLength-22;i>=0;i--)if(v.getUint32(i,true)===0x06054b50&&i+22+v.getUint16(i+20,true)===tail.byteLength){end=i;break;}
 if(end<0||v.getUint16(end+4,true)||v.getUint16(end+6,true))throw Error('ZIP32 simple requis');
 const count=v.getUint16(end+10,true),size=v.getUint32(end+12,true),offset=v.getUint32(end+16,true);if(count>maxEntries||offset+size>blob.size||size>16*1048576)throw Error('Répertoire ZIP invalide');
 const data=await blob.slice(offset,offset+size).arrayBuffer(),d=new DataView(data),entries=new Map();let p=0,total=0;
 for(let i=0;i<count;i++){
  if(p+46>data.byteLength||d.getUint32(p,true)!==0x02014b50)throw Error('Répertoire ZIP abîmé');
  const flags=d.getUint16(p+8,true),method=d.getUint16(p+10,true),crc=d.getUint32(p+16,true),compressed=d.getUint32(p+20,true),length=d.getUint32(p+24,true),nl=d.getUint16(p+28,true),xl=d.getUint16(p+30,true),cl=d.getUint16(p+32,true),local=d.getUint32(p+42,true);
  if(p+46+nl+xl+cl>data.byteLength||flags&1||![0,8].includes(method)||local+30+compressed>offset)throw Error('Entrée ZIP invalide');
  const name=decoder.decode(new Uint8Array(data,p+46,nl));if(name.startsWith('/')||name.includes('..')||name.includes('\\')||entries.has(name))throw Error('Chemin ZIP refusé');total+=length;if(total>maxBytes)throw Error('Archive décompressée trop volumineuse');
  if(!name.endsWith('/'))entries.set(name,{name,length,compressed,local,method,crc});p+=46+nl+xl+cl;
 }
 async function read(name,limit=64*1048576){const e=entries.get(name);if(!e||e.length>limit)throw Error('Fichier manquant ou trop grand : '+name);const h=new DataView(await blob.slice(e.local,e.local+30).arrayBuffer());if(h.getUint32(0,true)!==0x04034b50)throw Error('En-tête ZIP invalide');const start=e.local+30+h.getUint16(26,true)+h.getUint16(28,true);if(start+e.compressed>offset)throw Error('Données ZIP invalides');let stream=blob.slice(start,start+e.compressed).stream();if(e.method===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'));const reader=stream.getReader(),chunks=[];let n=0;for(;;){const r=await reader.read();if(r.done)break;n+=r.value.length;if(n>e.length){await reader.cancel();throw Error('Expansion ZIP incohérente');}chunks.push(r.value);}const out=new Uint8Array(n);let at=0;for(const x of chunks){out.set(x,at);at+=x.length;}if(n!==e.length||crc32(out.buffer)!==e.crc)throw Error('CRC ZIP incorrect : '+name);return out.buffer;}
 return{entries,read};
}


