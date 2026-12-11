import { state, importBackup, GENERIC_NAMES, randomName } from './state.js';
import { parseBundle } from './daw/projectbundle.js';
import { referencedAssets } from './daw/assets.js';
import { ensureAudio } from './audio.js';

function stable(value) {
 if(Array.isArray(value))return value.map(stable);
 if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,stable(value[k])]));
 return value;
}
export async function projectFingerprint(project){
 const copy={...project};for(const k of ['uid','saved','created','name','sourceUid','scanFingerprint'])delete copy[k];
 const bytes=new TextEncoder().encode(JSON.stringify(stable(copy))),digest=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
}
export async function importDiscoveredProject(file,context={}) {
 if(file.size>160*1048576)throw Error('Projet ou sauvegarde trop volumineux (160 Mo maximum)');
 const text=await file.text();if(text.length>160*1048576)throw Error('Fichier projet trop volumineux');
 let data;try{data=JSON.parse(text);}catch(_){throw Error('Fichier JSON illisible');}
 if(!['pupitre-project','pupitre-backup'].includes(data?.format))return {added:0,skipped:0,reason:'Ce JSON n’est pas un projet Pupitre'};
 if(data.format==='pupitre-backup'&&data.version!==1)throw Error('Version de sauvegarde non prise en charge');
 const candidates=data.format==='pupitre-project'?[{project:data.project,bundle:data}]:[data.project,...(Array.isArray(data.carnet)?data.carnet:[])].filter(Boolean).slice(0,501).map(project=>({project,bundle:{format:'pupitre-project',version:2,project,assets:(data.assets||[]).filter(a=>referencedAssets(project.song).includes(a.id))}}));
 await projectSeen(context);
 const have=context.have;
 let added=0,skipped=0;const errors=[],references=[];
 for(const c of candidates){try{
  if(!c.project?.song)throw Error('Projet incomplet');
  const fingerprint=await projectFingerprint(c.project);references.push(fingerprint);
  if(have.has(fingerprint)){skipped++;continue;}
  const parsed=await parseBundle(JSON.stringify(c.bundle),ensureAudio());
  // A changed project with the same old UID becomes a separate recoverable version.
  // 3.16.2 : nom générique ou déjà pris → nom du fichier (projet seul) ou nom daté (sauvegarde complète)
  const taken=new Set(state.carnet.map(x=>x.name));
  if(!parsed.name||GENERIC_NAMES.includes(parsed.name)||taken.has(parsed.name)){const base=String(file.name||'').replace(/\.(pupitre\.)?(json|zip)$/i,'').replace(/[_-]+/g,' ').trim();parsed.name=(data.format==='pupitre-project'&&base&&!/^(export|projet|morceau|pupitre|sauvegarde|backup)\b/i.test(base)&&!taken.has(base.slice(0,40))?base:randomName()).slice(0,40);}
  const originalUid=parsed.uid;parsed.uid='scan_'+fingerprint.slice(0,48);parsed.sourceUid=originalUid||null;parsed.scanFingerprint=fingerprint;
  const n=importBackup([parsed]);added+=n;skipped+=n?0:1;have.add(fingerprint);have.add(await projectFingerprint(parsed));
 }catch(e){errors.push((c.project?.name?String(c.project.name).slice(0,40)+' : ':'')+e.message);}}
 return {added,skipped,errors,references};
}

export async function projectSeen(context={}){if(!context.have){const have=new Set();for(const p of [state.project,...state.carnet]){have.add(await projectFingerprint(p));if(p.scanFingerprint)have.add(p.scanFingerprint);}context.have=have;}return context.have;}
export async function importArchivedProject(result,context={}){const have=await projectSeen(context),fingerprint=await projectFingerprint(result.project);if(have.has(fingerprint))return{added:0,skipped:1,errors:[],references:[fingerprint]};const p=result.project,original=p.uid;p.uid='scan_'+fingerprint.slice(0,48);p.sourceUid=original||null;p.scanFingerprint=fingerprint;const added=importBackup([p]);have.add(fingerprint);have.add(await projectFingerprint(p));return{added,skipped:added?0:1,errors:[],references:[fingerprint]};}


