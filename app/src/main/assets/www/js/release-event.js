// One transaction per musical note; no PCM decoding or preparation on note-off.
export function releaseGain(r,age){const s=Math.max(0,age);return 10**(-(r.releaseDecayDb||0)*s/20)*(r.releaseDecayFactor>0?r.releaseDecayFactor**s:1);}
export function releaseHoldMatches(r,s){return s>=(r.releaseHoldLow??0)&&s<(r.releaseHoldHigh??Infinity);}
export function createReleaseEvent({start,gate=Infinity,live=false,pool,select,spawn,cancel}){
 const sources=new Set(),states=new Map();let keyOff=null,started=false,aborted=false;
 const allowed=at=>!aborted&&started&&[...sources].some(v=>!v.cancelled&&(v.scheduledStart??start)<=at);
 function abort(){aborted=true;for(const s of states.values())s.voices.forEach(cancel);}
 function fire(kind,at){if(!allowed(at))return;const old=states.get(kind);if(old&&old.at<=at)return;if(old)old.voices.forEach(cancel);
  const age=Math.max(0,at-start),held=Math.max(0,(keyOff??at)-start),candidates=pool(kind).filter(r=>releaseHoldMatches(r,held)&&(kind!=='release'||!r.sfzRelease||[...sources].some(v=>!v.cancelled&&v.end>at))),signature=candidates.map(r=>r.id).join('|'),rows=old?.signature===signature?old.rows:select(kind,held,candidates),voices=[];states.set(kind,{at,rows,voices,signature});for(const r of rows){const v=spawn(r,at,releaseGain(r,age));if(v)voices.push(v);}
 }
 return{started(v){sources.add(v);if(started)return;started=true;if(!live){fire('release_key',gate);fire('release',gate);}},keyUp(at){if(keyOff!==null)return;keyOff=at;fire('release_key',at);},release(at){if(keyOff===null)keyOff=at;fire('release_key',keyOff);fire('release',at);},cancel:abort,cancelIfUnstarted(at){if(![...sources].some(v=>!v.cancelled&&(v.scheduledStart??start)<=at))abort();},get sources(){return sources;},get keyOff(){return keyOff;}};
}
export function validateReleaseRegion(r){
 if(r.trigger!==undefined&&!['attack','release','release_key'].includes(r.trigger))throw Error('Déclenchement de zone invalide');
 for(const k of ['releaseDecayDb','releaseHoldLow','releaseHoldHigh'])if(r[k]!==undefined&&(!Number.isFinite(r[k])||r[k]<0||r[k]>(k==='releaseDecayDb'?200:3600)))throw Error('Paramètre de release invalide : '+k);
 if(r.releaseHoldHigh!==undefined&&r.releaseHoldHigh<=(r.releaseHoldLow??0))throw Error('Plage de durée de release inversée');
 if(r.releaseDecayFactor!==undefined&&(!Number.isFinite(r.releaseDecayFactor)||r.releaseDecayFactor<0||r.releaseDecayFactor>1))throw Error('Déclin de release invalide');
 if(r.sfzRelease!==undefined&&typeof r.sfzRelease!=='boolean'||r.linearRelease!==undefined&&typeof r.linearRelease!=='boolean'||r.ampEnvelope!==undefined&&typeof r.ampEnvelope!=='boolean')throw Error('Description de release invalide');
}
export function releaseControlSnapshot(curves,phase){if(!curves)return null;const out={};for(const[id,rows]of Object.entries(curves)){if(!rows?.length)continue;let lo=0,hi=rows.length-1;while(lo+1<hi){const m=(lo+hi)>>1;if(rows[m][0]<=phase)lo=m;else hi=m;}const a=rows[lo],b=rows[hi],x=phase<=rows[0][0]?rows[0][1]:phase>=rows.at(-1)[0]?rows.at(-1)[1]:a[1]+(b[1]-a[1])*Math.max(0,Math.min(1,(phase-a[0])/(b[0]-a[0]||1)));out[id]=[[0,x],[1,x]];}return out;}


