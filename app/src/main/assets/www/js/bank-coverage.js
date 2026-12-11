import {mappedPool} from './region-index.js';
// Structural coverage, not an automatic judgement of beauty or recorded pitch.
// Analysis is requested by the quality sheet, never by the audio callback.
import {bankProgram} from './bank-program.js';
const velocities=[16,48,80,112],coverageRows=new WeakMap();
function sourceRows(entry){let x=coverageRows.get(entry);if(!x||x.source!==entry.regions||x.length!==entry.regions?.length){x={source:entry.regions,length:entry.regions?.length,rows:(entry.regions||[]).filter(r=>r.art!=='__ir'&&!r.recordedInterval&&(!r.trigger||r.trigger==='attack'))};coverageRows.set(entry,x);}return x.rows;}
export function noteCoverage(entry,midi,art=null){
 if(!entry)return{midi,status:'unknown',reason:'Cartographie d’échantillons non disponible pour ce son',nearest:null};
 const program=bankProgram(entry),regions=sourceRows(entry),selectedArt=art||(entry.recordedLegato?'sus':entry.defaultArt||'sus');
 let pool=regions.filter(r=>r.art===selectedArt);if(!pool.length)pool=regions;
 let distance=0,missing=0,short=0,minimumSeconds=Infinity;
 for(const v of velocities){
  let candidates=entry.mapped?mappedPool(entry,midi,v/127,selectedArt).filter(r=>r.art!=='__ir'&&!r.recordedInterval&&(!r.trigger||r.trigger==='attack')):pool.filter(r=>v>=(r.lovel??0)&&v<=(r.hivel??127));
  if(!entry.mapped&&candidates.length){const d=Math.min(...candidates.map(r=>Math.abs(midi-r.root)));candidates=candidates.filter(r=>Math.abs(midi-r.root)===d&&(entry.fixed||d<=(entry.maxTranspose??4)));}
  if(!regions.length){const keys=entry.keys||[],d=keys.length?Math.min(...keys.map(k=>Math.abs(k-midi))):Infinity;if(entry.fixed||d<=(entry.maxTranspose??127)){distance=Math.max(distance,entry.fixed?0:d);continue;}}
  if(!candidates.length){missing++;continue;}
  distance=Math.max(distance,Math.min(...candidates.map(r=>entry.fixed?0:Math.abs(r.root-midi)*(r.scaleTuning??100)/100)));
  const durations=candidates.map(r=>Math.max(0,(Math.min(r.end??r.frames,r.frames)-(r.offset||0))/(r.sampleRate||44100))/(entry.fixed?1:2**((midi-r.root)*(r.scaleTuning??100)/1200)));
  const seconds=Math.max(...durations);minimumSeconds=Math.min(minimumSeconds,seconds);
  if(seconds<1&&!entry.decay&&entry.profile?.kind!=='drum'&&candidates.every(r=>!r.loopMode?.startsWith('loop_')))short++;
 }
 let status='covered',reason='Zones déclarées aux quatre vélocités analysées';
 if(missing===velocities.length){status='missing';reason='Aucune zone déclarée dans ce registre';}
 else if(missing){status='partial';reason='Certaines nuances ne disposent pas de zone';}
 else if(distance>3){status='stretched';reason='Prise éloignée de plus de trois demi-tons';}
 else if(short){status='short';reason='Tenue disponible inférieure à une seconde, sans boucle déclarée';}
 else if(program.mode==='legacy'){status='legacy';reason='Cartographie historique ; transitions et nuances non documentées ici';}
 return{midi,status,reason,nearest:missing<velocities.length&&Number.isFinite(distance)?distance:null,minimumSeconds:Number.isFinite(minimumSeconds)?minimumSeconds:null};
}
export function bankCoverage(entry,range=[0,127],art=null){
 const lo=Math.max(0,Math.ceil(range[0])),hi=Math.min(127,Math.floor(range[1])),notes=[];
 for(let midi=lo;midi<=hi;midi++)notes.push(noteCoverage(entry,midi,art));
 const bands=[];for(const n of notes){const previous=bands.at(-1);if(previous?.status===n.status)previous.to=n.midi;else bands.push({from:n.midi,to:n.midi,status:n.status,reason:n.reason});}
 return{notes,bands,range:[lo,hi],sampledVelocities:velocities,method:'structural, no listening or pitch detection',problems:notes.filter(n=>!['covered','legacy'].includes(n.status)).map(n=>n.midi)};
}
export function coverageAlternatives(instrument,candidates,metaOf,notes){
 const targets=[...new Set(notes)].slice(0,128);if(!targets.length)return[];
 return candidates.filter(i=>i.id!==instrument.id&&i.fam===instrument.fam&&(instrument.fam!=='rares'||instrument.pack&&i.pack===instrument.pack)&&!i.missing&&!i.retired&&!i.hybrid).map(i=>{
  const meta=metaOf(i),rows=targets.map(n=>n>=i.range?.[0]&&n<=i.range?.[1]?noteCoverage(meta,n):{status:'missing'}),covered=rows.filter(r=>r.status==='covered').length;
  return{instrument:i,covered,total:targets.length};
 }).filter(x=>x.covered>0).sort((a,b)=>b.covered-a.covered||a.instrument.id.localeCompare(b.instrument.id)).slice(0,3);
}


