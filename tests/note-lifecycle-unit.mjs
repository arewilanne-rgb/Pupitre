import test from 'node:test';import assert from 'node:assert/strict';
import {noteLifecycleSnapshot} from '../app/src/main/assets/www/js/note-lifecycle.js';
test('voice report distinguishes authored long releases, unreleased keys and stale voices without mutating them',()=>{
 const group=[],held={instId:'a',midi:60,noteGroup:group,noteOff:120,end:122,nodes:[{}]},release={instId:'a',midi:62,noteGroup:group,releasedAt:1,end:5,nodes:[{}]},stale={instId:'b',midi:64,mappedReleasedAt:1,end:1.5,nodes:[{}]},pending={instId:'c',midi:65,releasedAt:1,end:128};
 const voices=[held,release,stale,pending],before=JSON.stringify(voices),report=noteLifecycleSnapshot(4,voices);
 assert.equal(report.suspectedStuck,2);assert.equal(report.voices[0].suspectedStuck,false);assert.equal(report.voices[1].suspectedStuck,false);assert.equal(report.voices[0].noteGroup,report.voices[1].noteGroup);assert.equal(JSON.stringify(voices),before);assert.equal(noteLifecycleSnapshot(4,voices).voices[0].noteGroup,report.voices[0].noteGroup);
 assert.equal(noteLifecycleSnapshot(4,voices,2).truncated,true);
});


