import {bankProgram} from './bank-program.js';
// Preserve all recorded nuances traversed by an authored crescendo or live CC1.
// Fixed notes keep their historical selection and cost. No recordings are invented.
import {performancePool,performanceLayers,strength,dynamicAt,layerWeights,performanceChoir} from './performance.js';
export function expressiveLayers(entry,midi,vel,opts={},sequence=0){
 bankProgram(entry);
 const original=performanceLayers(entry,midi,vel,opts,sequence);
 if(!original.length||entry.decay||['pizz','stac'].includes(original[0].region.art)||!strength('dynamics')||performanceChoir(entry))return original;
 const pool=performancePool(entry,midi,opts),groups=new Map();
 for(const r of pool){const key=(r.lovel??0)+':'+(r.hivel??127);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r);}
 const rows=[...groups.values()].sort((a,b)=>(a[0].lovel||0)-(b[0].lovel||0));
 if(rows.length<=3)return original;
 if(!opts.liveDynamics&&!opts.dynamicCurve?.length&&!opts.perfPhrase?.length&&!['cresc','swell'].includes(opts.art))return original;
 if(rows.length>32)throw Error('Banque : plus de 32 couches dynamiques simultanées, lecture complète non prise en charge');
 const centres=rows.map(g=>((g[0].lovel??0)+(g[0].hivel??127))/254),needed=new Set();
 if(opts.liveDynamics)rows.forEach((_,i)=>needed.add(i));
 else for(let j=0;j<=128;j++)layerWeights(centres,dynamicAt(vel,opts,j/128)).forEach((w,i)=>{if(w>0)needed.add(i);});
 if(needed.size<=2)return original;
 return rows.map((g,i)=>({region:g[sequence%g.length],weight:layerWeights(centres,vel)[i],centres,index:i}));
}


