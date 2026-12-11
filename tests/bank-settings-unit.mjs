import test from 'node:test';
import assert from 'node:assert/strict';
import {exportBankSettings,importBankSettings,copyBankSettings} from '../app/src/main/assets/www/js/bank-settings.js';
import {repairAttributeSpacing} from '../app/src/main/assets/www/js/decent-xml-repair.js';
import {repairDecentXml} from '../app/src/main/assets/www/js/decent.js';
import {importProgress} from '../app/src/main/assets/www/js/import-progress.js';
const I={id:'pk_one',nom:'Micro proche',controls:[{id:'c0',label:'Micro',kind:'amp',d:.7},{id:'c1',label:'Salle',kind:'amp',d:.3}]};
test('control snapshot preserves exact positions, defaults and semantic binding across JSON key order',()=>{
 const f=exportBankSettings(I,{c0:.123456789});assert.deepEqual(importBankSettings(I,JSON.stringify(f)),{c0:.123456789,c1:.3});
 const reordered={...I,controls:I.controls.map(c=>Object.fromEntries(Object.entries(c).reverse()))};
 assert.deepEqual(importBankSettings(reordered,JSON.stringify(f)),f.values);
});
test('control import rejects wrong instrument, changed mappings, malformed and out of range values',()=>{
 const f=exportBankSettings(I);for(const data of [{...f,instrument:'autre'},{...f,controls:[{...I.controls[0],d:0},I.controls[1]]},{...f,values:{c0:1}},{...f,values:{c0:1,c1:2}},{...f,values:{c0:'0',c1:.3}},{...f,values:{c0:0,c1:.3,c2:.1}},{...f,version:2}])assert.throws(()=>importBankSettings(I,JSON.stringify(data)));
 assert.throws(()=>importBankSettings(I,'['));assert.throws(()=>importBankSettings(I,' '.repeat(131073)));
});
test('copy only edits eligible peers, preserving notes, FX, automation and source',()=>{
 const make=(id,extra={})=>({id,inst:I.id,auto:{mod:[{b:0,v:.2}]},fx:[{type:'reverb'}],clips:[{notes:[{m:60}]}],...extra});
 const song={tracks:[make('src'),make('peer'),make('audio',{type:'audio'}),make('frozen',{freeze:{}}),make('other',{inst:'piano'})]},before=structuredClone(song);
 assert.equal(copyBankSettings(song,'src',I,{c0:.8}),1);assert.deepEqual(song.tracks[1],{...before.tracks[1],instCtl:{inst:I.id,v:{c0:.8,c1:.3}}});
 for(const n of [0,2,3,4])assert.deepEqual(song.tracks[n],before.tracks[n]);
});
test('Bowed Effigy missing attribute separator is repaired without changing quoted content, comments or CDATA',()=>{
 const original='<sample path="Samples/D4_115_127_MidDownRR2.wav" volume="-5.0dB" tuning="0.00" rootNote="74"end="416094" loNote="72" hiNote="74"/>',expected=original.replace('"74"end','"74" end');
 assert.equal(repairAttributeSpacing(original),expected);
 const opaque='<!-- <x a="1"b="2"/> & --> <![CDATA[<x a="1"b="2"/> &]]> <?test value="1"next="2"?>';
 assert.equal(repairDecentXml(opaque),opaque);
 assert.equal(repairAttributeSpacing('<x a="literal b= and \'quote\'"c="2"/>'),'<x a="literal b= and \'quote\'" c="2"/>');
 assert.equal(repairDecentXml('<x a="old"a="new" title="A & B"/>'),'<x a="new" title="A &amp; B"/>');
});
test('large imports yield by time budget and keep final progress without one timer per region',async()=>{
 let clock=0,yields=0;const progress=[],report=importProgress(x=>progress.push(x),{now:()=>clock,yieldTask:async()=>{yields++;}});
 for(let i=1;i<=10000;i++){clock+=.1;await report(i,10000);}
 assert.ok(yields>=120&&yields<=125);assert.ok(progress.length<20);assert.equal(progress.at(-1),.95);
});


