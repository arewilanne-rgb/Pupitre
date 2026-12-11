import {readWaveFormat,waveFormatSummary,terminalWavePadCandidate} from './wave-format.js';
const tag=(u,p)=>String.fromCharCode(...u.subarray(p,p+4));
// No audio bytes are returned. fmtHex represents the fmt chunk exclusively.
export function waveHeaderProbe(prefix,fileBytes){
 const u=prefix instanceof Uint8Array?prefix:new Uint8Array(prefix),v=new DataView(u.buffer,u.byteOffset,u.byteLength),chunks=[];let fmt=null,data=null,formatError=null;
 if(u.length<12)return{error:'En-tête tronqué',needsBytes:12};
 if(tag(u,0)!=='RIFF'||tag(u,8)!=='WAVE')return{error:'Fichier non RIFF/WAVE',signature:tag(u,0)};
 const riffBytes=v.getUint32(4,true)+8;if(riffBytes>fileBytes)return{error:'RIFF annoncé au-delà du fichier',riffBytes,fileBytes};
 const result=extra=>({riffBytes,format:waveFormatSummary(fmt),...(formatError?{formatError}:{}),...(data?{data}:{}),chunks,...extra});
 let p=12;
 for(let count=0;count<1024&&p+8<=riffBytes;count++){
  if(p+8>u.length)return result({needsBytes:p+8});
  const name=tag(u,p),size=v.getUint32(p+4,true),at=p+8;if(chunks.length<16)chunks.push({name,bytes:size,offset:p});
  if(at+size>riffBytes)return result({error:'Bloc WAV annoncé au-delà du RIFF'});
  if(name==='fmt '){
   if(size>4096||size<16)return result({error:'Taille fmt invalide'});
   if(at+size>u.length)return result({needsBytes:at+size});
   try{fmt=readWaveFormat(u.subarray(at,at+size));}catch(e){fmt=e.waveFormat;formatError=e.message;}
  }else if(name==='data')data={offset:at,bytes:size};
  if(fmt&&data){const legacyAccepted=!formatError&&[1,3].includes(fmt.encoding)&&(fmt.encoding===1?[8,16,24,32].includes(fmt.bitDepth):fmt.bitDepth===32)&&fmt.align===fmt.channels*fmt.bitDepth/8&&data.bytes%fmt.align===0;
   const paddingCandidate=!formatError&&terminalWavePadCandidate(fmt,data.offset,data.bytes,riffBytes,fileBytes),tailAvailable=u.length>=data.offset+data.bytes,candidateAccepted=!formatError&&(data.bytes>0&&data.bytes%fmt.align===0?true:paddingCandidate?(tailAvailable?u[data.offset+data.bytes-1]===0:null):false);
   return result({legacy3292Accepted:legacyAccepted,candidateAccepted,...(paddingCandidate?{terminalZeroPadCandidate:true,tailChecked:tailAvailable}:{}),frames:fmt.align?(paddingCandidate&&candidateAccepted?data.bytes-1:data.bytes)/fmt.align:null});}
  p=at+size+(size&1);
 }
 return result({error:'Bloc fmt ou data introuvable'});
}


