const path=require('path');process.env.PWA_RESULTS=path.resolve(__dirname,'../reports/bowed-tails-3.29.15/native-tail.json');process.env.SECONDS='3.5';
process.env.ADHOC=`async(ctx,out)=>{const {createDecentFx}=await import('/js/dfx-runtime.js');const ir=ctx.createBuffer(2,144000,48000);let seed=85;for(let c=0;c<2;c++)for(let i=0;i<ir.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;ir.getChannelData(c)[i]=(seed/4294967296*2-1)*Math.exp(-i/(48000*.8));}const graph=createDecentFx(ctx,out,[{type:'conv',mix:.4,irId:'author'}],[ir],[],{}),src=ctx.createBufferSource(),b=ctx.createBuffer(1,48000,48000);for(let i=0;i<b.length;i++)b.getChannelData(0)[i]=.02*Math.sin(2*Math.PI*220*i/48000);src.buffer=b;src.connect(graph.input);src.start(.01);src.stop(.25);}`;
require('./native-engine-parity-browser.cjs');


