// Lossless PCM byte rewrapping, no normalization, resampling or decoder roundtrip.
export function aiffToWav(ab){
 const v=new DataView(ab),u=new Uint8Array(ab),tag=p=>String.fromCharCode(...u.subarray(p,p+4));if(ab.byteLength<12||tag(0)!=='FORM'||!['AIFF','AIFC'].includes(tag(8)))return null;
 if(v.getUint32(4,false)+8>ab.byteLength)throw Error('AIFF tronqué');const limit=v.getUint32(4,false)+8;let comm=null,sound=null,inst=null;const markers=new Map(),notices=[];
 for(let p=12;p+8<=limit;){const id=tag(p),n=v.getUint32(p+4,false),a=p+8;if(a+n>limit)throw Error('AIFF : chunk tronqué');
  if(['NAME','AUTH','ANNO','(c) '].includes(id)){if(n>65536||notices.reduce((sum,x)=>sum+x.text.length,0)+n>262144)throw Error('AIFF : notices textuelles trop volumineuses pour être conservées intégralement');notices.push({type:id,text:new TextDecoder().decode(u.subarray(a,a+n)).replace(/\0+$/,'')});}
  if(id==='COMM'){if(n<18)throw Error('AIFF COMM invalide');const exponent=v.getUint16(a+8,false),mantissa=v.getUint32(a+10,false)*4294967296+v.getUint32(a+14,false),rate=(exponent&32768)?NaN:mantissa*2**((exponent&32767)-16383-63);comm={channels:v.getUint16(a,false),frames:v.getUint32(a+2,false),bits:v.getUint16(a+6,false),rate,codec:tag(8)==='AIFC'?(n>=22?tag(a+18):'invalid'):'NONE'};}
  if(id==='SSND'){if(n<8||v.getUint32(a+4,false)!==0)throw Error('AIFF : blocs SSND non pris en charge');const offset=v.getUint32(a,false);if(offset>n-8)throw Error('AIFF : offset invalide');sound=u.subarray(a+8+offset,a+n);}
  if(id==='MARK'){if(n<2)throw Error('AIFF MARK invalide');let at=a+2;for(let i=0;i<v.getUint16(a,false);i++){if(at+7>a+n)throw Error('AIFF : marqueur tronqué');markers.set(v.getInt16(at,false),v.getUint32(at+2,false));const len=u[at+6];at+=6+1+len+((len+1)%2);if(at>a+n)throw Error('AIFF : nom de marqueur tronqué');}}
  if(id==='INST'){if(n<20)throw Error('AIFF INST invalide');inst={mode:v.getUint16(a+8,false),start:v.getInt16(a+10,false),end:v.getInt16(a+12,false),releaseMode:v.getUint16(a+14,false)};}
  p=a+n+(n&1);
 }
 if(!comm||!sound||![1,2].includes(comm.channels)||![16,24,32].includes(comm.bits)||!Number.isInteger(comm.rate)||comm.rate<8000||comm.rate>192000||!['NONE','twos','sowt','fl32','FL32'].includes(comm.codec)||['fl32','FL32'].includes(comm.codec)&&comm.bits!==32)throw Error('AIFF : PCM 16/24/32 bits ou float32 mono/stéréo à fréquence entière requis');
 const count=comm.frames*comm.channels*comm.bits/8;if(!count||count>sound.length)throw Error('AIFF : données PCM tronquées');let loop=null;
 if(inst){if(inst.releaseMode||![0,1].includes(inst.mode))throw Error('AIFF : boucle alternée ou de relâchement non prise en charge');if(inst.mode){loop=[markers.get(inst.start),markers.get(inst.end)];if(!loop.every(Number.isInteger)||loop[0]<0||loop[1]<loop[0]||loop[1]>=comm.frames)throw Error('AIFF : marqueurs de boucle invalides');}}
 const floating=['fl32','FL32'].includes(comm.codec),head=floating?56:44,dataPad=count&1,extra=loop?68:0,out=new Uint8Array(head+count+dataPad+extra),w=new DataView(out.buffer),ascii=(p,s)=>{for(let i=0;i<s.length;i++)out[p+i]=s.charCodeAt(i);};ascii(0,'RIFF');w.setUint32(4,out.length-8,true);ascii(8,'WAVE');ascii(12,'fmt ');w.setUint32(16,16,true);w.setUint16(20,['fl32','FL32'].includes(comm.codec)?3:1,true);w.setUint16(22,comm.channels,true);w.setUint32(24,comm.rate,true);w.setUint32(28,comm.rate*comm.channels*comm.bits/8,true);w.setUint16(32,comm.channels*comm.bits/8,true);w.setUint16(34,comm.bits,true);if(floating){ascii(36,'fact');w.setUint32(40,4,true);w.setUint32(44,comm.frames,true);}ascii(head-8,'data');w.setUint32(head-4,count,true);
 const bytes=comm.bits/8;for(let i=0;i<count;i+=bytes)for(let j=0;j<bytes;j++)out[head+i+j]=sound[i+(comm.codec==='sowt'?j:bytes-1-j)];
 if(loop){const p=head+count+dataPad;ascii(p,'smpl');w.setUint32(p+4,60,true);w.setUint32(p+8+8,Math.round(1e9/comm.rate),true);w.setUint32(p+8+12,60,true);w.setUint32(p+8+28,1,true);w.setUint32(p+8+44,loop[0],true);w.setUint32(p+8+48,loop[1],true);}
 return {bytes:out.buffer,source:{...comm,notices},conversion:'AIFF → WAV : mêmes entiers/float PCM, inversion des octets si nécessaire, aucune conversion de fréquence ou de résolution.'};
}


