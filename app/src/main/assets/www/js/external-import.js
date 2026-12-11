import {finalizeRegionBounds} from './import-region-bounds.js';
import {parseDecent,parseDecentXml,staticDecent} from './decent.js';
import {violinExperimentsProgram} from './mark-program.js';
import {parseSfz,expandSfz} from './sfz.js';
import {installStagedBank} from './packs.js';
import {externalWaveInfo} from './external-wave.js';
import {mappedRegions,guessedMapping} from './external-mapping.js';
import {externalInstrument} from './external-catalog.js';
import {findExternalEntry,resolveExternalPath} from './external-archive.js';
import {validateCapturePlan,captureRegions} from './external-capture.js';
const basename=s=>s.split('/').at(-1),base=s=>s.split('/').slice(0,-1).join('/');
export function parseStaticExternalDecent(text){
 if(text.length>16*1048576||/<!DOCTYPE|<!ENTITY/i.test(text))throw Error('Preset XML trop grand ou déclarations externes refusées');
 if(!(text.includes('Aggressive Bows')&&text.includes('Articulation'))){try{const st=staticDecent(text),p=parseDecent(st.text);if(st.note)p.notices.unshift(st.note);return {...p,removed:[]};}catch(e){}}
 const document=parseDecentXml(text);if(document.querySelector('parsererror')||document.documentElement.nodeName!=='DecentSampler'||document.querySelectorAll('*').length>150000)throw Error('Preset Decent Sampler invalide');
 if(document.querySelector('menu[parameterName="Articulation"]')&&text.includes('Aggressive Bows'))throw Error('Violin Experiments : utiliser le choix d’articulation dédié, sans supprimer ses bindings ni son loopCrossfade');
 const removed=[];for(const name of ['ui','effects','modulators','midi','buses']){const nodes=[...document.querySelectorAll(name)];if(nodes.length)removed.push(name);nodes.forEach(e=>e.remove());}
 for(const a of [...document.documentElement.attributes])if(!['minVersion','name'].includes(a.name))document.documentElement.removeAttribute(a.name);
 for(const el of document.querySelectorAll('[seqMode="random"]'))el.setAttribute('seqMode','round_robin');
 const bindings=[...document.querySelectorAll('binding,bindings')];if(bindings.length){removed.push('bindings');bindings.forEach(e=>e.remove());}
 const parsed=parseDecent(new XMLSerializer().serializeToString(document));
 if(removed.length)parsed.notices.push({name:'Conversion statique explicite',text:'Non reproduits : '+removed.join(', ')+'. Les valeurs audio écrites dans la cartographie sont utilisées ; les valeurs des commandes du lecteur d’origine ne sont pas appliquées. Les effets et modulations peuvent changer le rendu. Choisis un autre preset ou les WAV si cet état ne convient pas.'});
 return {...parsed,removed};
}
async function readText(source,entry){if(entry.size>16*1048576)throw Error('Preset texte trop volumineux');return new TextDecoder('utf-8',{fatal:true}).decode(await (await source.read(entry)).arrayBuffer());}
async function flattenIncludes(source,entry,path=[]){if(path.includes(entry.name)||path.length>=16)throw Error('SFZ : inclusion cyclique ou trop profonde');const text=await readText(source,entry);let out='';for(const line of text.split(/\r?\n/)){const m=/^\s*#include\s+"([^"]+)"/.exec(line);if(m){if(m[1].includes('$'))throw Error('SFZ : chemin #include avec variable non pris en charge ici');const child=findExternalEntry(source,resolveExternalPath(m[1],base(entry.name)));out+=await flattenIncludes(source,child,[...path,entry.name]);}else out+=line+'\n';if(out.length>8*1048576)throw Error('SFZ développé trop volumineux');}return out;}
export async function analyseExternalPreset(source,entry,{choiceKey=null}={}){
 let parsed;if(/\.dspreset$/i.test(entry.name)){const text=await readText(source,entry);parsed=await violinExperimentsProgram(text,choiceKey)||parseStaticExternalDecent(text);if(parsed.needsChoice)return parsed;}
 else if(/\.sfz$/i.test(entry.name)){const sf=parseSfz(await expandSfz(await flattenIncludes(source,entry)));if(sf.dropped.release)throw Error('Ce SFZ utilise des déclenchements au relâchement non pris en charge. Choisis une autre cartographie ou un rendu WAV.');parsed={name:sf.name,regions:sf.regions,notices:[{name:'Compatibilité SFZ',text:'Paramètres non reproduits : '+(sf.ignored.join(', ')||'aucun paramètre ignoré signalé')+'. Zones inactives dans les réglages source : '+((sf.dropped.ccOff||0)+(sf.dropped.silent||0))+'. Aucun allègement de nuances ou de prises n’est effectué.'}]};}
 else throw Error('Choisis une cartographie DSPRESET ou SFZ ; les NKI/NKX ne sont pas lus');
 const regions=parsed.regions.map(r=>({...r,samplePath:resolveExternalPath(r.samplePath,base(entry.name))}));const mark=parsed.mark?{...parsed.mark,irPath:resolveExternalPath(parsed.mark.irPath,base(entry.name))}:null;const unique=new Set(regions.map(r=>r.samplePath));if(mark)unique.add(mark.irPath);let bytes=0;for(const path of unique)bytes+=findExternalEntry(source,path).size;
 return {...parsed,name:parsed.name?.startsWith('Instrument ')?basename(entry.name).replace(/\.(sfz|dspreset)$/i,''):parsed.name,regions,...(mark?{mark}:{}),bytes,samples:unique.size,sourceName:entry.name};
}
export async function guessExternalRows(source,{filter='',middleC=4,onProgress=()=>{},signal=null}={}){
 const entries=source.entries.filter(e=>/\.(wav|flac)$/i.test(e.name)&&(!filter||e.name.toLowerCase().includes(filter.toLowerCase())));if(entries.length>50000)throw Error('Sélection trop grande : filtre un dossier ou une articulation');const rows=[];
 for(let i=0;i<entries.length;i++){if(signal?.aborted)throw new DOMException('Analyse annulée','AbortError');const e=entries[i],row=guessedMapping(e,middleC);if(row.root==null){const info=await externalWaveInfo(await source.read(e));if(info.root!=null)row.root=info.root;}rows.push({...row,size:e.size});if(i%10===0){onProgress(i/Math.max(1,entries.length));await new Promise(r=>setTimeout(r,0));}}
 return rows;
}
async function checkQuota(bytes){try{const s=await navigator.storage?.estimate?.();if(s&&Number.isFinite(s.quota)&&Number.isFinite(s.usage)&&bytes+16*1048576>s.quota-s.usage)throw Error('Stockage insuffisant pour cette sélection ('+(bytes/1073741824).toFixed(2)+' Gio). Choisis un preset, une articulation ou un micro moins volumineux. Aucun son n’a été supprimé pour réduire la banque.');}catch(e){if(e.message.startsWith('Stockage insuffisant'))throw e;}}
export async function importExternalProgram(profileId,source,program,{name='',onProgress=()=>{},signal=null}={}){
 const profile=externalInstrument(profileId),regions=program.regions.map(r=>({...r}));if(!regions.length||regions.length>50000)throw Error('De 1 à 50000 zones sont requises');const unique=new Set(regions.map(r=>r.samplePath));if(program.mark)unique.add(program.mark.irPath);let total=0;for(const path of unique)total+=findExternalEntry(source,path).size;await checkQuota(total);
 return installStagedBank(async({id,stage,aborted})=>{
  const ident=id+'_i0',out=[],seen=new Map(),label=(name.trim()||profile.name+' · '+program.name).slice(0,100);let byteCount=0;
  for(let i=0;i<regions.length;i++){
   aborted();const original=regions[i],entry=findExternalEntry(source,original.samplePath),key=ident+'/r'+i;let saved=seen.get(entry.name),info,stored;
   if(saved){info=saved.info;stored=await stage(key,null,saved.key);}
   else{const blob=await source.read(entry);info=await externalWaveInfo(blob);if(info.frames/info.sampleRate>600)throw Error('Dix minutes maximum par échantillon : '+entry.name);stored=await stage(key,blob);saved={key,info};seen.set(entry.name,saved);byteCount+=blob.size;}
   const r={...original,id:'r'+i,file:ident+'/r'+i+'.'+info.format,frames:info.frames,sampleRate:info.sampleRate,channels:info.channels,bitDepth:info.bitDepth,sha256:stored.sha};delete r.samplePath;
   if(r.decentImport){r.sampleDelay=(r.sampleDelay||0)+(r.sampleDelayFrames||0)/info.sampleRate;delete r.sampleDelayFrames;delete r.decentImport;if(r.loopMode.startsWith('loop_')){r.loopStart??=info.loopStart??0;r.loopEnd??=info.loopEnd??info.frames;}}
   if(!r.loopExplicit&&info.loopStart!=null){r.loopStart=info.loopStart;r.loopEnd=info.loopEnd;r.loopMode='loop_continuous';}
   finalizeRegionBounds(r,info,entry.name,program.notices);
   out.push(r);onProgress((i+1)/regions.length*.95);await new Promise(r=>setTimeout(r,0));
  }
  let mark=null;
  if(program.mark){const e=findExternalEntry(source,program.mark.irPath),blob=await source.read(e),info=await externalWaveInfo(blob);aborted();const key=ident+'/r'+out.length,stored=await stage(key,blob),irId='r'+out.length;byteCount+=blob.size;
   out.push({id:irId,file:ident+'/'+irId+'.'+info.format,frames:info.frames,sampleRate:info.sampleRate,channels:info.channels,bitDepth:info.bitDepth,sha256:stored.sha,root:0,lokey:0,hikey:0,lovel:0,hivel:127,art:'__ir',seq:1,attack:.001,release:.05,hold:0,decay:0,delay:0,sustain:1,tune:0,volume:0,pan:0,offset:0,end:null,loopMode:'one_shot',loopStart:0,loopEnd:0});
   const {irPath,...settings}=program.mark;mark={...settings,irId};
  }
  const keys=[...new Set(out.map(r=>r.root))].sort((a,b)=>a-b),lo=Math.min(...out.filter(r=>r.art!=='__ir').map(r=>r.lokey)),hi=Math.max(...out.filter(r=>r.art!=='__ir').map(r=>r.hikey)),arts=[...new Set(out.map(r=>r.art))].filter(a=>a!=='sus'&&a!=='__ir');
  return {id,format:'pupitre-pack',version:3,minimumEngine:mark||out.some(r=>r.loopCrossfade)?'3.25.5':'3.14.0',nom:label,description:'Import personnel de '+profile.maker+' ; cartographie statique, fichiers audio conservés. Aucun plugin pour ordinateur n’est exécuté.',externalImport:{profileId,method:program.method||'static-map',source:program.sourceName||source.label,at:new Date().toISOString(),reader:'3.25.5',regions:out.length,samples:seen.size},notices:program.notices||[],instruments:[{id:ident,sample:ident,nom:label,court:label.slice(0,12),fam:'rares',cinematic:'Sound Design',range:[lo,hi],comfort:[lo,hi],weight:1,preset:'piano',gm:0,pan:0,arts,source:profile.maker,license:'Import utilisateur : licence de la source',role:'Instrument externe importé ; détails et limites dans Source · qualité'}],manifest:{[ident]:{bytes:byteCount,keys,regions:out,mapped:true,defaultArt:out.find(r=>r.keyswitch===r.swDefault&&r.keyswitch!==undefined)?.art||out[0].art,...(mark?{mark}:{}),format:'mixed',maxTranspose:127,source:profile.maker,license:'Import utilisateur : licence de la source',profile:{kind:mark?'strings':'ring',att:.001,rel:.05,lvl:.55}}}};
 },onProgress,signal);
}
export function externalRowsProgram(rows,options={}){return {name:'sélection WAV',method:'wav-map',regions:mappedRegions(rows,options),notices:[{name:'Cartographie WAV vérifiée',text:'Notes et nuances confirmées dans l’assistant ; aucune détection automatique de hauteur à l’oreille. Seules les prises choisies sont importées ; aucune réduction supplémentaire ni normalisation.'}]};}
export async function importExternalCapture(profileId,planValue,blob,{offsetSeconds=0,name='',onProgress=()=>{},signal=null}={}){
 const plan=validateCapturePlan(planValue,profileId),info=await externalWaveInfo(blob),capture=captureRegions(plan,blob,info,offsetSeconds),source={label:'Rendu personnel',entries:[...capture.parts].map(([name,b])=>({name,size:b.size})),read:async e=>capture.parts.get(e.name)},program={name:'son échantillonné',method:'rendered-capture',regions:mappedRegions(capture.regions,{low:plan.low,high:plan.high,velocityTrack:0,release:.15}),notices:[{name:'Rendu échantillonné',text:'Prises issues d’un rendu fourni : '+plan.hold+' s de tenue et '+plan.tail+' s de relâchement enregistrés. Pas de tenue infinie ni de modulation du plugin original. Trames PCM découpées sans normalisation ni conversion de précision.'}]};return importExternalProgram(profileId,source,program,{name,onProgress,signal});
}


