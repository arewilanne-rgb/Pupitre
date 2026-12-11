import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {externalWaveInfo,sliceExternalWave} from '../app/src/main/assets/www/js/external-wave.js';
import {decodePcmWave,decodePcmWaveCooperative} from '../app/src/main/assets/www/js/pcm-wave.js';
import {waveHeaderProbe} from '../app/src/main/assets/www/js/wave-header-probe.js';
import {headerWave,tinyHeader} from './fixtures/bowed-effigy/wave-fixture.mjs';
const report=JSON.parse(fs.readFileSync(new URL('./fixtures/bowed-effigy/wave-headers-user.json',import.meta.url)));
const create=(channels,length,sampleRate)=>{const d=Array.from({length:channels},()=>new Float32Array(length));return{length,sampleRate,getChannelData:c=>d[c]};};
test('all 24 captured problematic BWF header/length patterns import without discarding any complete PCM sample',async()=>{
 assert.equal(report.inspected,595);assert.equal(report.issues.length,24);let samples=0;
 for(const row of report.issues){const{u,frames}=headerWave(row),info=await externalWaveInfo(new Blob([u]));assert.equal(u.length,row.bytes);assert.equal(info.dataStart,row.data.offset);assert.equal(info.declaredDataSize,row.data.bytes);assert.equal(info.dataPadding,1);assert.equal(info.dataSize,frames*3);assert.equal(info.frames,frames);
 const decoded=decodePcmWave(u.buffer,create);assert.equal(decoded.length,frames);const out=decoded.getChannelData(0);for(let i=0;i<frames;i++)assert.equal(out[i],((Math.imul(i+1,7919)&0xffffff)-8388608)/8388608);samples+=frames;}
 assert(samples>10000000);
});
test('correctly declared external pad and the counted pad decode to identical PCM; slicing copies exact complete bytes',async()=>{
 const a=headerWave(tinyHeader),b=headerWave(tinyHeader,{proper:true}),normal=await externalWaveInfo(new Blob([b.u])),padded=await externalWaveInfo(new Blob([a.u]));assert.equal(normal.dataPadding,0);assert.equal(padded.dataPadding,1);
 const x=decodePcmWave(a.u.buffer,create),y=await decodePcmWaveCooperative(b.u.buffer,create);assert.deepEqual(x.getChannelData(0),y.getChannelData(0));const cut=sliceExternalWave(new Blob([a.u]),padded,1,5,60),ci=await externalWaveInfo(cut);assert.equal(ci.frames,4);assert.equal(ci.dataPadding,0);assert.deepEqual(new Uint8Array(await cut.slice(ci.dataStart,ci.dataStart+ci.dataSize).arrayBuffer()),a.u.subarray(657,669));
});
test('nonzero trailing byte, two stray bytes, following chunks and truncated files still fail metadata and decoding',async()=>{
 const cases=[headerWave(tinyHeader,{tailByte:9}).u,headerWave(tinyHeader,{extra:2}).u,headerWave(tinyHeader,{trailing:true}).u,headerWave(tinyHeader).u.slice(0,-1)];
 for(const u of cases){await assert.rejects(externalWaveInfo(new Blob([u])));assert.throws(()=>decodePcmWave(u.buffer,create));}
});
test('the exception never relaxes stereo or 16-bit/float layouts',async()=>{
 for(const change of [(v)=>{v.setUint16(22,2,true);v.setUint16(32,6,true);v.setUint32(28,288000,true);},v=>{v.setUint16(34,16,true);v.setUint16(32,2,true);v.setUint32(28,96000,true);v.setUint32(650,15,true);},v=>{v.setUint16(20,3,true);v.setUint16(34,32,true);v.setUint16(32,4,true);v.setUint32(28,192000,true);v.setUint32(650,15,true);}]){const {u}=headerWave(tinyHeader);change(new DataView(u.buffer));await assert.rejects(externalWaveInfo(new Blob([u])));assert.throws(()=>decodePcmWave(u.buffer,create));}
});
