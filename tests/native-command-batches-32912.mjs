// Regression of the actual JNI 16 MiB limit, with the unmodified 3.29.11 encoder.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import * as current from '../app/src/main/assets/www/js/native-audio.js';
import * as baseline from './fixtures/transport32911/native-audio.js';
class BufferFixture {
  constructor({numberOfChannels=1,length,sampleRate=48000}) {Object.assign(this,{numberOfChannels,length,sampleRate,duration:length/sampleRate});this.data=Array.from({length:numberOfChannels},()=>new Float32Array(length));}
  getChannelData(c){return this.data[c];}
}
globalThis.AudioBuffer=BufferFixture;
const LIMIT=16*1024*1024;
function graph(api,kind,strict=false){
 const transport=new api.RecordingTransport(),packets=[];
 transport.submit=bytes=>{packets.push(bytes);if(strict&&bytes.length>LIMIT)throw Error('commande trop volumineuse');transport.messages.push(bytes);};
 const ctx=new api.NativeAudioContext({},transport),faults=[];ctx.addEventListener('enginefailure',e=>faults.push(e.detail.error));
 const keep=[];
 if(kind==='buffers')for(let i=0;i<24;i++){
  const b=new AudioBuffer({length:240000});for(let j=0;j<b.length;j++)b.data[0][j]=.001*Math.sin(j*.03+i);
  const src=ctx.createBufferSource();src.buffer=b;src.connect(ctx.destination);src.start(.01);src.stop(.03);keep.push(src,b);
 }
 if(kind==='curves')for(let i=0;i<36;i++){
  const gain=ctx.createGain(),curve=new Float32Array(131072).fill(.5);
  gain.gain.setValueCurveAtTime(curve,0,1);keep.push(gain);
 }
 if(kind==='mixed')for(let i=0;i<24;i++){
  const sh=ctx.createWaveShaper();sh.curve=new Float32Array(65536).fill(.1);sh.oversample='2x';
  const o=ctx.createOscillator();o.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(65536).fill(.01),new Float32Array(65536)));o.connect(sh);sh.connect(ctx.destination);o.start(.01);o.stop(.03);keep.push(sh,o);
 }
 ctx._flush();return {ctx,transport,packets,faults,keep};
}
const results=[];
for(const kind of ['buffers','curves','mixed'])test('bounded '+kind+' preserves every ordered byte',async()=>{
 const old=graph(baseline,kind,true);assert.deepEqual(old.faults,['commande trop volumineuse']);assert.ok(old.packets[0].length>LIMIT);await old.ctx.close();
 const reference=graph(baseline,kind),fixed=graph(current,kind,true);
 assert.deepEqual(fixed.faults,[]);assert.ok(fixed.packets.length>1);assert.ok(fixed.packets.every(x=>x.length<=4*1024*1024));
 assert.deepEqual(Buffer.concat(fixed.packets),Buffer.concat(reference.packets));
 const entry={kind,beforeMaxBytes:Math.max(...reference.packets.map(x=>x.length)),afterMaxBytes:Math.max(...fixed.packets.map(x=>x.length)),batches:fixed.packets.length,orderedBytesExact:true};
 if(process.env.PWA_RENDER&&kind==='buffers'){
  const dir=path.resolve('build/command-batches-32912');fs.mkdirSync(dir,{recursive:true});
  for(const [name,g] of [['old',reference],['fixed',fixed]]){fs.writeFileSync(`${dir}/${name}.bin`,g.transport.log());execFileSync(process.env.PWA_RENDER,[`${dir}/${name}.bin`,'2048',`${dir}/${name}.f32`]);}
  const a=fs.readFileSync(`${dir}/old.f32`),b=fs.readFileSync(`${dir}/fixed.f32`);assert.deepEqual(a,b);assert.ok(new Float32Array(b.buffer,b.byteOffset,b.length/4).some(x=>Math.abs(x)>1e-5));entry.nativePCMExact=true;
 }
 results.push(entry);await reference.ctx.close();await fixed.ctx.close();
});
test('single oversized curve is rejected before corrupting pending commands',async()=>{
 const t=new current.RecordingTransport(),ctx=new current.NativeAudioContext({},t),gain=ctx.createGain();gain.gain.value=.5;
 const before=ctx._enc.n;assert.throws(()=>gain.gain.setValueCurveAtTime(new Float32Array(4*1024*1024),0,1),RangeError);assert.equal(ctx._enc.n,before);ctx._flush();assert.equal(ctx._failed,undefined);await ctx.close();
});
test.after(()=>{fs.writeFileSync('reports/transport-3.29.12/regression.json',JSON.stringify(results,null,2));});


