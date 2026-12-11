import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
function limiter(path){
 let Processor;
 const scope={Math,Float32Array,Float64Array,sampleRate:48000,
  AudioWorkletProcessor:class{constructor(){this.port={};}},
  registerProcessor:(name,C)=>{if(name==='pupitre-limiter')Processor=C;}};
 vm.runInNewContext(fs.readFileSync(new URL(path,import.meta.url),'utf8'),scope);
 return new Processor();
}
const runs=[limiter('./fixtures/3255/pupitre-dsp.js'),limiter('../app/src/main/assets/www/worklets/pupitre-dsp.js')];
const elapsed=[0,0];
for(let k=0;k<2000;k++){
 const level=k%100<90?.075:1.3;
 const left=Float32Array.from({length:128},(_,i)=>level*Math.sin((128*k+i)*1.73));
 const right=Float32Array.from(left,(v,i)=>v*Math.cos(i*1.25));
 const input=k%11===0?[]:k%13===0?[left]:[left,right];
 // 3.29.38 : bit à bit avec la 3.25.5 en mode 1× (le mode 4× a changé : voir limiter-isp-32938-unit.mjs)
 const params={isp:[0],release:[.2],ceiling:[k%9===0?.3:.88]};
 const outputs=runs.map((processor,index)=>{
  const out=[new Float32Array(128),new Float32Array(128)];
  const t=performance.now();processor.process([input],[out],params);elapsed[index]+=performance.now()-t;
  return out;
 });
 assert.deepEqual(outputs[0],outputs[1]);assert.equal(runs[0].gr,runs[1].gr);
}
console.log(JSON.stringify({blocks:2000,frames:256000,channels:2,bitExact:true,elapsedMs:elapsed}));


