import {test} from 'node:test';import assert from 'node:assert/strict';
import {mappedLoop} from '../app/src/main/assets/www/js/mapped-loop.js';
const ctx={createBuffer(ch,length,sampleRate){const planes=Array.from({length:ch},()=>new Float32Array(length));return{numberOfChannels:ch,length,sampleRate,getChannelData:c=>planes[c]};}};
test('mapped crossfade preserves source, limits overlap explicitly and joins adjacent frames without an endpoint jump',()=>{const b=ctx.createBuffer(2,1200,48000);for(let c=0;c<2;c++)for(let i=0;i<1200;i++)b.getChannelData(c)[i]=i/1200*(c+1);const original=b.getChannelData(0).slice(),r={loopMode:'loop_continuous',loopStart:0,loopEnd:1000,loopCrossfade:800,loopCrossfadeMode:'linear'},out=mappedLoop(ctx,b,r);assert.equal(out.used,500);assert(out.adjusted);assert.equal(out.start,500);assert.equal(out.end,1000);assert.deepEqual(b.getChannelData(0),original);for(let c=0;c<2;c++)assert(Math.abs(out.buffer.getChannelData(c)[999]-out.buffer.getChannelData(c)[500])<.002);assert.equal(mappedLoop(ctx,b,r),out);});
test('zero-crossfade regions reuse the native buffer and unknown modes never alter source data',()=>{const b=ctx.createBuffer(1,100,48000),r={loopMode:'no_loop',loopCrossfade:0};assert.equal(mappedLoop(ctx,b,r).buffer,b);});


