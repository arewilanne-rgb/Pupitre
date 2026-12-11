// Performance acoustique 3.20. Les courbes sont déterministes : même jeu en lecture et à l'export.
export const PERFORMANCE_DEFAULTS = Object.freeze({mode:'natural', sources:true, violinColor:'classic', dynamics:.7, phrase:.65, vibrato:.55, resonance:.45, humanize:.4, depth:.55, impacts:.45, monitor:'tablet'});
let settings = {...PERFORMANCE_DEFAULTS};
export function configurePerformance(value={}) {
  settings={...PERFORMANCE_DEFAULTS,...value};
  if(!['off','natural','cinema'].includes(settings.mode))settings.mode='natural';
  for(const k of ['dynamics','phrase','vibrato','resonance','humanize','depth','impacts'])settings[k]=Math.max(0,Math.min(1,Number.isFinite(+settings[k])?+settings[k]:PERFORMANCE_DEFAULTS[k]));
  if(!['classic','native'].includes(settings.violinColor))settings.violinColor='classic';
  if(!['tablet','neutral','legacy'].includes(settings.monitor))settings.monitor='tablet';
  return {...settings};
}
export const performanceSettings=()=>({...settings});
export const performanceOn=()=>settings.mode!=='off';
export function strength(k){return performanceOn()?settings[k]*(settings.mode==='cinema'?1.2:1):0;}
export function stableNoise(key,salt=0){let h=2166136261^salt;for(const c of String(key))h=Math.imul(h^c.charCodeAt(0),16777619);return ((h>>>0)/4294967295)*2-1;}
export const bounded=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v));
export function curveValue(points,x,fallback=.7){
  if(!points?.length)return fallback;
  if(x<=points[0][0])return points[0][1];
  for(let i=1;i<points.length;i++)if(x<=points[i][0]){const [a,av]=points[i-1],[b,bv]=points[i];return av+(bv-av)*(x-a)/Math.max(1e-8,b-a);}
  return points[points.length-1][1];
}
export function dynamicAt(vel,opts,x){
  const authored=opts.dynamicCurve?.length?curveValue(opts.dynamicCurve,x,vel):vel;
  const phrase=opts.perfPhrase?.length?curveValue(opts.perfPhrase,x,.7)-.7:0;
  const gesture=opts.art==='cresc'?(x-.5)*.65:opts.art==='swell'?Math.sin(Math.PI*x)*.45-.2:0;
  return bounded(authored+phrase*strength('dynamics')*.6+gesture*strength('dynamics'),.02,.98);
}
export function layerWeights(centres,value){
  if(centres.length===1)return [1];
  const out=centres.map(()=>0);
  if(value<=centres[0]){out[0]=1;return out;}
  const last=centres.length-1;if(value>=centres[last]){out[last]=1;return out;}
  for(let i=1;i<centres.length;i++)if(value<=centres[i]){const x=(value-centres[i-1])/(centres[i]-centres[i-1]);out[i-1]=Math.cos(x*Math.PI/2);out[i]=Math.sin(x*Math.PI/2);break;}
  return out;
}
export function focusedLayerWeights(centres,value){
 if(centres.length<2)return [1];
 for(let i=1;i<centres.length;i++)if(value>=centres[i-1]&&value<=centres[i]){const x=(value-centres[i-1])/(centres[i]-centres[i-1]),u=bounded((x-.275)/.45),smooth=u*u*(3-2*u),out=centres.map(()=>0);out[i-1]=Math.cos(smooth*Math.PI/2);out[i]=Math.sin(smooth*Math.PI/2);return out;}
 return layerWeights(centres,value);
}
export function performanceArt(opts={}){return opts.pizz?'pizz':opts.stac||opts.art==='spic'?'stac':opts.trem?'trem':opts.art==='mute'?'mute':'sus';}
export const performanceChoir=entry=>!!(entry?.performanceSource&&entry.mapped&&!entry.recordedLegato&&entry.profile?.kind==='choir'&&entry.regions?.some(r=>r.singer));
export const performancePlayable=entry=>!!(entry?.regions&&(!entry.mapped||performanceChoir(entry)));
export function performancePool(entry,midi,opts={}){
  if(!performancePlayable(entry)||entry.recordedLegato)return [];
  if(performanceChoir(entry))return entry.regions.filter(r=>r.art==='sus'&&midi>=r.lokey&&midi<=r.hikey&&Math.abs(r.root-midi)<=(entry.maxTranspose??3));
  let art=performanceArt(opts);if(!entry.regions.some(r=>r.art===art))art='sus';
  const near=list=>list.length?list.reduce((a,r)=>Math.abs(r.root-midi)<Math.abs(a-midi)?r.root:a,list[0].root):null,maxT=entry.maxTranspose??4;
  /* trou entre deux prises tenues encadrant la note, à 7 demi-tons au plus */const bridged=(list,r)=>r!==null&&Math.abs(r-midi)<=7&&list.some(x=>x.root<midi)&&list.some(x=>x.root>midi);
  let pool=entry.regions.filter(r=>r.art===art);if(!pool.length)return [];
  let root=near(pool);
  // 3.29.41 : articulation non enregistrée à cette hauteur (flûte détachée sous la4) : la prise tenue la joue, comme
  // quand l'articulation manque entièrement. Avant : note muette.
  if(!entry.fixed&&Math.abs(root-midi)>maxT&&art!=='sus'){const sus=entry.regions.filter(r=>r.art==='sus'),r2=near(sus);if(r2!==null&&(Math.abs(r2-midi)<=maxT||bridged(sus,r2))){pool=sus;root=r2;art='sus';}}
  // 3.29.41 : trou entre deux prises tenues plus écartées que 2 × maxTranspose (cor : 60 puis 74 ; piano : 24 puis 36…) :
  // la prise la plus proche est transposée jusqu'à 7 demi-tons plutôt que de laisser ces notes muettes.
  if(!entry.fixed&&Math.abs(root-midi)>maxT&&art==='sus'&&bridged(pool,root))return pool.filter(r=>r.root===root);
  if(!entry.fixed&&Math.abs(root-midi)>maxT)return [];
  return pool.filter(r=>r.root===root);
}
export function performanceLayers(entry,midi,vel,opts={},sequence=0){
  const pool=performancePool(entry,midi,opts);if(!pool.length)return [];
  if(performanceChoir(entry)){
    const singers=new Map();for(const r of pool){if(!singers.has(r.singer))singers.set(r.singer,[]);singers.get(r.singer).push(r);}
    return [...singers.values()].flatMap(rows=>chooseLayers(rows,true,vel,sequence));
  }
  const sustained=!entry.decay&&performanceArt(opts)==='sus';
  return chooseLayers(pool,sustained,vel,sequence);
}
function chooseLayers(pool,sustained,vel,sequence){
  const groups=new Map();for(const r of pool){const key=(r.lovel??0)+':'+(r.hivel??127);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r);}
  let rows=[...groups.values()].sort((a,b)=>(a[0].lovel||0)-(b[0].lovel||0));
  const centres=rows.map(g=>((g[0].lovel??0)+(g[0].hivel??127))/254);
  if(!sustained||!strength('dynamics')){const v=Math.round(vel*127),g=rows.find(a=>v>=(a[0].lovel||0)&&v<=(a[0].hivel??127))||rows[0];return [{region:g[sequence%g.length],weight:1,centres:[vel],index:0}];}
  // Les banques intégrées ont 2–3 nuances. Au-delà : deux voisines, budget borné.
  if(rows.length>3){const w=layerWeights(centres,vel),ids=w.map((v,i)=>[v,i]).sort((a,b)=>b[0]-a[0]).slice(0,2).map(a=>a[1]).sort((a,b)=>a-b);rows=ids.map(i=>rows[i]);}
  const cs=rows.map(g=>((g[0].lovel??0)+(g[0].hivel??127))/254);
  return rows.map((g,i)=>({region:g[sequence%g.length],weight:layerWeights(cs,vel)[i],centres:cs,index:i}));
}
export function phraseForNote(curve,beat,duration){
  if(!curve?.length||duration<=0)return null;
  const p=curve.map(v=>[v.b,v.i]);
  return [[0,curveValue(p,beat)],...p.filter(v=>v[0]>beat&&v[0]<beat+duration).map(v=>[(v[0]-beat)/duration,v[1]]),[1,curveValue(p,beat+duration)]];
}

// Dynamics of an explicitly requested long-note articulation, separate from CC1.
export function nativeGesture(art,seconds,duration){
 const ramp=(a,b,x)=>a+(b-a)*bounded(x);
 if(art==='fp')return ramp(1.1,.32,seconds/Math.max(.025,Math.min(.2,duration*.4)));
 if(art==='sfz'){const dip=Math.max(.025,Math.min(.18,duration*.3));return seconds<dip?ramp(1.25,.4,seconds/dip):ramp(.4,.9,(seconds-dip)/Math.max(.1,duration*.7));}
 if(art==='marc')return ramp(1.15,.65,seconds/Math.max(.025,Math.min(.14,duration*.4)));
 if(art==='accent')return ramp(1.12,.9,seconds/Math.max(.025,Math.min(.12,duration*.4)));
 return 1;
}


