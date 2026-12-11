import test from 'node:test';
import assert from 'node:assert/strict';
import { duplicateTrack } from '../app/src/main/assets/www/js/daw/track-copy.js';
import { duplicateSection } from '../app/src/main/assets/www/js/daw/sections.js';
import { syncMeter } from '../app/src/main/assets/www/js/daw/song.js';

const track = () => ({ id:'t_source', name:'Violons', inst:'vln1', vol:.7, pan:-.2, clips:[{id:'c_source',start:0,len:4,notes:[{m:69,t:0,d:1,v:.6}]}], ax:{space:'chambre'}, int:1.2 });
const song = () => ({bars:8,tracks:[track()],chords:[],loop:{on:false,start:0,end:16},sections:[{id:'s_source',start:0,len:2,ambK:1.3,amb:{t_source:{preset:'cin_horror',ax:{space:'tunnel',fx:[{type:'drift',params:{depth:.2}}]},trim:1.2}}}]});

test('track copy preserves section-specific ambiance with independent nested data',()=>{
 const s=song(),before=JSON.stringify(s.tracks[0]),copy=duplicateTrack(s,'t_source');
 assert.equal(JSON.stringify(s.tracks[0]),before);assert.equal(s.tracks[1],copy);
 assert.notEqual(copy.id,'t_source');assert.notEqual(copy.clips[0].id,'c_source');
 assert.deepEqual(s.sections[0].amb[copy.id],s.sections[0].amb.t_source);
 s.sections[0].amb[copy.id].ax.fx[0].params.depth=.9;
 assert.equal(s.sections[0].amb.t_source.ax.fx[0].params.depth,.2);
 copy.clips[0].notes[0].m=72;assert.equal(s.tracks[0].clips[0].notes[0].m,69);
});
test('frozen track copy remaps the thawed track ID and original clip IDs',()=>{
 const s=song(),original=track();s.tracks[0]={...track(),type:'audio',freeze:{version:1,original,stamp:'tempo'},clips:[{id:'frozen_clip',start:0,len:4,notes:[],audio:{assetId:'same-unmodified-media'}}]};
 const copy=duplicateTrack(s,'t_source');assert.equal(copy.freeze.original.id,copy.id);
 assert.notEqual(copy.freeze.original.clips[0].id,original.clips[0].id);
 assert.notEqual(copy.clips[0].id,'frozen_clip');assert.equal(copy.clips[0].audio.assetId,'same-unmodified-media');
 assert.equal(s.tracks[0].freeze.original.id,'t_source');
});
test('repeated copies remain distinct and preserve each section setting',()=>{
 const s=song(),a=duplicateTrack(s,'t_source'),b=duplicateTrack(s,a.id);
 assert.equal(new Set(s.tracks.map(t=>t.id)).size,3);
 assert.equal(new Set(s.tracks.flatMap(t=>t.clips.map(c=>c.id))).size,3);
 assert.deepEqual(s.sections[0].amb[b.id],s.sections[0].amb.t_source);
});
test('duplicated section does not share its ambiance map, effects or intensity with the source',()=>{
 const s=song();syncMeter(s);const copy=duplicateSection(s,'s_source',80);
 assert.equal(copy.ambK,1.3);assert.deepEqual(copy.amb,s.sections[0].amb);
 copy.amb.t_source.ax.space='halo';assert.equal(s.sections[0].amb.t_source.ax.space,'tunnel');
});
test('unknown track copy is a no-op',()=>{const s=song(),before=JSON.stringify(s);assert.equal(duplicateTrack(s,'absent'),null);assert.equal(JSON.stringify(s),before);});


