// Additional authored per-voice filters, in their original order. In particular,
// Strands' velocity filter is one pole, not a second resonant biquad.
import {evalTable} from './ctl-table.js';
export function onePoleLowpass(sampleRate,hz){
 if(!Number.isFinite(sampleRate)||sampleRate<=0||!Number.isFinite(hz)||hz<0)throw new RangeError('Filtre un pôle invalide');
 const cutoff=Math.min(hz,sampleRate*.499999),k=Math.tan(Math.PI*cutoff/sampleRate),b=k/(1+k);
 return {feedforward:[b,b],feedback:[1,(k-1)/(k+1)]};
}
export function extraVoiceFilters(ctx,region,velocityAmount,output,cleanup){
 for(const e of [...region.extraFilters].reverse()){
  const hz=e.velocity&&region.vf?evalTable(region.vf.tab,Math.max(0,region.vf.x0-velocityAmount)):e.hz;
  let node;
  if(hz<=0){node=ctx.createGain();node.gain.value=0;}
  else if(e.type==='lowpass_1pl'){
   const c=onePoleLowpass(ctx.sampleRate,hz);node=ctx.createIIRFilter(c.feedforward,c.feedback);
  }else{
   node=ctx.createBiquadFilter();node.type='lowpass';node.frequency.value=Math.max(0,Math.min(hz,ctx.sampleRate/2));node.Q.value=20*Math.log10(e.res);
  }
  node.connect(output);cleanup.push(node);output=node;
 }
 return output;
}
// Cahier « niveau, dynamique et relief » (lot 3) : relief timbral du toucher pour les banques importées qui n'ont
// aucun filtre écrit par l'auteur. Passe-bas doux (12 dB/oct) par voix, coupure pilotée par la vélocité :
// fermé et chaud à faible vélocité, ouvert en grand à forte vélocité. Si l'auteur a écrit un filtre explicite,
// il reste seul (F_inst est sa borne haute par construction ; Pupitre ne le déplace pas).
export const VELOCITY_FMIN_HZ = 850;
export const VELOCITY_FMAX_HZ = 16500;
export function velocityCutoffHz(vel,fMin=VELOCITY_FMIN_HZ,fMax=VELOCITY_FMAX_HZ){
 const v=Math.max(0,Math.min(1,Number(vel)||0));
 return fMin*Math.pow(fMax/fMin,Math.pow(v,1.2));
}
// Cahier lot 3 : attaque plus longue aux faibles vélocités (jeu feutré, +27 ms au plus), attaque intacte au fort.
// Jamais appliqué aux percussions. Retourne le temps d'attaque en secondes.
export function velocityAttackSec(baseAttack,vel,percussion=false){
 if(percussion)return baseAttack;
 const v=Math.max(0,Math.min(1,Number(vel)||0));
 if(v>=.45)return baseAttack;
 return baseAttack+(0.45-v)*0.06;
}
// 3.29.27 : effets de couche de l'auteur (Decent <group><effects>) joués voix par voix, dans leur ordre :
// passe-haut (« Low Cut »), égaliseur (peak, notch, bandpass), chorus (retard de 7 ms modulé, mélange sec/traité).
// Le passe-bas de la couche reste géré à part (bouton Filtre, enveloppe de filtre). Commandes : HP_FREQ, CHORUS_MIX.
export function groupVoiceEffects(ctx,list,controls,output,cleanup,start,stopAt){
 const live=[];
 for(const q of [...list].reverse()){
  if(q.type==='chorus'){
   const mix=Math.max(0,Math.min(1,controls?.chorusMix??q.mix)),inp=ctx.createGain(),dry=ctx.createGain(),wet=ctx.createGain(),d=ctx.createDelay(.05),lfo=ctx.createOscillator(),depth=ctx.createGain();
   d.delayTime.value=.007;lfo.frequency.value=Math.max(.01,q.rate||.2);depth.gain.value=.005*Math.max(0,Math.min(1,q.depth??.2));
   lfo.connect(depth);depth.connect(d.delayTime);inp.connect(dry);inp.connect(d);d.connect(wet);dry.connect(output);wet.connect(output);
   dry.gain.value=1-mix;wet.gain.value=mix;lfo.start(start);if(Number.isFinite(stopAt))lfo.stop(stopAt);
   cleanup.push(inp,dry,wet,d,depth,{disconnect(){try{lfo.stop();}catch(_){}try{lfo.disconnect();}catch(_){}}});
   live.push((c,at)=>{const m=Math.max(0,Math.min(1,c?.chorusMix??q.mix));dry.gain.setTargetAtTime(1-m,at,.02);wet.gain.setTargetAtTime(m,at,.02);});
   output=inp;continue;
  }
  const f=ctx.createBiquadFilter();f.type=q.type==='highpass'?'highpass':q.type==='peak'?'peaking':q.type;
  const hz=()=>Math.max(10,Math.min(ctx.sampleRate*.45,q.type==='highpass'?(controls?.hpHz??q.hz):q.hz));
  f.frequency.value=hz();
  if(q.type==='peak'){f.Q.value=Math.max(.0001,q.q||.7);f.gain.value=q.gain||0;}
  else if(q.type==='highpass')f.Q.value=20*Math.log10(Math.max(1e-3,q.res||.7));
  else f.Q.value=Math.max(.0001,q.q||.7);
  f.connect(output);cleanup.push(f);output=f;
  if(q.type==='highpass')live.push((c,at)=>{const v=Math.max(10,Math.min(ctx.sampleRate*.45,c?.hpHz??q.hz));f.frequency.setTargetAtTime(v,at,.02);});
 }
 return {output,update:(c,at)=>live.forEach(fn=>fn(c,at))};
}


