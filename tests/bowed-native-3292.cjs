// Compare Pupitre's new mic graph on the host-built C++ renderer and Chromium.
// This is NOT Decent Sampler parity and NOT a physical Android measurement.
const path=require('path');
process.env.PWA_RESULTS=path.resolve(__dirname,'../reports/import-3.29.2/native-mic-parity.json');
process.env.SECONDS='2';
process.env.ADHOC=`async(ctx,out)=>{
 const D=await import('/js/decent.js'),F=await import('/js/dfx-runtime.js');
 const xml=await(await fetch('/bowed-fixture.xml')).text(),st=D.staticDecent(xml),p=D.parseDecent(st.text),controls=st.controls;
 const ir=ctx.createBuffer(1,4800,ctx.sampleRate);ir.getChannelData(0)[0]=.5;ir.getChannelData(0)[1300]=.2;ir.getChannelData(0)[2200]=-.1;
 const graph=F.createDecentFx(ctx,out,st.fx,[ir],controls,{}, {buses:st.buses});
 for(let mic=0;mic<3;mic++){
  const r=p.regions.find(r=>r.micBus===mic&&r.vibrato&&r.filterVelocity),src=ctx.createBufferSource();const buffer=ctx.createBuffer(1,96000,48000),a=buffer.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=.04*Math.sin(2*Math.PI*(150+mic*170)*i/48000)+.01*Math.cos(i*.31);src.buffer=buffer;
  const filter=ctx.createBiquadFilter();filter.frequency.value=r.filterHz+r.filterVelocity.amount*(r.filterVelocity.lo+(r.filterVelocity.hi-r.filterVelocity.lo)*.7);filter.Q.value=20*Math.log10(r.filterLinearQ);
  const envelope=ctx.createGain();envelope.gain.setValueAtTime(0,0);envelope.gain.linearRampToValueAtTime(1,.1);envelope.gain.setValueAtTime(1,1.5);envelope.gain.linearRampToValueAtTime(0,1.9);src.connect(filter);filter.connect(envelope);envelope.connect(graph.inputFor(mic));
  const osc=ctx.createOscillator(),depth=ctx.createGain();osc.frequency.value=4.8;depth.gain.value=0;depth.gain.setValueAtTime(9,.64);osc.connect(depth);depth.connect(src.detune);osc.start(0);osc.stop(1.95);src.start(0);src.stop(1.95);
 }
 const body=controls.find(c=>c.label==='Body'),mid=controls.find(c=>c.label==='Mid Mic');graph.apply({[body.id]:.85,[mid.id]:.1},1.0);
}`;
// The existing parity runner serves WWW; this harmless test XML copy lives there
// only during this process and is removed even if the comparison fails.
const fs=require('fs'),target=path.resolve(__dirname,'../app/src/main/assets/www/bowed-fixture.xml');
fs.copyFileSync(path.resolve(__dirname,'fixtures/bowed-effigy/02_Bowed Effigy Ensemble.dspreset'),target);
process.on('exit',()=>{try{fs.unlinkSync(target);}catch(_){}});
require('./native-engine-parity-browser.cjs');


