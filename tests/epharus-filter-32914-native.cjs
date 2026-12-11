const path=require('path');process.env.PWA_RESULTS=path.resolve(__dirname,'../reports/epharus-3.29.14/native-filter.json');process.env.SECONDS='3';
process.env.ADHOC=`async(ctx,out)=>{
 const F=await import('/js/mapped-filter-live.js'),src=ctx.createBufferSource(),b=ctx.createBuffer(1,144000,48000);let seed=17;for(let i=0;i<b.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;b.getChannelData(0)[i]=.02*(seed/4294967296*2-1);}src.buffer=b;
 const f=ctx.createBiquadFilter();f.type='lowpass';f.Q.value=20*Math.log10(1.31);const e={a:1,d:1,s:.32,r:.8,amt:.4},table=[[0,33],[1,22000]],curve=new Float32Array(128);for(let i=0;i<128;i++)curve[i]=33+21967*(.25+.4*F.filterEnvelopeAt(2*i/127,2.5,e));f.frequency.setValueAtTime(curve[0],0);f.frequency.setValueCurveAtTime(curve,.0001,1.9999);const live=F.mappedFilterLive(ctx,f,table,.25,1.31,e,0,2.5);live.apply(.55,1.7,1);live.release(1.7);live.apply(.35,1.31,2);src.connect(f);f.connect(out);src.start(.01);src.stop(2.8);
}`;require('./native-engine-parity-browser.cjs');


