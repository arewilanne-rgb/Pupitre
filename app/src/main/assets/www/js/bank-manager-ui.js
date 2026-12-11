import {h, sheet, toast, confirmSheet} from './ui.js';
import {state, updateSettings} from './state.js';
import {installedPacks, removePack} from './packs.js';
import {sampleCacheSummary, releaseUnusedSamples, configureSampleCache, sampleLoadingStats} from './samples.js';
import {transport, audioStats} from './audio.js';
import {openBankCheck} from './bank-check.js';
import {openBankConfig, classifyBlock, duplicatesBlock, levelBlock} from './bank-config-ui.js';
import {inst} from './instruments.js';
import {bankConfOf, familyName} from './bank-config.js';
import {updateDecentPack, decentUpdatable, decentOutdated} from './decent-staged.js';
import {installAnyBank} from './bank-import.js';
import {openFolderScan, openStorageScan} from './folder-scan.js';
import {bridge} from './ui.js';

// 3.29.28 : mise à jour d'une banque Decent déjà installée avec le lecteur actuel : mêmes instruments (les projets, pistes,
// réglages et préréglages restent valables), boutons de même nom gardés. Sans fichier pour les banques importées depuis
// la 3.29.28 ; pour les plus anciennes, une fois depuis le fichier ou le dossier d'origine.
let updating=false;
const progressToast=name=>{let last=-1;return x=>{const n=Math.floor(x*10);if(n!==last&&n<10){last=n;toast(`Mise à jour · ${name} · ${n*10} %`);}};};
async function runUpdate(p,job){
  if(updating){toast('Une mise à jour est déjà en cours');return null;}
  if(!idle())return null;updating=true;
  try{const r=await job(progressToast(p.nom||p.id));return r;}
  catch(e){return {error:e.message};}
  finally{updating=false;}
}
const afterUpdate=(r,many=false)=>{if(!r)return false;if(r.error){if(!many)toast(r.error);return false;}if(r.updated){if(!many){toast('Banque mise à jour : redémarrage');setTimeout(()=>location.reload(),900);}return true;}if(r.unchanged||r.skipped)toast(r.reason||'Déjà à jour');return false;};
function pickOriginal(p){
  const input=h('input',{type:'file',accept:'.zip,.dslibrary,application/zip',style:{display:'none'}});
  input.addEventListener('change',async()=>{const file=input.files?.[0];input.remove();if(!file)return;afterUpdate(await runUpdate(p,progress=>installAnyBank(file,progress,{replaceId:p.id})));});
  document.body.append(input);input.click();
}
export function updateBankSheet(p){
  // 3.29.28 : d'abord sans fichier (sons déjà copiés, correspondance retrouvée pour les anciennes banques) ; le fichier
  // ou le dossier d'origine n'est demandé que si des sons ne sont pas reconnus avec certitude
  if(decentUpdatable(p)){runUpdate(p,progress=>updateDecentPack(p,progress)).then(r=>{if(r?.error&&!p.decentSource?.files)sourceSheet(p,r.error);else afterUpdate(r);});return;}
  sourceSheet(p);
}
function sourceSheet(p,reason=''){
  sheet('Mettre à jour « '+(p.nom||p.id)+' »',(body,close)=>{
    body.append(h('p',{class:'sheet-text'},(reason?reason+' ':'')+'Pupitre doit relire une fois les fichiers d’origine de cette banque. Les instruments gardent leur identité : projets, pistes et réglages restent valables. Ensuite, les mises à jour se feront sans fichier.'),
      h('button',{class:'btn primary',onclick:()=>{close();if(bridge?.scanStorage)openStorageScan(false,true,true);else openFolderScan(true,true,true);}},bridge?.scanStorage?'Rechercher et mettre à jour':'Choisir son dossier et mettre à jour'),
      h('button',{class:'btn',onclick:()=>{close();pickOriginal(p);}},'Choisir son fichier ZIP d’origine'),
      h('p',{class:'fine'},'Le fichier choisi doit contenir les mêmes presets ; sinon rien n’est remplacé. La banque actuelle reste intacte tant que la nouvelle version n’est pas complète.'));
  });
}
function updateAllBlock(draw){
  const decent=installedPacks().filter(p=>p.externalType==='decent'),old=decent.filter(decentOutdated);
  if(!old.length)return null;
  const ready=old.filter(decentUpdatable),manual=old.length-ready.length;
  return h('section',{class:'pack-card bank-tool-card'},h('b',{},'Mettre à jour les banques Decent'),
    h('p',{class:'fine'},`${old.length} banque(s) lue(s) par une version plus ancienne de Pupitre. La mise à jour applique les derniers progrès (effets, couches, interface de l’auteur…) sans toucher aux projets.`+(manual?` ${manual} demande(nt) une relecture de leur dossier ou fichier d’origine.`:'')),
    h('div',{class:'row-gap wrap'},
      ready.length?h('button',{class:'btn small primary',onclick:async()=>{let n=0;const failed=[];for(const p of ready){const r=await runUpdate(p,progress=>updateDecentPack(p,progress));if(r===null)break;if(r.error)failed.push(p.nom||p.id);else if(afterUpdate(r,true))n++;}
        const done=()=>{if(n){toast(n+' banque(s) mise(s) à jour : redémarrage');setTimeout(()=>location.reload(),900);}else draw();};
        if(failed.length)sheet('Mise à jour des banques',(body,close)=>{body.append(h('p',{class:'sheet-text'},`${n} banque(s) mise(s) à jour. ${failed.length} demande(nt) leur dossier ou fichier d’origine : ${failed.join(', ')}.`),h('button',{class:'btn primary',onclick:()=>{close();done();}},n?'Redémarrer':'Fermer'));});else done();}},`Tout mettre à jour (${ready.length})`):null,
      manual?h('button',{class:'btn small',onclick:()=>{if(bridge?.scanStorage)openStorageScan(false,true,true);else openFolderScan(true,true,true);}},bridge?.scanStorage?'Rechercher et mettre à jour les autres':'Choisir leur dossier et mettre à jour'):null));
}

const mib = n => (n / 1048576).toFixed(n >= 100 * 1048576 ? 0 : 1) + ' Mio';
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const studioTracks = p => {const ids=new Set(p.instruments.map(I=>I.id));return (state.project.song?.tracks || []).filter(t=>ids.has(t.inst)||Object.values(t.artMap || {}).some(id=>ids.has(id)));};
function idle() {
  const s = audioStats(false), jobs = sampleLoadingStats();
  if (transport.playing || s.voices || s.resources.auxiliaryVoices || jobs.active || jobs.pending || s.cache.preloads.activeGroups || s.cache.loading.active || s.cache.persistentPCM.writeActive) {
    toast('Arrête la lecture et attends la fin des notes et chargements'); return false;
  }
  return true;
}
function free(names, refresh) {
  if (!idle()) return;
  const r = releaseUnusedSamples(names);
  toast(mib(r.releasedBytes) + ' de cache libérés · les sons du morceau restent protégés'); refresh();
}

export function bankDetails(meta) {
  sheet(meta.nom || meta.id, body => {
    const memory = h('p',{class:'fine'}), refresh = () => {const c=sampleCacheSummary(Object.keys(meta.manifest));memory.textContent='Cache audio : '+mib(c.bytes)+' · '+mib(c.protectedBytes)+' protégés pour le morceau ou l’export.';};
    refresh();
    body.append(h('p',{class:'sheet-text'},meta.description || 'Banque installée sur cet appareil.'),
      h('p',{class:'fine'},`${meta.instruments.length} instruments · ${mib(meta.bytes || 0)} stockés${meta.logicalBytes>meta.bytes ? ' · '+mib(meta.logicalBytes-meta.bytes)+' économisés par les échantillons partagés' : ''}`), memory,
      h('button',{class:'btn small ghost',onclick:()=>free(Object.keys(meta.manifest),refresh)},'Libérer ses sons inutilisés'));
    const search = h('input',{class:'field',type:'search',placeholder:'Chercher dans cette banque', 'aria-label':'Chercher dans cette banque'}), list = h('div'), more = h('button',{class:'btn small ghost'},'Afficher la suite');
    let limit=40;
    const draw = () => {
      list.replaceChildren(); const q=norm(search.value), found=meta.instruments.filter(I=>norm(I.nom).includes(q));
      list.append(h('p',{class:'fine',role:'status'},found.length+' instrument(s)'));
      for(const I of found.slice(0,limit)) {
        const e=meta.manifest[I.sample], regions=e?.regions || [], arts=new Set(regions.map(r=>r.art || 'sus'));
        list.append(h('section',{class:'pack-card bank-manage-card'},h('b',{},I.nom),
          h('p',{class:'fine'},I.stack ? 'Superposition de '+I.stack.length+' instruments' : `${regions.length || e?.keys?.length || 0} zones · ${arts.size || 1} articulation(s) · ${I.controls?.length || 0} boutons`),
          h('p',{class:'fine'},'Tessiture MIDI '+(I.range || I.comfort || []).join('–')),
          h('p',{class:'fine'},'Famille : '+familyName(inst(I.id)?.fam)+(bankConfOf(inst(I.id)).db?' · volume '+(bankConfOf(inst(I.id)).db>0?'+':'')+String(bankConfOf(inst(I.id)).db).replace('.',',')+' dB':'')+(bankConfOf(inst(I.id)).rev?' · réverbération : '+(bankConfOf(inst(I.id)).rev==='room'?'salle partagée':'coupée'):'')),
          h('div',{class:'row-gap wrap'},I.stack?null:h('button',{class:'btn small primary',onclick:()=>openBankConfig(I.id,draw)},'Régler'),
          h('button',{class:'btn small',onclick:()=>openBankCheck(meta,I.id)},'Tester cet instrument'))));
      }
      more.hidden=found.length<=limit;
    };
    let typing=0;search.addEventListener('input',()=>{limit=40;clearTimeout(typing);typing=setTimeout(draw,60);}); /* 3.29.40 : redessin une fois la frappe posée */more.addEventListener('click',()=>{limit+=40;draw();});
    body.append(search,list,more);draw();
  });
}

export function bankManagerSection() {
  const box=h('section'), memory=h('p',{class:'fine',role:'status'}), list=h('div'), extras=h('div'), count=h('p',{class:'fine',role:'status'});
  const search=h('input',{class:'field',type:'search',placeholder:'Banque ou instrument…','aria-label':'Chercher une banque installée'});
  const sort=h('select',{class:'field','aria-label':'Trier les banques'},
    h('option',{value:'recent'},'Ajout récent'),h('option',{value:'az'},'Nom A → Z'),h('option',{value:'size'},'Taille sur l’appareil'),h('option',{value:'used'},'Utilisées dans le studio'));
  sort.value=state.settings.bankSort || 'recent';
  const budget=h('select',{class:'field','aria-label':'Budget du cache audio'},
    h('option',{value:'192'},'192 Mio — mémoire réduite'),h('option',{value:'384'},'384 Mio — conseillé'),h('option',{value:'512'},'512 Mio — conserver plus de sons'));
  budget.value=String(state.settings.sampleCacheMiB || 384);
  budget.addEventListener('change',()=>{
    if(!idle()){budget.value=String(state.settings.sampleCacheMiB || 384);return;}
    const value=Number(budget.value);configureSampleCache(value);updateSettings(s=>{s.sampleCacheMiB=value;});draw();
  });
  const searchIndex=new WeakMap();
  const draw=()=>{
    const packs=installedPacks(), c=sampleCacheSummary(), q=norm(search.value);
    memory.textContent=`Cache des échantillons : ${mib(c.bytes)} / ${mib(c.budgetBytes)} · ${c.samples} sons · ${mib(c.protectedBytes)} protégés.`;
    for(const p of packs)if(!searchIndex.has(p))searchIndex.set(p,norm([p.nom,p.id,...p.instruments.map(I=>I.nom)].join(' ')));
    const usage=new Map(packs.map(p=>[p,studioTracks(p)]));
    const found=packs.filter(p=>searchIndex.get(p).includes(q));
    found.sort((a,b)=>sort.value==='az' ? (a.nom || a.id).localeCompare(b.nom || b.id,'fr') : sort.value==='size' ? (b.bytes || 0)-(a.bytes || 0) : sort.value==='used' ? usage.get(b).length-usage.get(a).length || (b.installedAt || 0)-(a.installedAt || 0) : (b.installedAt || 0)-(a.installedAt || 0));
    count.textContent=`${found.length} / ${packs.length} banque(s) · ${mib(packs.reduce((n,p)=>n+(p.bytes || 0),0))} stockés`;
    list.replaceChildren();
    extras.replaceChildren(classifyBlock(draw));{const u=updateAllBlock(draw);if(u)extras.prepend(u);}{const d=duplicatesBlock();if(d)extras.append(d);}
    if(!packs.length)list.append(h('p',{class:'fine'},'Aucune banque supplémentaire installée.'));
    for(const p of found){
      const used=usage.get(p), names=p.instruments.slice(0,3).map(I=>I.nom).join(' · ');
      list.append(h('section',{class:'pack-card bank-manage-card'},h('b',{},p.nom || p.id),
        h('p',{class:'fine'},`${p.instruments.length} instruments · ${mib(p.bytes || 0)} · ${used.length} piste(s) du studio${p.version ? ' · version '+p.version : ''}`),
        h('p',{class:'fine'},names+(p.instruments.length>3 ? '…' : '')),
        h('div',{class:'row-gap wrap'},
          h('button',{class:'btn small',onclick:()=>bankDetails(p)},'Instruments et détails'),
          h('button',{class:'btn small',onclick:()=>openBankCheck(p)},'Tester'),
          p.externalType==='decent'?h('button',{class:'btn small'+(decentOutdated(p)?' primary':''),onclick:()=>updateBankSheet(p)},decentOutdated(p)?'Mettre à jour':'Relire la banque'):null,
          h('button',{class:'btn small ghost danger',onclick:()=>{
            if(!idle())return;
            confirmSheet('Retirer la banque',`Retirer « ${p.nom || p.id} » ? ${used.length} piste(s) du studio y font référence. Les projets et leurs réglages sont conservés ; il faudra réinstaller la banque pour retrouver ses sons.`, 'Retirer',async()=>{
              if(!idle())return;
              try{await removePack(p.id);toast('Banque retirée : redémarrage');setTimeout(()=>location.reload(),700);}catch(e){toast(e.message);}
            });
          }},'Retirer'))));
    }
  };
  let typing=0;search.addEventListener('input',()=>{clearTimeout(typing);typing=setTimeout(draw,60);}); /* 3.29.40 : résumé du cache et liste recalculés une fois la frappe posée (avant : à chaque lettre) */sort.addEventListener('change',()=>{updateSettings(s=>{s.bankSort=sort.value;});draw();});
  const packs0=installedPacks().length;
  box.append(h('p',{class:'sheet-label'},'Mémoire des échantillons'), memory,
    h('label',{},'Conserver en cache',budget),h('p',{class:'fine'},'Ce budget concerne les échantillons décodés, pas toute la mémoire de l’application. Les sons du morceau peuvent le dépasser pour préserver la lecture. Une limite plus basse demande davantage de rechargements ; la résolution audio reste identique.'),
    h('div',{class:'row-gap wrap'},h('button',{class:'btn small ghost',onclick:()=>free(null,draw)},'Libérer les sons inutilisés'),h('button',{class:'btn small ghost',onclick:draw},'Actualiser la mémoire')),
    h('p',{class:'sheet-label'},'Banques installées'),extras,packs0?levelBlock(draw):null,search,sort,count,list);
  draw();return box;
}


