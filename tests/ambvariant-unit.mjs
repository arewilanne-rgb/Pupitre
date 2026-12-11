import test from 'node:test';
import assert from 'node:assert/strict';
import { AMB_VARIANT_TRIM } from '../app/src/main/assets/www/js/daw/ambvariant.js';
import { presetsFor,trackTrim,trackPlan,ambBypass } from '../app/src/main/assets/www/js/daw/ambiances.js';
const tracks=()=>Object.keys(AMB_VARIANT_TRIM).map(key=>{const [inst,variant,preset]=key.split('|'),p=presetsFor(inst).find(p=>p.id===preset);return{key,delta:AMB_VARIANT_TRIM[key],t:{id:'v',inst,variant,preset,trim:p.trim||0,tone:p.tone,ax:p.ax,clips:[]}};});
test('variant level corrections apply only to their measured instrument, variant and preset',()=>{for(const {t,delta}of tracks()){assert.equal(trackTrim(t),t.trim+delta);assert.equal(trackTrim({...t,variant:'classique'}),t.trim);assert.equal(trackTrim({...t,preset:'u_custom'}),t.trim);}});
test('an inherited section applies its track variant correction once',()=>{for(const {t,delta}of tracks()){const plan=trackPlan({sections:[{id:'s',start:0,len:2,ambK:.5}]},t);const s=plan.segs.find(s=>s.section==='s');assert.equal(s.x.trim,(t.trim+delta)*.5);}});
test('a section with its own ambiance receives the variant correction without changing stored data',()=>{for(const {t,delta}of tracks()){const song={sections:[{id:'s',start:0,len:2,amb:{v:{preset:t.preset,trim:t.trim,tone:t.tone,ax:t.ax}}}]},before=JSON.stringify(song);const plan=trackPlan(song,t);assert.equal(plan.segs.find(s=>s.section==='s').x.trim,t.trim+delta);assert.equal(JSON.stringify(song),before);}});
test('A/B bypass and zero intensity disable the variant correction',()=>{for(const {t}of tracks()){ambBypass.add(t.id);try{assert.ok(trackPlan({sections:[]},t).segs.every(s=>s.x.trim===0));}finally{ambBypass.clear();}assert.ok(trackPlan({sections:[]},{...t,int:0}).segs.every(s=>s.x.trim===0));}});
test('saving an adjusted trim as a personal preset does not apply the correction twice',()=>{for(const {t}of tracks()){const trim=trackTrim(t),custom={...t,preset:'u_saved',trim};assert.equal(trackTrim(custom),trim);}});


