const path=require('path');process.env.PWA_RESULTS=path.resolve(__dirname,'../reports/banks-3.29.13/native-onepole.json');process.env.SECONDS='1';
process.env.ADHOC=`async(ctx,out)=>{
 const F=await import('/js/mapped-extra-filters.js');
 for(const hz of [33,1100,22000]){
  const b=ctx.createBuffer(1,48000,48000),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=.01*(Math.sin(2*Math.PI*220*i/48000)+Math.sin(2*Math.PI*6600*i/48000));
  const src=ctx.createBufferSource();src.buffer=b;const cleanup=[],node=F.extraVoiceFilters(ctx,{extraFilters:[{type:'lowpass_1pl',hz,res:.5,velocity:false}]},0,out,cleanup);src.connect(node);src.start(.01);
 }
}`;require('./native-engine-parity-browser.cjs');


