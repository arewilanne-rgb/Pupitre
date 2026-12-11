// A bounded data program, never source code: no eval, loops, callbacks or I/O.
// Importers translate only documented behaviours they can represent exactly.
import {evalTable,validTable} from './ctl-table.js';
export const BEHAVIOR_VERSION=1,MAX_BEHAVIOR_OPS=32;
const ops=new Set(['gain','velocityFade','keyFade','controlFade','controlGate']);
const clamp=x=>Math.max(0,Math.min(1,x));
export function readControl(q,values){const v=Number(values?.[q.c]??q.d);return clamp(Number.isFinite(v)?v:q.d);}
export function validateBehavior(program){
 if(!program||program.version!==BEHAVIOR_VERSION||!Array.isArray(program.ops)||program.ops.length>MAX_BEHAVIOR_OPS)throw Error('Programme de banque invalide ou version non prise en charge');
 let peakBound=1;
 for(const p of program.ops){
  if(!p||!ops.has(p.op)||Object.keys(p).some(k=>!['op','c','d','lo','hi','direction','curve','db','t'].includes(k)))throw Error('Instruction de banque non prise en charge');
  if(!Number.isFinite(p.lo)||!Number.isFinite(p.hi))throw Error('Bornes de comportement invalides');
  if(['gain','controlFade','controlGate'].includes(p.op)&&(!/^c\d{1,2}$/.test(p.c)||!Number.isFinite(p.d)||p.d<0||p.d>1))throw Error('Commande de comportement invalide');
  if(p.op==='gain'){
   if(p.lo< (p.db?-144:0)||p.hi< (p.db?-144:0)||p.lo>(p.db?24:16)||p.hi>(p.db?24:16)||p.t!==undefined&&(!validTable(p.t)||p.t.some(q=>q[1]<(p.db?-144:0)||q[1]>(p.db?24:16)))||p.db!==undefined&&typeof p.db!=='boolean')throw Error('Gain de comportement hors limites');
   const maximum=Math.max(p.lo,p.hi,...(p.t||[]).map(x=>x[1]));peakBound*=p.db?10**(maximum/20):maximum;if(peakBound>256)throw Error('Gain cumulé du programme de banque hors limites');
  }else if(p.lo<0||p.hi>127||p.lo>p.hi||p.op!=='controlGate'&&(!['in','out'].includes(p.direction)||!['gain','power'].includes(p.curve)))throw Error('Fondu ou condition de comportement invalide');
 }
 return program;
}
export function fadeWeight(value,lo,hi,direction,curve='gain'){
 const x=lo===hi?(value>=hi?1:0):clamp((value-lo)/(hi-lo));
 if(curve==='power')return direction==='out'?Math.cos(x*Math.PI/2):Math.sin(x*Math.PI/2);
 return direction==='out'?1-x:x;
}
export function behaviorGain(program,midi,velocity,values){
 let gain=1;
 for(const p of program?.ops||[]){
  if(p.op==='gain'){const x=readControl(p,values),y=p.t?evalTable(p.t,x):p.lo+(p.hi-p.lo)*x;gain*=p.db?10**(Math.max(-144,Math.min(24,y))/20):Math.max(0,y);}
  else{const x=p.op==='keyFade'?midi:p.op==='velocityFade'?Math.round(velocity*127):readControl(p,values)*127;
   if(p.op!=='controlGate')gain*=fadeWeight(x,p.lo,p.hi,p.direction,p.curve);}
 }
 return gain;
}
export function behaviorGate(program,values){for(const p of program?.ops||[])if(p.op==='controlGate'){const x=readControl(p,values)*127;if(x<p.lo-1e-9||x>p.hi+1e-9)return false;}return true;}
export const behaviorHasLiveGain=p=>!!p?.ops.some(x=>x.op==='gain'||x.op==='controlFade');
export function behaviorCurve(program,midi,velocity,values,curves,duration){
 const controlled=Object.entries(curves||{}).filter(([c,p])=>/^c\d{1,2}$/.test(c)&&p?.length);if(!controlled.length)return null;
 const scratch={...values},steps=Math.max(2,Math.min(4096,Math.ceil(duration*64))),out=new Float32Array(steps);
 for(let i=0;i<steps;i++){const x=i/(steps-1);for(const [id,points]of controlled)scratch[id]=evalTable(points,x);out[i]=behaviorGain(program,midi,velocity,scratch);}
 return out;
}


