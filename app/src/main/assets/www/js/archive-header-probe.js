// Diagnostic reads only a bounded decompressed prefix, without claiming CRC
// verification. Actual bank installation still reads and checks the whole entry.
export async function zipEntryPrefix(blob,e,limit=65536,signal=null){
 if(!Number.isInteger(limit)||limit<12||limit>2*1048576)throw Error('Limite de lecture invalide');
 if(signal?.aborted)throw new DOMException('Analyse annulée','AbortError');
 const raw=await blob.slice(e.local,e.local+30).arrayBuffer(),h=new DataView(raw);
 if(raw.byteLength!==30||h.getUint32(0,true)!==0x04034b50||h.getUint16(6,true)&1||h.getUint16(8,true)!==e.method)throw Error('En-tête ZIP incohérent');
 const at=e.local+30+h.getUint16(26,true)+h.getUint16(28,true);
 if(at+e.csize>blob.size)throw Error('Données ZIP tronquées');
 if(e.method===0)return new Uint8Array(await blob.slice(at,at+Math.min(limit,e.size)).arrayBuffer());
 if(e.method!==8)throw Error('Compression ZIP non prise en charge : '+e.method);
 let stream;try{stream=blob.slice(at,at+e.csize).stream().pipeThrough(new DecompressionStream('deflate-raw'));}catch(_){throw Error('Ouvre ce fichier avec une version récente de Chrome : décompression ZIP indisponible.');}
 const reader=stream.getReader(),parts=[];let total=0;
 try{while(total<limit){if(signal?.aborted)throw new DOMException('Analyse annulée','AbortError');const r=await reader.read();if(r.done)break;const n=Math.min(r.value.length,limit-total);parts.push(r.value.slice(0,n));total+=n;}}
 finally{await reader.cancel().catch(()=>{});}
 const out=new Uint8Array(total);let p=0;for(const b of parts){out.set(b,p);p+=b.length;}return out;
}


