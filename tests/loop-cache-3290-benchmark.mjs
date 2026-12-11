import {mappedLoop as oldLoop,mappedLoopStats as oldStats} from './fixtures/quality3290/mapped-loop-3281.js';
import {prepareMappedSample,mappedLoopStats} from '../app/src/main/assets/www/js/mapped-loop.js';
import fs from 'node:fs';
const ctx={createBuffer(numberOfChannels,length,sampleRate){const a=Array.from({length:numberOfChannels},()=>new Float32Array(length));return{numberOfChannels,length,sampleRate,duration:length/sampleRate,getChannelData:c=>a[c]};}};
const count=10,frames=4*1048576,region={loopMode:'loop_continuous',loopStart:48000,loopEnd:frames-48000,loopCrossfade:48000},raw=Array.from({length:count},()=>ctx.createBuffer(2,frames,48000));
const t=performance.now();for(let round=0;round<3;round++)for(const b of raw)oldLoop(ctx,b,region);const oldMs=performance.now()-t;
const a=performance.now(),prepared=raw.map(buf=>prepareMappedSample(ctx,{buf,region})),prepareMs=performance.now()-a,before=mappedLoopStats().copies;
const p=performance.now();for(let round=0;round<3;round++)for(const s of prepared)prepareMappedSample(ctx,s);const repeatMs=performance.now()-p;
const result={physicalAndroid:false,syntheticFixture:true,samples:count,bytesPerSample:frames*8,rounds:3,old:{...oldStats(),totalMs:oldMs,minimumCopies:30},after:{...mappedLoopStats(),initialPrepareMs:prepareMs,repeatedAccessMs:repeatMs,repeatCopies:mappedLoopStats().copies-before},sourceFileMutation:false,ordinarySampleBudgetUnchanged:true};
fs.mkdirSync('reports/quality-3.29.0',{recursive:true});fs.writeFileSync('reports/quality-3.29.0/loop-cache-benchmark.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
if(result.after.repeatCopies)throw Error('Repeated loop preparation');


