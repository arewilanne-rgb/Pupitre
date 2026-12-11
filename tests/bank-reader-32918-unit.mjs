import test from 'node:test';import assert from 'node:assert/strict';
import {parseSfz} from '../app/src/main/assets/www/js/sfz.js';
import {behaviorGain,behaviorGate,validateBehavior,behaviorCurve} from '../app/src/main/assets/www/js/bank-behavior.js';
import {bankProgram,zoneProgram,validateReaderHeader} from '../app/src/main/assets/www/js/bank-program.js';
import {mappedAmplitude} from '../app/src/main/assets/www/js/mapped-envelope.js';
import {sourceCorrelation,sourceCrossfade} from '../app/src/main/assets/www/js/source-crossfade.js';
import {bankCoverage,coverageAlternatives} from '../app/src/main/assets/www/js/bank-coverage.js';
import {analyseSustain,makeSustainLoop} from '../app/src/main/assets/www/js/performance-buffer-data.js';
import {expressiveLayers} from '../app/src/main/assets/www/js/performance-dynamics.js';
import {configurePerformance} from '../app/src/main/assets/www/js/performance.js';
test('SFZ authored velocity fades implement gain and power laws without renormalising the source',()=>{
 for(const curve of ['gain','power']){const p=parseSfz(`<group> key=60 xf_velcurve=${curve}\n<region> sample=p.wav xfout_lovel=32 xfout_hivel=96\n<region> sample=f.wav xfin_lovel=32 xfin_hivel=96`);assert.equal(p.regions.length,2);assert.ok(!p.ignored.some(s=>s.startsWith('xf')));
  for(let v=32;v<=96;v++){const w=p.regions.map(r=>behaviorGain(r.behavior,60,v/127));assert.ok(Math.abs((curve==='gain'?w[0]+w[1]:w[0]**2+w[1]**2)-1)<1e-12);}}
});
test('SFZ preserves a silent controlled mic, moving CC reveals it; gates only filter note-on',()=>{
 const p=parseSfz('<control> set_cc1=0\n<region> sample=mic.wav key=60 amplitude_oncc1=100 locc64=64 hicc64=127');const r=p.regions[0],id=p.controls.find(c=>c.cc===1).id,pedal=p.controls.find(c=>c.cc===64).id;
 assert.equal(behaviorGain(r.behavior,60,.7),0);assert.equal(behaviorGain(r.behavior,60,.7,{[id]:1}),1);assert.equal(behaviorGate(r.behavior),false);assert.equal(behaviorGate(r.behavior,{[pedal]:1}),true);
});
test('key fades use MIDI note names, CC fades retain authored power law and automation',()=>{
 const p=parseSfz('<region> sample=a.wav key=60 xfin_lokey=C3 xfin_hikey=C4 xfin_locc1=0 xfin_hicc1=127 xf_keycurve=gain xf_cccurve=power'),r=p.regions[0],c=p.controls[0].id;
 assert.ok(Math.abs(behaviorGain(r.behavior,54,.7,{[c]:1})-.5)<1e-12);const curve=behaviorCurve(r.behavior,60,.7,{}, {[c]:[[0,0],[1,1]]},2);assert.equal(curve[0],0);assert.equal(curve.at(-1),1);assert.ok(curve.length<=4096);
});
test('bounded behaviour rejects arbitrary scripts, unknown instructions, excessive programs and invalid tables',()=>{
 for(const p of [{version:2,ops:[]},{version:1,ops:[{op:'eval',lo:0,hi:1}]},{version:1,ops:Array(33).fill({op:'gain',c:'c0',d:0,lo:0,hi:1})},{version:1,ops:[{op:'gain',c:'c0',d:0,lo:0,hi:1,t:[[0,0],[1,100000]]}]}])assert.throws(()=>validateBehavior(p));
 assert.throws(()=>validateReaderHeader({version:2,format:'sfz'}));assert.throws(()=>validateReaderHeader({version:1,format:'sfz',script:'fetch()'}));
});
test('common descriptions reuse region references without mutating old banks',()=>{const r={attack:.3,loopMode:'loop_continuous',loopStart:100,loopEnd:1000},e={mapped:true,regions:[r]},before=JSON.stringify(e);assert.equal(bankProgram(e),bankProgram(e));assert.equal(bankProgram(e).zones,e.regions);assert.equal(zoneProgram(r).envelope.attack,.3);assert.equal(JSON.stringify(e),before);});
const param=()=>{const events=[];return{events,setValueAtTime:(...a)=>events.push(['set',...a]),linearRampToValueAtTime:(...a)=>events.push(['ramp',...a]),setTargetAtTime:(...a)=>events.push(['target',...a]),cancelAndHoldAtTime:(...a)=>events.push(['hold',...a])};};
test('ADSR updates hold current amplitude and keep note age; release edits are finite and do not resurrect a source',()=>{
 const spec={attack:2,hold:0,decay:1,sustain:.5,release:.5,delay:0},p=param(),ends=[],e=mappedAmplitude({currentTime:0},p,spec,{start:0,gate:10,peak:1,onEnd:t=>ends.push(t)});
 const old=e.valueAt(.5);e.apply({...spec,attack:4,sustain:.2},.5);assert.equal(e.valueAt(.5),old);assert.ok(e.valueAt(.6)<.2);e.release(.7);const at=e.valueAt(.8);e.apply({...spec,attack:4,sustain:.2,release:1},.8);assert.equal(e.valueAt(.8),at);assert.ok(e.end<=2.5&&Number.isFinite(e.end));assert.equal(e.release(1),false);
});
test('a note released during its attack schedules a ramp to the clipped gate rather than silence',()=>{const p=param();mappedAmplitude({currentTime:0},p,{attack:2,hold:0,decay:0,sustain:1,release:.5,delay:0},{start:0,gate:.2,peak:1});assert.ok(p.events.some(e=>e[0]==='ramp'&&e[1]===.1&&e[2]===.2));});
test('correlated crossfade has unity sum; uncorrelated crossfade has unity power; opposite phases are never amplified',()=>{
 for(const rho of [1,0,-1,null]){const x=sourceCrossfade(rho);assert.equal(x.incoming[0],0);assert.equal(x.outgoing.at(-1),0);for(let i=0;i<64;i++){const a=x.incoming[i],b=x.outgoing[i];if(rho===1||rho===null||rho===-1)assert.ok(Math.abs(a+b-1)<1e-7);else assert.ok(Math.abs(a*a+b*b-1)<1e-7);}}
 const d=Float32Array.from({length:48000},(_,i)=>Math.sin(i*.03)),b={sampleRate:48000,numberOfChannels:1,getChannelData:()=>d},s=[{buffer:b,start:0,offset:0,rate:1}];assert.ok(sourceCorrelation(s,s,.2)>.9999);
});
test('all six recorded dynamic layers remain available to a live wheel and long recorded curve',()=>{configurePerformance({mode:'natural'});const e={profile:{kind:'strings'},maxTranspose:4,regions:Array.from({length:6},(_,i)=>({id:'r'+i,root:60,art:'sus',lovel:i*21,hivel:i===5?127:(i+1)*21-1,seq:1}))};for(const opts of [{liveDynamics:true},{dynamicCurve:[[0,0],[1,1]]}])assert.equal(expressiveLayers(e,60,.5,opts).length,6);});
test('coverage finds missing notes, missing velocities and limited unlooped holds; alternatives never mutate projects',()=>{
 const r={root:60,lokey:60,hikey:62,lovel:0,hivel:63,art:'sus',frames:10000,sampleRate:48000,loopMode:'no_loop'},m={mapped:true,regions:[r]},c=bankCoverage(m,[60,64]);assert.equal(c.notes[0].status,'partial');assert.equal(c.notes[4].status,'missing');
 const source={id:'a',fam:'cordes',range:[60,64]},other={id:'b',fam:'cordes',range:[60,64]},good={mapped:true,regions:[{...r,hikey:64,hivel:127,frames:300000}]},snapshot=JSON.stringify([source,other,m]);assert.equal(coverageAlternatives(source,[other],()=>good,c.problems)[0].instrument.id,'b');assert.equal(snapshot,JSON.stringify([source,other,m]));
});
test('generated sustain loop search is bounded, coherent across stereo and leaves the original untouched',()=>{
 const sr=8000,d=Float32Array.from({length:sr*8},(_,i)=>i<sr*6?.1*Math.sin(i*.2):.1*Math.exp(-(i-sr*6)/sr*4)*Math.sin(i*.2)),copy=d.slice(),info=analyseSustain(sr,[d,d]),loop=makeSustainLoop(sr,[d,d],info);assert.ok(info.loopEnd<6.3&&info.loopEnd>info.loopStart);/* 3.29.39 : recherche à l'échantillon, bornée */assert.ok(info.loopQuality.comparedCandidates>0&&info.loopQuality.comparedCandidates<=700);assert.deepEqual(d,copy);assert.deepEqual(loop.planes[0],loop.planes[1]);
});
test('coverage respects fixed pitch, zero key tracking and authored sample endpoints',()=>{
 const r={id:'r0',root:60,lokey:0,hikey:127,lovel:0,hivel:127,art:'sus',frames:480000,sampleRate:48000,offset:0,end:12000,loopMode:'no_loop',scaleTuning:0},m={mapped:true,regions:[r]};
 assert.equal(bankCoverage(m,[100,100]).notes[0].status,'short');assert.equal(bankCoverage({...m,profile:{kind:'drum'}},[100,100]).notes[0].status,'covered');
 const pitched={fixed:true,maxTranspose:2,regions:[{...r,scaleTuning:100,end:null}],profile:{kind:'drum'}};assert.equal(bankCoverage(pitched,[100,100]).notes[0].status,'covered');
});


