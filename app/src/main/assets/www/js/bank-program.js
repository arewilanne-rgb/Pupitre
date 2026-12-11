// Common reader description. References the existing zones/PCM; it does not copy
// either. Persisted headers declare a version; old banks adapt in memory only.
import {validateBehavior} from './bank-behavior.js';
import {layerWeights,focusedLayerWeights} from './performance.js';
const banks=new WeakMap(),zones=new WeakMap();let bankBuilds=0,zoneBuilds=0;
export const BANK_PROGRAM_VERSION=1;
export function validateReaderHeader(header){if(header!==undefined&&(!header||header.version!==1||!['decent','sfz','sf2','native','legacy'].includes(header.format)||Object.keys(header).some(k=>!['version','format'].includes(k))))throw Error('Description commune du lecteur non prise en charge');}
export function bankProgram(entry){
 if(!entry)return null;let p=banks.get(entry);if(p&&p.zones===entry.regions)return p;
 validateReaderHeader(entry.reader);
 p=Object.freeze({version:1,format:entry.reader?.format||(/\.(dspreset|dslibrary)/i.test(entry.source||'')||entry.dfx||entry.regions?.some(r=>r.ctl||r.decentChoke||r.ftab)?'decent':/\.sfz/i.test(entry.source||'')?'sfz':/\.sf2/i.test(entry.source||'')?'sf2':entry.pack&&entry.mapped?'imported':entry.regions?'native':'legacy'),mode:entry.recordedLegato?'recorded':entry.mapped?'mapped':entry.regions?'performance':'legacy',zones:entry.regions||null,source:entry.source||'',profile:entry.profile||null,fixed:!!entry.fixed,decay:!!entry.decay,level:entry.performanceLevel??entry.profile?.lvl??.45,transpositionLimit:entry.maxTranspose??4,authorEffects:entry.dfx||entry.mark||null});banks.set(entry,p);bankBuilds++;return p;
}
export function zoneProgram(region){
 let p=zones.get(region);if(p)return p;
 const behavior=region.behavior?validateBehavior(region.behavior):null;
 p=Object.freeze({version:1,source:region,behavior,envelope:Object.freeze({attack:region.attack??.001,hold:region.hold||0,decay:region.decay||0,sustain:region.sustain??1,release:region.release??.05,delay:region.delay||0}),loop:Object.freeze({mode:region.loopMode||'no_loop',start:region.loopStart,end:region.loopEnd,crossfade:region.loopCrossfade||0,curve:region.loopCrossfadeMode||'equal_power'}),transition:region.recordedInterval?'recorded':region.decentChoke?'author-tags':'plain'});
 zones.set(region,p);zoneBuilds++;return p;
}
export function blendWeights(entry,centres,value){return entry.profile?.kind==='strings'?focusedLayerWeights(centres,value):layerWeights(centres,value);}
export const bankProgramStats=()=>({version:1,bankBuilds,zoneBuilds,pcmCopies:0,scriptSourceExecution:false,maxOperationsPerZone:32});


