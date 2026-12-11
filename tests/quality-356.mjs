import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {decodePcmWave as before} from './fixtures/3255/pcm-wave.js';
import {mappedLoop as oldLoop} from './fixtures/3255/mapped-loop.js';
import {decodePcmWave as after} from '../app/src/main/assets/www/js/pcm-wave.js';
import {mappedLoop as newLoop} from '../app/src/main/assets/www/js/mapped-loop.js';
function createBuffer(numberOfChannels,length,sampleRate){
 const channels=Array.from({length:numberOfChannels},()=>new Float32Array(length));
 return {numberOfChannels,length,sampleRate,getChannelData:c=>channels[c]};
}
const ctx={createBuffer};
for(const path of ['Aggressive Bows/Aggressive Bows G3.wav','Aggressive Bows/Ex. Aggressive Bows G3.wav','IRs/A Bit Roomy 2.wav']){
 const source=readFileSync(new URL('./fixtures/mark/'+path,import.meta.url));
 const bytes=source.buffer.slice(source.byteOffset,source.byteOffset+source.byteLength);
 const times=[[],[]];
 for(let round=0;round<11;round++){
  const outputs=[];
  for(const side of round%2?[1,0]:[0,1]){
   const t=performance.now();outputs[side]=[before,after][side](bytes,createBuffer);
   if(round)times[side].push(performance.now()-t);
  }
  for(let c=0;c<2;c++)assert.ok(Buffer.from(outputs[0].getChannelData(c).buffer).equals(Buffer.from(outputs[1].getChannelData(c).buffer)));
  if(!round)for(const mode of ['equal_power','linear']){
   const region={loopMode:'loop_continuous',loopStart:6000,loopEnd:outputs[0].length-6000,loopCrossfade:48000,loopCrossfadeMode:mode};
   const x=oldLoop(ctx,outputs[0],region),y=newLoop(ctx,outputs[1],region);
   assert.equal(x.start,y.start);assert.equal(x.end,y.end);
   for(let c=0;c<2;c++)assert.ok(Buffer.from(x.buffer.getChannelData(c).buffer).equals(Buffer.from(y.buffer.getChannelData(c).buffer)));
  }
 }
 console.log(JSON.stringify({path,pcmBitExact:true,loopBitExact:true,medianDecodeMs:times.map(a=>{a.sort((x,y)=>x-y);return (a[4]+a[5])/2;})}));
}


