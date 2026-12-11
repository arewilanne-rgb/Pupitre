// Data-only live routing. No invented layers, effects, pitch motion or source replacement.
export const unit=x=>Math.max(0,Math.min(1,Number.isFinite(+x)?+x:0));
export const liveState=t=>t.live?.inst===t.inst?t.live:{inst:t.inst,gain:1,velocity:null,routes:{},slots:[]};
const targetPlans=new WeakMap(),emptyInstrument={},emptyMeta={};
export function liveTargets(I,m,{color=true}={}){
 const instrument=I||emptyInstrument,meta=m||emptyMeta;let per=targetPlans.get(instrument);if(!per){per=new WeakMap();targetPlans.set(instrument,per);}let slots=per.get(meta);if(!slots){slots=new Map();per.set(meta,slots);}const old=slots.get(color);if(old&&old.regions===meta.regions&&old.count===meta.regions?.length&&old.controls===instrument.controls&&old.controlCount===instrument.controls?.length)return old.targets;
 const targets=buildLiveTargets(I,m,{color});slots.set(color,{regions:meta.regions,count:meta.regions?.length,controls:instrument.controls,controlCount:instrument.controls?.length,targets});return targets;
}
export function invalidateLiveTargets(I){targetPlans.delete(I);}
function buildLiveTargets(I,m,{color=true}={}){
 const rs=(m?.regions||[]).filter(r=>r.art!=='__ir'&&(!r.trigger||r.trigger==='attack')),list=(I?.controls||[]).filter(c=>!c.options&&/^c\d{1,2}$/.test(c.id));
 const authored=[{id:'$gain',label:'Expression · gain',d:1,held:true,record:true},{id:'$velocity',label:'Force des prochaines notes',d:.75,held:false,record:false},...list.map(c=>{
  const links=rs.flatMap(r=>(r.ctl||[]).filter(q=>q.c===c.id));
  const behavior=rs.some(r=>r.behavior?.ops?.some(q=>q.c===c.id&&['gain','controlFade'].includes(q.op)));
  const recorded=links.length>0&&links.every(q=>q.p==='AMP_VOLUME'||q.p==='AMP_DB')||behavior;
  const params=new Set(links.map(q=>q.p));
  // Colour comes from a declared filter or from a gain that selects different
  // source layers. An identical full-instrument gain is expression, not colour.
  const layerRows=color&&(behavior||links.some(q=>['AMP_VOLUME','AMP_DB'].includes(q.p)))?rs.map(r=>JSON.stringify({amp:(r.ctl||[]).filter(q=>q.c===c.id&&['AMP_VOLUME','AMP_DB'].includes(q.p)).map(q=>[q.p,q.lo,q.hi,q.t||null]),behavior:(r.behavior?.ops||[]).filter(q=>q.c===c.id&&['gain','controlFade'].includes(q.op))})):[];
  const differentiated=layerRows.length>1&&new Set(layerRows).size>1;
  const colorRole=params.has('FILTER_POS')||c.fx?.k==='hz'||c.kind==='filter'||c.kind==='filter_pos'?'filter':params.has('FENV_AMT')?'envelope':params.has('FILTER_RES')||c.fx?.k==='res'?'resonance':differentiated?'layers':null;
  return {...c,colorRole,held:!!c.fx||!!c.bus?.length||links.some(q=>['AMP_VOLUME','AMP_DB','AMP_VEL_TRACK','ENV_ATTACK','ENV_DECAY','ENV_SUSTAIN','ENV_RELEASE','FILTER_POS','FILTER_RES','FENV_A','FENV_D','FENV_S','FENV_R','FENV_AMT','FILTER_VEL','VIB_FREQ','VIB_DELAY','VIB_AMOUNT'].includes(q.p))||behavior,record:recorded};
 })];
 // No substitute tone processor: absent source controls stay absent.
 return authored;
}
export const expressionCandidates=targets=>targets.filter(c=>c.held&&!c.fx&&(c.id==='$gain'||c.kind==='volume'||c.colorRole==='layers')&&!['filter','resonance','envelope'].includes(c.colorRole));
export function liveMacros(I,targets,track=null){
 const cs=targets.filter(c=>c.id[0]!=='$'),expr=cs.find(c=>c.cc===11&&c.held&&!['filter','resonance','envelope'].includes(c.colorRole))||cs.find(c=>c.kind==='volume'&&c.held&&!c.colorRole&&!c.fx),xyX=cs.find(c=>/XY.*\bX\b/i.test(c.label)),xyY=cs.find(c=>/XY.*\bY\b/i.test(c.label));
 const chosen=track&&expressionCandidates(targets).find(c=>c.id===liveState(track).expression);
 return {expression:chosen?.id||expr?.id||'$gain',nuance:cs.find(c=>c.cc===1)?.id||cs.find(c=>c.id!==expr?.id&&!/XY/i.test(c.label)&&c.kind==='volume')?.id||null,timbre:liveTimbres(targets)[0]?.id||null,x:xyX?.id||null,y:xyY?.id||null};
}

const colorRank={filter:0,layers:1,envelope:2,resonance:3};
export const colorRoleName={filter:'Filtre du preset',layers:'Mélange des sources',envelope:'Ouverture par l’enveloppe',resonance:'Résonance du preset'};
export function liveTimbres(targets){return targets.filter(c=>c.colorRole).sort((a,b)=>colorRank[a.colorRole]-colorRank[b.colorRole]);}
export function timbreAbsence(I,m){
 if(!(I?.controls||[]).length)return m?.reader?.format==='decent'||m?.reader?.format==='sfz'?'Aucune commande de couleur traduite dans cet import. Un filtre fixe ne constitue pas une commande live.':'Aucune commande de couleur déclarée pour cet instrument dans les données intégrées. L’expression et la vélocité restent disponibles.';
 return 'Les commandes disponibles pilotent le volume, les enveloppes ou l’espace, sans commande de couleur reconnue. Aucun filtre supplémentaire n’est ajouté.';
}
export function liveValue(t,id,targets){const c=targets.find(c=>c.id===id),s=liveState(t);return unit(id==='$gain'?s.gain??1:id==='$velocity'?s.velocity??.75:id==='$color'?.5:t.instCtl?.inst===t.inst?t.instCtl.v?.[id]??c?.d:c?.d);}
const recordCache=new WeakMap();
export function recordedControlIds(I,m){if(!m)return[];let per=recordCache.get(m);if(!per){per=new Map();recordCache.set(m,per);}if(!per.has(I.id))per.set(I.id,liveTargets(I,m,{color:false}).filter(c=>c.record&&c.id[0]!=='$').map(c=>c.id));return per.get(I.id);}
export function mergeLiveTake(t,moves){
 const pts=moves.filter(p=>p.trackId===t.id&&p.inst===t.inst&&/^c\d{1,2}$/.test(p.control)&&Number.isFinite(p.b)&&p.b>=0&&Number.isFinite(p.v));if(!pts.length)return;
 const previous=t.liveCurves?.inst===t.inst?t.liveCurves.lanes:{};const lanes={...previous};
 for(const id of new Set(pts.map(p=>p.control))){const fresh=[...new Map(pts.filter(p=>p.control===id).map(p=>[Math.round(p.b*48)/48,{b:Math.round(p.b*48)/48,v:unit(p.v)}])).values()].sort((a,b)=>a.b-b.b),lo=fresh[0].b,hi=fresh.at(-1).b,old=lanes[id]||[];
  const at=b=>{if(!old.length)return pts.find(p=>p.control===id)?.initial??fresh[0].v;let a=old[0];for(const n of old.slice(1)){if(b<=n.b)return a.v+(n.v-a.v)*unit((b-a.b)/(n.b-a.b||1));a=n;}return a.v;};
  const anchors=lo>0?[{b:Math.max(0,lo-1/48),v:at(Math.max(0,lo-1/48))}]:[];
  lanes[id]=[...new Map([...old.filter(p=>p.b<lo||p.b>hi),...anchors,...fresh].map(p=>[p.b,p])).values()].sort((a,b)=>a.b-b.b);
  if(lanes[id].length>50000)throw Error('Geste trop long : 50 000 points maximum');
 }t.liveCurves={inst:t.inst,lanes};
}
export function liveArts(I,m){const values=[...new Set((m?.regions||[]).map(r=>r.art).filter(a=>a&&a!=='__ir'))];return values.length>1?values:[];}


