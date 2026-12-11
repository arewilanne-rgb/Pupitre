import {h,sheet,toast,haptic} from './ui.js';
import {state,updateSettings} from './state.js';
import {installAnyBank} from './bank-import.js';
import {chooseDecentContents} from './bank-import-ui.js';
import {openExternalZip} from './external-archive.js';
import {saveBlob} from './file-export.js';
import {APP_VERSION} from './version.js';

export function importErrorMessage(error){
 if(error?.name==='AbortError')return 'Import annulé : aucune banque partielle installée.';
 if(error?.name==='QuotaExceededError')return 'Stockage insuffisant pour copier cette banque. Libère de la place puis réessaie.';
 if(error?.name==='NotReadableError')return 'Le fichier choisi ne peut pas être lu. Copie-le dans Téléchargements sur la tablette puis réessaie.';
 return String(error?.message||error||'Erreur sans message : exporte le diagnostic pour identifier la cause.').slice(0,6000);
}
// Explicit export by the user: bounded preset/script text only, never audio or images.
export async function importDiagnostic(file,error,phase){
 const result={format:'pupitre-bank-import-diagnostic',version:1,appVersion:APP_VERSION,at:new Date().toISOString(),file:{name:file?.name||'',bytes:file?.size||0},phase,error:importErrorMessage(error),presetIssues:error?.presetIssues||[],...(error?.audioIssue?{audioIssue:error.audioIssue}:{}),texts:[],omitted:[]};
 const MAX=2*1048576;let total=0;
 const add=async(name,size,read)=>{if(size>1048576||total+size>MAX){result.omitted.push(name);return;}try{const text=await read();const bytes=new TextEncoder().encode(text).length;if(total+bytes>MAX){result.omitted.push(name);return;}total+=bytes;result.texts.push({name,text});}catch(e){result.texts.push({name,error:importErrorMessage(e)});}};
 try{
  if(/\.dspreset$/i.test(file?.name||''))await add(file.name,file.size,()=>file.text());
  else if(/\.(zip|dslibrary)$/i.test(file?.name||'')){
   const source=await openExternalZip(file);if(source){result.archiveEntries=source.entries.length;result.directory=source.entries.slice(0,512).map(e=>({name:e.name.slice(0,500),bytes:e.size}));if(source.entries.length>512)result.directoryTruncated=true;const bad=new Set((error?.presetIssues||[]).filter(p=>!p.compatible).map(p=>p.name));
    const entries=source.entries.filter(e=>/\.(dspreset|js)$/i.test(e.name)&&!/(^|\/)(\._|__MACOSX\/)/.test(e.name)).sort((a,b)=>Number(bad.has(b.name))-Number(bad.has(a.name))||a.name.localeCompare(b.name));
    for(const e of entries.slice(0,128))await add(e.name,e.size,async()=>await(await source.read(e)).text());
    if(entries.length>128)result.omitted.push('Autres textes : '+(entries.length-128));
   }
  }
 }catch(e){result.archiveError=importErrorMessage(e);}
 return result;
}
function showFailure(file,error,phase){
 sheet('Import impossible',body=>{
  const message=importErrorMessage(error),status=h('p',{class:'fine',role:'status'});
  body.append(h('p',{class:'sheet-text'},file.name),h('p',{class:'fine'},phase),h('p',{class:'sheet-text',role:'alert',style:{whiteSpace:'pre-wrap'}},message),h('p',{class:'fine'},'Les instruments déjà installés et tes projets sont conservés.'),
   h('button',{class:'btn primary',onclick:async e=>{const button=e.currentTarget;button.disabled=true;status.textContent='Préparation du diagnostic sans fichiers audio…';try{const report=await importDiagnostic(file,error,phase);await saveBlob(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}),'Pupitre-import-diagnostic.json','application/json');status.textContent='Diagnostic exporté : il contient les presets et scripts lisibles, sans les sons. Tu peux le joindre à la conversation.';}catch(e){status.textContent=importErrorMessage(e);}finally{button.disabled=false;}}},'Exporter le diagnostic sans audio'),status);
 });
}
export function bankImportPanel({chooseSf2=async()=>undefined,onInstalled=()=>{}}={}){
 let controller=null,disposed=false,phase='Lecture du fichier',current=null;
 const box=h('section',{class:'bank-import-panel'}),status=h('p',{class:'fine pack-status',role:'status','aria-live':'polite',style:{whiteSpace:'pre-wrap'}}),progress=h('progress',{max:'1',value:'0',style:{display:'none'},'aria-label':'Progression de l’import'});
 const input=h('input',{type:'file',accept:'.zip,.sf2,.dslibrary,.dspreset,application/zip,application/octet-stream',style:{display:'none'}});
 const start=h('button',{class:'btn primary',onclick:()=>input.click()},'Importer une banque');
 const cancel=h('button',{class:'btn small ghost',style:{display:'none'},onclick:()=>{controller?.abort();cancel.disabled=true;status.textContent='Annulation et nettoyage de la copie…';}},'Annuler l’import');
 const last=state.settings.lastBankImport;if(last?.message)status.textContent=last.kind==='running'?'Le précédent import de « '+last.name+' » n’a pas terminé. Étape : '+last.phase+'. Choisis de nouveau le fichier pour réessayer.':last.message;
 const record=(kind,message)=>{updateSettings(s=>{s.lastBankImport={at:new Date().toISOString(),name:current?.name||'',bytes:current?.size||0,phase,kind,message:message.slice(0,6000)};});status.textContent=message;};
 input.addEventListener('cancel',()=>{status.textContent='Aucun fichier sélectionné.';});
 input.addEventListener('change',async()=>{
  const file=input.files?.[0];if(!file){status.textContent='Aucun fichier sélectionné.';return;}
  current=file;controller=new AbortController();const signal=controller.signal;input.disabled=true;start.disabled=true;cancel.style.display='';cancel.disabled=false;progress.style.display='';progress.value=0;phase='Lecture du fichier';
  record('running','Lecture de « '+file.name+' »…');status.scrollIntoView({block:'nearest'});
  try{
   const presets=/\.sf2$/i.test(file.name)?await chooseSf2(file):undefined;if(presets===null||signal.aborted){record('cancelled','Import annulé.');return;}
   phase='Vérification des presets';record('running','Vérification de « '+file.name+' »…');
   const contents=await chooseDecentContents(file,{signal,onProgress:x=>{if(!signal.aborted){status.textContent='Vérification des presets : '+Math.round(x*100)+' %';progress.value=x;}}});
   if(contents===null||signal.aborted){record('cancelled','Import annulé.');return;}
   phase='Copie et installation';record('running','Copie de « '+file.name+' »…');progress.value=0;
   const result=await installAnyBank(file,x=>{if(!signal.aborted){status.textContent='Copie des sons : '+Math.round(x*100)+' %';progress.value=x;}},{presets,...contents,signal});
   // 3.29.35 : un réimport met à jour la banque déjà installée (même identité) : message clair dans chaque cas
   const message=result.unchanged?'Cette banque est déjà installée et à jour : rien à changer.':result.skipped?(result.reason||'Cette banque est déjà installée.'):result.updated?'« '+(result.meta.nom||result.meta.id)+' » mise à jour : '+result.meta.instruments.length+' instrument(s), projets et réglages conservés.':'« '+(result.meta.nom||result.meta.id)+' » ajoutée : '+result.meta.instruments.length+' instrument(s).';
   record('success',message);haptic('success');toast(message,'gold');
   if(result.reload){record('success',message+' Redémarrage de l’application…');setTimeout(()=>location.reload(),800);return;}
   if(!result.skipped&&!disposed)onInstalled(result);
  }catch(error){const message=importErrorMessage(error);record(signal.aborted?'cancelled':'error','Import de « '+file.name+' » : '+message);if(!signal.aborted)showFailure(file,error,phase);}
  finally{controller=null;input.disabled=false;input.value='';start.disabled=false;cancel.style.display='none';progress.style.display='none';}
 });
 box.append(status,progress,h('div',{class:'row-gap wrap'},start,cancel),input);
 box.dispose=()=>{disposed=true;controller?.abort();};return box;
}


