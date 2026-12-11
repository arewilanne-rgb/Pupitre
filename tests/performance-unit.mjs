import test from 'node:test';
import assert from 'node:assert/strict';
import {configurePerformance,layerWeights,phraseForNote,performanceLayers,stableNoise,performanceOn} from '../app/src/main/assets/www/js/performance.js';
import {performanceSource} from '../app/src/main/assets/www/js/performance-routing.js';
import {readFileSync} from 'node:fs';
const manifest=JSON.parse(readFileSync(new URL('../app/src/main/assets/www/samples/manifest.json',import.meta.url)));
test('continuous layers preserve power at every crossfade position',()=>{for(let x=0;x<=1;x+=.01){const w=layerWeights([.25,.5,.75],x);assert.ok(Math.abs(w.reduce((s,v)=>s+v*v,0)-1)<1e-10);assert.ok(w.every(v=>v>=0));}});
test('note phrase interpolates boundaries even with no interior controller point',()=>{assert.deepEqual(phraseForNote([{b:0,i:.2},{b:4,i:1}],1,2),[[0,.4],[1,.8]]);});
test('native source routing respects range, articulation and original mode',()=>{configurePerformance({violinColor:'native'});assert.equal(performanceSource('vln1','solo',{noteMidi:69},manifest),'pr_violin_solo');assert.equal(performanceSource('vln1','solo',{noteMidi:20},manifest),null);assert.equal(performanceSource('vln1','solo',{noteMidi:69,pizz:true},manifest),null);configurePerformance({mode:'off'});assert.equal(performanceSource('piano',null,{noteMidi:60},manifest),null);configurePerformance({});});
test('choir retains different singers, with separate recorded nuances',()=>{const rows=performanceLayers(manifest.pr_choir_w_oo,72,.6);assert.equal(new Set(rows.map(x=>x.region.singer)).size,2);assert.ok(rows.length>=3);for(const r of rows)assert.ok(Math.abs(r.region.root-72)<=3);});
test('round robin switches actual sample identities',()=>{const e=manifest.pr_violins;let found=false;for(const midi of e.keys){const a=performanceLayers(e,midi,.7,{stac:true},0),b=performanceLayers(e,midi,.7,{stac:true},1);if(a.some((r,i)=>r.region.id!==b[i].region.id)){found=true;break;}}assert.ok(found);});
test('settings clamp invalid values and humanization is repeatable',()=>{const s=configurePerformance({mode:'oops',dynamics:2,humanize:-1});assert.equal(s.dynamics,1);assert.equal(s.humanize,0);assert.equal(performanceOn(),true);assert.equal(stableNoise('track:note'),stableNoise('track:note'));configurePerformance({});});


