// A MIDI note is one transaction: its mic/RR layers must not choke one another.
// Histories belong to a context + instrument + track, including offline renders.
const contexts=new WeakMap();
let serial=0;
export function decentNoteEvent(regions,time=null){return{id:++serial,time,tags:new Set(regions.flatMap(r=>r.decentChoke?.tags||[]))};}
export function registerDecentChoke(context,key,event,region,voice,start,floor=context.currentTime){
 if(!event||!region.decentChoke)return;
 let histories=contexts.get(context);if(!histories){histories=new Map();contexts.set(context,histories);}
 let rows=histories.get(key)||[];
 rows=rows.filter(e=>!e.voice.cancelled&&e.voice.end>floor);
 const row={event,by:region.decentChoke.by,mode:region.decentChoke.mode,decay:region.decentChoke.decay,voice,start};
 const precedes=(a,b)=>{const x=a.event.time??a.start,y=b.event.time??b.start;return x<y||x===y&&a.event.id<b.event.id;};
 const silence=(a,b)=>{if(a.event===b.event||!precedes(a,b)||!a.by.some(t=>b.event.tags.has(t)))return;const at=Math.max(context.currentTime,b.start);if(a.voice.decentChokedAt!==undefined&&a.voice.decentChokedAt<=at)return;a.voice.decentChokedAt=at;a.voice.decentSilence?.(at,a.mode,a.decay);};
 for(const other of rows){silence(other,row);silence(row,other);}
 rows.push(row);histories.set(key,rows);
 return()=>{const list=histories.get(key);if(!list)return;const i=list.indexOf(row);if(i>=0)list.splice(i,1);if(!list.length)histories.delete(key);};
}


