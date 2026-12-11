import {APP_VERSION} from './version.js';
import {fetchRelated,caseHint} from './related-path.js';
import {saveBlob} from './file-export.js';
import { installAnyBank,folderSampleResolver,decentArchiveSource } from './bank-import.js';
import {readProjectArchive} from './daw/projectarchive.js';
import {ensureAudio} from './audio.js';
import {unchangedSource,rememberSource} from './scan-index.js';
import { importDiscoveredProject,importArchivedProject,projectSeen } from './project-scan.js';
import { h, sheet, toast, bridge } from './ui.js';
import { state, updateSettings } from './state.js';
import { transport } from './audio.js';
let busy=false,pending=false,stopRequested=false,activeSession=null,aggregate=null,projectContext=null,lastProgress=0,forceFull=false,updateBanks=false;
const emptyReport=()=>({banksAdded:0,projectsAdded:0,duplicates:0,versions:0,unchanged:0,unsupported:0,errors:[],items:[],errorCount:0});
function mergeReport(target,part){
 for(const key of ['banksAdded','banksUpdated','projectsAdded','duplicates','versions','unchanged','unsupported'])target[key]=(target[key]||0)+(part[key]||0);
 target.errorCount+=part.errors?.length||0;
 target.errors.push(...(part.errors||[]).slice(0,Math.max(0,100-target.errors.length)));
 target.items.push(...(part.items||[]).slice(0,Math.max(0,100-target.items.length)));
}
function scanProgress(text){if(Date.now()-lastProgress>900){lastProgress=Date.now();toast(text);}}

export async function scanDiscoveredFiles(files,onProgress=()=>{},shouldStop=()=>false,context={}) {
 const report=emptyReport();await projectSeen(context);
 // 3.17.2 : les fichiers SFZ inclus par un autre (#include "…_map.sfz") ne sont pas des instruments à part
 const included=new Set();
 for(const f of files)if(/\.sfz$/i.test(f.name)&&(f.size||0)<4*1048576){try{const t=f.text?await f.text():new TextDecoder().decode(await f.arrayBuffer());for(const m of t.matchAll(/^\s*#include\s+"([^"]+)"/gm))included.add(m[1].replace(/\\/g,'/').split('/').pop().toLowerCase());}catch(_){/* illisible : traité normalement */}}
 for(let i=0;i<files.length;i++){
  if(shouldStop()){report.stopped=true;break;}
  const file=files[i];onProgress({index:i,total:files.length,name:file.name});
  try{
   if(/^\._/.test(file.name)||/(^|[\/])__MACOSX[\/]/.test(file.webkitRelativePath||file.sourceId||'')){report.unsupported++;report.items.push({name:file.name,status:'fichier caché macOS (._) : ignoré, normal'});continue;}
   if(/\.sfz$/i.test(file.name)&&included.has(file.name.toLowerCase())){report.unsupported++;report.items.push({name:file.name,status:'inclus par un autre programme SFZ : ignoré, normal'});continue;}
   if(await unchangedSource(file,context)){report.unchanged++;report.items.push({name:file.name,status:'inchangé, non relu'});continue;}
   if(/\.(zip|sfz|sf2|dspreset|dslibrary)$/i.test(file.name)){
    const decent=/\.zip$/i.test(file.name)?await decentArchiveSource(file):null;
     const archive=/\.zip$/i.test(file.name)&&!decent?await readProjectArchive(file,ensureAudio()):null;
    // 3.29.37 : projet portable dont les banques sont dans le même dossier : repris après les banques
    if(archive&&archive.missing.length&&!context.__projectRetry&&i<files.length-1){(report.__deferred=report.__deferred||[]).push(file);continue;}
    if(archive){const r=await importArchivedProject(archive,context);report.projectsAdded+=r.added;report.duplicates+=r.skipped;if(archive.missing.length)report.items.push({name:file.name,status:archive.missing.length+' banque(s) à retrouver ou version différente'});await rememberSource(file,{projects:r.references});report.items.push({name:file.name,status:'archive de projet reprise'});}
    else{const r=await installAnyBank(file,()=>{},{skipExisting:true,verifyInstalled:!!context.forceFull,update:!!context.updateBanks,decentSource:decent});if(r.updated){report.banksUpdated=(report.banksUpdated||0)+1;report.items.push({name:file.name,status:'banque mise à jour (mêmes instruments)'});await rememberSource(file,{bankIds:[r.meta.id]}).catch(()=>{});}else if(r.skipped){if(r.kind==='different-version'){report.versions++;report.items.push({name:file.name,status:r.reason});}else{report.duplicates++;report.items.push({name:file.name,status:'déjà installé',reason:r.reason});}}else{report.banksAdded+=r.programs||1;report.items.push({name:file.name,status:r.programs>1?r.programs+' programmes SFZ ajoutés':'banque ajoutée'});for(const pe of r.programErrors||[])report.errors.push({name:file.name,error:pe});}await rememberSource(file,{bankIds:r.relatedBankIds||[r.meta.id]});}
   }else if(/\.(json|pupitre)$/i.test(file.name)){
    const r=await importDiscoveredProject(file,context);report.projectsAdded+=r.added;report.duplicates+=r.skipped||0;if(r.reason)report.unsupported++;
    for(const error of r.errors||[])report.errors.push({name:file.name,error});report.items.push({name:file.name,status:r.reason||`${r.added} projet(s) ajouté(s), ${r.skipped||0} déjà présent(s)`});
    if(!r.reason&&!r.errors?.length)await rememberSource(file,{projects:r.references});
   }else{report.unsupported++;report.items.push({name:file.name,status:'format non pris en charge'});}
  }catch(e){if(e.code==='SFZ_FRAGMENT'){report.unsupported++;report.items.push({name:file.name,status:'partie d’un autre programme SFZ (fichier inclus) : ignoré, normal'});}else report.errors.push({name:file.name,error:e.message});}
  // Yield between archives to let UI and audio remain responsive.
  await new Promise(r=>setTimeout(r,0));
 }
 const deferred=report.__deferred||[];delete report.__deferred;
 if(deferred.length&&!report.stopped){const again=await scanDiscoveredFiles(deferred,onProgress,shouldStop,{...context,__projectRetry:true});for(const key of ['banksAdded','banksUpdated','projectsAdded','duplicates','versions','unchanged','unsupported'])report[key]=(report[key]||0)+(again[key]||0);report.errors.push(...again.errors);report.items.push(...again.items);}
 report.errorCount=report.errors.length;return report;
}
export function scanReportBlob(r){return new Blob([JSON.stringify({format:'pupitre-scan-report',version:1,appVersion:APP_VERSION,at:new Date().toISOString(),...r},null,2)],{type:'application/json'});}
export function showReport(r){
 sheet('Résultat du scan',(body,close)=>{
  const errors=Math.max(r.errorCount||0,r.errors?.length||0);
  body.append(h('p',{class:'sheet-text'},`${r.banksAdded} banque(s) et ${r.projectsAdded} projet(s) ajouté(s) · ${r.duplicates} doublon(s) ignoré(s).`));
  if(r.banksUpdated)body.append(h('p',{class:'sheet-text'},`${r.banksUpdated} banque(s) mise(s) à jour : mêmes instruments, projets et réglages conservés.`),h('button',{class:'btn primary',onclick:()=>location.reload()},'Redémarrer pour entendre les banques mises à jour'));
  if(r.unchanged)body.append(h('p',{class:'fine'},`${r.unchanged} fichier(s) inchangé(s) : déjà présents, sans relecture du contenu. Utilise la revérification complète pour contrôler aussi leurs archives.`));
  if(r.versions)body.append(h('p',{class:'sheet-text'},`${r.versions} autre(s) version(s) de banque : aucun remplacement automatique. Importer manuellement la version souhaitée.`));
  if(r.visited!=null)body.append(h('p',{class:'fine'},`${r.visited} entrée(s) parcourue(s) · ${(r.roots||[]).join(' · ')}`));
  if(r.stopped)body.append(h('p',{class:'fine'},'Recherche arrêtée. Les ajouts déjà terminés sont conservés.'));
  body.append(h('p',{class:'sheet-text'},`${errors} erreur(s). Les fichiers ignorés ci-dessous ne sont pas des erreurs.`));
  if(errors)body.append(h('details',{open:true},h('summary',{},'Erreurs à corriger'),...(r.errors||[]).slice(0,100).map(e=>h('p',{class:'fine'},e.name+' · '+e.error))));
  body.append(h('button',{class:'btn',onclick:async()=>{try{await saveBlob(scanReportBlob(r),'Pupitre-scan-'+new Date().toISOString().slice(0,10)+'.json','application/json');}catch(e){toast(e.message);}}},'Exporter le rapport du scan'));
  body.append(h('button',{class:'btn',onclick:()=>{close();if(bridge?.scanStorage)openStorageScan(false,true);else openFolderScan(false,true);}},'Revérifier aussi les fichiers inchangés'));
  if(r.unsupported)body.append(h('p',{class:'fine'},`${r.unsupported} fichier(s) non pris en charge ou sans rapport avec Pupitre. Les JSON de diagnostic ne sont pas des compositions. Kontakt (.nki/.nkm) et DSProduct protégés ne sont pas lus. Decent Sampler : import statique XML/ZIP pris en charge ; effets, bindings et déclenchements spéciaux non pris en charge. Les autres DAW ne sont pas convertis.`));
  if(r.unreadable)body.append(h('p',{class:'fine'},`${r.unreadable} fichier(s) ou dossier(s) illisible(s). Les données privées des autres applications restent protégées par Android.`));
  if(r.oversized)body.append(h('p',{class:'fine'},`${r.oversized} fichier(s) trop volumineux : ancien pack/SF2 400 Mio, projet JSON 160 Mio. Les banques Decent sont copiées un son à la fois.`));
  if(r.oversized)body.append(h('p',{class:'fine'},'Pour les anciens packs ZIP/SFZ de plus de 400 Mio, décompresse puis choisis le dossier extrait. Un ZIP Decent compatible peut être importé directement.'));
  if(r.unrelatedArchives)body.append(h('p',{class:'fine'},`${r.unrelatedArchives} archive(s) sans banque ou projet reconnu ignorée(s), sans extraction.`));
  const items=r.items||[];if(items.length)body.append(h('details',{},h('summary',{},'Fichiers déjà présents, ignorés ou importés (détails)'),...items.slice(0,100).map(item=>h('p',{class:'fine'},item.name+' · '+item.status+(item.reason?' · '+item.reason:'')))));
  if(errors>100||items.length>=100)body.append(h('p',{class:'fine'},'Les détails conservés sont limités aux 100 premières entrées de chaque liste.'));
  body.append(h('button',{class:'btn primary',onclick:()=>window.pupitreOpenCarnet?.()},'Ouvrir mes projets'));
 });
}

async function run(files,extra={}){
 if(busy)return;busy=true;
 try{const r=await scanDiscoveredFiles(files,p=>{if(p.index===0||p.index%5===0)toast(`Scan ${p.index+1}/${p.total} · ${p.name}`);},()=>stopRequested,{forceFull,updateBanks});r.unsupported+=extra.unsupported||0;r.limited=extra.limited;if(r.banksAdded || r.projectsAdded)document.dispatchEvent(new Event('library-scan-complete'));showReport(r);return r;}
 finally{busy=false;pending=false;}
}
window.pupitreBankScan=async data=>{
 if(data.progress){scanProgress(`Recherche dans le stockage · ${data.visited} entrées parcourues`);return;}
 if(data.cancelled||data.error){pending=false;busy=false;activeSession=null;aggregate=null;if(data.error)toast(data.error);return;}
 const files=(data.files||[]).map(f=>{let loaded;const blob=()=>loaded||(loaded=fetch(f.url).then(r=>{if(!r.ok)throw Error('Fichier inaccessible');return r.blob();}));return{name:f.name,size:f.size<0?0:f.size,sourceId:f.sourceId,modified:f.modified,blob,
 resolveSampleBlob:async path=>{const r=await fetchRelated(f.url,path);if(!r.ok)throw Error('Échantillon inaccessible : '+path+caseHint(path));return r.blob();},
 resolveSample:async path=>{const r=await fetchRelated(f.url,path);if(!r.ok)throw Error('Échantillon inaccessible : '+path+(/^\.\.[\\/]/.test(path)?' — ce son est dans un dossier voisin du SFZ : décompresse aussi l’archive des sons de la banque au même endroit (ex. Virtual Playing Orchestra : dossier « libs » à côté des scripts)':''));return r.arrayBuffer();},
 arrayBuffer:async()=>(await blob()).arrayBuffer(),text:async()=>(await blob()).text()};});

 if(!data.batch){try{await run(files,data);}catch(e){toast(e.message);pending=false;}return;}
 try{
  if(activeSession!==data.session){activeSession=data.session;aggregate=emptyReport();projectContext={forceFull,updateBanks};busy=true;}
  const r=await scanDiscoveredFiles(files,p=>scanProgress(`Import · ${p.name}`),()=>stopRequested,projectContext);
  mergeReport(aggregate,r);
  if(data.done){
   aggregate.unsupported+=data.unsupported||0;
   for(const key of ['visited','unreadable','unrelatedArchives','oversized','roots','stopped'])aggregate[key]=data[key];
   if(aggregate.banksAdded || aggregate.projectsAdded)document.dispatchEvent(new Event('library-scan-complete'));showReport(aggregate);
   busy=false;pending=false;activeSession=null;aggregate=null;stopRequested=false;
  }
 }catch(e){toast(e.message);busy=false;pending=false;activeSession=null;aggregate=null;}
 finally{bridge?.acknowledgeScanBatch?.(data.batch);}
};
export function openStorageScan(requestAccess=true,complete=false,update=false){
 if(busy||pending){toast('Un scan est déjà en cours');return;}
 if(transport.playing){toast('Arrête la lecture avant de lancer la recherche');return;}
 if(!bridge?.scanStorage){openFolderScan(true,complete,update);return;}
 forceFull=complete||update;updateBanks=update;stopRequested=false;pending=true;
 try{bridge.scanStorage(requestAccess);}catch(e){pending=false;toast(e.message);}
}
export function stopStorageScan(){stopRequested=true;bridge?.cancelStorageScan?.();toast('Arrêt demandé ; le fichier en cours peut finir son import.');}
export function openFolderScan(choose=true,complete=false,update=false){
 if(busy||pending){toast('Un scan est déjà en cours');return;}
 if(transport.playing){toast('Arrête la lecture avant de scanner les dossiers');return;}
 forceFull=complete||update;updateBanks=update;stopRequested=false;
 if(bridge?.scanBankFolder){pending=true;try{bridge.scanBankFolder(choose);}catch(e){pending=false;toast(e.message);}return;}
 const input=h('input',{type:'file',multiple:true,webkitdirectory:true,directory:true,style:{display:'none'}});
 input.addEventListener('change',()=>{const all=Array.from(input.files||[]);for(const f of all){f.sourceId='browser:'+f.webkitRelativePath;if(/\.(sfz|dspreset)$/i.test(f.name)){f.resolveSample=folderSampleResolver(all,f);f.resolveSampleBlob=folderSampleResolver(all,f,true);}}const files=all.filter(f=>/\.(zip|json|pupitre|sfz|sf2|nki|nkm|dsproduct|dspreset|dslibrary)$/i.test(f.name));input.remove();run(files).catch(e=>toast(e.message));});input.addEventListener('cancel',()=>input.remove());document.body.append(input);input.click();
}
export function scanControls(){
 const automatic=h('input',{type:'checkbox',checked:state.settings.autoStorageScan!==false});automatic.addEventListener('change',()=>updateSettings(s=>{s.autoStorageScan=automatic.checked;}));
 const folderAutomatic=h('input',{type:'checkbox',checked:!!state.settings.autoFolderScan});folderAutomatic.addEventListener('change',()=>updateSettings(s=>{s.autoFolderScan=folderAutomatic.checked;}));
 const full=!!bridge?.scanStorage;
 return h('section',{class:'pack-card scan-controls'},
 h('p',{class:'sheet-text'},full?'Pupitre peut chercher seul les banques ZIP compatibles et les projets exportés dans le stockage interne, les cartes SD et les supports USB montés. Accorde une fois « Accès à tous les fichiers » dans Android. Les compositions trouvées sont ajoutées à Mes versions, sans remplacer le morceau ouvert.':'Choisis un dossier : Pupitre recherche ses banques ZIP et ses projets JSON dans les sous-dossiers.'),
 full?h('p',{class:'fine'},'Recherche locale, sans modification des fichiers sources. Les dossiers privés des autres applications restent protégés. Lecteurs SFZ/SF2 et Decent Sampler statique avec paramètres explicitement pris en charge. Les projets des autres DAW ne sont pas convertis.'):null,
 full?h('button',{class:'btn primary',onclick:()=>openStorageScan(true)},'Autoriser et rechercher partout'):null,
 full?h('button',{class:'btn',onclick:()=>openStorageScan(false)},'Rechercher dans tout le stockage'):null,
 full?h('button',{class:'btn',onclick:()=>openStorageScan(false,true)},'Revérifier aussi les fichiers inchangés'):null,
 full?h('label',{class:'fine'},automatic,' Rechercher partout au démarrage, si l’accès est autorisé'):null,
 h('button',{class:'btn',onclick:()=>openFolderScan(true)},'Scanner un dossier'),
 h('button',{class:'btn',onclick:()=>openFolderScan(false)},'Rescanner le dossier'),
 h('button',{class:'btn',onclick:()=>bridge?.scanStorage?openStorageScan(false,true,true):openFolderScan(false,true,true)},'Rescanner et mettre à jour les banques déjà importées'),
 bridge?.scanBankFolder?h('label',{class:'fine'},folderAutomatic,' Rechercher dans le dossier choisi au démarrage (sans accès global)'):null,
 full?h('button',{class:'btn',onclick:stopStorageScan},'Arrêter la recherche'):null);
}
export function scheduleFolderScan(){
 if(!bridge?.scanBankFolder)return;
 setTimeout(()=>{
  if(transport.playing||busy||pending)return;
  if(state.settings.autoStorageScan!==false&&bridge?.storageScanAccess?.())openStorageScan(false);
  else if(state.settings.autoFolderScan)openFolderScan(false);
 },2000);
}


