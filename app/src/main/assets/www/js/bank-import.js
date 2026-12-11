import {finalizeRegionBounds} from './import-region-bounds.js';
import {decentArchiveSource,installDecentStaged} from './decent-staged.js';
export {decentArchiveSource} from './decent-staged.js';
import {aiffToWav} from './aiff.js';
import { parseSfz, normalizePath, expandSfz, priorityOrder, repairSelection } from './sfz.js';
import { parseSf2 } from './sf2.js';
import { zipBlob } from './zip-write.js';
import { installPack,readZip,entryData,installedPacks } from './packs.js';
import { ART_INFO } from './instruments.js';
const hex=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
export function waveInfo(ab){
 const v=new DataView(ab),u=new Uint8Array(ab),t=a=>String.fromCharCode(...u.subarray(a,a+4));
 if(ab.byteLength>=42&&t(0)==='fLaC'){if((u[4]&127)!==0)throw Error('STREAMINFO FLAC manquant');const a=v.getUint32(18,false);return{format:'flac',sampleRate:a>>>12,channels:((a>>>9)&7)+1,bitDepth:((a>>>4)&31)+1,frames:(a&15)*4294967296+v.getUint32(22,false)};}
 if(ab.byteLength<12||t(0)!=='RIFF'||t(8)!=='WAVE')return null;
 let fmt=null,frames=null,dataAt=0,loop=null;
 for(let p=12;p+8<=ab.byteLength;){const n=t(p),len=v.getUint32(p+4,true),a=p+8;if(a+len>ab.byteLength)throw Error('WAV tronqué');if(n==='fmt '){if(len<16)throw Error('WAV fmt invalide');fmt={sampleRate:v.getUint32(a+4,true),channels:v.getUint16(a+2,true),bitDepth:v.getUint16(a+14,true),align:v.getUint16(a+12,true),encoding:v.getUint16(a,true)};}if(n==='data'){frames=len;dataAt=a;}if(n==='smpl'&&len>=60&&v.getUint32(a+28,true)>0){const ls=v.getUint32(a+44,true),le=v.getUint32(a+48,true)+1;if(le>ls)loop={loopStart:ls,loopEnd:le};}p=a+len+(len&1);}
 if(!fmt||frames==null||!fmt.align||![1,3,65534].includes(fmt.encoding))throw Error('WAV PCM/float requis');
 const rem=frames%fmt.align;if(rem){if(fmt.align===3&&rem===1&&u[dataAt+frames-1]===0)frames-=1;else throw Error('WAV data non aligné');}
 const nFrames=frames/fmt.align;if(loop&&loop.loopEnd>nFrames)loop=loop.loopStart<nFrames?{loopStart:loop.loopStart,loopEnd:nFrames}:null;
 return {...fmt,format:'wav',frames:nFrames,...loop};
}
export async function makeForeignPack({name,id,programs,resolve,sourceHash,sourceName,notices=[],sf2Presets=null}){
 const manifest={},instruments=[],entries=[],seen=new Map();let total=0;
 for(let p=0;p<programs.length;p++){
  const pr=programs[p],ident=pr.sf2Index!==undefined?'pk_sf2_'+sourceHash.slice(0,20)+'_'+pr.sf2Index:'pk_'+id+(programs.length>1?'_'+p:''),regions=[];
  for(let i=0;i<pr.regions.length;i++){
   const original=pr.regions[i],key=original.samplePath??[original.sampleID,original.startSample,original.endSample].join(':'),existing=seen.get(key);
   let data,info;
   if(existing){({data,info}=existing);}else{
    data=await resolve(original);if(data instanceof Blob)data=await data.arrayBuffer();if(!(data instanceof ArrayBuffer))throw Error('Échantillon absent : '+key);total+=data.byteLength;if(total>390*1048576)throw Error('Import : 390 Mio de sons maximum');
    const converted=aiffToWav(data);if(converted){const sourceDigest=await hex(data);data=converted.bytes;notices.push({name:'Conversion AIFF sans perte',text:JSON.stringify({source:key,sourceSHA256:sourceDigest,conversion:converted.conversion,format:converted.source})});}
    info=waveInfo(data);
    if(!info)throw Error('Échantillon : WAV PCM/float, AIFF PCM ou FLAC requis');
    if(info.format==='flac'&&![16,24].includes(info.bitDepth))throw Error('FLAC : précision 16 ou 24 bits requise par le lecteur vérifié');
    // FLAC permits total_samples=0 for streamed encoders: read its actual duration
    // with a native-rate decoder, while retaining the original compressed bytes.
    if(info.format==='flac'&&!info.frames){const decoder=new OfflineAudioContext(info.channels,128,info.sampleRate),decoded=await decoder.decodeAudioData(data.slice(0));if(decoded.sampleRate!==info.sampleRate||decoded.numberOfChannels!==info.channels)throw Error('Métadonnées FLAC incohérentes');info.frames=decoded.length;}
    seen.set(key,{data,info,path:ident+'/r'+i+'.'+info.format});
   }
   if(info.channels>2||info.frames/info.sampleRate>600)throw Error('Échantillon : mono/stéréo, dix minutes maximum');
   const r={...original,id:'r'+i,file:seen.get(key).path,sampleRate:info.sampleRate,channels:info.channels,bitDepth:info.bitDepth,sha256:await hex(data)};
   delete r.samplePath;delete r.startSample;delete r.endSample;
   if(r.decentImport){r.sampleDelay=(r.sampleDelay||0)+(r.sampleDelayFrames||0)/info.sampleRate;delete r.sampleDelayFrames;delete r.decentImport;if(r.sampleDelay>60)throw Error('Decent Sampler : délai maximal de 60 secondes');if(r.loopMode.startsWith('loop_')){r.loopStart??=info.loopStart??0;r.loopEnd??=info.loopEnd??info.frames;}}
   if(r.loopStart==null&&info.loopStart!=null){r.loopStart=info.loopStart;r.loopEnd=info.loopEnd;if(!r.loopExplicit)r.loopMode='loop_continuous';}
   finalizeRegionBounds(r,info,key,notices);
   r.frames=info.frames;regions.push(r);if(!existing)entries.push({name:'samples/'+r.file,data});
  }
  const keys=[...new Set(regions.map(r=>r.root))].sort((a,b)=>a-b),lo=Math.min(...regions.map(r=>r.lokey)),hi=Math.max(...regions.map(r=>r.hikey)),arts=[...new Set(regions.map(r=>r.art))].filter(x=>x!=='sus');
  for(const art of arts)if(!ART_INFO[art])ART_INFO[art]={nom:'Keyswitch '+art.slice(3),aide:'Articulation enregistrée définie dans la banque importée.',sym:'KS'+art.slice(3),cat:'son'};
  manifest[ident]={reader:{version:1,format:sf2Presets?'sf2':'sfz'},bytes:entries.filter(e=>e.name.startsWith('samples/'+ident+'/')).reduce((n,e)=>n+(e.data.byteLength||e.data.size||0),0),keys,regions,mapped:true,...(!sf2Presets?{releaseImportComplete:true}:{}),...(regions.some(r=>r.trigger==='release'||r.trigger==='release_key')?{releaseTriggerVersion:1}:{}),defaultArt:regions.find(r=>r.keyswitch===r.swDefault&&r.keyswitch!==undefined)?.art||regions[0].art,format:'mixed',maxTranspose:127,source:sourceName,license:'Import utilisateur — consulter la licence de la banque',profile:{kind:'ring',att:.001,rel:.05,lvl:.55}};
  instruments.push({...(pr.controls?.length?{controls:pr.controls}:{}),id:ident,sample:ident,nom:pr.name||name,court:(pr.name||name).slice(0,12),fam:'rares',cinematic:'Sound Design',range:[lo,hi],comfort:[lo,hi],weight:1,preset:'piano',gm:pr.program||0,pan:0,arts,source:sourceName,license:manifest[ident].license,role:'Import personnel, cartographie convertie vers le lecteur de zones Pupitre ; compatibilité et licences dans Source · qualité'});
 }
 const meta={notices,...(sf2Presets?{externalType:'sf2',sf2Presets}:{}),format:'pupitre-pack',version:3,minimumEngine:'3.29.24',id:'pk_'+id,nom:name,sourceHash,instruments,manifest,description:'Import personnel : les droits d’utilisation restent ceux de la banque originale.'};
 entries.unshift({name:'pupitre-pack.json',data:JSON.stringify(meta)});entries.push({name:'IMPORT.json',data:JSON.stringify({source:sourceName,sha256:sourceHash,reader:'Pupitre SFZ/SF2/Decent core 3.14.0',redistribution:'Non accordée par cet import ; consulter la licence originale'})});
 return zipBlob(entries);
}
export async function installAnyBank(file,onProgress=()=>{},options={}){
 const lower=file.name.toLowerCase();if(!/\.(sfz|sf2|zip|dspreset|dslibrary)$/.test(lower))throw Error('ZIP Pupitre/SFZ/Decent, DSPRESET avec ses échantillons, ou SF2 requis. Kontakt et DSProduct protégés ne sont pas pris en charge');
 if(lower.endsWith('.dspreset'))return installDecentStaged(file,onProgress,options);
 if(!options._zip&&/\.(zip|dslibrary)$/i.test(lower)){const source=options.decentSource||await decentArchiveSource(file);if(source)return installDecentStaged(file,onProgress,options,source);if(lower.endsWith('.dslibrary'))throw Error('Decent Sampler : archive sans preset');}
 if(file.size>400*1048576)throw Error(lower.endsWith('.zip')?'Archive de plus de 400 Mio : décompresse-la dans un dossier (appli « Mes fichiers » → Extraire), puis scanne ce dossier. Les grosses banques SFZ sont alors allégées automatiquement.':'Banque : 400 Mio maximum');
 const ab=options._zip?options._zip.ab:await file.arrayBuffer();let sfzText=null,readInclude=null,resolve,sourceHash=options._zip?await hex(new TextEncoder().encode(options._zip.hash+':'+options.sfzEntry)):await hex(ab),programs,name=file.name.replace(/\.(sfz|sf2|zip)$/i,''),sourceName=file.name,notices=[],sf2Presets=null,sf2Prior=[];
 if(lower.endsWith('.zip')){
  const entries=options._zip?options._zip.entries:readZip(ab);if(entries.some(e=>/(^|\/)pupitre-pack.json$/.test(e.name)))return installPack({name:file.name,size:ab.byteLength,arrayBuffer:async()=>ab},onProgress,options);
  const all=entries.filter(e=>/\.sfz$/i.test(e.name));if(!all.length)throw Error('ZIP sans fichier SFZ, SF2 ni Decent Sampler');
  // 3.17.2 : un ZIP peut contenir plusieurs programmes SFZ (articulations, kits) et leurs fragments inclus :
  // chaque programme devient une banque ; les fichiers inclus par un autre ne sont pas importés seuls.
  let candidates=options.sfzEntry?all.filter(e=>e.name===options.sfzEntry):all;
  if(!options.sfzEntry&&all.length>1){
   const inc=new Set();for(const e of all){if(e.size>4*1048576)continue;const t=new TextDecoder().decode(await entryData(ab,e));for(const m of t.matchAll(/^\s*#include\s+"([^"]+)"/gm))inc.add(m[1].replace(/\\/g,'/').split('/').pop().toLowerCase());}
   const progs=all.filter(e=>!inc.has(e.name.split('/').pop().toLowerCase())).slice(0,64),results=[],errors=[];
   for(const e of progs){try{const r=await installAnyBank({name:file.name,size:file.size},()=>{},{...options,sfzEntry:e.name,_zip:{ab,entries,hash:sourceHash}});results.push(r);}catch(err){if(err.code!=='SFZ_FRAGMENT')errors.push(e.name.split('/').pop()+' : '+err.message);}onProgress((results.length+errors.length)/progs.length);}
   const ok=results.filter(r=>!r.skipped);
   if(!results.length)throw Error('Aucun programme SFZ importable dans ce ZIP. '+errors.slice(0,3).join(' | '));
   const ids=[...new Set(results.flatMap(r=>r.relatedBankIds||(r.meta?[r.meta.id]:[])))];
   if(!ok.length)return{...results[0],relatedBankIds:ids,programs:results.length,programErrors:errors};
   return{...ok[0],skipped:false,relatedBankIds:ids,programs:ok.length,programErrors:errors};
  }
  if(candidates.length!==1)throw Error('ZIP SFZ : programme introuvable');
  if(options.sfzEntry)name=name+' · '+options.sfzEntry.split('/').pop().replace(/\.sfz$/i,'');
  for(const entry of entries)if(/(^|\/)(license|copying|readme|attribution)(\.(txt|md))?$/i.test(entry.name)&&entry.size<=65536&&notices.reduce((n,x)=>n+x.text.length,0)<262144)notices.push({name:entry.name,text:new TextDecoder().decode(await entryData(ab,entry))});
  const f=candidates[0],base=f.name.split('/').slice(0,-1).join('/'),lookup=new Map(entries.map(e=>[normalizePath(e.name),e]));sfzText=new TextDecoder().decode(await entryData(ab,f));readInclude=async rel=>{const e=lookup.get(normalizePath(rel,base));if(!e)throw Error('SFZ : fichier inclus introuvable : '+rel);return new TextDecoder().decode(await entryData(ab,e));};resolve=async r=>{const path=normalizePath(r.samplePath,base),e=lookup.get(path);if(!e)throw Error('Échantillon introuvable : '+path);return entryData(ab,e);};
 }else if(lower.endsWith('.sfz')){sfzText=new TextDecoder().decode(ab);if(!file.resolveSample)throw Error('Choisis le dossier SFZ complet ou un ZIP contenant le SFZ et ses échantillons');readInclude=async rel=>{const b=await file.resolveSample(rel);return new TextDecoder().decode(b instanceof Blob?await b.arrayBuffer():b);};resolve=r=>file.resolveSample(r.samplePath);}
 let sfzReport=null;
 if(sfzText!==null){if(/^\s*#(?:include|define)/m.test(sfzText))sfzText=await expandSfz(sfzText,readInclude);const sfz=parseSfz(sfzText);name=sfz.name==='Instrument SFZ'?name:sfz.name;programs=[{name,regions:sfz.regions,controls:sfz.controls}];sfzReport={ignored:sfz.ignored,dropped:sfz.dropped,regions:sfz.regions.length};}
 else{const sf=parseSf2(ab);if(sf.copyright)notices.push({name:'SF2 copyright',text:sf.copyright.slice(0,65536)});
  sf2Prior=installedPacks().filter(p=>p.sourceHash===sourceHash&&p.externalType==='sf2');const taken=new Set(sf2Prior.flatMap(p=>p.sf2Presets||[]));
  sf2Presets=(options.presets||sf.presets.map((_,i)=>i)).filter(i=>!taken.has(i));
  if(!sf2Presets.length&&sf2Prior.length)return{skipped:true,reason:'Programmes SF2 déjà importés',meta:sf2Prior[0],relatedBankIds:sf2Prior.map(p=>p.id)};
  programs=sf2Presets.map(i=>({name:sf.presets[i]?.name,program:sf.presets[i]?.program,sf2Index:i,regions:sf.regions(i)}));resolve=r=>sf.wave(r);name=sf.name||name;
 }

 if(sfzText!==null){
  // 3.17.1 : budget de sons (tablette). Au-delà, la banque est allégée : régions prises par ordre d'importance
  // (une prise par note et nuance moyenne-forte d'abord, puis nuances extrêmes, intermédiaires, alternances).
  const BUDGET=options.sfzBudget||380*1048576,originals=new Map(),skipped=new Set(),fingerprints=[];let total=0,misses=0,reduced=false;const kept=[];
  for(const r of priorityOrder(programs[0].regions)){
   if(originals.has(r.samplePath)){kept.push(r);continue;}
   if(skipped.has(r.samplePath)||misses>40){reduced=true;continue;}
   const b=await resolve(r),data=b instanceof Blob?await b.arrayBuffer():b;
   if(total+data.byteLength>BUDGET){skipped.add(r.samplePath);reduced=true;misses++;continue;}
   misses=0;total+=data.byteLength;originals.set(r.samplePath,data);fingerprints.push([r.samplePath,await hex(data)]);kept.push(r);
  }
  if(!kept.length)throw Error('Import SFZ : aucun échantillon ne tient dans '+Math.round(BUDGET/1048576)+' Mio');
  const before=programs[0].regions.length;
  if(reduced&&programs[0].regions.some(r=>r.behavior))throw Error('SFZ : cette banque à couches ou contrôleurs dépasse le budget choisi. Import refusé pour ne pas retirer ses couches ni modifier ses fondus.');
  if(reduced)programs[0].regions=repairSelection(kept.sort((a,b)=>programs[0].regions.indexOf(a)-programs[0].regions.indexOf(b)));
  sourceHash=await hex(new TextEncoder().encode(sourceHash+JSON.stringify(fingerprints.sort())));resolve=r=>originals.get(r.samplePath);
  const d=sfzReport.dropped,lines=[];
  if(reduced)lines.push(`Banque allégée pour tenir dans ${Math.round(BUDGET/1048576)} Mio : ${programs[0].regions.length} régions gardées sur ${before} (une prise par note et les nuances principales d'abord ; nuances étirées pour couvrir tout le clavier).`);
  if(d.release)lines.push(`${d.release} sons de relâchement (trigger=release) non joués.`);
  if(d.ccOff||d.silent)lines.push(`${d.ccOff+d.silent} régions coupées par les réglages par défaut de la banque (micros, couches désactivées).`);
  if(sfzReport.ignored.length)lines.push('Paramètres ignorés (modulations, effets, étouffement…) : '+sfzReport.ignored.slice(0,40).join(', ')+(sfzReport.ignored.length>40?'…':''));
  if(lines.length)notices.push({name:'Import Pupitre (SFZ)',text:lines.join('\n')});
  options.onSfzReport?.({reduced,kept:programs[0].regions.length,before,bytes:total,...sfzReport});
 }
 const suffix=sf2Presets?(sf2Presets.length===1?'_p'+sf2Presets[0]:'_m'+(await hex(new TextEncoder().encode(JSON.stringify(sf2Presets)))).slice(0,4)):'';
 const archive=await makeForeignPack({name,id:'user_'+sourceHash.slice(0,24)+suffix,programs,resolve,sourceHash,sourceName,notices,sf2Presets});onProgress(.1);
 const result=await installPack({name:name+'.zip',size:archive.size,arrayBuffer:()=>archive.arrayBuffer()},p=>onProgress(.1+p*.9),options);if(sf2Presets)result.relatedBankIds=[...new Set([...sf2Prior.map(p=>p.id),result.meta.id])];return result;
}
export function folderSampleResolver(files,sfzFile,blob=false){
 const path=sfzFile.webkitRelativePath||sfzFile.name,base=path.split('/').slice(0,-1).join('/'),map=new Map(files.map(f=>[normalizePath(f.webkitRelativePath||f.name),f]));
 return async relative=>{const p=normalizePath(relative,base),exact=map.get(p),matches=exact?[exact]:[...map].filter(([k])=>k.toLowerCase()===p.toLowerCase()).map(([,f])=>f);if(matches.length>1)throw Error('Échantillon ambigu : '+p);const f=matches[0];if(!f)throw Error('Échantillon introuvable : '+p);return blob?f:f.arrayBuffer();};
}



