// Unit check of NCapture._feed logic, extracted by evaluating the class body with stubs.
import fs from 'node:fs';import test from 'node:test';import assert from 'node:assert';
const src=fs.readFileSync(new URL('../app/src/main/assets/www/js/native-audio.js',import.meta.url),'utf8');
const body=src.slice(src.indexOf('  _feed(inter,final=false) {'),src.indexOf('  connect(...a){this._ctx._captures.add(this)'));
globalThis.AudioBuffer=class{constructor({numberOfChannels,length}){this.d=Array.from({length:numberOfChannels},()=>new Float32Array(length));this.length=length;}copyToChannel(a,c){this.d[c].set(a);}getChannelData(c){return this.d[c];}};
const C=eval('(class{constructor(size){this.bufferSize=size;this._pending=[new Float32Array(size*2),new Float32Array(size*2)];this._len=0;this._ctx={sampleRate:48000,currentTime:0};}\n'+body+'})');
test('3.29.38 : enregistreur natif — file Float32Array, blocs complets, ordre et fin exacts',()=>{
const cap=new C(100);const got=[[],[]];cap.onaudioprocess=e=>{got[0].push(...e.inputBuffer.getChannelData(0));got[1].push(...e.inputBuffer.getChannelData(1));};
let k=0;const sizes=[37,250,1,99,513,3];for(const n of sizes){const inter=new Float32Array(n*2);for(let i=0;i<n;i++){inter[2*i]=k;inter[2*i+1]=-k;k++;}cap._feed(inter);}cap._feed(new Float32Array(0),true);
const ok=got[0].length===k&&got[0].every((v,i)=>v===i)&&got[1].every((v,i)=>v===-i);
assert.ok(ok,'échantillons perdus ou déplacés');
 const r=new C(64);let blocks=[];r.onaudioprocess=e=>blocks.push(e.inputBuffer.length);r._feed(new Float32Array(2*200));assert.deepEqual(blocks,[64,64,64]);assert.equal(r._len,8);r._feed(new Float32Array(0),true);assert.deepEqual(blocks,[64,64,64,8]);assert.equal(r._len,0);
});


