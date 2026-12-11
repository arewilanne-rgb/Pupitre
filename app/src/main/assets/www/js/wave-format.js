// One uncompressed WAVE format contract for import and direct PCM playback.
// Format diagnostics contain fmt metadata only, never sample data.
export const PCM_BITS=[8,16,24,32],FLOAT_BITS=[32,64];
export function waveFormatSummary(fmt){
 if(!fmt)return null;
 return Object.fromEntries(['containerEncoding','encoding','channels','sampleRate','byteRate','align','bitDepth','validBits','channelMask','fmtHex'].filter(k=>fmt[k]!==undefined).map(k=>[k,fmt[k]]));
}
export function waveFormatError(message,fmt){const e=Error(message);e.waveFormat=waveFormatSummary(fmt);return e;}
// Some BWF exporters count the final WORD pad inside a mono PCM24 data
// chunk. Accept exactly one zero byte, only at the physical RIFF/file end.
// All complete 24-bit samples remain unchanged. Never floor arbitrary lengths.
export function terminalWavePadCandidate(fmt,dataStart,dataSize,riffEnd,fileBytes){
 return fmt?.encoding===1&&fmt.bitDepth===24&&fmt.channels===1&&fmt.align===3&&
  Number.isSafeInteger(dataSize)&&dataSize>3&&dataSize%3===1&&dataSize%2===0&&
  dataStart+dataSize===riffEnd&&riffEnd===fileBytes;
}
export function waveDataLayout(fmt,dataStart,dataSize,riffEnd,fileBytes,tailIsZero=false){
 if(dataSize%fmt.align===0)return{dataStart,dataSize,dataPadding:0,declaredDataSize:dataSize};
 if(terminalWavePadCandidate(fmt,dataStart,dataSize,riffEnd,fileBytes)&&tailIsZero)
  return{dataStart,dataSize:dataSize-1,dataPadding:1,declaredDataSize:dataSize};
 const e=waveFormatError('WAV : bloc audio non aligné sur les trames',fmt);
 e.waveData={dataStart,declaredDataSize:dataSize,unalignedBytes:dataSize%fmt.align,terminalPadCandidate:terminalWavePadCandidate(fmt,dataStart,dataSize,riffEnd,fileBytes),tailIsZero};throw e;
}
export function readWaveFormat(bytes){
 const u=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes),v=new DataView(u.buffer,u.byteOffset,u.byteLength);
 const fmt={fmtHex:Array.from(u.subarray(0,64),x=>x.toString(16).padStart(2,'0')).join('')};
 const fail=s=>{throw waveFormatError(s,fmt);};
 if(u.length<16||u.length>4096)fail('WAV : bloc fmt invalide');
 Object.assign(fmt,{containerEncoding:v.getUint16(0,true),encoding:v.getUint16(0,true),channels:v.getUint16(2,true),sampleRate:v.getUint32(4,true),byteRate:v.getUint32(8,true),align:v.getUint16(12,true),bitDepth:v.getUint16(14,true)});fmt.validBits=fmt.bitDepth;
 if(fmt.encoding===65534){
  if(u.length<40||v.getUint16(16,true)<22||18+v.getUint16(16,true)>u.length)fail('WAV extensible tronqué');
  fmt.validBits=v.getUint16(18,true)||fmt.bitDepth;fmt.channelMask=v.getUint32(20,true);fmt.encoding=v.getUint32(24,true);
  const guid=[0,0,16,0,128,0,0,170,0,56,155,113];if(guid.some((x,i)=>u[28+i]!==x))fail('WAV extensible : sous-format non PCM');
 }
 if(![1,3].includes(fmt.encoding)||fmt.encoding===1&&!PCM_BITS.includes(fmt.bitDepth)||fmt.encoding===3&&!FLOAT_BITS.includes(fmt.bitDepth))fail('WAV : PCM 8/16/24/32 ou flottant 32/64 requis');
 if(![1,2].includes(fmt.channels)||fmt.sampleRate<8000||fmt.sampleRate>192000||fmt.align!==fmt.channels*fmt.bitDepth/8||fmt.validBits<1||fmt.validBits>fmt.bitDepth)fail('WAV : format PCM incohérent (canaux, fréquence ou alignement)');
 return fmt;
}


