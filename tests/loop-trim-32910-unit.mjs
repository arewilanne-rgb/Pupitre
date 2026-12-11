// 3.29.10 : une boucle continue ne garde que la partie jouable [min(départ, boucle), fin de boucle].
// On simule la lecture (départ, boucle, relâchement qui continue la boucle) sur le tampon complet et sur le
// tampon réduit : les trames lues doivent être identiques, pour des réglages réels de Bowed Effigy 01.
import {test} from 'node:test';import assert from 'node:assert/strict';
import {mappedLoop,playableRange} from '../app/src/main/assets/www/js/mapped-loop.js';
const ctx={createBuffer(ch,length,sampleRate){const planes=Array.from({length:ch},()=>new Float32Array(length));return{numberOfChannels:ch,length,sampleRate,getChannelData:c=>planes[c]};}};
function source(frames){const b=ctx.createBuffer(2,frames,48000);for(let c=0;c<2;c++){const d=b.getChannelData(c);for(let i=0;i<frames;i++)d[i]=Math.sin(i*.0137*(c+1))*.5+((i*2654435761>>>0)%997)/997e3;}return b;}
// Lecture à vitesse 1 : trames lues pendant `count` trames à partir de `offset`, en bouclant [start,end).
function play(p,offset,count){const out=[],d=p.buffer.getChannelData(1),base=p.base||0;let pos=offset-base;for(let i=0;i<count;i++){if(pos>=p.end)pos=p.start+(pos-p.start)%(p.end-p.start);out.push(d[pos]);pos++;}return out;}
const cases=[
 {name:'legato (start 120000, dans la boucle)',frames:645377,loopStart:40212,loopEnd:171024,loopCrossfade:24000,offset:120000},
 {name:'legato (start 12000, avant la boucle)',frames:575202,loopStart:40212,loopEnd:148438,loopCrossfade:24000,offset:12000},
 {name:'non legato (départ 0)',frames:553702,loopStart:56684,loopEnd:136010,loopCrossfade:48000,offset:0},
];
for(const k of cases)test('boucle continue réduite : même son — '+k.name,()=>{
 const buf=source(k.frames),r={loopMode:'loop_continuous',loopStart:k.loopStart,loopEnd:k.loopEnd,loopCrossfade:k.loopCrossfade,offset:k.offset};
 const full=mappedLoop(ctx,buf,{...r,loopMode:'loop_sustain'});// préparation complète de référence (même fondu, pas de réduction)
 const cut=mappedLoop(ctx,buf,r);
 assert.ok(cut.buffer.length<buf.length*.4,'tampon réduit : '+cut.buffer.length+' / '+buf.length);
 assert.equal(cut.start+cut.base,full.start);assert.equal(cut.end+cut.base,full.end);
 const n=48000*12;assert.deepEqual(play(cut,k.offset,n),play({...full,base:0},k.offset,n));
});
test('pas de réduction hors boucle continue, ni quand le départ est après la boucle',()=>{
 assert.deepEqual(playableRange({loopMode:'loop_sustain',loopEnd:1000,offset:0},100000,10),{base:0,last:100000});
 assert.deepEqual(playableRange({loopMode:'loop_continuous',loopEnd:1000,offset:5000},100000,10),{base:0,last:100000});
 assert.deepEqual(playableRange({loopMode:'loop_continuous',loopEnd:99000,offset:0},100000,10),{base:0,last:100000});
});
test('la marge après la fin de boucle reste dans le fichier',()=>{
 const r=playableRange({loopMode:'loop_continuous',loopEnd:3990,offset:1000},4000,1500);
 assert.deepEqual(r,{base:1000,last:4000});
});


