import {yieldAudioWork} from './audio-yield.js';
import {readWaveFormat,waveDataLayout} from './wave-format.js';
// Decode uncompressed WAVE directly. No browser codec, resampling or normalization.
// AudioBuffer uses Float32; integer PCM32 is rounded only at that final boundary.
function* decodePcmWaveBlocks(bytes, create) {
 const v=new DataView(bytes),u=new Uint8Array(bytes),tag=p=>String.fromCharCode(...u.subarray(p,p+4));
 if(bytes.byteLength<12||tag(0)!=='RIFF'||tag(8)!=='WAVE')return null;
 let fmt,data;
 for(let p=12;p+8<=bytes.byteLength;){const n=v.getUint32(p+4,true),at=p+8;if(at+n>bytes.byteLength)throw Error('WAV tronqué');
  if(tag(p)==='fmt '){const f=readWaveFormat(new Uint8Array(bytes,at,n));fmt={code:f.encoding,channels:f.channels,rate:f.sampleRate,align:f.align,bits:f.bitDepth,valid:f.validBits};
  }else if(tag(p)==='data'){if(data)throw Error('WAV : plusieurs blocs audio non pris en charge');data={at,n};}p=at+n+(n&1);
 }
 if(!fmt||!data)throw Error('WAV : en-tête ou données absentes');
 const {code,channels,rate,align,bits,valid}=fmt;
 if(![1,3].includes(code)||code===1&&![8,16,24,32].includes(bits)||code===3&&![32,64].includes(bits))throw Error('WAV : PCM 8/16/24/32 ou flottant 32/64 requis');
 if(![1,2].includes(channels)||rate<8000||rate>192000||align!==channels*bits/8||valid<1||valid>bits)throw Error('WAV : format PCM incohérent');
 const layout=waveDataLayout({encoding:code,channels,bitDepth:bits,align},data.at,data.n,v.getUint32(4,true)+8,bytes.byteLength,u[data.at+data.n-1]===0);
 const frames=layout.dataSize/align;if(!frames||frames*channels*4>384*1048576)throw Error('WAV : tampon décodé supérieur à 384 Mio ou vide');
 const b=create(channels,frames,rate),step=bits/8;
 // Integer PCM is finite by construction. Choose the decoding loop once per
 // channel, keeping the per-frame work to one conversion and one Float32 write.
 if(code===1){
  for(let c=0;c<channels;c++){
   const out=b.getChannelData(c);
   let offset=data.at+c*step;
   for(let block=0;block<frames;block+=16384){
   const end=Math.min(frames,block+16384);
   if(bits===24){
    for(let i=block;i<end;i++,offset+=align){
     const signed=(u[offset]<<8 | u[offset+1]<<16 | u[offset+2]<<24)>>8;
     out[i]=signed/8388608;
    }
   }else if(bits===16){
    for(let i=block;i<end;i++,offset+=align)out[i]=v.getInt16(offset,true)/32768;
   }else if(bits===8){
    for(let i=block;i<end;i++,offset+=align)out[i]=(u[offset]-128)/128;
   }else{
    for(let i=block;i<end;i++,offset+=align)out[i]=v.getInt32(offset,true)/2147483648;
   }
   yield;
   }
  }
  return b;
 }
 for(let c=0;c<channels;c++){const out=b.getChannelData(c);for(let i=0;i<frames;i++){if(i && i%16384===0)yield;const p=data.at+i*align+c*step;let x;
  x=bits===32?v.getFloat32(p,true):v.getFloat64(p,true);
  if(!Number.isFinite(x))throw Error('WAV : valeur audio non finie');out[i]=x;if(!Number.isFinite(out[i]))throw Error('WAV : dépassement Float32');
 }}return b;
}


export function decodePcmWave(bytes,create){
 const blocks=decodePcmWaveBlocks(bytes,create);
 let step=blocks.next();
 while(!step.done)step=blocks.next();
 return step.value;
}

export async function decodePcmWaveCooperative(bytes,create){
 const blocks=decodePcmWaveBlocks(bytes,create);
 let step=blocks.next();
 while(!step.done){
  await yieldAudioWork();
  step=blocks.next();
 }
 return step.value;
}


