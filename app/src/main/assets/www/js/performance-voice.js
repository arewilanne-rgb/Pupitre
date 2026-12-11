import {bankProgram,blendWeights} from './bank-program.js';
import {sourceCorrelation,sourceCrossfade} from './source-crossfade.js';
import {faithfulPlayback,acousticFamily} from './playback-fidelity.js';
import {strength,stableNoise,bounded,dynamicAt,layerWeights,focusedLayerWeights,nativeGesture} from './performance.js';
import {sustainAnalysis,sustainedBuffer,canLinkNative} from './performance-buffer.js';
import {interpComp,compShelf} from './interp-comp.js';
const lines=new WeakMap();
export const performanceMetrics={voices:0,layered:0,links:0,vibrato:0,resonance:0,roundRobin:0,portamento:0};
export function clearPerformanceVoices(ctx){lines.delete(ctx);}
// 3.26.6 : lecture légère (écoute en direct seulement, jamais l'export ni Préparer) : pas de résonances sympathiques
// du piano, vibrato gardé pour les instruments solistes seulement (sur un pupitre il valait ≈ 0,7 centième au plus).
// 3.26.28 : et une seule couche de nuance par note (la plus présente, au niveau de la somme en puissance des couches) :
// chaque couche est un son stéréo lu à une autre hauteur (mesuré : violoncelle 0,91 → 0,49 % d'un cœur par note).
let lightLive=false;
export function setLightPerformance(on){lightLive=!!on;}
function lane(ctx,key){let m=lines.get(ctx);if(!m){m=new Map();lines.set(ctx,m);}return [m,m.get(key)];}
function ramp(param,value,time,tau=.012){param.setTargetAtTime(value,time,tau);}
export function nativeVoice(ctx,v,choices,meta,name,midi,t,dur,vel,opts,finish){
  const reader=bankProgram(meta);
  const kind=reader.profile?.kind||'strings',art=choices[0].region.art;
  const held=!reader.decay&&!['pizz','stac'].includes(art),piano=kind==='piano',short=['pizz','stac'].includes(art);
  // Realtime callers prepare PCM in the worker; offline/compatibility callers share the same math.
  const prepared=choices.map(c=>{const info=held?(c.prepared?.info||sustainAnalysis(c.sample.buf)):null,rate=reader.fixed?1:2**((midi-c.region.root)/12+(c.region.tune||0)/1200);return {...c,info,loop:held&&(dur*rate+(info?.bodyStart||0)>info.bodyEnd)?(c.prepared?.loop||sustainedBuffer(ctx,c.sample.buf)):{buffer:c.sample.buf}};});
  // 3.26.5 : note jouée en direct (clavier) : toutes les couches restent prêtes pour la roue de modulation
  const live=!(ctx instanceof OfflineAudioContext)&&(opts.liveHeld||opts.liveDynamics||dur>=119||t-ctx.currentTime<.06);
  if(!(ctx instanceof OfflineAudioContext))t=Math.max(t,ctx.currentTime+.006);
  const key=(opts.polyKey||opts.bus||'live')+':'+(opts.legKey||'')+':'+name, [map,previous]=lane(ctx,key);
  const same=previous&&Math.abs(previous.t-t)<.001;
  const linked=!!(held&&!opts.perfChord&&(opts.legato||opts.art==='leg')&&!same&&canLinkNative(previous,t)&&previous.off>previous.t+.03);
  map.set(key,{v,t,off:t+dur,midi,ambiguous:!!same});
  const faithful=faithfulPlayback();
  const seed=opts.perfSeed||key+':'+midi+':'+Math.round(t*10000),human=faithful?0:strength('humanize');
  const detune=held?stableNoise(seed,1)*human*(meta.solo?1.2:2):0;
  const delay=!faithful&&opts.bus&&opts.perfOnset?Math.max(0,opts.perfOnset):0;
  const start=t+delay,attack=(linked?(faithfulPlayback()?.045:.025):short?.002:piano?.002:Math.min(.12,.012+(1-vel)*.065))*(opts.shape?.att||1);
  const rel=(short?.09:piano?.18+(faithful?0:strength('resonance'))*.35:Math.min(.5,(meta.profile?.rel||.16)*.7+(opts.taper?.14:0)))*(opts.shape?.rel||1);
  // 3.29.39 : la queue exponentielle (τ = rel/3) était coupée à rel×2 (−52 dB sous la note) : petit clic sur une note
  // tenue seule. Elle va maintenant jusqu'à rel×2,4 (−62 dB) puis finit par un fondu linéaire de 10 ms jusqu'à 0.
  const TAIL=2.4,tailFade=(from,level,end)=>{const f0=Math.max(from,end-.01);envelope.setValueAtTime(level*Math.exp(-(f0-from)*3/rel),f0);envelope.linearRampToValueAtTime(0,end);};
  const sources=[],cleanup=[],sourceEnds=new Map(),envelope=v.out.gain;
  const weights=(centres,value)=>blendWeights(meta,centres,value);
  let destination=v.out;
  if(kind==='strings'&&!faithful){const hp=ctx.createBiquadFilter();hp.type='highpass';hp.frequency.value=Math.max(18,Math.min(70,440*2**((midi-69)/12)*.23));hp.Q.value=.707;hp.connect(v.out);destination=hp;cleanup.push(hp);}
  let peak=reader.level*Math.pow(vel,piano?1.35:1.2)*(opts.shape?.gain||1)*10**(stableNoise(seed,2)*human*.45/20);
  if(!faithful&&(short||kind==='drum'))peak*=1+strength('impacts')*.12;
  envelope.value=0;envelope.setValueAtTime(0,t);envelope.linearRampToValueAtTime(peak,start+Math.min(attack,dur*.4));
  const oneShot=kind==='drum';
  const off=oneShot?start+Math.max(...choices.map(c=>c.sample.buf.duration)):start+dur;
  if(oneShot)v.ignoreNoteOff=true;
  envelope.setValueAtTime(peak,off);envelope.setTargetAtTime(0,off,rel/3);tailFade(off,peak,off+rel*TAIL);
  const fadeOld=at=>{const g=previous.v.out.gain;if(g.cancelAndHoldAtTime)g.cancelAndHoldAtTime(at);else g.cancelScheduledValues(at);g.setValueAtTime(previous.v.envelopeAt?.(at)??previous.v.perfPeak??peak,at);g.linearRampToValueAtTime(0,at+.045);for(const s of previous.v.nodes||[])try{s.stop(at+.055);}catch(_){}previous.v.end=at+.055;previous.v.supersededByLegato=true;};
  let crossfade=null;const linkSeconds=Math.max(.002,Math.min(.045,dur*.4));
  let last=off+rel*TAIL;
  // 3.26.5 : courbes calculées d'abord. Une couche de nuance dont le poids reste exactement nul pendant toute la note
  // ne s'entend pas (0 × son) : elle n'est pas créée. Le vibrato (mêmes réglages pour toutes les couches d'une note)
  // et les résonances (filtres linéaires : Σ filtre(couche) = filtre(Σ couches)) sont partagés par la note.
  // Même résultat, moins de nœuds par note.
  const steps=held?Math.min(4096,Math.max(8,Math.ceil(dur*16))):2;
  const curves=prepared.map(({region:r,centres,index,weight})=>{
    const curve=new Float32Array(steps),expressionCurve=new Float32Array(steps);
    for(let i=0;i<steps;i++){
      const x=i/(steps-1),seconds=x*dur,dynamic=dynamicAt(vel,opts,x);
      const breath=r.singer?1-.12*human*Math.pow(.5+.5*Math.sin(seconds/(2.8+Math.abs(stableNoise(r.singer)))*2*Math.PI+stableNoise(r.singer,7)*Math.PI),8):1;
      const expression=held?bounded(.65+.35*dynamic/Math.max(.15,vel),.4,1.5)*nativeGesture(opts.art,seconds,dur):1;
      curve[i]=centres.length>1?weights(centres,dynamic)[index]:weight;
      expressionCurve[i]=breath*expression*10**((r.volume||0)/20);
    }
    return {curve,expressionCurve,silent:!live&&centres.length>1&&curve.every(x=>x===0)};
  });
  if(curves.every(c=>c.silent))curves.forEach(c=>{c.silent=false;});
  const light=lightLive&&!faithful&&!(ctx instanceof OfflineAudioContext);
  if(light&&!live){
    const open=curves.map((c,i)=>c.silent?-1:i).filter(i=>i>=0);
    if(open.length>1){
      const mean=c=>c.reduce((a,x)=>a+x,0)/c.length,keep=open.reduce((a,i)=>mean(curves[i].curve)>mean(curves[a].curve)?i:a,open[0]);
      const merged=new Float32Array(steps);for(let k=0;k<steps;k++){let e=0;for(const i of open)e+=curves[i].curve[k]**2;merged[k]=Math.sqrt(e);}
      open.forEach(i=>{if(i===keep)curves[i].curve=merged;else curves[i].silent=true;});
      performanceMetrics.lightLayers=(performanceMetrics.lightLayers||0)+open.length-1;
    }
  }
  const vibAmount=strength('vibrato')*(meta.solo?1:.12),wantVib=(!faithful||opts.art==='vib')&&held&&opts.expr!==false&&vibAmount>0&&dur>.45&&!(light&&!meta.solo);
  let sharedVib=null,sharedRes=null,skipped=0;
  v.linkSources=[];
  prepared.forEach(({region:r,sample,centres,index,weight,info,loop:lp},layer)=>{
    const {curve,expressionCurve,silent}=curves[layer];
    if(silent){skipped++;return;}
    const src=ctx.createBufferSource(),gain=ctx.createGain(),expressionGain=ctx.createGain(),buf=sample.buf;
    let rate=reader.fixed?1:2**((midi-r.root)/12+(detune+(r.tune||0))/1200);
    const skip=info?(linked?info.bodyStart:info.offset):0;
    src.buffer=lp.buffer;src.playbackRate.value=rate;
    if(linked&&opts.legato==='port'&&!(faithfulPlayback()&&acousticFamily(kind))&&previous.midi!==midi){const slide=Math.min(.18,.055+Math.abs(previous.midi-midi)*.01,dur*.25);src.playbackRate.setValueAtTime(rate*2**((previous.midi-midi)/12),start);src.playbackRate.exponentialRampToValueAtTime(rate,start+Math.max(.015,slide));performanceMetrics.portamento++;}
    if(lp.start!==undefined){src.loop=true;src.loopStart=lp.start;src.loopEnd=lp.end;}
    const sourceEnd=src.loop?off+rel*TAIL:Math.min(off+rel*TAIL,start+(buf.duration-skip)/rate);
    // 3.26.5 : un gain qui vaut 1 du début à la fin (couche unique, expression neutre) ne change rien : il n'est pas créé.
    // L'ordre des multiplications restantes est inchangé (fin douce → poids de couche → expression).
    const unity=a=>a.every(x=>x===1),needGain=centres.length>1||!unity(curve),needExpr=!unity(expressionCurve);
    if(needGain){gain.gain.value=curve[0];gain.gain.setValueAtTime(curve[0],start);if(held&&dur>.04)gain.gain.setValueCurveAtTime(curve,start+.0001,Math.max(.001,dur-.0001));cleanup.push(gain);}
    if(needExpr){expressionGain.gain.value=expressionCurve[0];expressionGain.gain.setValueAtTime(expressionCurve[0],start);if(held&&dur>.04)expressionGain.gain.setValueCurveAtTime(expressionCurve,start+.0001,Math.max(.001,dur-.0001));cleanup.push(expressionGain);}
    // Fonction exposée au CC1 : une nouvelle cible remplace la suite programmée proprement.
    let controlledWeight=null;
    const control=value=>{controlledWeight=weights(centres,bounded(value))[index];const now=ctx.currentTime;if(gain.gain.cancelAndHoldAtTime)gain.gain.cancelAndHoldAtTime(now);else gain.gain.cancelScheduledValues(now);ramp(gain.gain,weights(centres,bounded(value))[index],now,.035);};
    if(centres.length>1)(v.perfControls||(v.perfControls=[])).push(control);
    // Queue naturelle avec extinction douce : pas de coupure franche au dernier échantillon.
    let node=src;
    // 3.29.40 : aigus rendus après l'interpolation linéaire (voir interp-comp.js)
    const comp=opts.interpComp?interpComp(lp.buffer.sampleRate,rate,ctx.sampleRate):null;if(comp){const sh=compShelf(ctx,comp);node.connect(sh);node=sh;cleanup.push(sh);}
    if(!src.loop){const endGain=ctx.createGain();endGain.gain.setValueAtTime(1,start);endGain.gain.setValueAtTime(1,Math.max(start,sourceEnd-.015));endGain.gain.linearRampToValueAtTime(0,sourceEnd);node.connect(endGain);node=endGain;cleanup.push(endGain);}
    if(needGain){node.connect(gain);node=gain;}
    if(needExpr){node.connect(expressionGain);node=expressionGain;}
    if(r.pan){const pan=ctx.createStereoPanner();pan.pan.value=r.pan;node.connect(pan);pan.connect(destination);cleanup.push(pan);}else node.connect(destination);
    if(wantVib){
      if(!sharedVib){
        const osc=ctx.createOscillator(),depth=ctx.createGain();osc.frequency.setValueAtTime(4.7+stableNoise(seed,4)*.35,start);osc.frequency.linearRampToValueAtTime(5.15+stableNoise(seed,5)*.3,Math.min(off,start+2.5));
        const max=(meta.recordedVibrato?2.5:11)*vibAmount;
        depth.gain.setValueAtTime(0,start);depth.gain.linearRampToValueAtTime(0,Math.min(off,start+.25));depth.gain.linearRampToValueAtTime(max,Math.min(off,start+.9));depth.gain.setTargetAtTime(max*.55,Math.max(start+.9,off-.25),.12);
        osc.connect(depth);osc.start(start);sources.push(osc);cleanup.push(depth);sharedVib=depth;
      }
      sharedVib.connect(src.detune);performanceMetrics.vibrato++;
    }
    if(piano&&!faithful&&!light&&strength('resonance')>0){
      // Résonances sympathiques modélisées, excitées par l'enregistrement, jamais présentées comme de nouvelles prises.
      if(!sharedRes){
        const rg=ctx.createGain();rg.gain.value=.06*strength('resonance');rg.connect(destination);cleanup.push(rg);sharedRes=[];
        for(const h of [2,3,4]){const f=440*2**((midi-69)/12)*h;if(f>ctx.sampleRate*.35)continue;const b=ctx.createBiquadFilter();b.type='bandpass';b.frequency.value=f;b.Q.value=18+h*5;b.connect(rg);cleanup.push(b);sharedRes.push(b);}
      }
      sharedRes.forEach(b=>node.connect(b));
      performanceMetrics.resonance++;
    }
    v.linkSources.push({buffer:lp.buffer,start,offset:skip,rate,loopStart:lp.start??0,loopEnd:lp.end??0,weight:when=>{const x=Math.max(0,Math.min(1,(when-start)/dur)),at=Math.min(curve.length-1,Math.floor(x*(curve.length-1)));return (controlledWeight===null?curve[at]:controlledWeight)*expressionCurve[at];}});
    src.start(start,skip);sourceEnds.set(src,sourceEnd+.002);sources.push(src);
  });
  if(linked){
   if(faithful){crossfade=sourceCrossfade(sourceCorrelation(previous.v.linkSources,v.linkSources,t,linkSeconds));const g=previous.v.out.gain,oldPeak=previous.v.envelopeAt?.(t)??previous.v.perfPeak??peak;
    if(g.cancelAndHoldAtTime)g.cancelAndHoldAtTime(t);else g.cancelScheduledValues(t);g.setValueAtTime(oldPeak,t);
    g.setValueCurveAtTime(Float32Array.from(crossfade.outgoing,x=>x*oldPeak),t+.0001,linkSeconds-.0001);
    // Replace the initial attack only. Keep the scheduled note-off and release.
    envelope.cancelScheduledValues(t);envelope.setValueAtTime(0,t);envelope.setValueCurveAtTime(Float32Array.from(crossfade.incoming,x=>x*peak),t+.0001,linkSeconds-.0001);envelope.setValueAtTime(peak,off);envelope.setTargetAtTime(0,off,rel/3);tailFade(off,peak,off+rel*TAIL);
    for(const n of previous.v.nodes||[])try{n.stop(t+linkSeconds+.01);}catch(_){}previous.v.end=t+linkSeconds+.01;previous.v.supersededByLegato=true;
    performanceMetrics.sourceCrossfades=(performanceMetrics.sourceCrossfades||0)+1;performanceMetrics.lastCorrelation=crossfade.correlation;
   }else fadeOld(t);
   performanceMetrics.links++;
  }
  v.sampleStarted=true;v.perfPeak=peak;v.cleanup=cleanup;v.perfBus=opts.bus;v.envelopeAt=when=>when<start?0:peak*(crossfade?crossfade.incoming[Math.min(63,Math.max(0,Math.round((when-start)/linkSeconds*63)))]:Math.min(1,(when-start)/attack))*(when>off?Math.exp(-(when-off)/(rel/3)):1);
  v.liveRelease=now=>{if(oneShot)return;if(envelope.cancelAndHoldAtTime)envelope.cancelAndHoldAtTime(now);else{envelope.cancelScheduledValues(now);envelope.setValueAtTime(v.envelopeAt(now),now);}const lv=v.envelopeAt(now);envelope.setTargetAtTime(0,now,rel/3);tailFade(now,lv,now+rel*TAIL);for(const s of v.nodes||[])try{s.stop(now+rel*TAIL);}catch(_){}v.end=now+rel*TAIL;};
  performanceMetrics.voices++;performanceMetrics.skippedLayers=(performanceMetrics.skippedLayers||0)+skipped;if(choices.length>1)performanceMetrics.layered++;if(choices.some(c=>c.region.seq>1))performanceMetrics.roundRobin++;
  finish(v,sources,last+.01);
  // finish() enregistre les handlers ; rétablir ensuite les fins des échantillons courts.
  for(const [source,end]of sourceEnds)try{source.stop(end);}catch(_){}
}


