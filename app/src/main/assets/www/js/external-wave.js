import {readWaveFormat,waveFormatError,terminalWavePadCandidate,waveDataLayout} from './wave-format.js';
const tag=(u,p)=>String.fromCharCode(...u.subarray(p,p+4));
export async function externalWaveInfo(blob){
 if(blob.size<12)throw Error('Fichier audio tronqué');const head=new Uint8Array(await blob.slice(0,42).arrayBuffer()),hv=new DataView(head.buffer);
 if(tag(head,0)==='fLaC'&&head.length>=42){if((head[4]&127)!==0||head[5]!==0||head[6]!==0||head[7]!==34)throw Error('FLAC sans STREAMINFO valide');const a=hv.getUint32(18,false),info={format:'flac',sampleRate:a>>>12,channels:((a>>>9)&7)+1,bitDepth:((a>>>4)&31)+1,frames:(a&15)*4294967296+hv.getUint32(22,false)};if(![16,24].includes(info.bitDepth))throw Error('FLAC 16/24 bits requis');if(!info.frames){if(blob.size>128*1048576||typeof OfflineAudioContext==='undefined')throw Error('Durée FLAC non déclarée : décodeur audio requis');const ctx=new OfflineAudioContext(info.channels,128,info.sampleRate),decoded=await ctx.decodeAudioData(await blob.arrayBuffer());if(decoded.sampleRate!==info.sampleRate||decoded.numberOfChannels!==info.channels)throw Error('Métadonnées FLAC incohérentes');info.frames=decoded.length;}return check(info);}
 if(tag(head,0)!=='RIFF'||tag(head,8)!=='WAVE')throw Error('WAV RIFF PCM/float ou FLAC requis ; les fichiers Kontakt ne sont pas des WAV');
 const riffEnd=hv.getUint32(4,true)+8;if(riffEnd>blob.size)throw Error('WAV tronqué');let p=12,fmt=null,data=null,root=null,loop=null,count=0;
 while(p+8<=riffEnd){if(++count>1024)throw Error('Trop de blocs WAV');const h=new Uint8Array(await blob.slice(p,p+8).arrayBuffer()),v=new DataView(h.buffer),name=tag(h,0),size=v.getUint32(4,true),at=p+8;if(at+size>riffEnd)throw Error('Bloc WAV tronqué');
  if(name==='fmt '){if(size<16||size>4096)throw Error('Format WAV invalide');const raw=await blob.slice(at,at+size).arrayBuffer();fmt={...readWaveFormat(raw),fmtBytes:raw};
  }else if(name==='data'){if(data)throw Error('WAV avec plusieurs blocs audio non pris en charge');data={dataStart:at,dataSize:size};}
  else if(name==='smpl'&&size>=36){const v=new DataView(await blob.slice(at,at+Math.min(size,60)).arrayBuffer()),n=v.getUint32(12,true);if(n<=127)root=n;if(size>=60&&v.getUint32(28,true))loop={loopStart:v.getUint32(44,true),loopEnd:v.getUint32(48,true)+1};}
  p=at+size+(size&1);
 }
 if(!fmt||!data)throw waveFormatError('WAV : en-tête ou bloc audio absent',fmt);
 let tailIsZero=false;if(terminalWavePadCandidate(fmt,data.dataStart,data.dataSize,riffEnd,blob.size)){const tail=new Uint8Array(await blob.slice(data.dataStart+data.dataSize-1,data.dataStart+data.dataSize).arrayBuffer());tailIsZero=tail.length===1&&tail[0]===0;}
 data=waveDataLayout(fmt,data.dataStart,data.dataSize,riffEnd,blob.size,tailIsZero);
 return check({...fmt,...data,format:'wav',frames:data.dataSize/fmt.align,root,...loop});
}
function check(info){if(![1,2].includes(info.channels)||!Number.isInteger(info.sampleRate)||info.sampleRate<8000||info.sampleRate>192000||!Number.isSafeInteger(info.frames)||info.frames<1)throw Error('Audio mono/stéréo, 8–192 kHz et durée non nulle requis');return info;}
export function sliceExternalWave(blob,info,start,end,root){
 if(info.format!=='wav'||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||end<=start||end>info.frames)throw Error('Découpe WAV hors limites');
 const fmt=info.fmtBytes,bytes=(end-start)*info.align,float=info.encoding===3,fact=float?12:0,size=12+8+fmt.byteLength+(fmt.byteLength&1)+fact+44+8+bytes+(bytes&1);if(size-8>0xffffffff)throw Error('Découpe WAV trop longue');
 const h=new DataView(new ArrayBuffer(size-bytes-(bytes&1))),u=new Uint8Array(h.buffer);const text=(p,s)=>{for(let i=0;i<s.length;i++)u[p+i]=s.charCodeAt(i);};text(0,'RIFF');h.setUint32(4,size-8,true);text(8,'WAVE');text(12,'fmt ');h.setUint32(16,fmt.byteLength,true);u.set(new Uint8Array(fmt),20);let p=20+fmt.byteLength+(fmt.byteLength&1);
 if(float){text(p,'fact');h.setUint32(p+4,4,true);h.setUint32(p+8,end-start,true);p+=12;}
 text(p,'smpl');h.setUint32(p+4,36,true);h.setUint32(p+8+8,Math.round(1e9/info.sampleRate),true);h.setUint32(p+8+12,root,true);p+=44;text(p,'data');h.setUint32(p+4,bytes,true);
 return new Blob([h.buffer,blob.slice(info.dataStart+start*info.align,info.dataStart+end*info.align),...(bytes&1?[new Uint8Array(1)]:[])],{type:'audio/wav'});
}


