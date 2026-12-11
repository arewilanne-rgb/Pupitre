import test from 'node:test';import assert from 'node:assert/strict';
import {nextSequencePosition}from '../app/src/main/assets/www/js/sample-sequence.js';
import {filterEnvelopeAt,mappedFilterLive}from '../app/src/main/assets/www/js/mapped-filter-live.js';
import {validateDecentMetadata}from '../app/src/main/assets/www/js/decent-metadata.js';
test('regular round-robin counter is unchanged and random excludes only the previous position for N>2',()=>{
 let state=0;const positions=[];for(let i=0;i<9;i++){const q=nextSequencePosition(undefined,3,state);positions.push(q.position);state=q.state;}assert.deepEqual(positions,[1,2,3,1,2,3,1,2,3]);
 for(let previous=1;previous<=3;previous++){const possible=new Set();for(const x of [0,.25,.5,.75,.999999])possible.add(nextSequencePosition('random',3,previous,()=>x).position);assert.equal(possible.size,2);assert.ok(!possible.has(previous));}
 assert.equal(nextSequencePosition('random',2,1,()=>0).position,1);assert.equal(nextSequencePosition('true_random',3,1,()=>0).position,1);
});
test('filter envelope keeps note age and begins release at the actual key-up',()=>{
 const e={a:5.1,d:7.6745,s:.32,r:3.7315};assert.ok(Math.abs(filterEnvelopeAt(2.55,120,e)-.5)<1e-12);assert.equal(filterEnvelopeAt(20,120,e),.32);assert.equal(filterEnvelopeAt(3.55,2.55,{...e,r:2}),.25);assert.equal(filterEnvelopeAt(5,2.55,{...e,r:2}),0);
});
test('unrelated live control gestures do not rewrite filter automation or restart an envelope',()=>{
 const calls=[],param={cancelAndHoldAtTime:t=>calls.push(['hold',t]),linearRampToValueAtTime:(v,t)=>calls.push(['ramp',v,t]),setValueAtTime:(v,t)=>calls.push(['set',v,t]),setValueCurveAtTime:(v,t,d)=>calls.push(['curve',v.length,t,d]),setTargetAtTime:(v,t)=>calls.push(['target',v,t])};
 const f=mappedFilterLive({sampleRate:48000},{frequency:param,Q:param},[[0,33],[1,22000]],.49,1.31,{a:5.1,d:7.6745,s:.32,r:3.7315,amt:.75},0,120);f.apply(.49,1.31,2);assert.equal(calls.length,0);f.apply(.7,1.31,2);assert.equal(calls[0][0],'hold');assert.ok(calls.some(c=>c[0]==='curve'));calls.length=0;f.release(3);assert.equal(calls[0][1],3);assert.ok(calls.some(c=>c[0]==='curve'&&Math.abs(c[2]+c[3]-6.7315)<1e-9));calls.length=0;f.release(4);assert.equal(calls.length,0);
});
test('persisted random modes and group identities are validated',()=>{
 const m={instruments:[],manifest:{x:{regions:[{rrMode:'random',rrLength:3,rrGroup:'ds:random:0:12:12:15:0:127:0'}]}}};assert.doesNotThrow(()=>validateDecentMetadata(m));for(const k of ['rrMode','rrLength','rrGroup']){const bad=structuredClone(m);bad.manifest.x.regions[0][k]=null;assert.throws(()=>validateDecentMetadata(bad));}
});


