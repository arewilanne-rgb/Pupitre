// Compares authored LFO settings and a live change in Chromium vs host C++.
// Signals are synthetic; no Decent Sampler or physical tablet comparison.
const path=require('path');const live=process.env.LIVE==='1';process.env.PWA_RESULTS=path.resolve(__dirname,'../reports/selective-3.29.11/native-'+(live?'live':'static')+'.json');process.env.SECONDS='3';
process.env.ADHOC=`async(ctx,out)=>{
 const {mappedVibrato}=await import('/js/mapped-vibrato.js');
 for(let voice=0;voice<3;voice++){
  const src=ctx.createBufferSource(),buf=ctx.createBuffer(1,144000,ctx.sampleRate),plane=buf.getChannelData(0);for(let i=0;i<plane.length;i++)plane[i]=.02*Math.sin(2*Math.PI*(220+voice*110)*i/ctx.sampleRate);src.buffer=buf;
  const gain=ctx.createGain();gain.gain.value=1;src.connect(gain);gain.connect(out);src.start(.01);src.stop(2.7);
  const expression=mappedVibrato(ctx,[src],{frequency:3,delay:1,amount:${live?0:.225},cents:20},null,.01,2.8,[]);
  ${live?"expression.apply({vibFrequency:7,vibDelay:.2,vibAmount:.5},1.5);gain.gain.setTargetAtTime(4,1.5,.02);expression.apply({vibFrequency:3,vibDelay:1,vibAmount:0},2.3);":""}
 }
}`;
require('./native-engine-parity-browser.cjs');


