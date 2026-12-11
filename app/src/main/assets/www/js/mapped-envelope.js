// Amplitude automation with a fixed note origin. Editing ADSR retargets the
// current phase; it never restarts the source or jumps back to the attack.
// 3.29.27 : courbes d'enveloppe de Decent (attackCurve, decayCurve, releaseCurve : −100…100, 0 = droite). Attaque :
// négatif = montée rapide puis douce (logarithmique), positif = départ lent (exponentielle). Déclin et relâchement :
// positif = chute rapide au début (exponentielle), négatif = chute lente au début.
export function curveShape(u,c,fastWhenPositive){u=Math.max(0,Math.min(1,u));if(!c)return u;const k=1+3*Math.min(1,Math.abs(c)/100),fast=fastWhenPositive?c>0:c<0;return fast?1-Math.pow(1-u,k):Math.pow(u,k);}
export function heldEnvelopeAt(spec,elapsed){
 if(elapsed<=spec.delay)return 0;const x=elapsed-spec.delay,c=spec.curves||[0,0,0];
 if(x<spec.attack)return curveShape(x/spec.attack,c[0],false);
 if(x<spec.attack+spec.hold)return 1;
 if(spec.decay&&x<spec.attack+spec.hold+spec.decay)return 1+(spec.sustain-1)*curveShape((x-spec.attack-spec.hold)/spec.decay,c[1],true);
 return spec.sustain;
}
export function mappedAmplitude(ctx,param,initial,{start,gate,peak,sourceEnd=Infinity,onEnd=()=>{}}){
 let spec={...initial},off=gate,limit=sourceEnd,anchor=null,releaseAnchor=null,end=0;
 const heldAt=t=>peak*heldEnvelopeAt(spec,t-start);
 const bodyAt=t=>anchor&&t>=anchor.at&&t<anchor.until?anchor.value+(heldAt(anchor.until)-anchor.value)*(t-anchor.at)/(anchor.until-anchor.at):heldAt(t);
 const rawAt=t=>{
  if(t<start)return 0;
  if(Number.isFinite(off)&&t>=off){const a=releaseAnchor||{at:off,value:bodyAt(off),tau:spec.release/3,linear:spec.linearRelease,duration:spec.release};return a.linear?a.value*(1-curveShape((t-a.at)/Math.max(.002,a.duration),spec.curves?.[2]||0,true)):a.value*Math.exp(-Math.max(0,t-a.at)/a.tau);}
  return bodyAt(t);
 };
 const valueAt=t=>!end||!Number.isFinite(end)?rawAt(t):t>=end?0:t>end-.008?rawAt(end-.008)*(end-t)/.008:rawAt(t);
 function hold(at,value){if(param.cancelAndHoldAtTime)param.cancelAndHoldAtTime(at);else param.cancelScheduledValues(at);param.setValueAtTime(value,at);}
 function schedule(from,value,initially=false){
  hold(from,value);
  let future=from;
  if(anchor&&from<off){future=anchor.until;param.linearRampToValueAtTime(heldAt(future),future);}
  const boundaries=[start+spec.delay,start+spec.delay+spec.attack,start+spec.delay+spec.attack+spec.hold,start+spec.delay+spec.attack+spec.hold+spec.decay];
  for(let i=0;i<boundaries.length;i++){
   const at=Math.min(boundaries[i],off);if(at<=future)continue;
   if(i===0)param.setValueAtTime(0,at);else if(i===2)param.setValueAtTime(bodyAt(at),at);
   else{const curved=(spec.curves||[])[i===1?0:1];if(curved){const a0=future,N=12;for(let k=1;k<N;k++){const w=a0+(at-a0)*k/N;param.linearRampToValueAtTime(bodyAt(w),w);}}param.linearRampToValueAtTime(bodyAt(at),at);}
   future=at;if(at>=off)break;
  }
  if(Number.isFinite(off)){
   if(off>=future){param.setValueAtTime(bodyAt(off),off);if(spec.linearRelease){if(spec.curves?.[2]){for(let k=1;k<12;k++){const w=off+spec.release*k/12;param.linearRampToValueAtTime(rawAt(w),w);}}param.linearRampToValueAtTime(0,off+spec.release);}else param.setTargetAtTime(0,off,spec.release/3);}
   else if(spec.linearRelease)param.linearRampToValueAtTime(0,Math.max(from+.008,(releaseAnchor?.at??off)+spec.release));else param.setTargetAtTime(0,from,spec.release/3);
  }
  end=Number.isFinite(off)?Math.min(limit,(spec.linearRelease?(releaseAnchor?.at??off)+spec.release:off+spec.release*1.8)):limit;
  // A release shortened below its elapsed age still gets an 8 ms fade.
  end=Math.min(limit,Math.max(from+.008,end));
  if(Number.isFinite(end)){
   const at=Math.max(from,end-.008);hold(at,valueAt(at));param.linearRampToValueAtTime(0,end);
  }
  onEnd(end,initially);
 }
 param.value=0;schedule(Math.min(start,ctx.currentTime),0,true);
 return{valueAt,get end(){return end;},get releaseSeconds(){return spec.release;},get gate(){return off;},
  apply(next,at){
   if(at>=end)return;const changed=Object.keys(spec).some(k=>next[k]!==spec[k]);if(!changed)return;
   const value=valueAt(at),inRelease=at>=off;spec={...next};
   if(inRelease){releaseAnchor={at,value,tau:spec.release/3,linear:spec.linearRelease,duration:spec.release};anchor=null;}
   else{anchor={at,value,until:Math.min(at+.02,off)};releaseAnchor=null;}
   schedule(at,value);
  },
  release(at,nextSourceEnd=limit){
   if(at>=off)return false;const value=valueAt(at);off=at;limit=nextSourceEnd;anchor=null;releaseAnchor={at,value,tau:spec.release/3,linear:spec.linearRelease,duration:spec.release};schedule(at,value);return true;
  }
 };
}


