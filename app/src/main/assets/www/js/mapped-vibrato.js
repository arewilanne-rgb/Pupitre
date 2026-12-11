// Authored per-voice sine LFO. A zero-depth LFO is allocated only when enabled.
// Its initial settings reproduce the previous renderer; parameter changes never
// restart the sample or replace the source recording with a synthetic timbre.
// 3.29.36 : la profondeur s'installe en RISE secondes après le délai (avant : saut instantané de hauteur, un accroc
// audible à chaque note quand l'oscillateur est loin de zéro).
const RISE=.28;
export function mappedVibrato(ctx,sources,spec,initial,start,stop,cleanup,anchor=null){
 // anchor : début de la phrase liée ; la note suivante reprend la phase et la profondeur du vibrato au lieu de
 // le recommencer (le chanteur ne coupe pas son vibrato à chaque note liée)
 const base=Number.isFinite(anchor)&&anchor<start?anchor:start;
 const read=c=>({frequency:c?.vibFrequency??spec.frequency,delay:c?.vibDelay??spec.delay,amount:c?.vibAmount??spec.amount});
 let settings=read(initial),oscillator=null,depth=null,disposed=false;
 const create=(when)=>{
  if(oscillator||disposed)return;
  oscillator=ctx.createOscillator();depth=ctx.createGain();oscillator.type='sine';
  oscillator.frequency.value=settings.frequency;depth.gain.value=0;
  const at=Math.max(start,when),elapsed=Math.max(0,at-base);
  if(elapsed&&ctx.createPeriodicWave){const phase=2*Math.PI*settings.frequency*elapsed;oscillator.setPeriodicWave(ctx.createPeriodicWave(new Float32Array([0,Math.sin(phase)]),new Float32Array([0,Math.cos(phase)]),{disableNormalization:true}));}
  oscillator.connect(depth);for(const src of sources)depth.connect(src.detune);
  oscillator.start(at);oscillator.stop(stop);
  cleanup.push({disconnect(){if(disposed)return;disposed=true;try{oscillator.stop();}catch(_){}oscillator.disconnect();depth.disconnect();}});
 };
 const schedule=(from)=>{const full=settings.amount*spec.cents,gate=base+settings.delay,x=Math.max(0,Math.min(1,(from-gate)/RISE));
  depth.gain.setValueAtTime(full*x,Math.max(from,start));if(x<1){if(gate>from)depth.gain.setValueAtTime(0,gate);depth.gain.linearRampToValueAtTime(full,gate+RISE);}};
 if(settings.amount>0){create(start);schedule(start);}
 return{setStop(next){if(next>ctx.currentTime&&(!oscillator||ctx.currentTime<stop)){stop=next;if(oscillator)try{oscillator.stop(stop);}catch(_){}}},apply(controls,when){
  if(disposed||when>=stop)return;const next=read(controls);
  if(next.frequency===settings.frequency&&next.delay===settings.delay&&next.amount===settings.amount)return;
  // A late first activation retains the phase of the previously silent LFO.
  create(when);settings=next;if(!oscillator)return;
  oscillator.frequency.setTargetAtTime(settings.frequency,when,.02);
  const gate=base+settings.delay;depth.gain.cancelScheduledValues(when);
  if(when<gate+RISE){schedule(when);}
  else depth.gain.setTargetAtTime(settings.amount*spec.cents,when,.02);
 }};
}


