import {PriorityTaskQueue,AsyncPumpClock} from './audio-jobs.js';
const blockLoads=new PriorityTaskQueue(2,'flacBlocks'),streamPumps=new AsyncPumpClock(40);
// Lossless, independently decodable FLAC blocks. Original PCM resolution and native rate.
const decoders=new Map(),blocks=new Map();let blockBytes=0,tick=0;
const stats={active:0,reads:0,decodedBytes:0,underruns:0,errors:0,scheduled:0};
const LIMIT=32*1048576,normalizers=new Map(),decoderScales={};
export const streamStats=()=>({...stats,decoderScales:{...decoderScales},blockCacheBytes:blockBytes,blockCacheBudget:LIMIT,decoding:blockLoads.stats(),pumpClock:streamPumps.stats()});
function trim(){if(blockBytes<=LIMIT)return;for(const [id,x]of blocks){if(blockBytes<=LIMIT)break;if(x.buffer){blockBytes-=x.buffer.length*x.buffer.numberOfChannels*4;blocks.delete(id);}}}
export function clearStreamCache(prefix=''){for(const [id,x]of blocks)if(id.startsWith(prefix)){if(x.buffer)blockBytes-=x.buffer.length*x.buffer.numberOfChannels*4;blocks.delete(id);}}
export async function openSegmented(blob,id){
 if(!(blob instanceof Blob))blob=new Blob([blob]);
 const first=await blob.slice(0,12).arrayBuffer(),v=new DataView(first);
 if(first.byteLength<12||new TextDecoder().decode(new Uint8Array(first,0,8))!=='PUPFLAC1')return null;
 const n=v.getUint32(8,true);if(n>1048576||n<2||12+n>blob.size)throw Error('Index FLAC invalide');
 const h=JSON.parse(await blob.slice(12,12+n).text());
 if(!Number.isInteger(h.frames)||h.frames<1||h.frames>192000*600||!Number.isInteger(h.rate)||h.rate<8000||h.rate>192000||![1,2].includes(h.channels)||![16,24].includes(h.bits)||!Array.isArray(h.parts)||!h.parts.length||h.parts.length>1200)throw Error('Format FLAC segmenté invalide');
 let frame=0,offset=0;
 for(const p of h.parts){if(![p.s,p.n,p.pre,p.post,p.o,p.bytes].every(Number.isInteger)||p.s!==frame||p.o!==offset||p.n<1||p.pre<0||p.pre>128||p.post<0||p.post>128||p.s<p.pre||p.s+p.n+p.post>h.frames||p.bytes<1||12+n+p.o+p.bytes>blob.size)throw Error('Blocs FLAC invalides');frame+=p.n;offset+=p.bytes;}
 if(frame!==h.frames||offset!==blob.size-12-n)throw Error('FLAC segmenté tronqué');
 const data={...h,id,blob,payload:12+n,duration:h.frames/h.rate};data.load=(i,priority=0)=>loadBlock(data,i,Math.max(priority,data.priority||0));return data;
}
async function codecScale(bits){
 if(normalizers.has(bits))return normalizers.get(bits);
 const job=(async()=>{
  const fixture=await fetch('samples/codec-probes.json').then(r=>{if(!r.ok)throw Error('Sonde PCM absente');return r.json();}),values=fixture.values[String(bits)];
  const bytes=await fetch('samples/codec-probe-'+bits+'.flac').then(r=>{if(!r.ok)throw Error('Sonde FLAC absente');return r.arrayBuffer();}),ctx=new OfflineAudioContext(1,128,44100),probe=await ctx.decodeAudioData(bytes),data=probe.getChannelData(0),scale=2**(bits-1);
  if(data.length!==values.length)throw Error('La sonde FLAC ne conserve pas le nombre de frames');
  const modes=[{name:'power-of-two',positive:scale,negative:scale},{name:'symmetric-max',positive:scale-1,negative:scale-1},{name:'asymmetric',positive:scale-1,negative:scale}];
  for(const m of modes){m.error=0;m.max=0;for(let i=0;i<values.length;i++){const expected=Math.fround(values[i]/(values[i]<0?m.negative:m.positive)),d=expected-data[i];m.error+=d*d;m.max=Math.max(m.max,Math.abs(d));}}
  modes.sort((a,b)=>a.error-b.error);const best=modes[0];if(best.max>1e-6)throw Error('Le décodeur FLAC ne conserve pas la résolution '+bits+' bits sur cet appareil');decoderScales[bits]=best.name;return best;
 })().catch(e=>{document.dispatchEvent(new CustomEvent('audio-error',{detail:'Contrôle du décodage FLAC : '+e.message}));throw e;});
 normalizers.set(bits,job);return job;
}
// Native FLAC files imported from SFZ/Decent use the same verified integer scale.
export async function canonicalDecodedFlac(buffer,bits){
 const mode=await codecScale(bits),scale=2**(bits-1);
 for(let ch=0;ch<buffer.numberOfChannels;ch++){const d=buffer.getChannelData(ch);for(let i=0;i<d.length;i++){const n=Math.round(d[i]*(d[i]<0?mode.negative:mode.positive));if(n< -scale||n>=scale)throw Error('Échelle PCM FLAC invalide');d[i]=n===0?0:n/scale;}}
 return buffer;
}
async function loadBlock(s,i,priority=0){
 const key=s.id+':'+i,old=blocks.get(key);if(old){old.used=++tick;blocks.delete(key);blocks.set(key,old);blockLoads.promote(old,priority);return old.buffer||old.promise;}
 const p=s.parts[i];if(!p)throw Error('Bloc absent');
 const item={used:++tick};blocks.set(key,item);
 item.promise=blockLoads.run(item,async()=>{stats.reads++;const bytes=await s.blob.slice(s.payload+p.o,s.payload+p.o+p.bytes).arrayBuffer();
 const header=new Uint8Array(bytes);if(header.length<42||String.fromCharCode(...header.subarray(0,4))!=='fLaC'||(header[4]&127)!==0||header[5]!==0||header[6]!==0||header[7]!==34)throw Error('En-tête FLAC invalide');
 const nativeRate=header[18]*4096+header[19]*16+(header[20]>>4),nativeChannels=((header[20]>>1)&7)+1,nativeBits=((header[20]&1)<<4)+(header[21]>>4)+1;
 if(nativeRate!==s.rate||nativeChannels!==s.channels||nativeBits!==s.bits)throw Error('Résolution FLAC incompatible avec son index');
 let c=decoders.get(s.rate);if(!c){c=new OfflineAudioContext(2,128,s.rate);decoders.set(s.rate,c);}
 const normalization=await codecScale(s.bits),b=await c.decodeAudioData(bytes);
 if(b.sampleRate!==s.rate||b.numberOfChannels!==s.channels||b.length!==p.pre+p.n+p.post)throw Error('Décodage FLAC incohérent');
 // Recover the original signed PCM integers, then use the canonical 2^(bits-1) float scale.
 // This reverses decoder scaling; it is not peak normalization or a reduction of resolution.
 const scale=2**(s.bits-1);for(let ch=0;ch<b.numberOfChannels;ch++){const d=b.getChannelData(ch);for(let j=0;j<d.length;j++){const n=Math.round(d[j]*(d[j]<0?normalization.negative:normalization.positive));if(n< -scale||n>=scale)throw Error('Échelle PCM décodée invalide');d[j]=n===0?0:n/scale;}}

 item.buffer=b;delete item.promise;stats.decodedBytes+=b.length*b.numberOfChannels*4;
 // A bank removal may have invalidated this entry while decoding.
 if(blocks.get(key)===item){blockBytes+=b.length*b.numberOfChannels*4;trim();}return b;
 },priority).catch(e=>{if(blocks.get(key)===item)blocks.delete(key);stats.errors++;throw e;});return item.promise;
}
export async function decodeSegmented(s,priority=0){
 const c=decoders.get(s.rate)||new OfflineAudioContext(2,128,s.rate),out=c.createBuffer(s.channels,s.frames,s.rate);
 for(let i=0;i<s.parts.length;i++){const p=s.parts[i],b=await s.load(i,priority);for(let ch=0;ch<s.channels;ch++)out.copyToChannel(b.getChannelData(ch).subarray(p.pre,p.pre+p.n),ch,p.s);}return out;
}
// Exposed for a null comparison against a single native BufferSource in offline tests.
export function scheduleBlock(ctx,stream,index,buffer,output,when,rate,stop=Infinity){
 const p=stream.parts[index],start=when+p.s/stream.rate/rate,end=Math.min(when+(p.s+p.n)/stream.rate/rate,stop);
 let at=start,skip=0;
 if(!(ctx instanceof OfflineAudioContext)&&start<ctx.currentTime){at=ctx.currentTime;skip=(at-start)*rate;if(skip>.003)stats.underruns++;}
 if(end<=at)return null;
 const source=ctx.createBufferSource();source.buffer=buffer;source.playbackRate.value=rate;source.connect(output);
 source.start(at,p.pre/stream.rate+skip);source.stop(end);stats.scheduled++;return source;
}
export function chunkSource(ctx,s){
 const stream=s.stream,out=ctx.createGain(),live=new Set();let start=0,stop=Infinity,index=0,cancelPump=null,done=false,pumping=false,started=false;
 const self={buffer:s.buf,loop:false,playbackRate:{value:1},connect:dest=>out.connect(dest),disconnect:()=>out.disconnect(),onended:null};
 const end=()=>{if(done)return;done=true;cancelPump?.();for(const n of live){try{n.stop();n.disconnect();}catch(_){}}live.clear();out.disconnect();stats.active--;self.onended?.();};
 const pump=async()=>{
  if(done||pumping)return;pumping=true;
  try{if(ctx.state==='closed'){end();return;}const rate=self.playbackRate.value;
   if(ctx.currentTime>=Math.min(stop,start+stream.duration/rate)){end();return;}
   while(index<stream.parts.length&&start+stream.parts[index].s/stream.rate/rate<Math.min(stop,ctx.currentTime+1.2)){
    const i=index++,b=i===0?s.buf:await stream.load(i,10);if(done)return;
    const n=scheduleBlock(ctx,stream,i,b,out,start,rate,stop);if(n){live.add(n);n.onended=()=>{live.delete(n);n.disconnect();};}
   }
  }catch(e){if(done)return;stats.errors++;out.gain.setTargetAtTime(0,ctx.currentTime,.01);stop=Math.min(stop,ctx.currentTime+.08);document.dispatchEvent(new CustomEvent('audio-error',{detail:'Lecture progressive interrompue : '+e.message}));}
  finally{pumping=false;}
 };
 self.start=when=>{if(started)throw new DOMException('Source déjà démarrée','InvalidStateError');started=true;start=when;stats.active++;pump();if(!done)cancelPump=streamPumps.add(()=>{if(done)return;if(ctx.state==='closed'||ctx.currentTime>=Math.min(stop,start+stream.duration/self.playbackRate.value)){end();return;}pump();});};
 self.stop=when=>{stop=Math.min(stop,when??ctx.currentTime);for(const n of live)try{n.stop(stop);}catch(_){};if(started&&stop<=ctx.currentTime)end();};
 return self;
}


