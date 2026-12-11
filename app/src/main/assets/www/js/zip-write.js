// Stored ZIP built from blobs. No Base64 or whole-archive concatenation while writing.
import { crcTable } from './packs.js';
const enc=new TextEncoder();
function header(n){return new DataView(new ArrayBuffer(n));}
function crcChunks(blob){return (async()=>{let c=0xffffffff;const reader=blob.stream().getReader();for(;;){const r=await reader.read();if(r.done)break;for(const b of r.value)c=crcTable[(c^b)&255]^(c>>>8);}return(c^0xffffffff)>>>0;})();}
export async function zipBlob(entries){
 if(entries.length>60000)throw Error('Trop de fichiers pour ZIP32');
 let offset=0;const parts=[],directory=[],seen=new Set();
 for(const e of entries){
  if(!e.name||e.name.includes('..')||e.name.startsWith('/')||seen.has(e.name))throw Error('Chemin ZIP invalide');seen.add(e.name);
  const name=enc.encode(e.name),blob=e.data instanceof Blob?e.data:new Blob([e.data]),size=blob.size;
  if(size>0xffffffff||offset+size+name.length+30>0xffffffff)throw Error('Archive trop grande pour ZIP32');
  const crc=await crcChunks(blob),l=header(30);l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x800,true);l.setUint32(14,crc,true);l.setUint32(18,size,true);l.setUint32(22,size,true);l.setUint16(26,name.length,true);parts.push(l.buffer,name,blob);
  const d=header(46);d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,0x800,true);d.setUint32(16,crc,true);d.setUint32(20,size,true);d.setUint32(24,size,true);d.setUint16(28,name.length,true);d.setUint32(42,offset,true);directory.push(d.buffer,name);offset+=30+name.length+size;
 }
 const size=directory.reduce((n,b)=>n+b.byteLength,0),end=header(22);end.setUint32(0,0x06054b50,true);end.setUint16(8,entries.length,true);end.setUint16(10,entries.length,true);end.setUint32(12,size,true);end.setUint32(16,offset,true);return new Blob([...parts,...directory,end.buffer],{type:'application/zip'});
}


