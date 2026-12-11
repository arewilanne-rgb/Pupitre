import test from 'node:test';import assert from 'node:assert/strict';
import {decentNoteEvent,registerDecentChoke} from '../app/src/main/assets/www/js/decent-chokes.js';
const r=(tag,by)=>({decentChoke:{tags:[tag],by:[by],mode:'normal'}});
const voice=()=>({end:10,calls:[],decentSilence(at,mode){this.calls.push({at,mode});this.end=Math.min(this.end,at+.5);}});
test('author tag choke respects note transactions, bus/context isolation and late preparation',()=>{
 const c={currentTime:0},a=r('down','up'),b=r('up','down'),first=decentNoteEvent([a,b]),v1=voice(),v2=voice();
 registerDecentChoke(c,'track:A',first,a,v1,1);registerDecentChoke(c,'track:A',first,b,v2,1);assert.deepEqual(v1.calls,[]);assert.deepEqual(v2.calls,[]);
 const other=voice();registerDecentChoke(c,'track:B',decentNoteEvent([b]),b,other,1.5);assert.deepEqual(v1.calls,[]);
 const next=decentNoteEvent([b]),v3=voice();registerDecentChoke(c,'track:A',next,b,v3,2);assert.deepEqual(v1.calls,[{at:2,mode:'normal'}]);assert.deepEqual(v2.calls,[]);assert.deepEqual(v3.calls,[]);
 const late=voice();registerDecentChoke(c,'track:A',first,a,late,1);assert.deepEqual(late.calls,[{at:2,mode:'normal'}]);
 const ended=voice(),remove=registerDecentChoke(c,'end',decentNoteEvent([a]),a,ended,1);remove();registerDecentChoke(c,'end',decentNoteEvent([b]),b,voice(),2);assert.deepEqual(ended.calls,[]);
 const cold=voice();registerDecentChoke(c,'cold',decentNoteEvent([b],2),b,voice(),2);registerDecentChoke(c,'cold',decentNoteEvent([a],1),a,cold,3);assert.equal(cold.calls.length,1);
 registerDecentChoke({currentTime:0},'track:A',decentNoteEvent([a]),a,voice(),3);assert.deepEqual(v3.calls,[]);
});
test('future scheduled chokes do not revive an already released voice',()=>{const c={currentTime:1},a=r('a','a'),first=voice(),ev=decentNoteEvent([a]);registerDecentChoke(c,'x',ev,a,first,1);registerDecentChoke(c,'x',decentNoteEvent([a]),a,voice(),2);registerDecentChoke(c,'x',decentNoteEvent([a]),a,voice(),3);assert.deepEqual(first.calls,[{at:2,mode:'normal'}]);});


