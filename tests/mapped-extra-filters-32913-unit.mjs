import test from 'node:test';import assert from 'node:assert/strict';
import {onePoleLowpass,extraVoiceFilters} from '../app/src/main/assets/www/js/mapped-extra-filters.js';
import {validateDecentMetadata} from '../app/src/main/assets/www/js/decent-metadata.js';
const amplitude=(c,f,sr)=>{const w=2*Math.PI*f/sr,[b0,b1]=c.feedforward,a1=c.feedback[1];return Math.hypot(b0+b1*Math.cos(w),-b1*Math.sin(w))/Math.hypot(1+a1*Math.cos(w),-a1*Math.sin(w));};
test('one-pole lowpass has unity DC, -3 dB at cutoff and stable pole for supported rates',()=>{for(const sr of [44100,48000,96000])for(const hz of [33,450,4100,11000,22000]){const c=onePoleLowpass(sr,hz);assert.ok(Math.abs(c.feedback[1])<1);assert.ok(Math.abs(amplitude(c,0,sr)-1)<1e-10);assert.ok(Math.abs(amplitude(c,hz,sr)-Math.SQRT1_2)<1e-9);}});
test('only the authored secondary filter receives the velocity binding, in original order',()=>{
 const made=[],node=(kind,ff,fb)=>{const n={kind,ff,fb,frequency:{},Q:{},connect(to){this.to=to;}};made.push(n);return n;};
 const ctx={sampleRate:48000,createIIRFilter:(ff,fb)=>node('one',ff,fb),createBiquadFilter:()=>node('two')},out={},cleanup=[];
 const r={extraFilters:[{type:'lowpass_1pl',hz:22000,res:.5,velocity:true},{type:'lowpass',hz:11000,res:.7,velocity:false}],vf:{tab:[[0,33],[1,22000]],x0:1}};
 const first=extraVoiceFilters(ctx,r,.5,out,cleanup);assert.equal(first.kind,'one');assert.equal(first.to.kind,'two');assert.equal(first.to.to,out);assert.equal(first.to.frequency.value,11000);assert.deepEqual(first.ff,onePoleLowpass(48000,11016.5).feedforward);assert.equal(cleanup.length,2);
});
test('persisted extra filters are checked again on pack reopening',()=>{
 const meta={instruments:[],manifest:{x:{regions:[{extraFilters:[{type:'lowpass_1pl',hz:22000,res:.5,velocity:true}]}]}}};assert.doesNotThrow(()=>validateDecentMetadata(meta));for(const key of ['hz','res','type','velocity']){const bad=structuredClone(meta);bad.manifest.x.regions[0].extraFilters[0][key]='invalid';assert.throws(()=>validateDecentMetadata(bad));}
});

test('an authored zero cutoff remains silent without creating an invalid all-zero IIR',()=>{let gain;const ctx={sampleRate:48000,createGain(){gain={gain:{value:1},connect(){}};return gain;}};assert.equal(extraVoiceFilters(ctx,{extraFilters:[{type:'lowpass_1pl',hz:0,res:.5,velocity:false}]},0,{},[]),gain);assert.equal(gain.gain.value,0);});


