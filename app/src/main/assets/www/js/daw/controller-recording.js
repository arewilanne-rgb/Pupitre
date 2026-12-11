// Quantized beat positions, last value per timestamp, independent controller lanes.
export function mergeControllerTake(track,moves){
 for(const param of ['mod','expr','pressure']){const pts=moves.filter(p=>p.trackId===track.id&&(p.param||'mod')===param&&Number.isFinite(p.b)&&p.b>=0&&Number.isFinite(p.v));if(!pts.length)continue;
  const map=new Map();for(const p of pts)map.set(Math.round(p.b*48)/48,{b:Math.round(p.b*48)/48,v:Math.max(0,Math.min(1,Math.round(p.v*1000)/1000))});const list=[...map.values()].sort((a,b)=>a.b-b.b),lo=list[0].b,hi=list.at(-1).b;
  track.auto=track.auto||{};const old=track.auto[param]||[],def=param==='mod'&&track.modMode==='vibrato'?0:1;
  const valueAt=b=>{if(!old.length)return def;if(b<=old[0].b)return old[0].v;for(let i=1;i<old.length;i++)if(b<=old[i].b){const a=old[i-1],n=old[i];return n.b===a.b?n.v:a.v+(n.v-a.v)*(b-a.b)/(n.b-a.b);}return old.at(-1).v;};
  const anchors=lo>0?[{b:Math.max(0,lo-1/48),v:valueAt(Math.max(0,lo-1/48))}]:[],all=old.filter(p=>p.b<lo||p.b>hi).concat(anchors,list),combined=[...new Map(all.map(p=>[p.b,p])).values()].sort((a,b)=>a.b-b.b);if(combined.length>50000)throw Error('Courbe trop longue : 50 000 points maximum par contrôleur');track.auto[param]=combined;
 }
}


