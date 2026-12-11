import {h,sheet,seg,toast} from './ui.js';
import {state,updateSettings} from './state.js';
import {faithfulPlayback} from './playback-fidelity.js';
import {performanceSettings} from './performance.js';
let preview=null,previewBusy=false,previewTicket=0;
export function stopPerformancePreview(){previewTicket++;try{preview?.stop();}catch(_){}preview=null;}
export function openPerformance(){
 sheet('Réalisme & émotion',(body)=>{
  let cfg=performanceSettings();
  const save=async()=>{updateSettings(s=>{s.performance={...cfg};});const a=await import('./audio.js');a.setPerformance(cfg);};
  body.append(h('p',{class:'sheet-text'},'Prises natives sans perte, nuances progressives et interprétation vivante. Naturel privilégie la présence ; Cinéma accentue les gestes. Original retrouve le moteur précédent.'),seg([{value:'off',label:'Original'},{value:'natural',label:'Naturel'},{value:'cinema',label:'Cinéma'}],cfg.mode,v=>{cfg.mode=v;save();}));
  if(faithfulPlayback())body.append(h('p',{class:'fine'},'Écoute fidèle active : vibrato automatique, résonances ajoutées, variations de justesse/gain, renforcement des impacts et profil Tablette sont contournés. Ces valeurs sont conservées pour le mode créatif. Les couches enregistrées, les contrôleurs MIDI, les articulations explicites et tes effets restent disponibles.'));
  for(const [key,label,help] of [
   ['dynamics','Nuances du timbre','Mélange progressif des prises douces et fortes lorsqu’elles existent.'],
   ['phrase','Intention de la phrase','Respiration et progression autour des sommets de la mélodie.'],
   ['vibrato','Vibrato vivant','Entrée progressive et vitesse variable, légère sur les ensembles.'],
   ['resonance','Résonance du piano','Résonances sympathiques modélisées et relâchement plus naturel.'],
   ['humanize','Musiciens distincts','Petites variations cohérentes et alternance des prises enregistrées.'],
   ['depth','Profondeur de la salle','Équilibre entre proximité, premières réflexions et espace partagé.'],
   ['impacts','Attaques et impacts','Présence des frappes, avec une finition qui conserve les contrastes.']
  ]){const value=h('span',{class:'fine'},Math.round(cfg[key]*100)+' %'),input=h('input',{type:'range',min:0,max:1,step:.05,value:cfg[key],class:'range','aria-label':label});input.addEventListener('change',()=>{cfg[key]=+input.value;value.textContent=Math.round(cfg[key]*100)+' %';save();});body.append(h('p',{class:'sheet-label'},label,' ',value),input,h('p',{class:'fine'},help));}
  body.append(h('p',{class:'sheet-label'},'Couleur des violons'),seg([{value:'classic',label:'Caractère d’origine'},{value:'native',label:'Prises natives'}],cfg.violinColor,v=>{cfg.violinColor=v;save();}),h('p',{class:'fine'},'Violons I et II : Ensemble, Chambre et Solo. Le caractère d’origine préserve notamment les aigus. Les instruments Présence du catalogue gardent leurs prises natives.'));
  body.append(h('p',{class:'sheet-label'},'Prises natives prioritaires'),seg([{value:true,label:'Activées'},{value:false,label:'Sons précédents'}],cfg.sources,v=>{cfg.sources=v;save();}),h('p',{class:'fine'},'Violons, violoncelles, piano, flûte et cor sont intégrés. Les sons précédents et tes banques restent disponibles.'),h('p',{class:'sheet-label'},'Profil d’écoute'),seg([{value:'tablet',label:'Tablette'},{value:'neutral',label:'Neutre'},{value:'legacy',label:'Précédent'}],cfg.monitor,v=>{cfg.monitor=v;save();}),h('p',{class:'fine'},'Le profil Tablette agit sur les haut-parleurs lorsque leur traitement est activé. Le casque et les exports gardent leur signal musical.'));
  const controls=h('div',{class:'col-gap top'});
  for(const [mode,label] of [['off','Écouter la référence'],['natural','Écouter Présence']])controls.append(h('button',{class:'btn',onclick:async e=>{const b=e.currentTarget,inputs=[...body.querySelectorAll('button,input')].filter(x=>x.textContent!=='Arrêter l’écoute');inputs.forEach(x=>x.disabled=true);b.textContent='Préparation de l’écoute…';try{await previewPerformance(mode);}catch(err){toast(err.message);}finally{inputs.forEach(x=>x.disabled=false);b.textContent=label;}}},label));
  controls.append(h('button',{class:'btn ghost',onclick:stopPerformancePreview},'Arrêter l’écoute'));
  body.append(controls,h('p',{class:'fine'},'Même courte phrase, volumes rapprochés pour comparer le timbre. Les transitions enregistrées gardent leur couverture réelle ; les autres liaisons sont calculées.'));
 });
}
export const performancePreviewState=()=>({busy:previewBusy,playing:!!preview});
export async function previewPerformance(mode){
 if(previewBusy)throw Error('Une écoute est déjà en préparation.');
 previewBusy=true;const ticket=++previewTicket;let a,buf;
 try{a=await import('./audio.js');if(a.transport.playing)throw Error('Arrête la lecture du morceau avant cette comparaison.');
 const keep=performanceSettings(),ev=[60,64,67,72,71,67].map((m,i)=>({inst:'piano',midi:m,beat:i*.6,dur:1.4,vel:.43+i*.045,opts:{bus:'presence-preview',expr:true}}));
 buf=await a.renderOffline(ev,90,5.2,44100,null,{mastering:[],raw:true,performance:{...keep,mode}});
 }finally{previewBusy=false;}
 if(ticket!==previewTicket)return;
 let sum=0,peak=0;for(let c=0;c<buf.numberOfChannels;c++)for(const v of buf.getChannelData(c)){sum+=v*v;peak=Math.max(peak,Math.abs(v));}
 const rms=Math.sqrt(sum/(buf.length*buf.numberOfChannels)),gain=Math.min(.1/Math.max(.00001,rms),.7/Math.max(.00001,peak));
 const ctx=a.ensureAudio();await ctx.resume();if(ticket!==previewTicket)return;
 try{preview?.stop();}catch(_){}
 const source=ctx.createBufferSource(),g=ctx.createGain();preview=source;source.buffer=buf;g.gain.value=gain;preview.connect(g);g.connect(ctx.destination);source.onended=()=>{g.disconnect();if(preview===source)preview=null;};source.start();
}


