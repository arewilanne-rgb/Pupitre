import {encodeWav,encodeWavBlob} from '../app/src/main/assets/www/js/wav.js';
class AB{constructor(ch,n,sr){this.numberOfChannels=ch;this.length=n;this.sampleRate=sr;this.d=Array.from({length:ch},()=>new Float32Array(n));}getChannelData(c){return this.d[c];}}
import test from 'node:test';import assert from 'node:assert';
test('3.29.40 : encodeWavBlob écrit exactement les mêmes octets qu’encodeWav (16, 24, 32 bits, crédits, normalisation)',async()=>{let ok=true;
for(const [ch,n,opts] of [[2,200000,{bitDepth:24}],[1,70000,{bitDepth:16,attribution:'Crédits : ÉÀ'}],[2,131072,{float:true}],[2,1,{bitDepth:24,normalize:true}]]){const b=new AB(ch,n,48000);for(let c=0;c<ch;c++)for(let i=0;i<n;i++)b.d[c][i]=.8*Math.sin(i*.01+c);
 const a=encodeWav(b,opts),blob=encodeWavBlob(b,opts),x=new Uint8Array(await blob.arrayBuffer());const same=a.length===x.length&&a.every((v,i)=>v===x[i]);ok&&=same;}
assert.ok(ok);});


