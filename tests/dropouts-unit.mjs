import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
import * as old from './fixtures/dropouts/performance-buffer-3.23.1.mjs';
import {sustainAnalysis,sustainedBuffer,prepareSustain,sustainPreparationStats} from '../app/src/main/assets/www/js/performance-buffer.js';
const buffer=(channels,length,sampleRate)=>{const ds=Array.from({length:channels},()=>new Float32Array(length));return {length,sampleRate,numberOfChannels:channels,duration:length/sampleRate,getChannelData:c=>ds[c]};},ctx={createBuffer:buffer};
test('Sustain preparation preserves source PCM and attack/body analysis, with bounded improved loop points at three rates',async()=>{
 for(const rate of [8000,44100,48000])for(const seconds of [.1,1,4.7])for(const ch of [1,2]){
  const b=buffer(ch,Math.ceil(seconds*rate),rate);for(let c=0;c<ch;c++)for(let i=0;i<b.length;i++){const t=i/rate;b.getChannelData(c)[i]=seconds===1?0:t<.12?0:Math.sin(i*(.09+c*.02))*.2*(t<seconds*.7?1:Math.exp(-(t-seconds*.7)*5));}
  const orig=Array.from({length:ch},(_,c)=>b.getChannelData(c).slice()),a=old.sustainedBuffer(ctx,b),n=await prepareSustain(ctx,b);
  const prior=old.sustainAnalysis(b);for(const k of ['offset','bodyStart','bodyEnd'])assert.equal(n.info[k],prior[k]);assert.deepEqual(n.info,sustainAnalysis(b));
  if(!n.info.loopQuality){assert.equal(n.loop.start,a.start);assert.equal(n.loop.end,a.end);assert.equal(n.loop.buffer.length,a.buffer.length);}else{assert.ok(n.loop.start>=n.info.bodyStart&&n.loop.end<=n.info.bodyEnd);/* 3.29.39 : recherche à l'échantillon, bornée */assert.ok(n.info.loopQuality.comparedCandidates>0&&n.info.loopQuality.comparedCandidates<=700);}
  for(let c=0;c<ch;c++){if(!n.info.loopQuality)assert.deepEqual(n.loop.buffer.getChannelData(c),a.buffer.getChannelData(c));assert.ok(n.loop.buffer.getChannelData(c).every(Number.isFinite));assert.deepEqual(b.getChannelData(c),orig[c]);}
 }
});
test('Sustain preparation coalesces concurrent aliases and bounds loop copy memory without changing source PCM',async()=>{
 const b=buffer(2,48000*18,48000);for(let c=0;c<2;c++)b.getChannelData(c).fill(.125);const all=await Promise.all(Array.from({length:8},()=>prepareSustain(ctx,b)));
 assert.ok(all.every(x=>x===all[0]));for(let i=0;i<25;i++){const x=buffer(2,48000*18,48000);x.getChannelData(0).fill(.125);await prepareSustain(ctx,x,0);}
 const stats=sustainPreparationStats();assert.ok(stats.bytes<=stats.budgetBytes);assert.ok(stats.evictions>0);assert.equal(stats.queue.peakActive,1);assert.equal(b.getChannelData(0)[0],.125);
 const again=await prepareSustain(ctx,b);assert.deepEqual(again.loop.buffer.getChannelData(0),all[0].loop.buffer.getChannelData(0));
});
function load(file){const reg={},box={sampleRate:48000,Math,Float32Array,Float64Array,registerProcessor:(n,c)=>reg[n]=c,AudioWorkletProcessor:class{constructor(){this.port={postMessage(){}};}}};vm.createContext(box);vm.runInContext(fs.readFileSync(new URL(file,import.meta.url),'utf8'),box);return reg;}
const before=load('./fixtures/dropouts/pupitre-dsp-3.23.1.js'),after=load('../app/src/main/assets/www/worklets/pupitre-dsp.js');
test('Studio controllers produce bit-identical output across silence, threshold, knee, peak/RMS, release and parameter changes',()=>{
 for(const mode of ['compress','eq','duck'])for(const peak of [0,1]){
  const A=new before['pupitre-control']({processorOptions:{mode}}),B=new after['pupitre-control']({processorOptions:{mode}});
  for(let block=0;block<1800;block++){
   const p={threshold:[-24+(block%3)*3],ratio:[1+block%8],range:[block%13],attack:[.0005+(block%5)*.005],release:[.02+(block%8)*.07],knee:[block%3?6:0],peak:[peak]};
   const x=new Float32Array(128),y=new Float32Array(128);for(let i=0;i<128;i++){const amp=block<100?0:block<600?.00001:block<1200?.3:Math.pow(10,(-24+(block%41-20)*.1)/20);x[i]=Math.sin((block*128+i)*.029)*amp;y[i]=x[i]*.81;}
   const a=new Float32Array(128),b=new Float32Array(128);A.process([[x,y]],[[a]],p);B.process([[x,y]],[[b]],p);assert.deepEqual(b,a,mode+' '+peak+' block '+block);assert.equal(B.energy,A.energy);assert.equal(B.gr,A.gr);
  }
 }
});


