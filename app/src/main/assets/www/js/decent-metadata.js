import {validTable} from './ctl-table.js';
const finiteRange=(v,lo,hi)=>Number.isFinite(v)&&v>=lo&&v<=hi;
// Persisted imported graphs are validated on install AND on reopening a pack.
export function validateDecentMetadata(meta){
 if(meta.decentSource!==undefined){const d=meta.decentSource;if(!d||d.version!==1||!Array.isArray(d.presets)||d.presets.length>128||d.presets.some(p=>!p||typeof p.path!=='string'||p.path.length>1024||!/[.]dspreset$/i.test(p.path)||!(/^[a-f0-9]{64}$/.test(p.sha256))||typeof p.text!=='string'||p.text.length>4*1048576))throw Error('Sources Decent invalides');if(d.reader!==undefined&&(typeof d.reader!=='string'||d.reader.length>20))throw Error('Sources Decent invalides');if(d.files!==undefined&&(!d.files||typeof d.files!=='object'||Array.isArray(d.files)||Object.keys(d.files).length>20000||Object.entries(d.files).some(([k,v])=>k.length>1024||typeof v!=='string'||!/^pk_[a-z0-9_]+\/r\d+$/i.test(v)||!v.startsWith(meta.id+'_'))))throw Error('Sources Decent invalides');}

 for(const e of Object.values(meta.manifest)){
  if(e.dfx?.preserveAuthorIR!==undefined&&typeof e.dfx.preserveAuthorIR!=='boolean')throw Error('Mode de réverbération auteur invalide');
  for(const f of e.dfx?.chain||[])if(f.irOptions!==undefined&&(f.type!=='conv'||!Array.isArray(f.irOptions)||f.irOptions.length<1||f.irOptions.length>32||f.irOptions.some(q=>typeof q.name!=='string'||q.name.length>64||!e.regions?.some(r=>r.id===q.irId&&r.art==='__ir'))))throw Error('Choix de réponses impulsionnelles invalides');
  const buses=e.dfx?.buses;
  if(buses!==undefined&&(!Array.isArray(buses)||buses.length>16||buses.some(b=>!b||!finiteRange(b.gain,0,16)||!Array.isArray(b.effects)||b.effects.length>8||b.effects.some(f=>!f||!['peak','lowpass','highpass'].includes(f.type)||!finiteRange(f.hz,10,22000)||!finiteRange(f.q,.0001,24)||!finiteRange(f.gain,-48,48)))))throw Error('Micros Decent invalides');
  for(const r of e.regions||[]){
   if(r.envelopeCurves!==undefined&&(!Array.isArray(r.envelopeCurves)||r.envelopeCurves.length!==3||r.envelopeCurves.some(x=>!Number.isFinite(x)||Math.abs(x)>100)))throw Error('Courbes d’enveloppe invalides');
   if(r.rrMode!==undefined&&(!['random','true_random'].includes(r.rrMode)||!Number.isInteger(r.rrLength)||r.rrLength<1||r.rrLength>100||typeof r.rrGroup!=='string'||!r.rrGroup))throw Error('Séquence aléatoire Decent invalide');
   if(r.decentChoke!==undefined){const q=r.decentChoke;if(!q||!['fast','normal'].includes(q.mode)||!['tags','by'].every(k=>Array.isArray(q[k])&&q[k].length<=64&&q[k].every(t=>typeof t==='string'&&t.length>0&&t.length<=80)))throw Error('Étouffement Decent invalide');}

   if(r.micBus!==undefined&&(!Number.isInteger(r.micBus)||r.micBus< -1||r.micBus>= (buses?.length||0)))throw Error('Routage de micro invalide');
   if(r.extraFilters!==undefined&&(!Array.isArray(r.extraFilters)||r.extraFilters.length>8||r.extraFilters.some(f=>!f||!['lowpass','lowpass_4pl','lowpass_1pl'].includes(f.type)||!finiteRange(f.hz,0,22000)||!finiteRange(f.res,.0001,24)||typeof f.velocity!=='boolean')))throw Error('Filtres supplémentaires Decent invalides');
   if(r.filterLinearQ!==undefined&&!finiteRange(r.filterLinearQ,.0001,24))throw Error('Résonance Decent invalide');
   if(r.vibrato!==undefined&&(!r.vibrato||!finiteRange(r.vibrato.frequency,0,50)||!finiteRange(r.vibrato.delay,0,60)||!finiteRange(r.vibrato.amount,0,1)||!finiteRange(r.vibrato.cents,-1200,1200)))throw Error('Vibrato Decent invalide');
   if(r.filterVelocity!==undefined&&(!r.filterVelocity||!finiteRange(r.filterVelocity.amount,0,1)||!finiteRange(r.filterVelocity.lo,-22000,22000)||!finiteRange(r.filterVelocity.hi,-22000,22000)))throw Error('Filtre de vélocité Decent invalide');
  }
 }
 for(const i of meta.instruments)for(const c of i.controls||[]){if(c.fx?.k==='irChoice'&&c.options===undefined)throw Error('Menu de banque absent');if(c.options!==undefined&&(!Array.isArray(c.options)||c.options.length<1||c.options.length>32||c.options.some(x=>typeof x!=='string'||x.length>64)||(c.fx?.k==='irChoice'?meta.manifest[i.sample]?.dfx?.chain[c.fx.i]?.irOptions?.length!==c.options.length:!(c.kind==='choice'&&c.options.length===2&&!c.fx))))throw Error('Menu de banque invalide');} // 3.29.27 : interrupteur de couche (Coupée / Allumée)
 for(const i of meta.instruments)for(const c of i.controls||[])if(c.bus!==undefined){const buses=meta.manifest[i.sample]?.dfx?.buses;
  if(!Array.isArray(c.bus)||c.bus.length>128||c.bus.some(q=>!Number.isInteger(q.i)||!buses?.[q.i]||q.index!==null&&(!Number.isInteger(q.index)||!buses[q.i].effects[q.index])||q.k!==(q.index===null?'gain':'hz')||!finiteRange(q.lo,0,q.index===null?16:22000)||!finiteRange(q.hi,0,q.index===null?16:22000)||q.t!==undefined&&(!validTable(q.t)||q.t.some(p=>!finiteRange(p[1],0,22000)))))throw Error('Commande de micro invalide');
 }
}


