import {test} from 'node:test';import assert from 'node:assert/strict';import {encodeWav,measure} from '../app/src/main/assets/www/js/wav.js';import {CINEMATIC,cinemaPresets} from '../app/src/main/assets/www/js/cinematic.js';
const b=(v)=>({sampleRate:48000,numberOfChannels:1,length:v.length,getChannelData:()=>Float32Array.from(v)});
test('PCM24 exact levels without normalization',()=>{const v=new DataView(encodeWav(b([.125,-.5])).buffer);assert.equal(v.getUint16(34,true),24);assert.equal(v.getUint32(24,true),48000);assert.equal(v.getUint8(46),16);assert.equal(v.getInt8(49),-64);});
test('Float32 retains headroom and fact chunk',()=>{const v=new DataView(encodeWav(b([1.25]),{float:true}).buffer);assert.equal(v.getUint16(20,true),3);assert.equal(v.getFloat32(56,true),1.25);});
test('No silent clipping or nonfinite export',()=>{assert.throws(()=>encodeWav(b([1.01])));assert.throws(()=>encodeWav(b([NaN])));});
test('Ten unique synths and distinct presets',()=>{assert.equal(CINEMATIC.length,10);for(const I of CINEMATIC){const p=cinemaPresets(I);assert.equal(p.length,10);assert.equal(new Set(p.map(x=>JSON.stringify(x.tone))).size,10);assert.ok(p.every(x=>x.tone.gain<=0));}});
test('Known reference RMS',()=>{const x=Array.from({length:48000},(_,i)=>.5*Math.sin(i*2*Math.PI/48));assert.ok(Math.abs(measure(b(x)).rms-.353553)<1e-6);});


