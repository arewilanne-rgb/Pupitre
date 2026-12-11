// Retarget the authored filter position without replaying its envelope. Initial
// automation stays with audio.js; only live CC2/resonance and early key-up reschedule it.
import {evalTable} from './ctl-table.js';
export function filterEnvelopeAt(elapsed,gate,e){
 if(!e||elapsed<0)return 0;
 const held=u=>u<e.a?u/e.a:u<e.a+e.d?1+(e.s-1)*(u-e.a)/e.d:e.s;
 if(elapsed<=gate)return held(elapsed);
 return held(gate)*Math.max(0,1-(elapsed-gate)/e.r);
}
export function mappedFilterLive(ctx,node,table,position,resonance,envelope,start,gate){
 let currentPosition=position,currentResonance=resonance,off=gate,currentEnvelope=envelope;
 const hz=when=>Math.max(10,Math.min(ctx.sampleRate*.45,evalTable(table,Math.max(0,Math.min(1.0001,currentPosition+(currentEnvelope?.amt||0)*filterEnvelopeAt(when-start,off-start,currentEnvelope))))));
 function curve(from,to){
  if(!(to>from))return;
  const n=Math.max(2,Math.min(128,Math.ceil((to-from)/.03)+1)),values=new Float32Array(n);
  for(let i=0;i<n;i++)values[i]=hz(from+(to-from)*i/(n-1));
  node.frequency.setValueCurveAtTime(values,from,to-from);
 }
 function schedule(at,smooth){
  const p=node.frequency;
  if(p.cancelAndHoldAtTime)p.cancelAndHoldAtTime(at);else p.cancelScheduledValues(at);
  const from=at+(smooth?.0202:.0002);
  if(smooth)p.linearRampToValueAtTime(hz(from),from);else p.setValueAtTime(hz(at),at);
  const heldEnd=currentEnvelope?Math.min(off,start+currentEnvelope.a+currentEnvelope.d):from;
  if(heldEnd>from)curve(from,heldEnd);
  if(Number.isFinite(off)){
   if(off>=from)p.setValueAtTime(hz(off),off);
   if(currentEnvelope)curve(Math.max(from,off+.0002),off+currentEnvelope.r);
  }
 }
 return{
  apply(nextPosition,nextResonance,at,nextEnvelope=currentEnvelope){
   const changed=!!nextEnvelope!==!!currentEnvelope||!!nextEnvelope&&['a','d','s','r','amt'].some(k=>nextEnvelope[k]!==currentEnvelope[k]);
   const moved=nextPosition!==currentPosition||changed;
   if(nextResonance!==currentResonance){currentResonance=nextResonance;node.Q.setTargetAtTime(20*Math.log10(Math.max(.001,nextResonance)),at,.02);}
   if(!moved)return;currentPosition=nextPosition;currentEnvelope=nextEnvelope;schedule(at,true);
  },
  release(at){if(at>=off)return;off=at;if(currentEnvelope)schedule(at,false);}
 };
}


