import test from 'node:test';import assert from 'node:assert/strict';
import {EFFECTS,defaultParams} from '../app/src/main/assets/www/js/fxrack.js';
import {effectPresets} from '../app/src/main/assets/www/js/fx-presets.js';
import {sanitizeStudio} from '../app/src/main/assets/www/js/fx-studio.js';
globalThis.localStorage={getItem(){return null},setItem(){},removeItem(){}};globalThis.window={addEventListener(){}};globalThis.document={addEventListener(){}};
const {peqResponse}=await import('../app/src/main/assets/www/js/daw/fx-eq-view.js');
test('All 302 presets use supported parameters and independent copies',()=>{let count=0;for(const[type,E]of Object.entries(EFFECTS)){const bank=effectPresets(type);assert.equal(new Set(bank.map(p=>p.id)).size,bank.length);for(const p of bank){count++;assert.deepEqual(Object.keys(p.params).sort(),Object.keys(E.params).sort());for(const[k,v]of Object.entries(p.params)){const m=E.params[k];if(m.options)assert.ok(m.options.includes(v),type+'/'+p.id+'/'+k);else assert.ok(Number.isFinite(v)&&v>=m.min&&v<=m.max,type+'/'+p.id+'/'+k);}}bank[0].params.__changed=true;assert.equal(effectPresets(type)[0].params.__changed,undefined);}assert.equal(count,302);});
test('Studio sanitization limits invalid controls and keeps track sidechain IDs',()=>{const p=sanitizeStudio('studiocomp',{ratio:999,threshold:NaN,source:'track-123'});assert.equal(p.ratio,20);assert.equal(p.threshold,defaultParams('studiocomp').threshold);assert.equal(p.source,'track-123');});
test('Parametric graph has the correct band-centre gain and flat neutral response',()=>{const p=defaultParams('peq');assert.ok(Math.abs(peqResponse(p,1000))<1e-9);p.f3=1000;p.g3=6;assert.ok(Math.abs(peqResponse(p,1000)-6)<1e-7);assert.ok(peqResponse(p,30)<.1);});


