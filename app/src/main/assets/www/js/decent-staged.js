import {importProgress} from './import-progress.js';
// Large Decent libraries: copy one source at a time, commit all presets atomically.
// The strict XML reader is unchanged: unsupported controls/effects are never discarded.
import {parseDecent,staticDecent,decentVariants} from './decent.js';
import {violinExperimentsStatic} from './decent-violin-experiments.js';
import {aiffToWav} from './aiff.js';
import {normalizePath} from './sfz.js';
import {openExternalZip} from './external-archive.js';
import {externalWaveInfo} from './external-wave.js';

// 3.29.38 : texte d'un preset .dspreset. UTF-8 (avec ou sans BOM) d'abord ; sinon l'encodage déclaré dans l'en-tête XML
// (encoding="ISO-8859-1"…) ; sinon Windows-1252, celui des éditeurs Windows (©, é, …). Avant, un seul octet non UTF-8
// faisait refuser toute la banque.
export function decodePresetText(bytes, notices = null) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (u8[0] === 0xff && u8[1] === 0xfe) return new TextDecoder('utf-16le').decode(u8);
  if (u8[0] === 0xfe && u8[1] === 0xff) return new TextDecoder('utf-16be').decode(u8);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(u8); } catch (_) { /* autre encodage */ }
  const head = String.fromCharCode(...u8.subarray(0, Math.min(200, u8.length))), m = /encoding\s*=\s*["']([A-Za-z0-9_.:-]+)["']/.exec(head);
  let label = 'windows-1252';
  if (m && !/^utf-?8$/i.test(m[1])) { try { new TextDecoder(m[1]); label = m[1]; } catch (_) { /* encodage inconnu */ } }
  if (notices) notices.push('Preset lu en ' + label + ' (pas en UTF-8)');
  return new TextDecoder(label).decode(u8);
}
import {installStagedBank,installedPacks,packFile} from './packs.js';
// 3.29.28 : version du lecteur Decent qui a produit une banque installée (une banque plus ancienne peut être mise à jour)
export const DECENT_READER='3.29.28';
export const decentSignature=p=>(p?.decentSource?.presets||[]).map(x=>x.sha256).sort().join(',');
export const decentOutdated=p=>p?.externalType==='decent'&&p.decentSource?.reader!==DECENT_READER;
export const decentUpdatable=p=>p?.externalType==='decent'&&(!!p.decentSource?.files||!!p.decentSource?.presets?.length);
const MiB=1048576,MAX_SAMPLE=128*MiB;
const hex=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
const abort=signal=>{if(signal?.aborted)throw new DOMException('Import annulé','AbortError');};
const asBlob=value=>value instanceof Blob||value?.slice&&value?.size!==undefined?value:new Blob([value]);
export async function inspectDecentPreset(text,name='Preset'){
 let list=[];
 try{list=[{parsed:parseDecent(text)}];}
 catch(e){
  if(await violinExperimentsStatic(text))throw Error('Violin Experiments : ce preset utilise des articulations, effets et boucles Decent non reproduits intégralement. Ouvre Banques de sons → Instruments externes → Violin Experiments, puis choisis une des 8 articulations progressives ou 16 variantes statiques à durée finie avant de l’installer.');
  try{const keys=decentVariants(text);for(const k of keys.length?keys:[{key:null}]){const st=staticDecent(text,{variant:k.key}),p=parseDecent(st.text);if(st.note)p.notices.unshift(st.note);if(st.fidelity)p.fidelity={...st.fidelity,...(st.unsupportedCC?.length?{ignored:[...st.fidelity.ignored,'Molettes CC '+st.unsupportedCC.join(', ')+' sans équivalent']}:{})};if(st.controls?.length)p.controls=st.controls;if(st.ui)p.ui=st.ui;if(st.unsupportedCC?.length)p.unsupportedCC=st.unsupportedCC;if(st.fx)p.fx=st.fx;if(st.buses)p.buses=st.buses;if(st.polyphonic)p.polyphonic=true;list.push({parsed:p,variant:keys.length>1?st.variant?.name:null});}}
  catch(err){const reason=err?.message||String(err||'Preset incompatible');throw Error(name+' : '+reason+(/script/i.test(reason)?' — Ce preset dépend de scripts Decent Sampler non exécutés par Pupitre. Un preset polyphonique sans script peut rester utilisable.':''));}
 }
 return list;
}
export async function inspectDecentArchive(source,{signal=null,onProgress=()=>{}}={}){
 const presets=source.entries.filter(e=>/\.dspreset$/i.test(e.name)&&!/(^|\/)(\._|__MACOSX\/)/.test(e.name)).sort((a,b)=>a.name.localeCompare(b.name));
 if(!presets.length||presets.length>128)throw Error('Decent Sampler : archive sans preset ou plus de 128 presets');
 const results=[];
 for(const p of presets){abort(signal);let issue=null,programs=0,notes=[];
  try{if(p.size>4*MiB)throw Error('Preset XML de plus de 4 Mio');const bytes=await(await source.read(p)).arrayBuffer();abort(signal);const list=await inspectDecentPreset(decodePresetText(bytes),p.name);programs=list.length;notes=[...new Set(list.flatMap(x=>x.parsed.notices.filter(n=>n.name==='Version compatible du preset'&&x.parsed.buses).map(n=>n.text)))];}
  catch(e){if(e?.name==='AbortError')throw e;issue=e?.message||String(e||'Preset incompatible');}
  results.push({name:p.name,size:p.size,compatible:!issue,programs,issue,notes});onProgress(results.length/presets.length);await new Promise(r=>setTimeout(r,0));
 }
 return results;
}
export async function decentArchiveSource(file){
 const blob=file instanceof Blob||file.slice?file:file.blob?await file.blob():new Blob([await file.arrayBuffer()]);
 const archive=await openExternalZip(blob);
 if(archive.entries.some(e=>/(^|\/)pupitre-pack\.json$/.test(e.name)))return null;
 if(archive.entries.some(e=>/\.dspreset$/i.test(e.name)&&!/(^|\/)(\._|__MACOSX\/)/.test(e.name)))return archive;
 const nested=archive.entries.find(e=>/\.dslibrary$/i.test(e.name));if(nested)throw Error('Cette archive contient « '+nested.name+' ». Décompresse le ZIP, puis importe directement le fichier .dslibrary (avec tous les sons).');
 return null;
}
async function quota(bytes){
 const s=await navigator.storage?.estimate?.().catch(()=>null);
 if(s&&Number.isFinite(s.quota)&&Number.isFinite(s.usage)&&bytes+16*MiB>s.quota-s.usage)throw Error('Decent Sampler : stockage insuffisant pour '+(bytes/1073741824).toFixed(2)+' Gio de sons. Aucun instrument partiel installé.');
}
export async function installDecentStaged(file,onProgress=()=>{},options={},archive=null){
 const signal=options.signal;abort(signal);const reportProgress=importProgress(onProgress);
 const packaged=!/\.dspreset$/i.test(file.name);
 if(packaged&&!archive)archive=await decentArchiveSource(file);
 if(packaged&&!archive)throw Error('Decent Sampler : archive sans preset');
 if(!packaged&&file.size>4*MiB)throw Error('Decent Sampler : preset XML de plus de 4 Mio');
 let presets=packaged?archive.entries.filter(e=>/\.dspreset$/i.test(e.name)&&!/(^|\/)(\._|__MACOSX\/)/.test(e.name)).sort((a,b)=>a.name.localeCompare(b.name)):[{name:file.name,size:file.size}];
 if(options.decentPresets!==undefined){
  const wanted=options.decentPresets;
  if(!packaged||!Array.isArray(wanted)||!wanted.length||new Set(wanted).size!==wanted.length||wanted.some(n=>typeof n!=='string'||!presets.some(p=>p.name===n)))throw Error('Decent Sampler : sélection de presets invalide');
  presets=presets.filter(p=>wanted.includes(p.name));
 }
 if(!presets.length||presets.length>128)throw Error('Decent Sampler : archive sans preset ou plus de 128 presets');
 const entries=packaged?new Map(archive.entries.map(e=>[normalizePath(e.name),e])):null,lower=new Map();
 if(entries)for(const [path,e]of entries){const key=path.toLowerCase();lower.set(key,lower.has(key)?null:e);}
 const entryFor=path=>{if(entries.has(path))return entries.get(path);const e=lower.get(path.toLowerCase());if(!e)throw Error('Decent Sampler : '+(lower.has(path.toLowerCase())?'chemin ambigu ':'échantillon introuvable ')+path);return e;};
 const notices=[],programs=[],fingerprints=[],needed=new Set(),wavPaddingFiles=new Map();let regionCount=0;const sourcePresets=[];
 // Preflight every preset before copying any audio. Retain maps and hashes, never sample buffers.
 for(const preset of presets){
  abort(signal);if(preset.size>4*MiB)throw Error('Decent Sampler : preset XML de plus de 4 Mio : '+preset.name);
  const bytes=packaged?await(await archive.read(preset)).arrayBuffer():await file.arrayBuffer();
  const text=decodePresetText(bytes);
  sourcePresets.push({path:preset.name,sha256:await hex(bytes),text});
  // 3.26.18 : un preset à sélecteurs (articulations, micros) donne une variante statique par choix audible
  const list=await inspectDecentPreset(text,preset.name);
  const base=packaged?preset.name.split('/').slice(0,-1).join('/'):'',stem=preset.name.split('/').at(-1).replace(/\.dspreset$/i,'');
  for(const {parsed,variant} of list){
   const regions=parsed.regions.map(r=>({...r,samplePath:normalizePath(r.samplePath,base),originalPath:r.samplePath}));
   // 3.29.27 : couche allumable (case de l'auteur) dont les sons ne sont pas dans l'archive : retirée, le reste s'importe
   const optionalMissing=new Set();
   for(const r of regions){let key;try{key=packaged?entryFor(r.samplePath).name:r.samplePath;}catch(e){if(!r.optionalLayer)throw e;optionalMissing.add(r);continue;}needed.add(key);}
   if(optionalMissing.size){notices.push({name:preset.name+' · Couches',text:'Couches de l’auteur sans leurs sons dans l’archive, non importées : '+[...new Set([...optionalMissing].map(r=>r.layerName||'?'))].join(', ')+'.'});for(let k=regions.length-1;k>=0;k--)if(optionalMissing.has(regions[k]))regions.splice(k,1);}
   // 3.29.26 : salles du menu absentes de l'archive (édition gratuite) : retirées du menu au lieu de bloquer l'import
   if(packaged)(parsed.fx||[]).forEach((e,ei)=>{if(!e.irOptions)return;const avail=e.irOptions.filter(q=>{try{needed.add(entryFor(normalizePath(q.ir,base)).name);return true;}catch(_){return false;}});
    if(avail.length===e.irOptions.length)return;const gone=e.irOptions.filter(q=>!avail.includes(q)).map(q=>q.name);notices.push({name:preset.name+' · Réverbération',text:'Salles du menu absentes de l’archive, non proposées : '+gone.join(', ')+'.'});
    const ci=(parsed.controls||[]).findIndex(c=>c.kind==='choice'&&c.fx?.i===ei&&c.fx?.k==='irChoice');
    if(!avail.length){delete e.irOptions;if(ci>=0)parsed.controls.splice(ci,1);return;}
    if(!avail.some(q=>q.ir===e.ir))e.ir=avail[0].ir;e.irOptions=avail;
    if(ci>=0){const c=parsed.controls[ci];c.options=avail.map(q=>q.name);c.d=avail.findIndex(q=>q.ir===e.ir)/Math.max(1,avail.length-1);}});
   const pname=parsed.name==='Instrument Decent Sampler'?stem:parsed.name;
   programs.push({name:(variant?pname+' · '+variant:pname)+(parsed.polyphonic?' · polyphonique':''),fidelity:parsed.fidelity||null,buses:parsed.buses||null,regions,controls:parsed.controls||null,ui:parsed.ui||null,unsupportedCC:parsed.unsupportedCC||null,fx:parsed.fx||null,fxBase:base});
   if(variant===list[0].variant)notices.push(...parsed.notices.map(n=>({...n,name:preset.name+' · '+n.name})));
   regionCount+=regions.length;
  }
  fingerprints.push([preset.name,await hex(bytes)]);
 }
 if(packaged){let bytes=0;for(const path of needed){const e=entryFor(normalizePath(path));if(e.size>MAX_SAMPLE)throw Error('Decent Sampler : 128 Mio maximum par échantillon : '+e.name);bytes+=e.size;}await quota(bytes);
  for(const e of archive.entries)if(/(^|\/)(license|copying|readme|attribution)(\.(txt|md))?$/i.test(e.name)&&e.size<=65536&&notices.reduce((n,x)=>n+x.text.length,0)<262144)notices.push({name:e.name,text:await(await archive.read(e)).text()});
 }else if(!file.resolveSample)throw Error('Decent Sampler : choisir le dossier complet avec les échantillons');
 const name=file.name.replace(/\.(zip|dslibrary|dspreset)$/i,'');
 // 3.29.28 : mêmes presets qu'une banque déjà installée : mise à jour de celle-ci (mêmes instruments, projets intacts)
 const sig=sourcePresets.map(p=>p.sha256).sort().join(','),same=installedPacks().filter(p=>p.externalType==='decent'&&decentSignature(p)===sig),prior=options.replaceId?installedPacks().find(p=>p.id===options.replaceId):same.find(decentOutdated)||same[0];
 if(options.replaceId&&!prior)throw Error('Banque à mettre à jour introuvable');
 if(options.replaceId&&decentSignature(prior)!==sig)throw Error('Ce fichier ne contient pas les mêmes presets que « '+(prior.nom||prior.id)+' ». Choisis le fichier d’origine de cette banque.');
 if(prior&&!options.replaceId&&options.skipExisting&&!options.update&&!decentOutdated(prior))return {skipped:true,kind:'duplicate',reason:'Banque Decent déjà importée et à jour',meta:prior,programs:0};
 const files={};
 const result=await installStagedBank(async({id,stage,aborted})=>{
  const seen=new Map(),manifest={},instruments=[];let done=0;
  for(let p=0;p<programs.length;p++){
   const program=programs[p],ident=id+'_i'+p,regions=[];let bytes=0;
   for(let i=0;i<program.regions.length;i++){
    aborted();const original=program.regions[i],path=packaged?entryFor(original.samplePath).name:original.samplePath,key=ident+'/r'+i;let saved=seen.get(path),stored;
    if(saved)stored=await stage(key,null,saved.key);
    else{
     let blob;try{blob=asBlob(packaged?await archive.read(entryFor(original.samplePath)):await (file.resolveSampleBlob||file.resolveSample)(original.originalPath));}catch(e){if(!original.optionalLayer||e.name==='AbortError')throw e;notices.push({name:program.name+' · Couches',text:'Son absent d’une couche allumable, zone retirée : '+original.originalPath});continue;}aborted();
     if(blob.size>MAX_SAMPLE)throw Error('Decent Sampler : 128 Mio maximum par échantillon : '+path);
     // AIFF PCM remains a lossless conversion, one file at a time, as in the old importer.
     if(/\.aiff?$/i.test(path)){const source=await blob.arrayBuffer(),converted=aiffToWav(source);if(!converted)throw Error('AIFF PCM requis : '+path);notices.push({name:'Conversion AIFF sans perte',text:JSON.stringify({source:path,sourceSHA256:await hex(source),conversion:converted.conversion,format:converted.source})});blob=new Blob([converted.bytes]);}
     let info;try{info=await externalWaveInfo(blob);}catch(e){e.audioIssue={preset:program.name,path,bytes:blob.size,format:e.waveFormat||null,data:e.waveData||null};e.message=path+' : '+e.message;throw e;}if(info.frames/info.sampleRate>600)throw Error('Decent Sampler : dix minutes maximum par échantillon : '+path);
     if(info.dataPadding)wavPaddingFiles.set(path,{declaredDataSize:info.declaredDataSize,frames:info.frames});
     stored=await stage(key,blob);saved={key,info,size:blob.size};seen.set(path,saved);fingerprints.push([path,stored.sha]);bytes+=blob.size;if(Object.keys(files).length<20000)files[normalizePath(path)]=key;
    }
    const info=saved.info,r={...original,id:'r'+i,file:ident+'/r'+i+'.'+info.format,frames:info.frames,sampleRate:info.sampleRate,channels:info.channels,bitDepth:info.bitDepth,sha256:stored.sha,...(info.dataPadding?{wavPadding:info.dataPadding}:{})};
    delete r.samplePath;delete r.originalPath;delete r.decentImport;
    r.sampleDelay=(r.sampleDelay||0)+(r.sampleDelayFrames||0)/info.sampleRate;delete r.sampleDelayFrames;
    if(r.loopMode.startsWith('loop_')){r.loopStart??=info.loopStart??0;r.loopEnd??=info.loopEnd??info.frames;}
    if(r.loopStart==null&&info.loopStart!=null){r.loopStart=info.loopStart;r.loopEnd=info.loopEnd;if(!r.loopExplicit)r.loopMode='loop_continuous';}
    // 3.26.13 : comme Decent Sampler, les bornes écrites au-delà du fichier (export Kontakt : end = longueur, ou une
    // image de plus) sont ramenées à la fin réelle de l'échantillon au lieu de refuser toute la banque.
    if(Number.isInteger(r.end)&&r.end>info.frames)r.end=info.frames;if(Number.isInteger(r.end)&&r.end<=(r.offset||0))r.end=null;
    if(r.offset>=info.frames)throw Error('Decent Sampler : début de lecture après la fin du fichier '+path);
    if(r.loopMode.startsWith('loop_')){const last=r.end??info.frames;if(r.loopEnd>last)r.loopEnd=last;if(r.loopStart<(r.offset||0))r.loopStart=r.offset||0;if(!(r.loopEnd>r.loopStart)){r.loopMode='no_loop';r.loopStart=null;r.loopEnd=null;}}
    if(r.loopMode==='no_loop')r.loopCrossfade=0;
    regions.push(r);done++;await reportProgress(done,regionCount);
   }
   const keys=[...new Set(regions.map(r=>r.root))].sort((a,b)=>a-b),lo=regions.reduce((v,r)=>Math.min(v,r.lokey),127),hi=regions.reduce((v,r)=>Math.max(v,r.hikey),0); // avant les régions __ir
   // 3.26.19 : réponses impulsionnelles des effets de la banque, gardées comme régions muettes (art « __ir »)
   let dfx=null;
   if(program.fx){const chain=[];let k=0;
    const saveIR=async path=>{
     const irPath=packaged?normalizePath(path,program.fxBase):path,key=ident+'/r'+(program.regions.length+k++);aborted();
     let saved=seen.get('ir:'+irPath),stored;
     if(saved)stored=await stage(key,null,saved.key);
     else{
      let blob;try{blob=asBlob(packaged?await archive.read(entryFor(irPath)):await(file.resolveSampleBlob||file.resolveSample)(path));}catch(err){const missing=Error('Réponse impulsionnelle de la banque absente : '+irPath);missing.irMissing=true;throw missing;}
      if(/\.aiff?$/i.test(irPath)){const conv=aiffToWav(await blob.arrayBuffer());if(!conv)throw Error('Réponse AIFF non prise en charge : '+irPath);blob=new Blob([conv.bytes]);}
      if(blob.size>32*1048576)throw Error('Réponse impulsionnelle de plus de 32 Mio : '+irPath);
      const info=await externalWaveInfo(blob);if(info.dataPadding)wavPaddingFiles.set(irPath,{declaredDataSize:info.declaredDataSize,frames:info.frames});stored=await stage(key,blob);saved={key,info,size:blob.size};seen.set('ir:'+irPath,saved);fingerprints.push([irPath,stored.sha]);bytes+=blob.size;files[normalizePath(irPath)]=key;
     }
     const info=saved.info,irId=key.split('/').at(-1);
     regions.push({id:irId,file:ident+'/'+irId+'.'+info.format,frames:info.frames,sampleRate:info.sampleRate,channels:info.channels,bitDepth:info.bitDepth,sha256:stored.sha,root:0,lokey:0,hikey:0,lovel:0,hivel:0,art:'__ir',seq:1,attack:.001,release:.05,hold:0,decay:0,delay:0,sustain:1,tune:0,volume:0,pan:0,offset:0,end:null,loopMode:'one_shot',loopStart:0,loopEnd:0});return irId;
    };
    for(const e of program.fx){if(e.type!=='conv'){chain.push(e);continue;}
     // Older, generic imports keep their established missing-IR fallback. An
     // authored menu must be complete, or fail visibly before publishing a pack.
     if(e.irOptions){const options=[],missing=[];let index=-1;for(const q of e.irOptions){try{options.push({name:q.name,irId:await saveIR(q.ir)});if(q.ir===e.ir)index=options.length-1;}catch(error){if(error.name==='AbortError'||!error.irMissing)throw error;missing.push(q.name);}}
      // 3.29.26 : salle du menu absente du dossier (édition gratuite) : les autres restent proposées
      if(missing.length)notices.push({name:'Réverbération',text:'Salles du menu absentes du dossier, non proposées : '+missing.join(', ')+'.'});
      const ctl=(program.controls||[]).find(c=>c.kind==='choice'&&c.fx?.i===chain.length&&c.fx?.k==='irChoice');if(missing.length&&ctl){if(options.length){ctl.options=options.map(o=>o.name);ctl.d=Math.max(0,index)/Math.max(1,options.length-1);}else program.controls=program.controls.filter(c=>c!==ctl);}
      if(!options.length)chain.push({type:'other',name:'convolution'});else chain.push({type:'conv',mix:e.mix,irId:options[Math.max(0,index)].irId,irOptions:options,...(e.send!=null?{send:e.send}:{})});}
     else{try{chain.push({type:'conv',mix:e.mix,irId:await saveIR(e.ir),...(e.send!=null?{send:e.send}:{})});}catch(error){if(error.name==='AbortError'||!error.irMissing)throw error;chain.push({type:'other',name:'convolution'});notices.push({name:'Réverbération',text:error.message});}}
    }
    if(program.buses||chain.some(e=>e.type!=='other'))dfx={version:1,chain,...(chain.some(e=>e.irOptions)?{preserveAuthorIR:true}:{}),...(program.buses?{buses:program.buses}:{})};}
   // 3.29.27 : interface de l'auteur, avec sa couverture réduite (960 px) gardée dans la description de la banque
   let ui=program.ui?{...program.ui}:null;
   if(ui){ui.controls=ui.controls.filter(q=>(program.controls||[]).some(c=>c.id===q.id));if(!ui.controls.length)ui=null;}
   if(ui?.bgImage){const path=ui.bgImage;delete ui.bgImage;try{const blob=asBlob(packaged?await archive.read(entryFor(normalizePath(path,program.fxBase))):await(file.resolveSampleBlob||file.resolveSample)(path));const cover=blob.size<=16*MiB?await coverThumb(blob):null;if(cover)ui.cover=cover;}catch(e){if(e.name==='AbortError')throw e;}}
   manifest[ident]={reader:{version:1,format:'decent'},bytes,keys,regions,mapped:true,...(regions.some(r=>r.trigger==='release'||r.trigger==='release_key')?{releaseTriggerVersion:1}:{}),...(dfx?{dfx}:{}),defaultArt:regions[0].art,format:'mixed',maxTranspose:127,source:file.name,license:'Import utilisateur — consulter la licence de la banque',profile:{kind:'ring',att:.001,rel:.05,lvl:.55}};
   instruments.push({id:ident,sample:ident,nom:program.name,court:program.name.slice(0,12),fam:'rares',cinematic:'Sound Design',range:[lo,hi],comfort:[lo,hi],weight:1,preset:'piano',gm:0,pan:0,arts:[],source:file.name,license:manifest[ident].license,role:'Import personnel Decent Sampler ; cartographie statique compatible, détails dans Source · qualité',...(program.controls?{controls:program.controls}:{}),...(program.unsupportedCC?{unsupportedCC:program.unsupportedCC}:{}),...(program.fidelity?{fidelity:program.fidelity}:{}),...(ui?{ui}:{})});
  }
  if(wavPaddingFiles.size)notices.push({name:'Compatibilité WAV 24 bits',text:wavPaddingFiles.size+' fichier(s) avec un octet nul final inclus dans la longueur déclarée du bloc audio. Octet de remplissage ignoré à la lecture ; tous les échantillons complets et les fichiers originaux conservés sans réencodage. Fichiers : '+[...wavPaddingFiles.keys()].slice(0,32).join(' ; ')+(wavPaddingFiles.size>32?' ; …':'')});
  const sourceHash=await hex(new TextEncoder().encode(JSON.stringify(fingerprints.sort((a,b)=>a[0].localeCompare(b[0])))));
  return{id,nom:name,sourceHash,decentSource:{version:1,presets:sourcePresets,files,reader:DECENT_READER},externalType:'decent',format:'pupitre-pack',version:3,minimumEngine:'3.29.24',notices,instruments,manifest,description:'Import personnel : sons copiés un par un, sans réduction des nuances ni des prises. Les droits restent ceux de la banque originale.'};
 },onProgress,signal,{replace:prior?.id||null});
 return{...result,programs:result.skipped?0:programs.length};
}

// 3.29.27 : image de fond de l'interface Decent, réduite et ré-encodée (aucun fichier d'image gardé tel quel)
async function coverThumb(blob){
 if(typeof createImageBitmap!=='function')return null;
 const bmp=await createImageBitmap(blob),scale=Math.min(1,960/bmp.width),w=Math.max(1,Math.round(bmp.width*scale)),h=Math.max(1,Math.round(bmp.height*scale));
 const c=typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(w,h):Object.assign(document.createElement('canvas'),{width:w,height:h}),g=c.getContext('2d');
 g.fillStyle='#000';g.fillRect(0,0,w,h);g.drawImage(bmp,0,0,w,h);bmp.close?.();
 const out=c.convertToBlob?await c.convertToBlob({type:'image/jpeg',quality:.8}):await new Promise(r=>c.toBlob(r,'image/jpeg',.8));
 if(!out||out.size>500000)return null;
 const bytes=new Uint8Array(await out.arrayBuffer());let bin='';for(let i=0;i<bytes.length;i+=32768)bin+=String.fromCharCode(...bytes.subarray(i,i+32768));
 return 'data:image/jpeg;base64,'+btoa(bin);
}

// 3.29.28 : mise à jour sans le fichier d'origine : presets gardés dans la banque et sons déjà copiés relus sur place
export async function storedDecentArchive(pack){
 const files=pack.decentSource?.files;if(!files)throw Error('Banque importée avant la 3.29.28 : choisis son fichier ou rescanne son dossier pour la mettre à jour.');
 const entries=[];
 for(const p of pack.decentSource.presets)entries.push({name:p.path,size:p.text.length,text:p.text});
 for(const [path,key] of Object.entries(files)){const [name,k]=key.split('/');const data=await packFile(pack.id,name,k);if(data==null)continue;const blob=data instanceof Blob?data:new Blob([data]);entries.push({name:path,size:blob.size,blob});}
 return {entries,read:async e=>e.blob||new Blob([e.text])};
}
// 3.29.28 : banque importée avant la table des sons : la correspondance « chemin → son copié » est retrouvée en relisant
// ses presets. Chaque son est reconnu par les zones où il sert (note de base, tessiture, vélocités, prise, déclenchement,
// réglages de lecture), puis départagé par les réglages de sa couche (volume, enveloppe) ; chaque son copié ne sert qu'à
// un seul chemin, sauf copie exacte. Un chemin sans correspondance sûre : sa couche allumable est laissée de côté ;
// pour une couche principale, rien n'est remplacé et Pupitre demande le fichier d'origine.
// (bornes de boucle et fin : complétées depuis le fichier à la copie ; volume : calcul de gain changé selon les versions)
const ZONE=['root','lokey','hikey','lovel','hivel','seq','trigger'],EXACT=['tune','pan','offset'],SCORE=['attack','decay','sustain','release','hold','delay','art'];
// commandes de la couche (fondus de couches CC1 : tables propres à chaque couche), sans leurs identifiants
const ctlSig=r=>JSON.stringify((r.ctl||[]).map(q=>[q.p,q.t||[q.lo,q.hi]]).map(x=>JSON.stringify(x)).sort());
const zoneOf=r=>ZONE.map(k=>k==='seq'?r.seq||1:k==='trigger'?r.trigger||'attack':r[k]).join('|');
const sameVal=(a,b)=>a===b||a==null&&b==null||Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1e-6;
export async function legacyDecentFiles(pack){
 const olds=new Map();// sha → {key, zones: Map(zone → [regions])}
 for(const I of pack.instruments){const e=pack.manifest[I.sample];if(!e?.regions)continue;
  for(const r of e.regions){if(r.art==='__ir'||!r.sha256)continue;let o=olds.get(r.sha256);if(!o){o={key:I.sample+'/'+r.id,zones:new Map()};olds.set(r.sha256,o);}const z=zoneOf(r);if(!o.zones.has(z))o.zones.set(z,[]);o.zones.get(z).push(r);}}
 const paths=new Map(),optional=new Set(),irs=new Map();// path → zones ; IR path → nom de salle
 for(const preset of pack.decentSource.presets){
  const base=preset.path.split('/').slice(0,-1).join('/');let list;try{list=await inspectDecentPreset(preset.text,preset.path);}catch(_){continue;}
  for(const {parsed} of list){
   for(const r of parsed.regions){const path=normalizePath(r.samplePath,base);let m=paths.get(path);if(!m){m=new Map();paths.set(path,m);}const z=zoneOf(r);if(!m.has(z))m.set(z,[]);m.get(z).push(r);if(r.optionalLayer)optional.add(path);}
   (parsed.fx||[]).forEach((e,i)=>{if(e.type!=='conv')return;if(e.ir)irs.set(normalizePath(e.ir,base),{i,name:(e.irOptions||[]).find(q=>q.ir===e.ir)?.name});for(const q of e.irOptions||[])irs.set(normalizePath(q.ir,base),{i,name:q.name});});
  }}
 const score=(zones,o)=>{let total=0;for(const [z,rs] of zones){const cand=o.zones.get(z);if(!cand)return -1;const r=rs[0];let best=-1;for(const c of cand){if(!EXACT.every(k=>sameVal(r[k],c[k])))continue;best=Math.max(best,SCORE.filter(k=>sameVal(r[k],c[k])).length+(sameVal(r.volume,c.volume)?.5:0)+(ctlSig(r)===ctlSig(c)?.25:0)+['end','loopStart','loopEnd'].filter(k=>r[k]!=null&&sameVal(r[k],c[k])).length*.25);}if(best<0)return -1;total+=best;}return total;};
 const order=new Map([...olds.keys()].map((k,i)=>[k,i])),files={},used=new Set();
 const cands=new Map();for(const [path,zones] of paths){const list=[];for(const [sha,o] of olds){const sc=score(zones,o);if(sc>=0)list.push({sha,sc,full:sc>=zones.size*SCORE.length});}list.sort((a,b)=>b.sc-a.sc||order.get(a.sha)-order.get(b.sha));cands.set(path,list);}
 // 1er passage, dans l'ordre du preset : correspondances complètes (zones et réglages de couche identiques)
 // (le meilleur candidat doit être seul en tête ; à égalité, seul un candidat encore libre départage ; sinon : jamais deviner.
 // Un son déjà attribué peut resservir : des fichiers au contenu identique n'ont été copiés qu'une fois.)
 const choose=list=>{if(!list.length)return null;const top=list.filter(x=>x.sc===list[0].sc);if(top.length===1)return top[0];const free=top.filter(x=>!used.has(x.sha));return free.length===1?free[0]:null;};
 for(const [path,list] of cands){const pick=choose(list.filter(x=>x.full));if(!pick)continue;files[path]=olds.get(pick.sha).key;used.add(pick.sha);}
 // 2e passage : couches principales seulement, meilleure correspondance partielle si elle est unique
 for(const [path,list] of cands){if(files[path]||optional.has(path))continue;const pick=choose(list);if(!pick)continue;files[path]=olds.get(pick.sha).key;used.add(pick.sha);}
 // réponses impulsionnelles : par nom de salle du menu, sinon dans l'ordre de la chaîne d'effets
 for(const I of pack.instruments){const e=pack.manifest[I.sample];const chain=e?.dfx?.chain||[];chain.filter(c=>c.type==='conv').forEach((c,k)=>{for(const [path,info] of irs){if(files[path])continue;const opt=info.name&&c.irOptions?.find(q=>q.name===info.name);const irId=opt?opt.irId:(!info.name&&!c.irOptions?c.irId:null);if(irId)files[path]=I.sample+'/'+irId;}});}
 const missing=[...paths.keys()].filter(p=>!files[p]&&!optional.has(p));
 return {files,missing,skippedLayers:[...paths.keys()].filter(p=>!files[p]&&optional.has(p)).length};
}
export async function updateDecentPack(pack,onProgress=()=>{},options={}){
 if(pack?.externalType==='decent'&&!pack.decentSource?.files&&pack.decentSource?.presets?.length){
  const legacy=await legacyDecentFiles(pack);
  if(legacy.missing.length)throw Error('Mise à jour automatique impossible pour « '+(pack.nom||pack.id)+' » : '+legacy.missing.length+' son(s) non reconnu(s) (ex. '+legacy.missing[0]+'). Choisis son fichier ou rescanne son dossier.');
  pack={...pack,decentSource:{...pack.decentSource,files:legacy.files}};
 }
 const archive=await storedDecentArchive(pack);
 return installDecentStaged({name:(pack.nom||'Banque')+'.zip',size:0},onProgress,{...options,replaceId:pack.id},archive);
}


