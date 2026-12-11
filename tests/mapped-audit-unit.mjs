import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareMappedSampleAsync,findPreparedMappedSample} from '../app/src/main/assets/www/js/mapped-loop.js';
const ctx={createBuffer(ch,length,sampleRate){const data=Array.from({length:ch},()=>new Float32Array(length));return{numberOfChannels:ch,length,sampleRate,getChannelData:c=>data[c]};}};
test('concurrent aliases share prepared PCM; loop settings and sources stay independent',async()=>{
 const r={sha256:'d'.repeat(64),frames:300000,channels:1,sampleRate:48000,loopMode:'loop_continuous',loopStart:1000,loopEnd:290000,loopCrossfade:10000};
 const a=ctx.createBuffer(1,r.frames,48000),b=ctx.createBuffer(1,r.frames,48000);a.getChannelData(0).fill(.1);b.getChannelData(0).fill(.1);
 const [x,y]=await Promise.all([prepareMappedSampleAsync(ctx,{buf:a,region:r}),prepareMappedSampleAsync(ctx,{buf:b,region:r})]);
 assert.equal(x.buf,y.buf);assert.equal(findPreparedMappedSample({...r,id:'alias'}).buf,x.buf);assert.equal(a.getChannelData(0)[289999],Math.fround(.1));
 const different=await prepareMappedSampleAsync(ctx,{buf:a,region:{...r,loopCrossfadeMode:'linear'}});assert.notEqual(different.buf,x.buf);
 assert.equal(findPreparedMappedSample({...r,sha256:'e'.repeat(64)}),null);
});


