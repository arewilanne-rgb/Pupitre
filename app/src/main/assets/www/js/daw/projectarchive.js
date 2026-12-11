import {openExternalZip} from '../external-archive.js';
import {creditsForSong} from '../bank-credits.js';
import { zipBlob } from '../zip-write.js';
import { openZipBlob } from '../zip-blob.js';
import { installedPacks } from '../packs.js';
import { parseProject } from './projectfile.js';
import { getAsset,referencedAssets,restoreAssets,MAX_FILE } from './assets.js';
export function projectDependencies(project){
 const ids=new Set(project.song.tracks.flatMap(t=>[t.inst,t.variant||project.variants?.[t.inst],t.freeze?.original?.inst,t.freeze?.original?.variant].filter(Boolean)));
 const banks=installedPacks().filter(p=>p.instruments.some(i=>ids.has(i.id))).map(p=>({id:p.id,name:p.nom,contentHash:p.contentHash||null,instruments:p.instruments.filter(i=>ids.has(i.id)).map(i=>i.id),sources:[...new Set(Object.values(p.manifest).map(e=>e.source).filter(Boolean))],licenses:[...new Set(Object.values(p.manifest).map(e=>e.license).filter(Boolean))],attribution:p.attribution||null}));
 const covered=new Set(banks.flatMap(p=>p.instruments));for(const id of ids)if(/^pk_/.test(id)&&!covered.has(id))banks.push({id:null,name:id,instruments:[id],contentHash:null,sources:[],licenses:[]});return banks;
}
export async function projectArchive(project,onProgress=()=>{}){
 const ids=referencedAssets(project.song),assets=[],entries=[];let total=0;
 for(let i=0;i<ids.length;i++){const a=await getAsset(ids[i]);if(!a)throw Error('Son manquant : '+ids[i]);const path='audio/'+a.id+'.bin';total+=a.bytes.byteLength;if(total>900*1048576)throw Error('Archive : 900 Mio de médias maximum');assets.push({id:a.id,path,name:a.name,mime:a.mime});entries.push({name:path,data:new Blob([a.bytes])});onProgress((i+1)/Math.max(1,ids.length)*.8);}
 const credits=creditsForSong(project.song,project.variants);if(credits)entries.push({name:'ATTRIBUTION.txt',data:credits});
 const document={format:'pupitre-archive',version:1,project,assets,banks:projectDependencies(project)};entries.unshift({name:'pupitre-project.json',data:JSON.stringify(document)});entries.push({name:'LISEZMOI.txt',data:'Projet Pupitre portable. Les fichiers audio personnels sont inclus sans conversion. Les banques d’instruments restent externes ; leurs identifiants, origines et licences figurent dans pupitre-project.json. Ouvrir avec Pupitre 3.11 ou ultérieur.'});const blob=await zipBlob(entries);onProgress(1);return blob;
}
export async function readProjectArchive(file,context){
 const source=file instanceof Blob||file.slice?file:file.blob?await file.blob():new Blob([await file.arrayBuffer()]);
 const directory=await openExternalZip(source);if(!directory.entries.some(e=>/(^|\/)pupitre-project\.json$/.test(e.name)))return null;
 const zip=await openZipBlob(file,{maxEntries:60000}),entry=[...zip.entries.keys()].find(n=>/(^|\/)pupitre-project.json$/.test(n));if(!entry)return null;
 const root=entry.slice(0,-'pupitre-project.json'.length),data=JSON.parse(new TextDecoder().decode(await zip.read(entry,20*1048576)));
 if(data.format!=='pupitre-archive'||data.version!==1||!Array.isArray(data.assets)||data.assets.length>512||!Array.isArray(data.banks)||data.banks.length>128)throw Error('Archive de projet invalide');
 const project=parseProject(JSON.stringify({format:'pupitre-project',version:2,project:data.project})),ids=referencedAssets(project.song),seen=new Set(),records=[];
 for(const a of data.assets){if(!ids.includes(a.id)||seen.has(a.id)||a.path!=='audio/'+a.id+'.bin')throw Error('Média inattendu dans le projet');seen.add(a.id);records.push({id:a.id,name:String(a.name||'Son'),mime:String(a.mime||''),bytes:await zip.read(root+a.path,MAX_FILE)});}
 if(ids.some(id=>!seen.has(id)))throw Error('Média absent de l’archive');
 await restoreAssets(records,context,metas=>{for(const t of project.song.tracks)for(const c of t.clips)if(c.audio){const a=metas.find(x=>x.id===c.audio.assetId);if(!a||Math.abs(a.duration-c.audio.sourceDuration)>.05||c.audio.offset+c.audio.duration>a.duration+.00001)throw Error('Découpe audio invalide');}});
 const installed=installedPacks(),present=b=>installed.some(p=>(b.id?p.id===b.id:(b.instruments||[]).every(id=>p.instruments.some(i=>i.id===id)))&&(!b.contentHash||p.contentHash===b.contentHash));
 const relinked=relinkBanks(project,data.banks.filter(b=>!present(b)),installed);
 const missing=data.banks.filter(b=>!present(b)&&!relinked.banks.includes(b));
 return{project,dependencies:data.banks,missing,relinked:relinked.count};
}

// 3.29.37 : une banque importée reçoit un identifiant tiré au hasard sur chaque appareil. Un projet venu d'un autre
// appareil retrouve ses instruments dans la banque installée de même contenu (contentHash), sinon de même nom et de
// même source ; l'instrument garde son rang dans la banque (suffixe _iN).
export function relinkBanks(project,deps,installed=installedPacks()){
 const map=new Map(),banks=[];
 for(const b of deps){if(!b?.id||!Array.isArray(b.instruments))continue;
  const sameSource=p=>(b.sources||[]).length&&Object.values(p.manifest||{}).some(e=>(b.sources||[]).includes(e.source));
  const target=(b.contentHash&&installed.find(p=>p.contentHash===b.contentHash))||installed.find(p=>p.nom===b.name&&sameSource(p));if(!target)continue;
  const pairs=b.instruments.map(id=>[id,id.startsWith(b.id)?target.id+id.slice(b.id.length):null]);
  if(!pairs.every(([,to])=>to&&target.instruments.some(i=>i.id===to)))continue;
  for(const [from,to] of pairs)map.set(from,to);banks.push(b);}
 if(!map.size)return{count:0,banks};
 const m=id=>map.get(id)||id,fix=t=>{if(!t)return;t.inst=m(t.inst);if(t.variant)t.variant=m(t.variant);if(t.instCtl?.inst)t.instCtl.inst=m(t.instCtl.inst);if(t.liveCurves?.inst)t.liveCurves.inst=m(t.liveCurves.inst);if(t.freeze?.original)fix(t.freeze.original);};
 for(const t of project.song?.tracks||[])fix(t);
 if(project.variants)project.variants=Object.fromEntries(Object.entries(project.variants).map(([k,v])=>[m(k),m(v)]));
 return{count:map.size,banks};
}


