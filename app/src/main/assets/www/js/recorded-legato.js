// Recorded interval selection is separate from ordinary sustain envelopes.
let playbackMode='wide';
export function setRecordedLegatoMode(mode){playbackMode=['off','native','wide'].includes(mode)?mode:'native';}
export const getRecordedLegatoMode=()=>playbackMode;
const transpose=e=>playbackMode==='native'?0:(e.legatoTranspose??2);
const histories=new WeakMap(),counts={transitions:0,unavailableIntervals:0,unlinkedNotes:0};
export const recordedLegatoStats=()=>({...counts});
export const clearRecordedLegato=ctx=>histories.delete(ctx);
export function legatoPool(e,midi,vel,o={}){
 const v=Math.round(vel*127),base=e.regions.filter(r=>r.art==='sus'&&midi>=r.lokey&&midi<=r.hikey&&v>=r.lovel&&v<=r.hivel);
 if(playbackMode==='off'||o.art&&!['rleg','leg'].includes(o.art))return base;
 if(Number.isInteger(o.fromMidi)){let p=e.regions.filter(r=>r.recordedInterval===true&&r.art==='rleg'&&midi>=r.lokey&&midi<=r.hikey&&v>=r.lovel&&v<=r.hivel&&Math.abs(midi-r.root)<=transpose(e)&&r.fromNote+midi-r.root===o.fromMidi);if(p.length){const d=Math.min(...p.map(r=>Math.abs(midi-r.root)));const root=Math.min(...p.filter(r=>Math.abs(midi-r.root)===d).map(r=>r.root));return p.filter(r=>r.root===root);}}return base;
}
export function legatoPreloadPool(e,midi,vel,o={}){const base=legatoPool(e,midi,vel,{art:'sus'}),v=Math.round(vel*127);return playbackMode==='off'||o.art&&!['rleg','leg'].includes(o.art)?base:base.concat(e.regions.filter(r=>r.recordedInterval===true&&r.art==='rleg'&&midi>=r.lokey&&midi<=r.hikey&&v>=r.lovel&&v<=r.hivel&&Math.abs(midi-r.root)<=transpose(e)));}
export function linkRecordedNote(ctx,key,midi,time,duration,voice,enabled){let map=histories.get(ctx);if(!map){map=new Map();histories.set(ctx,map);}const p=map.get(key),same=p&&Math.abs(time-p.time)<1e-5,linked=enabled&&p&&!same&&!p.ambiguous&&!p.voice.cancelled&&p.voice.sampleStarted&&!p.voice.supersededByLegato&&time>=p.time&&time<=Math.min(p.noteEnd,p.voice.end)+.035&&(!p.voice.releasedAt||time-p.voice.releasedAt<=.035);map.set(key,{midi,time,noteEnd:time+duration,voice,ambiguous:!!same});return linked?{midi:p.midi,voice:p.voice}:null;}
export function countRecordedSelection(linked,r){if(r?.recordedInterval)counts.transitions++;else if(linked)counts.unavailableIntervals++;else counts.unlinkedNotes++;}
export function stopPreviousRecordedVoice(v,t){if(!v||v.supersededByLegato)return;v.supersededByLegato=true;const g=v.out.gain;if(g.cancelAndHoldAtTime)g.cancelAndHoldAtTime(t);else{g.cancelScheduledValues(t);g.setValueAtTime(v.envelopeAt?v.envelopeAt(t):g.value,t);}g.linearRampToValueAtTime(0,t+.008);for(const n of v.nodes||[])try{n.stop(t+.012);}catch(_){}v.end=t+.012;}


