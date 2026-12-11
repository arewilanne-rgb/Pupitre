import {h,confirmSheet,toast} from './ui.js';
import {state,initStore,deleteCarnetVersions} from './state.js';
import {projectGroups,oldVersionIds,contentSize,formatBytes} from './project-library.js';
import {storedAssets} from './daw/assets.js';
import {transport,activeVoices} from './audio.js';
export function projectLibraryPanel(onOpen,onChanged){
 const root=h('details',{class:'project-library'},h('summary',{},'Gérer les projets · versions et poids')),body=h('div');root.append(body);let catalog=null,busy=false,selection=new Set();
 const remove=async ids=>{if(busy)return;busy=true;draw();try{await initStore();const n=await deleteCarnetVersions(ids);selection.clear();toast(n+' version(s) supprimée(s). Sons partagés conservés.');onChanged?.();}catch(e){toast(e.message);}finally{busy=false;draw();}};
 const confirm=(ids,title)=>{if(!ids.length)return;confirmSheet(title,ids.length+' sauvegarde(s) seront supprimées du carnet. Le morceau ouvert et les fichiers sonores partagés restent conservés. Cette suppression n’est pas une estimation de l’espace immédiatement libéré.', 'Supprimer',()=>remove(ids));};
 function weight(p){const s=contentSize(p,catalog);return formatBytes(s.definitionBytes)+' de données'+(s.assets.length?' + '+(catalog?formatBytes(s.audioBytes)+' audio référencé'+(s.unknownAssets?' + '+s.unknownAssets+' son(s) non trouvé(s)':''):'sons à mesurer'):' · sans audio propre');}
 function draw(){body.replaceChildren();const groups=projectGroups(state.carnet),old=oldVersionIds(state.carnet);
  const measure=h('button',{class:'btn small',disabled:busy,onclick:async()=>{if(transport.playing||activeVoices()){toast('Arrête la lecture pour mesurer les fichiers audio sans gêner le son.');return;}busy=true;draw();try{catalog=new Map((await storedAssets()).map(a=>[a.id,a.bytes]));}catch(e){toast(e.message);}finally{busy=false;draw();}}},catalog?'Actualiser les poids audio':'Mesurer les poids audio');
  body.append(h('p',{class:'fine'},groups.length+' projet(s), '+state.carnet.length+' sauvegarde(s). Les noms identiques seuls ne sont jamais fusionnés. Les anciennes versions sans identité fiable restent séparées.'),h('p',{class:'fine'},'Poids du contenu : données du projet + sons audio référencés. Les banques installées restent partagées et ne sont pas attribuées à chaque projet. Les mêmes sons peuvent figurer dans plusieurs poids ; cela ne correspond pas à autant de copies sur le disque.'),h('p',{class:'fine'},'Morceau ouvert : '+weight(state.project)),measure);
  if(old.length)body.append(h('button',{class:'btn small',disabled:busy,onclick:()=>confirm(old,'Garder la dernière version de chaque projet')},'Ne garder que la dernière version de chaque projet ('+old.length+' anciennes)'));
  body.append(h('button',{class:'btn small',disabled:busy||!selection.size,onclick:()=>{const ids=groups.filter(g=>selection.has(g.key)).flatMap(g=>g.versions.map(v=>v.uid));confirm(ids,'Supprimer les projets cochés');}},'Supprimer les projets cochés'));
  for(const group of groups){const latest=group.latest,check=h('input',{type:'checkbox','aria-label':'Choisir le projet '+latest.name,checked:selection.has(group.key),disabled:busy});check.addEventListener('change',()=>{check.checked?selection.add(group.key):selection.delete(group.key);draw();});
   const box=h('article',{class:'idea','data-project':group.key},h('label',{},check,h('b',{},latest.name)),h('p',{class:'idea-meta'},'Réf. '+group.key.slice(-6)+' · '+group.versions.length+' version(s) · dernière : '+new Date(latest.saved||latest.created).toLocaleString('fr-FR')),h('p',{class:'idea-meta'},'Dernière version : '+weight(latest)),h('p',{class:'idea-meta'},'Toutes les versions : '+weight(group.versions)),h('button',{class:'btn small',disabled:busy,onclick:()=>onOpen(latest.uid)},'Ouvrir la dernière'),h('button',{class:'btn small ghost',disabled:busy,onclick:()=>confirm(group.versions.map(v=>v.uid),'Supprimer le projet « '+latest.name+' »')},'Supprimer ce projet'));
   if(group.versions.length>1)box.append(h('button',{class:'btn small',disabled:busy,onclick:()=>confirm(group.versions.slice(1).map(v=>v.uid),'Ne garder que la dernière version')},'Garder uniquement la dernière'));
   const details=h('details',{},h('summary',{},'Poids et dates des versions'));for(const v of group.versions)details.append(h('p',{class:'fine'},v.name+' · '+new Date(v.saved||v.created).toLocaleString('fr-FR')+' · '+weight(v)));box.append(details);body.append(box);
  }
 }
 root.addEventListener('toggle',()=>{if(root.open)draw();});draw();return root;
}


