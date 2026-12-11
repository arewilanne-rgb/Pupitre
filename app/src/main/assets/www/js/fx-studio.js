import {generateStudioIR} from './studio-ir-data.js';
import {requestStudioIR} from './studio-ir-client.js';
const irPending=new Map();
import {STUDIO_EFFECTS} from './fx-studio-catalog.js';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),db=x=>10**(x/20),meters=new Map(),irs=new Map();
export const studioMeter=id=>meters.get(id)?.read()||null;
function smooth(p,v,t,seconds=.025){if(p.cancelAndHoldAtTime)p.cancelAndHoldAtTime(t);else p.cancelScheduledValues(t);p.linearRampToValueAtTime(v,t+seconds);}
export function sanitizeStudio(type,p){const out={};for(const [k,m]of Object.entries(STUDIO_EFFECTS[type].params)){const v=p?.[k];out[k]=m.options?(k==='source'&&typeof v==='string'?v:m.options.includes(v)?v:m.def):Number.isFinite(+v)?clamp(+v,m.min,m.max):m.def;}return out;}
function control(ctx,source,mode,register){
 const sink=ctx.createGain();sink.gain.value=1;const nodes=[sink];let proc=null,reduction=0,dead=false,pending,config={threshold:-24,ratio:3,range:0,attack:10,release:250,knee:6,detect:'RMS'};
 // Compatibility path: a rectified level mapped to gain, smoothed natively.
 let shape=null,lp=null;const fallback=()=>{if(shape)return;shape=ctx.createWaveShaper();lp=ctx.createBiquadFilter();lp.type='lowpass';lp.frequency.value=12;source.connect(shape);shape.connect(lp);lp.connect(sink);nodes.push(shape,lp);};
 const apply=()=>{if(proc){for(const [k,v]of Object.entries({threshold:config.threshold,ratio:config.ratio,range:config.range,attack:config.attack/1000,release:config.release/1000,knee:config.knee,peak:config.detect==='crête'?1:0}))proc.parameters.get(k).setValueAtTime(v,ctx.currentTime);return;}
 fallback();const curve=new Float32Array(2049);for(let i=0;i<curve.length;i++){const lev=20*Math.log10(Math.max(1e-9,Math.abs(i/1024-1))),over=Math.max(0,lev-config.threshold),red=mode==='compress'?over*(1-1/config.ratio):mode==='eq'?Math.min(config.range,over*.75):config.range*clamp((lev-config.threshold+6)/18,0,1);curve[i]=mode==='eq'?-red:db(-red);}shape.curve=curve;lp.frequency.value=Math.min(60,1/(Math.max(.005,config.attack/1000)*2*Math.PI));};
 const upgrade=()=>{if(dead||proc||!ctx.__dspReady||typeof AudioWorkletNode==='undefined')return;try{proc=new AudioWorkletNode(ctx,'pupitre-control',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],processorOptions:{mode,rms:config.detect!=='crête'}});if(shape){source.disconnect(shape);lp.disconnect(sink);}source.connect(proc);proc.connect(sink);proc.port.onmessage=e=>{reduction=e.data.reduction||0;};nodes.push(proc);apply();}catch(_){proc=null;}};
 if(ctx.__dspReady)upgrade();else ctx.__dsp?.then(ok=>{if(ok)upgrade();});
 const item={node:sink,set(p){config={...config,...p};apply();},read:()=>{if(proc&&!dead)proc.port.postMessage('meter');return dead?{reduction:0,mode:'studio'}:({reduction,mode:proc?'studio':'compatibilité'});},stop(){dead=true;for(const n of nodes)try{n.disconnect();}catch(_){};try{source.disconnect(shape);}catch(_){}if(proc){try{proc.port.postMessage('dispose');proc.port.close();source.disconnect(proc);}catch(_){}}}};register?.(item);apply();return item;
}
function stereoWidth(ctx,from,to,nodes,ramp=smooth){const s=ctx.createChannelSplitter(2),m=ctx.createChannelMerger(2),g=Array.from({length:4},()=>ctx.createGain());from.connect(s);s.connect(g[0],0);s.connect(g[1],1);s.connect(g[2],0);s.connect(g[3],1);g[0].connect(m,0,0);g[1].connect(m,0,0);g[2].connect(m,0,1);g[3].connect(m,0,1);m.connect(to);nodes.push(s,m,...g);return w=>{const a=(1+w)/2,b=(1-w)/2,t=ctx.currentTime;for(const [i,v]of [a,b,b,a].entries())ramp(g[i].gain,v,t);};}
const irKey=(rate,p)=>rate+JSON.stringify([p.model,p.decay,p.early,p.diffusion,p.lowDecay,p.highDecay]);
function rememberIR(ctx,key,data){const buffer=ctx.createBuffer(2,data[0].length,ctx.sampleRate);for(let c=0;c<2;c++)buffer.copyToChannel(data[c],c);irs.set(key,buffer);while(irs.size>6)irs.delete(irs.keys().next().value);return buffer;}
function studioIR(ctx,p){const key=irKey(ctx.sampleRate,p);return irs.get(key)||rememberIR(ctx,key,generateStudioIR(ctx.sampleRate,p));}
export function prepareStudioReverb(ctx,params){const p=sanitizeStudio('spaceverb',params),key=irKey(ctx.sampleRate,p);if(irs.has(key))return Promise.resolve(irs.get(key));if(irPending.has(key))return irPending.get(key);const job=requestStudioIR(ctx.sampleRate,p).then(data=>irs.get(key)||rememberIR(ctx,key,data)).finally(()=>irPending.delete(key));irPending.set(key,job);return job;}

export function createStudioEffect(ctx,type,params,env={}){
 let p=sanitizeStudio(type,params),dead=false;const input=ctx.createGain(),output=ctx.createGain(),nodes=[input,output],controls=[],osc=[],timers=[];
 let initial=true;const extraStops=[];const ramp=(param,v,t,seconds)=>{if(initial){param.setValueAtTime(v,t);}else smooth(param,v,t,seconds);};
 const register=c=>controls.push(c);let apply=()=>{},retime=()=>{};
 const chain=(...list)=>{for(let i=1;i<list.length;i++)list[i-1].connect(list[i]);};
 const filter=(type,f,q=.707)=>{const n=ctx.createBiquadFilter();n.type=type;n.frequency.value=Math.min(f,ctx.sampleRate*.46);n.Q.value=q;nodes.push(n);return n;};
 const gain=v=>{const n=ctx.createGain();n.gain.value=v;nodes.push(n);return n;};
 if(type==='spaceverb'){
  const dry=gain(1),wet=gain(0),pre=ctx.createDelay(.5),lo=filter('highpass',120),hi=filter('lowpass',11000),sum=gain(1),modDelay=ctx.createDelay(.05),duck=gain(0);nodes.push(pre,modDelay);modDelay.delayTime.value=.006;
  const lfo=ctx.createOscillator(),depth=gain(0);lfo.frequency.value=.23;lfo.connect(depth);depth.connect(modDelay.delayTime);lfo.start();osc.push(lfo);
  const conv=[ctx.createConvolver(),ctx.createConvolver()],cg=[gain(1),gain(0)];conv.forEach((c,i)=>{c.normalize=false;pre.connect(c);c.connect(cg[i]);cg[i].connect(sum);nodes.push(c);});
  chain(input,pre);chain(sum,lo,hi,modDelay,duck,wet,output);chain(input,dry,output);const widthInput=gain(1),widthOutput=gain(1);hi.disconnect(modDelay);hi.connect(widthInput);const width=stereoWidth(ctx,widthInput,widthOutput,nodes,ramp);widthOutput.connect(modDelay);
  const d=control(ctx,input,'duck',register);d.node.connect(duck.gain);let active=0,sig='',timer=null,retireTimer=null,first=true,irGeneration=0;extraStops.push(()=>clearTimeout(retireTimer));
  const install=(q,b)=>{if(dead)return;const key=irKey(ctx.sampleRate,q);if(key===sig)return;sig=key;const next=first?active:1-active;conv[next].buffer=b;const now=ctx.currentTime;if(first){cg[next].gain.value=1;cg[1-next].gain.value=0;first=false;}else{ramp(cg[active].gain,0,now,.16);ramp(cg[next].gain,1,now,.16);}active=next;clearTimeout(retireTimer);if(!(ctx instanceof OfflineAudioContext)){const old=1-next,at=now+.17;const retire=()=>{if(dead||active===old)return;if(ctx.currentTime<at){retireTimer=setTimeout(retire,100);return;}conv[old].buffer=null;};retireTimer=setTimeout(retire,180);}};
  const rebuild=q=>{const generation=++irGeneration;if(first||ctx instanceof OfflineAudioContext){install(q,studioIR(ctx,q));return;}prepareStudioReverb(ctx,q).then(b=>{if(!dead&&generation===irGeneration)install(q,b);});};

  apply=()=>{const t=ctx.currentTime;irGeneration++;clearTimeout(timer);if(irKey(ctx.sampleRate,p)!==sig){if(first||ctx instanceof OfflineAudioContext)rebuild(p);else{const q={...p};timer=setTimeout(()=>rebuild(q),90);timers.length=0;timers.push(timer);}}ramp(pre.delayTime,p.pre/1000,t);ramp(lo.frequency,p.lowcut,t);ramp(hi.frequency,Math.min(p.highcut,ctx.sampleRate*.46),t);ramp(depth.gain,p.mod*.0025,t);width(p.width);ramp(dry.gain,Math.cos(p.mix*Math.PI/2),t);ramp(wet.gain,Math.sin(p.mix*Math.PI/2),t);d.set({range:p.duck,threshold:-28,attack:8,release:p.duckRelease});};
 }else if(type==='peq'){
  const hp=filter('highpass',.01),out=gain(1);input.connect(hp);let last=hp;const bs=[],ds=[];
  for(let i=1;i<=4;i++){const b=filter('peaking',p['f'+i],p['q'+i]);last.connect(b);last=b;bs.push(b);ds.push(null);}last.connect(out);out.connect(output);
  apply=()=>{const t=ctx.currentTime;ramp(hp.frequency,p.lowcut||.01,t);ramp(out.gain,db(p.output),t);bs.forEach((b,j)=>{const i=j+1;ramp(b.frequency,Math.min(ctx.sampleRate*.46,p['f'+i]),t);ramp(b.Q,p['q'+i],t);ramp(b.gain,p['g'+i],t);if(!ds[j]&&p['r'+i]>0){const det=filter('bandpass',p['f'+i],p['q'+i]);input.connect(det);const c=control(ctx,det,'eq',register);c.node.connect(b.gain);ds[j]={det,c};}const d=ds[j];if(d){ramp(d.det.frequency,p['f'+i],t);ramp(d.det.Q,p['q'+i],t);d.c.set({range:p['r'+i],threshold:p.threshold,attack:p.attack,release:p.release});}});};
 }else if(type==='studiocomp'){
  const dry=gain(0),wet=gain(0),atten=gain(0),makeup=gain(1),det=filter('highpass',p.scHP);chain(input,dry,output);chain(input,atten,makeup,wet,output);let source=null,c=null;
  extraStops.push(()=>{try{source?.disconnect(det);}catch(_){}});
  const detector=()=>{const next=p.source==='interne'?input:(env.sidechain?.(p.source)||input);if(source===next)return;if(source)try{source.disconnect(det);}catch(_){}source=next;source.connect(det);if(c){c.stop();controls.splice(controls.indexOf(c),1);}c=control(ctx,det,'compress',register);c.node.connect(atten.gain);};
  apply=()=>{detector();const t=ctx.currentTime;ramp(det.frequency,p.scHP,t);ramp(makeup.gain,db(p.makeup),t);ramp(dry.gain,1-p.mix,t);ramp(wet.gain,p.mix,t);c.set(p);};
 }else if(type==='studiodelay'){
  const dry=gain(1),wet=gain(0),sum=gain(1),duck=gain(0),hp=filter('highpass',180),lp=filter('lowpass',5500),d=ctx.createDelay(4),fb=gain(0),ap=[filter('allpass',500),filter('allpass',1600)],diff=gain(0),direct=gain(1);nodes.push(d);chain(input,d,hp,lp,direct,sum);chain(lp,ap[0],ap[1],diff,sum);chain(lp,fb,d);chain(input,dry,output);chain(sum,duck,wet,output);
  const pan=ctx.createStereoPanner(),taps=[ctx.createDelay(4),ctx.createDelay(4)],tg=[gain(0),gain(0)],pn=[ctx.createStereoPanner(),ctx.createStereoPanner()];direct.disconnect(sum);chain(direct,pan,sum);pn[0].pan.value=-.7;pn[1].pan.value=.7;nodes.push(pan,...taps,...pn);taps.forEach((n,i)=>chain(input,n,tg[i],pn[i],sum));const second=ctx.createDelay(4),stepGain=gain(1),right=ctx.createStereoPanner(),rightGain=gain(0);nodes.push(second,right);right.pan.value=.65;lp.disconnect(fb);chain(lp,stepGain,second,fb);chain(second,right,rightGain,sum);
  const c=control(ctx,input,'duck',register);c.node.connect(duck.gain);let wob=null,wobDepth=null;
  apply=()=>{const now=ctx.currentTime,div={'1/1':4,'1/2.':3,'1/2':2,'1/4':1,'1/4.':1.5,'1/8':.5,'1/8.':.75,'1/8T':1/3,'1/16':.25}[p.div],time=Math.min(3.8,div*60/(env.bpm?.()||120));ramp(d.delayTime,time,now);ramp(second.delayTime,p.pattern==='ping-pong'?time:.0001,now);ramp(stepGain.gain,p.pattern==='ping-pong'?p.fb:1,now);ramp(rightGain.gain,p.pattern==='ping-pong'?1:0,now);ramp(fb.gain,p.fb,now);ramp(hp.frequency,p.lowcut,now);ramp(lp.frequency,Math.min(p.highcut,ctx.sampleRate*.46),now);ramp(direct.gain,1-p.diffusion*.4,now);ramp(diff.gain,p.diffusion*.4,now);ramp(dry.gain,Math.cos(p.mix*Math.PI/2),now);ramp(wet.gain,Math.sin(p.mix*Math.PI/2),now);pan.pan.value=p.pattern==='simple'?0:-.65;taps.forEach((n,i)=>{ramp(n.delayTime,time*(i===0?1.5:2),now);ramp(tg[i].gain,p.pattern==='trois têtes'?.42:0,now);});c.set({range:p.duck,threshold:-28,attack:6,release:p.duckRelease});
   // 3.26.27 : ondulation lente des répétitions (comme une bande) : chaque passage dans la boucle varie un peu de hauteur, les échos se fondent au lieu de se répéter à l'identique. Oscillateur créé seulement si utilisé.
   if(p.mod>0&&!wob){wob=ctx.createOscillator();wob.frequency.value=.37;wobDepth=gain(0);wob.connect(wobDepth);wobDepth.connect(d.delayTime);wobDepth.connect(second.delayTime);wob.start();osc.push(wob);}if(wobDepth)ramp(wobDepth.gain,p.mod*.0032,now);};retime=()=>apply();
 }else if(type==='studiolimit'){
  const pre=gain(1);input.connect(pre);let lim=null,fallback=ctx.createDynamicsCompressor();fallback.threshold.value=-3;fallback.ratio.value=20;fallback.attack.value=.006;pre.connect(fallback);fallback.connect(output);nodes.push(fallback);
  const upgrade=()=>{if(dead||lim||!ctx.__dspReady)return;try{lim=new AudioWorkletNode(ctx,'pupitre-limiter',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2]});pre.disconnect(fallback);fallback.disconnect(output);pre.connect(lim);lim.connect(output);nodes.push(lim);lim.port.onmessage=e=>{lim.gr=typeof e.data==='number'?e.data:1;};apply();}catch(_){lim=null;}};
  apply=()=>{const t=ctx.currentTime;ramp(pre.gain,db(p.gain),t);if(lim){lim.parameters.get('ceiling').setValueAtTime(db(p.ceiling),t);lim.parameters.get('release').setValueAtTime(p.release/1000,t);lim.parameters.get('isp').setValueAtTime(p.quality==='4×'?1:0,t);}else{ramp(fallback.threshold,p.ceiling-3,t);ramp(fallback.release,p.release/1000,t);}};
  if(ctx.__dspReady)upgrade();else ctx.__dsp?.then(ok=>{if(ok)upgrade();});controls.push({read:()=>{if(lim)lim.port.postMessage('gr');return{reduction:lim?-20*Math.log10(Math.max(1e-6,lim.gr||1)):Math.abs(fallback.reduction),mode:lim?'studio':'compatibilité'};},stop(){}});
 }
 apply();initial=false;const record={read:()=>{const values=controls.map(c=>c.read());return{reduction:Math.max(0,...values.map(x=>x.reduction)),mode:values.some(x=>x.mode==='compatibilité')?'compatibilité':'studio'};}};
 if(env.id&&!(ctx instanceof OfflineAudioContext))meters.set(env.id,record);
 return{input,output,set(q){p=sanitizeStudio(type,{...p,...q});apply();},retime,stop(){dead=true;extraStops.forEach(f=>f());timers.forEach(clearTimeout);controls.forEach(c=>c.stop());osc.forEach(o=>{try{o.stop();}catch(_){}});nodes.forEach(n=>{try{n.port?.postMessage('dispose');n.port?.close();n.disconnect();}catch(_){}});if(meters.get(env.id)===record)meters.delete(env.id);}};
}


