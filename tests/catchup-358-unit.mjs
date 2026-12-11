import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {ClockDiscontinuityGuard} from '../app/src/main/assets/www/js/audio-clock-health.js';
import {decodePcmWave,decodePcmWaveCooperative} from '../app/src/main/assets/www/js/pcm-wave.js';

test('normal clocks and quantum jitter do not trigger recovery',()=>{
 const guard=new ClockDiscontinuityGuard();
 for(let i=0;i<3000;i++)assert.equal(guard.observe(1000+i*25,1+i*.025+(i%2?.003:0),'running'),false);
});
test('UI pauses advance both clocks together and are not audio drift',()=>{
 const guard=new ClockDiscontinuityGuard();guard.observe(1000,1,'running');
 assert.equal(guard.observe(1800,1.8,'running'),false);
 assert.equal(guard.observe(3800,3.8,'running'),false);
});
test('fast, slow, backwards and prolonged stalled clocks interrupt before dispatch',()=>{
 for(const [wall,audio] of [[1025,4],[1900,1.1],[1025,.5],[2100,1.1]]){
  const guard=new ClockDiscontinuityGuard();guard.observe(1000,1,'running');
  assert.equal(guard.observe(wall,audio,'running'),true);
 }
});
test('resume and newly started transport take fresh anchors',()=>{
 const guard=new ClockDiscontinuityGuard();guard.observe(1000,1,'running');guard.observe(1025,1.025,'suspended');
 assert.equal(guard.observe(9000,1.025,'running'),false);
 guard.reset();assert.equal(guard.observe(10000,.01,'running'),false);
});
const create=(numberOfChannels,length,sampleRate)=>{const planes=Array.from({length:numberOfChannels},()=>new Float32Array(length));return {planes,sampleRate,getChannelData:c=>planes[c]};};
for(const file of ['Aggressive Bows/Aggressive Bows G3.wav','Aggressive Bows/Ex. Aggressive Bows G3.wav','IRs/A Bit Roomy 2.wav']){
 test('cooperative PCM matches every channel bit, '+file,async()=>{
  const input=fs.readFileSync(new URL('./fixtures/mark/'+file,import.meta.url));const bytes=input.buffer.slice(input.byteOffset,input.byteOffset+input.byteLength);
  const before=decodePcmWave(bytes,create);let yields=0;const timer=setInterval(()=>yields++,0);
  const after=await decodePcmWaveCooperative(bytes,create);clearInterval(timer);
  assert.equal(after.sampleRate,before.sampleRate);assert.ok(yields>0);
  before.planes.forEach((plane,i)=>assert.ok(Buffer.from(plane.buffer).equals(Buffer.from(after.planes[i].buffer))));
 });
}


