import {test} from 'node:test';import assert from 'node:assert/strict';
import {parseSfz} from '../app/src/main/assets/www/js/sfz.js';
import {finalizeRegionBounds} from '../app/src/main/assets/www/js/import-region-bounds.js';
test('SFZ explicit EOF beyond source is clamped with an exact notice; source offsets and invalid ranges stay strict',()=>{for(const end of [1000,4294967295]){const r=parseSfz('<region> sample=Violin.wav key=55 offset=10 end='+end).regions[0],notices=[];finalizeRegionBounds(r,{frames:1000},'Violin.wav',notices);assert.equal(r.end,1000);assert.equal(r.offset,10);assert.equal(notices.length,1);assert(!('sfzImport'in r));}assert.throws(()=>finalizeRegionBounds({offset:1000,end:null,loopMode:'no_loop',sfzImport:true},{frames:1000},'Slinky.wav'),/Slinky.wav.*longueur 1000/);assert.throws(()=>finalizeRegionBounds({offset:0,end:1001,loopMode:'no_loop'},{frames:1000},'Not-SFZ.wav'),/Découpe/);});
test('SFZ end=-1 denotes an inactive region and cannot turn into an invalid zero-length audio cut',()=>{const p=parseSfz('<region> sample=active.wav key=60\n<region> sample=silent.wav key=61 end=-1');assert.equal(p.regions.length,1);assert.equal(p.dropped.silent,1);});


