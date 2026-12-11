// Shared per-track effects and independent linear layer gains. No source audio is rewritten.
const contextGraphs=new WeakMap(),irs=new WeakMap(),reverbs=new Map();
const clamp=(x,a,b)=>Math.max(a,Math.min(b,Number.isFinite(+x)?+x:a));
export const markControls=(value={},meta={})=>({mix:clamp(value.mix??meta.initialMix??0,0,1),roomMix:clamp(value.roomMix??meta.roomMix??.25,0,1),reverb:clamp(value.reverb??meta.reverb??.07,0,1),filterHz:clamp(value.filterHz??meta.filterHz??22000,20,22000)});
export function prepareMarkIR(ctx,buffer){
 if(buffer.sampleRate===ctx.sampleRate)return Promise.resolve(buffer);
 let rates=irs.get(buffer);if(!rates){rates=new Map();irs.set(buffer,rates);}if(rates.has(ctx.sampleRate))return rates.get(ctx.sampleRate).promise;
 const item={buffer:null};item.promise=(async()=>{const off=new OfflineAudioContext(buffer.numberOfChannels,Math.ceil(buffer.duration*ctx.sampleRate),ctx.sampleRate),src=off.createBufferSource();src.buffer=buffer;src.connect(off.destination);src.start();return item.buffer=await off.startRendering();})();rates.set(ctx.sampleRate,item);return item.promise;
}
export const preparedMarkIR=(ctx,buffer)=>buffer.sampleRate===ctx.sampleRate?buffer:irs.get(buffer)?.get(ctx.sampleRate)?.buffer;
function roomIR(ctx){let b=reverbs.get(ctx.sampleRate);if(b)return b;const n=Math.ceil(ctx.sampleRate*2),out=ctx.createBuffer(2,n,ctx.sampleRate);let seed=1029543;for(let c=0;c<2;c++){const d=out.getChannelData(c);let previous=0;for(let i=0;i<n;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;previous=.3*previous+.7*(seed/4294967296*2-1);d[i]=previous*Math.exp(-i/(ctx.sampleRate*.27))*.012;}}reverbs.set(ctx.sampleRate,out);return out;}
export function createMarkGraph(ctx,destination,meta,ir,controls={}){
 const nodes=[],make=type=>{const n=ctx[type]();nodes.push(n);return n;},filter=make('createBiquadFilter'),dry=make('createGain'),conv=make('createConvolver'),wet=make('createGain'),room=make('createGain'),rev=make('createConvolver'),revGain=make('createGain');
 filter.type='lowpass';filter.Q.value=meta.filterQ??.7;conv.normalize=false;conv.buffer=ir;rev.normalize=false;rev.buffer=roomIR(ctx);
 filter.connect(dry);dry.connect(room);filter.connect(conv);conv.connect(wet);wet.connect(room);room.connect(destination);room.connect(rev);rev.connect(revGain);revGain.connect(destination);
 let settings=markControls(controls,meta),authoredMix=settings.mix,points=[],disposed=false;const layers=new Set();
 const gain=(layer,x)=>layer==='raw'?1-x:x;
 function valueAt(t){let p={at:0,value:settings.mix};for(const next of points){if(next.at>t)return next.set?p.value:p.value+(next.value-p.value)*clamp((t-p.at)/(next.at-p.at),0,1);p=next;}return p.value;}
 function schedule(record,x,at,set){if(at<record.start)return;const p=record.param,v=gain(record.layer,x);if(set){p.cancelScheduledValues(at);p.setValueAtTime(v,at);}else p.linearRampToValueAtTime(v,at);}
 const graph={input:filter,layers,tailSeconds:ir.duration+2,dispose(){if(disposed)return;disposed=true;for(const n of nodes)try{n.disconnect();}catch(_){};layers.clear();contextGraphs.get(ctx)?.delete(graph);},
 apply(value){const next=markControls(value,meta),now=ctx.currentTime;filter.frequency.setTargetAtTime(Math.min(ctx.sampleRate*.49,next.filterHz),now,.02);dry.gain.setTargetAtTime(1-next.roomMix,now,.02);wet.gain.setTargetAtTime(next.roomMix,now,.02);revGain.gain.setTargetAtTime(next.reverb,now,.02);if(next.mix!==authoredMix){authoredMix=next.mix;graph.liveMix(next.mix);}settings={...next,mix:settings.mix};},
 bind(param,layer,start){const r={param,layer,start};param.value=gain(layer,valueAt(start));param.setValueAtTime(gain(layer,valueAt(start)),start);for(const p of points)if(p.at>start)schedule(r,p.value,p.at,p.set);layers.add(r);return{disconnect:()=>layers.delete(r)};},
 scheduleMix(value,at,set=false){value=clamp(value,0,1);if(set)points=points.filter(p=>p.at<at);points.push({at,value,set});points.sort((a,b)=>a.at-b.at);for(const r of layers)schedule(r,value,at,set);},
 cancel(now=ctx.currentTime){const value=valueAt(now);points=points.filter(p=>p.at<now);points.push({at:now,value,set:true});for(const r of layers){r.param.cancelScheduledValues(now);r.param.setValueAtTime(gain(r.layer,value),now);}},
 liveMix(value){value=clamp(value,0,1);graph.cancel();settings.mix=value;points=[{at:ctx.currentTime,value,set:true}];for(const r of layers)r.param.setTargetAtTime(gain(r.layer,value),ctx.currentTime,.015);},
 reset(){points=[];settings.mix=authoredMix;for(const r of layers){r.param.cancelScheduledValues(ctx.currentTime);r.param.setTargetAtTime(gain(r.layer,authoredMix),ctx.currentTime,.015);}}
 };
 filter.frequency.value=Math.min(ctx.sampleRate*.49,settings.filterHz);dry.gain.value=1-settings.roomMix;wet.gain.value=settings.roomMix;revGain.gain.value=settings.reverb;
 let list=contextGraphs.get(ctx);if(!list){list=new Set();contextGraphs.set(ctx,list);}list.add(graph);return graph;
}
export function disposeMarkContext(ctx){for(const g of [...(contextGraphs.get(ctx)||[])])g.dispose();contextGraphs.delete(ctx);}
export const markGraphStats=ctx=>({graphs:contextGraphs.get(ctx)?.size||0,layerGains:[...(contextGraphs.get(ctx)||[])].reduce((n,g)=>n+g.layers.size,0)});


