import test from 'node:test';
import assert from 'node:assert/strict';
import {AudioClockHealth,readOutputTimestamp} from '../app/src/main/assets/www/js/audio-clock-health.js';
test('persistent 16 percent slow clock is suspect then unstable before old 20 percent limit',()=>{
 const c=new AudioClockHealth();let first;
 for(let i=0;i<=64;i++){
  const out=c.observe({contextId:1,wallMs:i*250,contextTime:i*.25*.84,state:'running'});
  if(out.status==='unstable'&&first===undefined)first=i*250;
 }
 assert.equal(first,15000);
});
test('small clock jitter and 2 percent drift remain within the tolerance',()=>{
 for(const ratio of [1,.98,1.02]){
  const c=new AudioClockHealth();
  for(let i=0;i<100;i++)c.observe({contextId:1,wallMs:i*250,contextTime:i*.25*ratio+(i%2?.002:0),state:'running'});
  assert.equal(c.snapshot().status,'healthy');
 }
});
test('old and future browser timestamp pairs are labelled unreliable',()=>{
 const c={currentTime:43,getOutputTimestamp:()=>({contextTime:9,performanceTime:10943})};
 assert.equal(readOutputTimestamp(c,46363).reliable,false);
 assert.equal(readOutputTimestamp({currentTime:6,getOutputTimestamp:()=>({contextTime:6,performanceTime:8900})},8276).reliable,false);
 const valid=readOutputTimestamp({currentTime:1.1,getOutputTimestamp:()=>({contextTime:1,performanceTime:9990})},10000);
 assert.equal(valid.reliable,true);assert.equal(valid.ageMs,10);
});


