import test from 'node:test';import assert from 'node:assert/strict';
import {mappedLoop,prepareMappedSample,mappedLoopStats} from '../app/src/main/assets/www/js/mapped-loop.js';
import {mappedLoop as oldLoop} from './fixtures/quality3290/mapped-loop-3281.js';
import {PcmCacheLedger} from '../app/src/main/assets/www/js/pcm-cache-ledger.js';
import {expressiveLayers} from '../app/src/main/assets/www/js/performance-dynamics.js';
import {performanceLayers,configurePerformance,layerWeights} from '../app/src/main/assets/www/js/performance.js';
import {qualityChoice,assessInstrument,qualityKey} from '../app/src/main/assets/www/js/instrument-quality.js';
const ctx={createBuffer(numberOfChannels,length,sampleRate){const data=Array.from({length:numberOfChannels},()=>new Float32Array(length));return{numberOfChannels,length,sampleRate,duration:length/sampleRate,getChannelData:c=>data[c]};}};
test('loop ownership: no separate reserve, bit-identical PCM, no repeated preparation, ledger counts one copy',()=>{
 for(const mode of ['linear','equal_power']){
 const source=ctx.createBuffer(2,20000,48000);for(let c=0;c<2;c++)for(let j=0;j<source.length;j++)source.getChannelData(c)[j]=.2*Math.sin(j*.05+c);
 const region={loopMode:'loop_continuous',loopStart:1000,loopEnd:19000,loopCrossfade:4000,loopCrossfadeMode:mode},sample={buf:source,region},before=source.getChannelData(0).slice(),expected=oldLoop(ctx,source,region),s=prepareMappedSample(ctx,sample);
 for(let c=0;c<2;c++)assert.deepEqual(s.buf.getChannelData(c),expected.buffer.getChannelData(c));
 assert.deepEqual(source.getChannelData(0),before);assert.equal(s.mappedLoop.start,expected.start);
 const n=mappedLoopStats().copies;for(let j=0;j<30;j++)assert.equal(prepareMappedSample(ctx,s),s);assert.equal(mappedLoopStats().copies,n);
 const ledger=new PcmCacheLedger(),a=ledger.createCache(),b=ledger.createCache();a.set('x',s);b.set('x',s);assert.equal(ledger.bytes,s.buf.length*8);a.delete('x');b.clear();assert.equal(ledger.bytes,0);
 assert.equal(mappedLoopStats().separateCacheBytes,0);
 }
});
test('shared raw sample and distinct loop variants keep independent correct PCM',()=>{
 const source=ctx.createBuffer(1,20000,48000);for(let j=0;j<source.length;j++)source.getChannelData(0)[j]=Math.sin(j*.1);
 const r={loopMode:'loop_continuous',loopStart:2000,loopEnd:18000,loopCrossfade:2000};
 const a=prepareMappedSample(ctx,{buf:source,region:r}),same=prepareMappedSample(ctx,{buf:source,region:{...r}}),other=prepareMappedSample(ctx,{buf:source,region:{...r,loopStart:3000,loopCrossfadeMode:'linear'}});
 assert.equal(a.buf,same.buf);assert.notEqual(a.buf,other.buf);/* 3.29.39 : fondu pris avant le début de boucle, la boucle repart de loopStart (longueur écrite gardée) */assert.equal(a.mappedLoop.start,2000);assert.equal(other.mappedLoop.start,3000);assert.equal(a.mappedLoop.end-a.mappedLoop.start,16000);
 assert.equal(prepareMappedSample(ctx,{buf:source,region:{...r,loopCrossfade:0}}).buf,source);
});
test('four recorded nuances are retained for a wide crescendo and live CC1; fixed notes unchanged',()=>{
 configurePerformance({});const e={keys:[60],regions:[0,1,2,3].map(i=>({id:'r'+i,root:60,art:'sus',lovel:i*32,hivel:i*32+31}))};
 assert.deepEqual(expressiveLayers(e,60,.2,{}),performanceLayers(e,60,.2,{}));
 const a=expressiveLayers(e,60,.2,{dynamicCurve:[[0,.05],[1,.95]]});assert.equal(a.length,4);assert.deepEqual(a.map(x=>x.region.id),['r0','r1','r2','r3']);
 assert.equal(expressiveLayers(e,60,.2,{liveDynamics:true}).length,4);
 for(const x of [.05,.3,.6,.95])assert(Math.abs(layerWeights(a[0].centres,x).reduce((s,w)=>s+w*w,0)-1)<1e-12);
});
test('quality classification is reversible, honest about unknown timbre, and stable across bank reinstall',()=>{
 const I={id:'old',nom:'Étude de legato',retired:'native',fam:'cordes'};assert.equal(assessInstrument(I).status,'review');
 const saved=qualityChoice({},I,'keep','Je préfère ce son');assert.equal(assessInstrument(I,null,saved).status,'keep');assert.equal(I.retired,'native');assert.equal(assessInstrument(I,null,qualityChoice(saved,I,null)).status,'review');
 const bank={id:'x',pack:'id1',source:'Author',nom:'Solo Cello'};assert.equal(qualityKey(bank),qualityKey({...bank,id:'y',pack:'id2'}));
 assert.equal(assessInstrument(bank).status,'listen');assert.equal(assessInstrument({...bank,hybrid:true}).status,'listen');
 assert.equal(assessInstrument({id:'s',nom:'Chœur synthétique',fam:'voix'},null,{}, {legacyLimited:true,codec:'opus',medianDuration:2.7}).status,'listen');
 assert.equal(qualityChoice({},I,'review','x'.repeat(500))[qualityKey(I)].note.length,300);
});


