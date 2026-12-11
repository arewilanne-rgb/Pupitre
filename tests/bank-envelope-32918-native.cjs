const path=require('path');process.env.PWA_RESULTS=path.resolve(__dirname,'../reports/bank-reader-3.29.18/native-live-envelope.json');process.env.SECONDS='3.5';
process.env.ADHOC=`async(ctx,out)=>{const E=await import('/js/mapped-envelope.js'),s=ctx.createBufferSource(),g=ctx.createGain(),b=ctx.createBuffer(1,192000,48000);for(let i=0;i<b.length;i++)b.getChannelData(0)[i]=.1*Math.sin(i*.04);s.buffer=b;s.loop=true;s.loopStart=.2;s.loopEnd=1.5;s.connect(g);g.connect(out);s.start(.05);const spec={attack:.4,hold:.05,decay:.3,sustain:.7,release:.3,delay:0},e=E.mappedAmplitude(ctx,g.gain,spec,{start:.05,gate:2,peak:.6,sourceEnd:3,onEnd:end=>s.stop(end+.005)});e.apply({...spec,attack:.7,sustain:.4,release:.7},.22);e.release(.9);}`;
require('./native-engine-parity-browser.cjs');


