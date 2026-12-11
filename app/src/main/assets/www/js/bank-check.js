import {APP_VERSION} from './version.js';
import {h,sheet,toast} from './ui.js';
import {ensureAudio,getEngine,playNote,transport,setBusParams} from './audio.js';
import {loadManifest,loadSample,sampleLoadError,preloadEvents} from './samples.js';
import {saveBlob} from './file-export.js';

export async function probeBankInstrument(meta,id,{signal=null}={}){
 const check=()=>{if(signal?.aborted)throw new DOMException('Test annulé','AbortError');};check();
 await loadManifest();const I=meta.instruments.find(i=>i.id===id);if(!I)throw Error('Instrument absent de cette banque');
 const entry=meta.manifest[I.sample];
 if(!entry)return {instrument:id,name:I.nom,stack:!!I.stack,note:Math.round((I.comfort[0]+I.comfort[1])/2),velocity:.65,art:'detach',notice:'Superposition : la note utilise les sources de ses instruments membres.'};
 const regions=(entry.regions||[]).filter(r=>!r.recordedInterval&&r.art===(entry.defaultArt||'sus')).sort((a,b)=>Math.abs(a.root-60)-Math.abs(b.root-60)),r=regions[0];
 const note=r?Math.max(r.lokey,Math.min(r.hikey,r.root)):entry.keys[Math.floor(entry.keys.length/2)],key=r?.id??note;
 if(key===undefined)throw Error('Aucune zone ordinaire disponible');
 const s=await loadSample(ensureAudio(),I.sample,key,true,10,{signal});check();if(!s)throw Error(sampleLoadError(I.sample,key)||'Échantillon non décodable');
 let peak=0,energy=0;const base=s.mappedLoop?.base||0,begin=Math.max(0,(r?.offset||0)-base),end=Math.min((r?.end??(s.buf.length+base))-base,s.buf.length);
 for(let c=0;c<s.buf.numberOfChannels;c++){const d=s.buf.getChannelData(c);for(let from=begin;from<end;from+=32768){check();for(let j=from;j<Math.min(from+32768,end);j++){const x=d[j];if(!Number.isFinite(x))throw Error('Échantillon contenant des valeurs non finies');peak=Math.max(peak,Math.abs(x));energy+=x*x;}await new Promise(ok=>setTimeout(ok,0));}}check();
 if(!peak)throw Error('Échantillon silencieux : '+I.sample+'/'+key);
 if(r&&r.sustain===0&&!r.decay)throw Error('Enveloppe silencieuse après l’attaque : sustain=0 et decay=0 dans le preset');
 const velocity=r?Math.max(1,Math.round((r.lovel+r.hivel)/2))/127:.65,art=r?.art||'detach';
 await preloadEvents(ensureAudio(),[{inst:id,midi:note,beat:0,dur:2,vel:velocity,opts:{art}}],{},0,true,0,{signal,pin:false});check();
 return {instrument:id,name:I.nom,note,velocity,art,peak,rms:Math.sqrt(energy/(end-begin)/s.buf.numberOfChannels),sampleRate:s.buf.sampleRate,channels:s.buf.numberOfChannels,bitDepth:r?.bitDepth||null,seconds:s.buf.duration,sourceKey:key,sample:I.sample,sourceDelay:(r?.sampleDelay||0)+(r?.delay||0),attack:r?.attack||0};
}

export function openBankCheck(meta,selectedId=null){
 let last=null,closed=false,timer=null,current=null,controller=null;
 const stop=()=>{if(!current)return;const visit=v=>{if(v.group)v.group.forEach(visit);v.cancelled=true;for(const n of v.nodes||[])try{n.stop();}catch(_){}try{v.out?.gain.setTargetAtTime(0,ensureAudio().currentTime,.01);}catch(_){}};visit(current);current=null;};
 sheet('Tester cette banque',(body)=>{
  const select=h('select',{class:'field','aria-label':'Instrument à tester'},...meta.instruments.map(I=>h('option',{value:I.id},I.nom))),output=h('pre',{class:'fine',style:{whiteSpace:'pre-wrap'}},'Le test décode un échantillon et joue une note dans sa tessiture.');
  const run=h('button',{class:'btn primary',onclick:async()=>{
   if(transport.playing){toast('Arrête la lecture avant le test');return;}run.disabled=true;stop();output.textContent='Décodage et préparation…';controller?.abort();controller=new AbortController();const started=performance.now();
   try{const audio=ensureAudio();await audio.resume();if(getEngine()!=='hd')throw Error('Active « Instruments réels (HD) » dans Réglages pour lire les banques échantillonnées');
    const probe=await probeBankInstrument(meta,select.value,{signal:controller.signal});last={format:'pupitre-bank-check',version:1,appVersion:APP_VERSION,bank:{id:meta.id,name:meta.nom},probe,decodeMs:performance.now()-started,contextState:audio.state,outputRate:audio.sampleRate,physicalAudibilityVerified:false};if(closed)return;
    const duration=Math.min(60,Math.max(2,(probe.sourceDelay||0)+(probe.attack||0)+1)),bus='bank-check';setBusParams(bus,{gain:.7,pan:0});current=playNote(probe.instrument,probe.note,0,duration,probe.velocity,{bus,art:probe.art});clearTimeout(timer);timer=setTimeout(stop,(duration+1)*1000);
    output.textContent=`Échantillon décodé${probe.sampleRate?' · '+probe.sampleRate+' Hz':''}\nNote MIDI ${probe.note} · vélocité ${Math.round(probe.velocity*127)}\n${probe.peak?'Crête source : '+(20*Math.log10(probe.peak)).toFixed(1)+' dBFS\n':''}Note envoyée au moteur. Vérifie le son à l’oreille.\n${probe.notice||''}\nContexte : ${audio.state}`;
   }catch(e){last={format:'pupitre-bank-check',version:1,appVersion:APP_VERSION,bank:{id:meta.id,name:meta.nom},instrument:select.value,error:e.message,decodeMs:performance.now()-started};if(!closed)output.textContent=e.message;}finally{run.disabled=false;}
  }},'Décoder et jouer une note');
  if(selectedId&&meta.instruments.some(I=>I.id===selectedId))select.value=selectedId;
  body.append(select,run,h('button',{class:'btn',onclick:()=>{controller?.abort();stop();}},'Arrêter le son'),output,h('button',{class:'btn',onclick:async()=>{if(!last){toast('Lance d’abord un test');return;}try{await saveBlob(new Blob([JSON.stringify(last,null,2)],{type:'application/json'}),'Pupitre-test-banque-'+Date.now()+'.json','application/json');}catch(e){toast(e.message);}}},'Exporter le résultat du test'),h('p',{class:'fine'},'Ce test porte sur une note, pas sur toutes les zones. Une crête mesurée ne prouve pas une sortie audible. Les banques de voix et de cordes ajoutées restent des études à couverture limitée ; voir Source · qualité.'));
 },{onClose:()=>{closed=true;controller?.abort();clearTimeout(timer);stop();}});
}


