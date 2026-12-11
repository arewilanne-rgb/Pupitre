import {prepareDecentBuses} from './decent-buses.js';
import {repairAttributeSpacing} from './decent-xml-repair.js';
import {parseTable,evalTable,invertTable,tableText} from './ctl-table.js';
// Decent Sampler : valeurs « musical_time » 0…20 (1/64 triolet … ronde pointée), en noires
export const MUSICAL_TIME=[1/24,1/16,1/12,3/32,1/8,1/6,3/16,1/4,1/3,3/8,1/2,2/3,3/4,1,4/3,3/2,2,8/3,3,4,6];
// Explicit, non-executing DecentSampler XML subset. Never infer recorded legato.
const allowed=new Set('path rootNote loNote hiNote loVel hiVel volume globalVolume groupVolume pan globalPan groupPan globalTuning groupTuning tuning pitchKeyTrack tuningIgnoresKeyTrack attack decay sustain release ampEnvAttack ampEnvDecay ampEnvSustain ampEnvRelease ampEnvDelay ampEnvHold ampEnvEnabled start end loopEnabled loopStart loopEnd loopDuringRelease loopCrossfade loopCrossfadeMode seqMode seqLength seqPosition enabled playbackMode delay delayUnit name id tags pupitreCtl pupitreFilter pupitreFtab pupitreFx0 pupitreFenv pupitreVf pupitreBus pupitreSends pupitreGroupFx pupitreOptional pupitreVibrato pupitreFilterVelocity pupitreExtraFilters attackCurve decayCurve releaseCurve silencedByTags silencingMode silencingDecay trigger releaseTriggerDecay loHoldTime hiHoldTime'.split(' '));
const numeric=(a,k,d)=>{if(a[k]===undefined)return d;const n=Number(a[k]);if(!Number.isFinite(n)||String(a[k]).trim()==='')throw Error('Decent Sampler : nombre invalide '+k);return n;};
const bool=(a,k,d)=>{if(a[k]===undefined)return d;if(!['true','false','1','0'].includes(a[k]))throw Error('Decent Sampler : booléen invalide '+k);return a[k]==='true'||a[k]==='1';};
function gain(s){if(s===undefined)return 1;const str=String(s).trim(),n=Number(str.replace(/dB$/i,''));if(!Number.isFinite(n)||n<0&&!/dB$/i.test(str))throw Error('Decent Sampler : volume invalide');return /dB$/i.test(str)?10**(n/20):n;}
// 3.26.10 : tolérance de Decent Sampler (lecteur XML de JUCE). Les presets de Pianobook contiennent souvent un attribut
// répété (Tenor Saxophone : width="90" … width="100"), un « & » non échappé ou des octets avant « <?xml ». Le XML strict
// du navigateur les refuse ; on les corrige comme JUCE les lit (dernière valeur d'un attribut gardée).
export function repairDecentXml(text){
 let t=String(text).replace(/^﻿/,'');const i=t.indexOf('<');if(i>0)t=t.slice(i);
 t=repairAttributeSpacing(t);
 t=t.replace(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g,x=>x==='&'?'&amp;':x);
 return t.replace(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<([A-Za-z][\w:.-]*)((?:\s+[^\s=<>\/]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g,(m,name,attrs,slash)=>{
  if(!name||!attrs)return m;const seen=new Map();attrs.replace(/([^\s=<>\/]+)\s*=\s*("[^"]*"|'[^']*')/g,(x,k,v)=>{seen.delete(k);seen.set(k,v);return x;});
  return '<'+name+[...seen].map(([k,v])=>' '+k+'='+v).join('')+(slash?'/':'')+'>';});
}
export function parseDecentXml(text){
 let doc=new DOMParser().parseFromString(text,'application/xml');
 if(doc.querySelector('parsererror'))doc=new DOMParser().parseFromString(repairDecentXml(text),'application/xml');
 return doc;
}
// 3.26.10 : preset avec interface et effets → version statique fidèle à son état par défaut. Les boutons de volume
// (AMP_VOLUME d'un groupe, d'un tag ou de l'instrument) sont appliqués avec leur valeur par défaut ; l'interface et
// les effets Decent sont retirés (Pupitre applique ses propres salles et effets). Toute autre commande (choix
// d'articulation, activation de groupes, menus…) change ce qui joue : le preset reste refusé, avec la commande nommée.
// 3.26.18 : presets à sélecteurs (Fragile Violins : articulations × micros) : chaque état de bouton ou option de menu qui
// active des groupes (ENABLED = true) devient une variante statique ; les groupes muets (Silence, volume 0) sont écartés.
// 3.29.26 : bouton marche/arrêt d'une seule couche (Felt & Fog : une case par couche) : ce n'est pas un choix de
// variante. L'état enregistré de chaque couche (enabled) est gardé ; les couches éteintes ne sont pas importées.
function layerToggles(root,groups){
 const buttons=new Set(),off=new Set(),map=new Map();
 for(const btn of root.querySelectorAll(':scope > ui button')){const states=[...btn.children].filter(c=>c.nodeName==='state');if(states.length!==2)continue;
  const sig=st=>{const bs=[...st.querySelectorAll(':scope > binding')];if(!bs.length||!bs.every(b=>b.getAttribute('parameter')==='ENABLED'&&b.getAttribute('level')==='group'&&b.getAttribute('translation')==='fixed_value'))return null;
   return{key:bs.map(b=>b.getAttribute('groupIndex')??b.getAttribute('position')).sort().join(','),v:new Set(bs.map(b=>b.getAttribute('translationValue')))};};
  const a=sig(states[0]),b=sig(states[1]);if(!a||!b||a.key!==b.key||a.v.size!==1||b.v.size!==1||[...a.v][0]===[...b.v][0])continue;
  buttons.add(btn);const gs=a.key.split(',').map(i=>groups[Number(i)]).filter(Boolean);map.set(btn,gs);for(const g of gs)if(['0','false'].includes(g.getAttribute('enabled')))off.add(g);}
 // couches éteintes sans bouton propre : elles ne peuvent plus être allumées non plus
 if(buttons.size)for(const g of groups)if(['0','false'].includes(g.getAttribute('enabled')))off.add(g);
 return{buttons,off,map};
}
function selectorVariants(root,groups){
 const out=[],seen=new Set(),toggles=layerToggles(root,groups).buttons;
 const audible=g=>{const smp=[...g.querySelectorAll(':scope > sample')];return smp.length&&!/^0(\.0*)?$/.test(String(g.getAttribute('volume')||'1').replace(/dB$/i,'x'))&&smp.some(x=>!/silence/i.test(x.getAttribute('path')||''));};
 for(const holder of root.querySelectorAll(':scope > ui button > state, :scope > ui menu > option')){
  const on=[...holder.querySelectorAll(':scope > binding')].filter(b=>b.getAttribute('parameter')==='ENABLED'&&b.getAttribute('level')==='group'&&b.getAttribute('translationValue')==='true');
  if(!on.length||toggles.has(holder.closest('button')))continue;
  const set=on.map(b=>groups[Number(b.getAttribute('groupIndex')??b.getAttribute('position'))]).filter(Boolean);
  if(!set.length||!set.some(audible))continue;const key=set.map(g=>groups.indexOf(g)).sort((a,b)=>a-b).join(',');if(seen.has(key))continue;seen.add(key);
  const vols=new Map();for(const b of holder.querySelectorAll(':scope > binding'))if(b.getAttribute('parameter')==='AMP_VOLUME'&&b.getAttribute('translation')==='fixed_value'){const want=String(b.getAttribute('groupTags')||b.getAttribute('tags')||'').split(',').map(q=>q.trim());for(const g of set)if((g.getAttribute('tags')||'').split(',').some(t=>want.includes(t.trim())))vols.set(g,Number(b.getAttribute('translationValue')));}
  const g0=set.find(audible),m=/^A\d+_([^_]+)_M\d+_([^_]+)/.exec(g0.getAttribute('name')||'');
  const btn=holder.closest('button'),name=m?m[1]+' · '+m[2]:(holder.getAttribute('name')||btn?.getAttribute('tooltip')||g0.getAttribute('name')||'Variante '+(out.length+1)).replace(/\s+On$/i,'');
  out.push({key,name,groups:new Set(set.filter(audible)),vols,current:btn?Number(btn.getAttribute('value')||0)===[...btn.children].filter(c=>c.nodeName==='state').indexOf(holder):false});
 }
 return out;
}
export function decentVariants(text){const doc=parseDecentXml(text),root=doc.documentElement;if(root?.nodeName!=='DecentSampler')return[];const gEl=root.querySelector(':scope > groups'),groups=gEl?[...gEl.children].filter(e=>e.nodeName==='group'):[];
 if(root.querySelector(':scope > ui button[tags="legato_btn"]')&&groups.some(g=>g.hasAttribute('silencedByTags'))&&groups.some(g=>(g.getAttribute('tags')||'').split(',').includes('nonleg')))return[{key:'bowed-legato',name:'Legato auteur'},{key:'bowed-polyphonic',name:'Polyphonique auteur'}];
 return selectorVariants(root,groups).map(v=>({key:v.key,name:v.name}));}

export function staticDecent(text,{variant=null}={}){
 if(text.length>4*1048576||/<!DOCTYPE|<!ENTITY/i.test(text))throw Error('Decent Sampler : XML trop volumineux ou déclarations externes refusées');
 const doc=parseDecentXml(text),root=doc.documentElement;
 if(doc.querySelector('parsererror')||root.nodeName!=='DecentSampler')throw Error('Decent Sampler : XML invalide');
 const uiRoot=root.querySelector(':scope > ui');
 const busImport=prepareDecentBuses(root,{variant});
 const groupsEl=root.querySelector(':scope > groups'),groups=groupsEl?[...groupsEl.children].filter(e=>e.nodeName==='group'):[];
 const variants=selectorVariants(root,groups),chosen=variants.length?(variants.find(v=>v.key===variant)||variants.find(v=>v.current)||variants[0]):null;
 const toggled=layerToggles(root,groups);
 // 3.29.27 : chaque case de couche devient un interrupteur de piste (état de l'auteur par défaut). Une couche éteinte
 // n'est retirée que si ses sons sont des fichiers de remplissage (Empty.wav…) : elle ne peut rien jouer.
 const placeholder=g=>{const p=[...g.querySelectorAll(':scope > sample')].map(x=>x.getAttribute('path')||'');return !p.length||p.every(x=>/(^|[\/])(empty|silence|silent|blank|dummy)[^\/]*\.(wav|flac|aif+)$/i.test(x));};
 const switchable=new Map();
 if(!chosen)for(const [btn,gs] of toggled.map){const real=gs.filter(g=>!placeholder(g));if(!real.length)continue;for(const g of real){toggled.off.delete(g);switchable.set(g,{btn,on:!['0','false'].includes(g.getAttribute('enabled'))});g.setAttribute('enabled','true');g.setAttribute('pupitreOptional','1');}}
 const kept=chosen?chosen.groups:new Set(groups.filter(g=>!toggled.off.has(g)));
 for(const btn of toggled.buttons)btn.querySelectorAll('binding').forEach(b=>b.setAttribute('data-done','1'));
 if(chosen){for(const g of groups)if(kept.has(g)){g.setAttribute('enabled','true');if(chosen.vols.has(g))g.setAttribute('volume',String(chosen.vols.get(g)));}
  for(const b of root.querySelectorAll(':scope > ui button binding, :scope > ui menu binding'))if(['ENABLED','AMP_VOLUME'].includes(b.getAttribute('parameter'))&&b.getAttribute('translation')==='fixed_value'||b.getAttribute('parameter')==='ENABLED')b.setAttribute('data-done','1');}
 const lin=v=>{if(v==null)return 1;const str=String(v).trim(),n=Number(str.replace(/dB$/i,''));return /dB$/i.test(str)?10**(n/20):n;};
 const applied=[],ignored=[],controls=[],live=new Set(['AMP_VEL_TRACK','AMP_VOLUME','ENV_ATTACK','ENV_DECAY','ENV_SUSTAIN','ENV_RELEASE']);
 const PARAMS={AMP_VEL_TRACK:'ampVelTrack',AMP_VOLUME:'volume',ENV_ATTACK:'attack',ENV_DECAY:'decay',ENV_SUSTAIN:'sustain',ENV_RELEASE:'release',PAN:'pan',AMP_PAN:'pan',GROUP_TUNING:'tuning',GLOBAL_TUNING:'tuning'};
 const num=(x,d)=>{const n=parseFloat(x);return Number.isFinite(n)?n:d;};
 const cap=x=>String(x).toLowerCase().replace(/(^|[\s_-])\p{L}/gu,m=>m.toUpperCase()).replace(/_/g,' ');
 const tagged=spec=>{const want=String(spec||'').split(',').map(q=>q.trim()).filter(Boolean);return groups.filter(g=>kept.has(g)&&(g.getAttribute('tags')||'').split(',').map(q=>q.trim()).some(t=>want.includes(t)));};
 const targetsOf=(b,level)=>{if(level==='instrument'||!level)return groups.filter(g=>kept.has(g));if(level==='tag')return tagged(b.getAttribute('identifier'));if(level==='group'){if(b.hasAttribute('tags')||b.hasAttribute('groupTags'))return tagged(b.getAttribute('groupTags')||b.getAttribute('tags'));const i=Number(b.getAttribute(b.hasAttribute('groupIndex')?'groupIndex':'position'));return groups[i]&&kept.has(groups[i])?[groups[i]]:[];}throw Error('Decent Sampler : niveau de commande non pris en charge '+level);};
 // 3.26.16 : réglages propres aux couches (Epharus) : attributs de courbe ignorés, attaque par défaut, filtre passe-bas de groupe
 for(const el of [groupsEl,...groups].filter(Boolean))el.removeAttribute('modVolume');
 for(const smp of root.querySelectorAll('sample')){if(smp.getAttribute('trigger')==='attack')smp.removeAttribute('trigger');}
 const lowpass=new Map(),lowpassAll=new Map(),gainFx=new Map(),gainBound=new Set();
 // 3.29.27 : effets de couche de l'auteur rejoués voix par voix : passe-haut (« Low Cut »), égaliseur, chorus
 const groupFx=new Map();
 for(const g of groups){const fx=g.querySelector(':scope > effects');if(!fx)continue;[...fx.children].forEach((e,i)=>{const type=e.getAttribute('type');if(type==='gain'){if(!gainFx.has(g))gainFx.set(g,[]);gainFx.get(g).push({index:i,level:num(e.getAttribute('level'),0)});}else if(/^lowpass/.test(type)){const hz=num(e.getAttribute('frequency'),22000),res=num(e.getAttribute('resonance'),type==='lowpass_1pl'?.5:.7);if(!lowpassAll.has(g))lowpassAll.set(g,[]);lowpassAll.get(g).push({index:i,hz,res,type});if(!lowpass.has(g)){lowpass.set(g,{index:i,hz,res});g.setAttribute('pupitreFilter',hz+'|'+res);}}else if(/^highpass/.test(type)){(groupFx.get(g)||groupFx.set(g,[]).get(g)).push({index:i,type:'highpass',hz:num(e.getAttribute('frequency'),20),res:num(e.getAttribute('resonance'),.7)});}
  else if(['peak','notch','bandpass'].includes(type)){(groupFx.get(g)||groupFx.set(g,[]).get(g)).push({index:i,type,hz:num(e.getAttribute('frequency'),1000),q:num(e.getAttribute('q'),num(e.getAttribute('resonance'),.7)),gain:num(e.getAttribute('gain'),0)});}
  else if(type==='chorus'){(groupFx.get(g)||groupFx.set(g,[]).get(g)).push({index:i,type:'chorus',mix:Math.max(0,Math.min(1,num(e.getAttribute('mix'),.5))),depth:Math.max(0,Math.min(1,num(e.getAttribute('modDepth'),.2))),rate:Math.max(.01,Math.min(20,num(e.getAttribute('modRate'),.2)))});}
  else ignored.push('effet de couche '+type);});fx.remove();}
 for(const sq of [...root.querySelectorAll(':scope > noteSequences')]){if(sq.children.length)ignored.push('séquences de notes');sq.remove();}
 // 3.26.17 : vélocité → filtre (Strands) : une note douce ferme le filtre visé ; un bouton Decent peut activer ou couper ce lien
 const velFilter=new Map();
 for(const b of [...root.querySelectorAll(':scope > midi > velocity > binding')]){b.setAttribute('data-done','1');if(b.getAttribute('type')!=='effect'||b.getAttribute('parameter')!=='FX_FILTER_FREQUENCY'){ignored.push('vélocité → '+(b.getAttribute('parameter')||'?'));continue;}
  const amt=Math.max(0,Math.min(1,num(b.getAttribute('modAmount'),1))),tab=parseTable(b.getAttribute('translationTable')),idx=Number(b.getAttribute('effectIndex')??b.getAttribute('position')??0),on=b.getAttribute('enabled')!=='0';
  const vt=b.hasAttribute('groupIndex')?[groups[Number(b.getAttribute('groupIndex'))]].filter(Boolean):b.hasAttribute('tags')?tagged(b.getAttribute('tags')):groups; // ici « position » désigne l'effet, pas le groupe
  for(const g of vt){const lp=(lowpassAll.get(g)||[]).find(q=>q.index===idx);if(!lp)continue;const t=tab.length?tab:[[0,33],[1,22000]];velFilter.set(g,{amt:on?amt:0,full:amt,main:lowpass.get(g)?.index===idx,tab:t,x0:invertTable(t,lp.hz),index:velFilter.size,effectIndex:idx});}}
 const filterTab=new Map(),filterX=new Map(),fenvOf=new Map();
 // commandes de l'interface, dans l'ordre de Decent : c'est leur rang que visent les molettes MIDI (<binding type="control" level="ui" position=N>)
 const uiControls=[...root.querySelectorAll(':scope > ui *')].filter(e=>/^(labeled-knob|control|knob|slider|menu|button|xyPad|xy-pad|labeled-slider|label|image|multiFrameImage|rectangle|line|oscilloscope|drawbars)$/i.test(e.nodeName));
 const editable=e=>e&&/^(labeled-knob|control|knob|slider|menu|button|xyPad|xy-pad|labeled-slider)$/i.test(e.nodeName),oldControls=uiControls.filter(editable);
 // 3.29.26 : forme des conversions Pianobook (DK Solo Cello Spurs, Felt & Fog) : <binding level="ui" type="labeled_knob"
 // parameter="value" position=N>. Lue comme la forme standard (type control, VALUE) quand N vise bien un bouton rotatif ou
 // un curseur (CC1 → Dynamics, CC11 → Expression) ; si N vise une case ou un décor, la liaison reste ignorée.
 for(const b of root.querySelectorAll(':scope > midi > cc > binding'))if(b.getAttribute('level')==='ui'&&/^(labeled[_-]knob|knob|slider|labeled[_-]slider)$/i.test(b.getAttribute('type')||'')&&/^value$/i.test(b.getAttribute('parameter')||'')){
  const target=uiControls[Number(b.getAttribute('controlIndex')??b.getAttribute('position'))];
  if(target&&/^(labeled-knob|knob|slider|labeled-slider|control)$/i.test(target.nodeName)){b.setAttribute('type','control');b.setAttribute('parameter','VALUE');}}
 const positional=[...root.querySelectorAll(':scope > midi > cc > binding')].filter(b=>b.getAttribute('parameter')==='VALUE'&&b.getAttribute('type')==='control'&&b.getAttribute('level')==='ui'&&!b.hasAttribute('tags'));
 // A few older presets (the supplied Epharus XML) point CC1 at a label.
 // Keep their established editable-only interpretation only when the standard
 // mapping cannot set VALUE and every legacy target can. Report this repair;
 // never shift valid standard indices (Auras Lair includes its initial label).
 const legacyPositions=positional.some(b=>!editable(uiControls[Number(b.getAttribute('controlIndex')??b.getAttribute('position'))]))&&positional.every(b=>editable(oldControls[Number(b.getAttribute('controlIndex')??b.getAttribute('position'))]));
 if(legacyPositions)ignored.push('Positions MIDI visant un élément non réglable : interprétation historique sans éléments visuels conservée ; à confirmer dans le lecteur d’origine');
 const midiControls=legacyPositions?oldControls:uiControls;
 const ccOf=new Map();
 for(const b of [...root.querySelectorAll(':scope > midi > cc > binding')])if(b.getAttribute('type')==='control'&&b.getAttribute('level')==='ui'&&b.getAttribute('parameter')!=='VALUE')b.setAttribute('data-done','1');else if(b.getAttribute('type')==='control'&&b.getAttribute('level')==='ui'&&b.getAttribute('parameter')==='VALUE'){const target=b.hasAttribute('tags')?uiControls.find(e=>(e.getAttribute('tags')||'').split(',').map(q=>q.trim()).some(t=>b.getAttribute('tags').split(',').includes(t))):midiControls[Number(b.getAttribute('controlIndex')??b.getAttribute('position'))];if(target&&!ccOf.has(target))ccOf.set(target,Number(b.parentElement.getAttribute('number')));b.setAttribute('data-done','1');}
 const ADSR={A:'Attaque',D:'Déclin',S:'Maintien',R:'Relâchement'};
 // Each XY axis is one independent normalized control. Capture MIDI/UI indices
 // above before creating these proxies: an XY pad occupies one original slot.
 for(const pad of root.querySelectorAll(':scope > ui xyPad, :scope > ui xy-pad'))for(const axis of [...pad.children]){
  if(!['x','y'].includes(axis.nodeName))continue;
  const raw=pad.getAttribute(axis.nodeName+'Value')??'0',value=Number(raw);
  if(!Number.isFinite(value)||value<0||value>1)throw Error('Decent Sampler : position XY invalide');
  const proxy=doc.createElement('control');proxy.setAttribute('value',raw);proxy.setAttribute('minValue','0');proxy.setAttribute('maxValue','1');
  proxy.setAttribute('parameterName',((pad.getAttribute('parameterName')||'XY').slice(0,34)+' · '+axis.nodeName.toUpperCase()));
  while(axis.firstChild)proxy.appendChild(axis.firstChild);axis.replaceWith(proxy);
 }
 const nameOf=(control,b,param,type)=>{let l=control?.getAttribute('label')||control?.getAttribute('parameterName')||'';
  // 3.29.26 : étiquette d'une lettre (Erhu : « V », « S ») : nom complet de l'auteur s'il existe, sauf ADSR
  if(l.length<=2&&!ADSR[l]&&control?.getAttribute('parameterName')&&control.getAttribute('parameterName').length>2)l=control.getAttribute('parameterName');if(ADSR[l])l=ADSR[l];else if({attack:1,decay:1,sustain:1,release:1}[l])l=ADSR[l[0].toUpperCase()]; // noms en minuscules seulement (Spellsinger garde « Attack »)
  if(!l)l=param==='FX_FILTER_FREQUENCY'?'Filtre':param==='FX_FILTER_RESONANCE'?'Résonance':param==='AMP_VOLUME'?(control.querySelectorAll('binding').length>1?'Mélange des couches':'Volume'):cap(param||control?.nodeName||'?');
  if(type==='modulator')l={ENV_ATTACK:'Attaque du filtre',ENV_DECAY:'Déclin du filtre',ENV_SUSTAIN:'Maintien du filtre',ENV_RELEASE:'Relâchement du filtre',MOD_AMOUNT:'Ouverture du filtre'}[param]||l;
  if(/moon/i.test(l)&&ccOf.get(control)===1)l='Nuance (lune)';const cc=ccOf.get(control);return (cc!=null&&!new RegExp('CC\\s*'+cc+'\\b','i').test(l)?l+' · CC'+cc:l).slice(0,40);};
 // 3.26.19 : effets de l'instrument (réverbération à IR fournie, réverbération, écho) gardés et rejoués par Pupitre
 const chain=[...root.querySelectorAll(':scope > effects > effect')].map(e=>{const t=e.getAttribute('type');
  const sendOf=()=>e.hasAttribute('pupitreSend')?{send:Math.max(0,Math.min(15,Math.round(num(e.getAttribute('pupitreSend'),0))))}:{};
  if(t==='convolution')return{type:'conv',ir:e.getAttribute('irFile')||'',mix:Math.max(0,Math.min(1,num(e.getAttribute('mix'),num(e.getAttribute('wetLevel'),.5)))),...sendOf()};
  if(t==='reverb')return{type:'reverb',wet:Math.max(0,Math.min(1,num(e.getAttribute('wetLevel'),.5))),room:Math.max(0,Math.min(1,num(e.getAttribute('roomSize'),.7))),damp:Math.max(0,Math.min(1,num(e.getAttribute('damping'),.3)))};
  if(/^lowpass/.test(t))return{type:'lp',hz:Math.max(20,Math.min(22000,num(e.getAttribute('frequency'),22000))),res:Math.max(.1,Math.min(10,num(e.getAttribute('resonance'),.7)))};
  // 3.26.31 : écho calé sur le tempo (Decent 1.10, delayTimeFormat="musical_time") : valeur 0…20 de la table de Decent,
  // gardée en temps (noires) et recalculée au tempo du morceau. Avant, l'écho était ignoré (VT Strands : 11 presets).
  if(t==='delay'&&e.getAttribute('delayTimeFormat')==='musical_time'){const i=Math.max(0,Math.min(20,Math.round(num(e.getAttribute('delayTime'),13))));return{type:'delay',beats:MUSICAL_TIME[i],time:MUSICAL_TIME[i]*.5,fb:Math.max(0,Math.min(.92,num(e.getAttribute('feedback'),.2))),wet:Math.max(0,Math.min(1,num(e.getAttribute('wetLevel'),.5))),offset:num(e.getAttribute('stereoOffset'),0),...sendOf()};}
  /* 3.29.39 : défauts de la documentation Decent (delayTime 0,7 s, feedback 0,2, wetLevel 0,5) */
  if(t==='delay')return{type:'delay',time:Math.max(.001,Math.min(4,num(e.getAttribute('delayTime'),.7))),fb:Math.max(0,Math.min(.92,num(e.getAttribute('feedback'),.2))),wet:Math.max(0,Math.min(1,num(e.getAttribute('wetLevel'),.5))),offset:num(e.getAttribute('stereoOffset'),0),...sendOf()};
  ignored.push('effet '+t);return{type:'other',name:t};}); // (un écho « delay » est toujours traité plus haut)
 const FXP={FX_MIX:['conv','mix'],FX_WET_LEVEL:['*','wet'],FX_DELAY_TIME:['delay','time'],FX_FEEDBACK:['delay','fb'],FX_REVERB_WET_LEVEL:['reverb','wet'],FX_REVERB_ROOM_SIZE:['reverb','room'],FX_REVERB_DAMPING:['reverb','damp'],FX_FILTER_FREQUENCY:['lp','hz'],FX_FILTER_RESONANCE:['lp','res']};
 const FXNAME={'reverb amount':'Réverbération','reverb mix':'Réverbération','reverb':'Réverbération','delay amt':'Écho','delay':'Écho','delay time':'Temps d’écho','feedback':'Répétitions de l’écho','room size':'Taille de la salle','damping':'Amortissement','damp':'Amortissement','size':'Taille de la salle','tone':'Brillance','time':'Temps d’écho'};
 const mods=[...root.querySelectorAll(':scope > modulators > *')];
 const pitchLfo=new Set(mods.map((m,i)=>m.nodeName==='lfo'&&[...m.querySelectorAll(':scope > binding')].some(b=>/^(GLOBAL|GROUP)_TUNING$/.test(b.getAttribute('parameter')||''))?i:-1).filter(i=>i>=0));
 // 3.29.27 : LFO de hauteur de l'auteur (Erhu) rejoué voix par voix par le vibrato des banques ; ses boutons Fréquence,
 // Quantité et Délai deviennent des réglages de piste (VIB_FREQ, VIB_AMOUNT, VIB_DELAY)
 const lfoTargets=new Map();
 for(const i of pitchLfo){const m=mods[i],bs=[...m.querySelectorAll(':scope > binding')].filter(b=>/^(GLOBAL|GROUP)_TUNING$/.test(b.getAttribute('parameter')||''));
  const range=Math.max(...bs.map(b=>Math.max(Math.abs(num(b.getAttribute('translationOutputMin'),0)),Math.abs(num(b.getAttribute('translationOutputMax'),1)))),0);
  const vib={frequency:Math.max(0,Math.min(50,num(m.getAttribute('frequency'),1))),delay:Math.max(0,Math.min(10,num(m.getAttribute('delayTime'),0))),amount:Math.max(0,Math.min(1,num(m.getAttribute('modAmount'),1))),cents:Math.max(0,Math.min(1200,range*100))};
  const tg=[...new Set(bs.flatMap(b=>b.getAttribute('parameter')==='GLOBAL_TUNING'||b.getAttribute('level')==='instrument'?groups.filter(g=>kept.has(g)):targetsOf(b,b.getAttribute('level'))))];
  if(!tg.length||!(vib.cents>0)||(m.getAttribute('shape')||'sine')!=='sine'){ignored.push('LFO de hauteur de l’auteur ('+(m.getAttribute('shape')||'sine')+')');continue;}
  lfoTargets.set(i,{vib,tg});}
 for(const m of mods){if(pitchLfo.has(mods.indexOf(m))){if(!lfoTargets.has(mods.indexOf(m)))continue;continue;}const bs=[...m.querySelectorAll(':scope > binding')];if(bs.length&&bs.every(b=>b.hasAttribute('data-done')))continue;const fb=bs.find(b=>b.getAttribute('type')==='effect'&&b.getAttribute('parameter')==='FX_FILTER_FREQUENCY');
  if(m.nodeName==='envelope'&&fb&&(fb.getAttribute('modBehavior')||'add')==='add'){const tab=parseTable(fb.getAttribute('translationTable'));for(const g of targetsOf(fb,fb.getAttribute('level')))if(lowpass.has(g)){fenvOf.set(g,{a:num(m.getAttribute('attack'),0),d:num(m.getAttribute('decay'),0),s:Math.max(0,Math.min(1,num(m.getAttribute('sustain'),1))),r:num(m.getAttribute('release'),.1),amt:num(m.getAttribute('modAmount'),1)});if(tab.length&&!filterTab.has(g))filterTab.set(g,tab);}}
  else ignored.push('modulation '+m.nodeName);}
 for(const b of [...root.querySelectorAll('binding')]){
  if(b.getAttribute('data-done')||b.parentElement?.parentElement?.nodeName==='modulators')continue;
  if(busImport?.handle(b,controls))continue;
  // 3.29.26 : liaison MIDI « labeled_knob » restée sans bouton rotatif visé (Felt & Fog : CC1 → une case de couche) : ignorée
  if(b.parentElement?.nodeName==='cc'&&b.getAttribute('level')==='ui'&&!['control','amp','effect','general','modulator','group'].includes(b.getAttribute('type'))){ignored.push('CC'+b.parentElement.getAttribute('number')+' : liaison « '+b.getAttribute('type')+' » vers un élément non réglable de l’interface, ignorée');continue;}
  if(b.getAttribute('type')==='velocity_binding'){const btn=b.closest('button');if(btn&&velFilter.size&&!controls.some(c=>c.el===btn)){const d=Number(btn.getAttribute('value')??1)?1:0,id='c'+controls.length;controls.push({el:btn,id,label:'Filtre selon la vélocité',d,kind:'fvel',lo:0,hi:1});for(const g of velFilter.keys()){const prev=g.getAttribute('pupitreCtl');g.setAttribute('pupitreCtl',(prev?prev+'!':'')+[id,'FILTER_VEL',0,1,d,''].join('|'));}}else if(!btn||!velFilter.size)ignored.push('bouton vélocité');continue;}
  const type=b.getAttribute('type'),param=b.getAttribute('parameter'),level=b.getAttribute('level'),control=b.parentElement,cc=control?.nodeName==='cc';
  if(type==='control'&&level==='ui')continue; // apparence de l'interface (visibilité, image, opacité, autres boutons)
  if(b.getAttribute('translation')==='fixed_value'&&/^(control|labeled-knob|knob|slider|labeled-slider)$/i.test(control?.nodeName||'')){ignored.push((control.getAttribute('parameterName')||control.getAttribute('label')||'bouton')+' (valeur de démarrage)');continue;}
  const levelParam=type==='effect'&&param==='LEVEL'&&level==='group';
  const filterParam=type==='effect'&&['FX_FILTER_FREQUENCY','FX_FILTER_RESONANCE'].includes(param)&&level==='group';
  if(type==='effect'&&(level==='instrument'||!level)&&FXP[param]&&/^(control|labeled-knob|knob|slider|labeled-slider)$/i.test(control?.nodeName||'')){
   const i=Number(b.getAttribute('position')??b.getAttribute('effectIndex')??0),e=chain[i],[want,k]=FXP[param];
   if(e&&e.beats!==undefined&&param==='FX_DELAY_TIME'){ignored.push((control.getAttribute('parameterName')||control.getAttribute('label')||'Temps d’écho')+' (calé sur le tempo du morceau, valeur du preset gardée)');continue;}
   if(e&&e.type!=='other'&&(want==='*'?e.type!=='conv'||k==='mix':e.type===want)){const key=e.type==='conv'&&k==='wet'?'mix':k;
    const cmin=num(control.getAttribute('minValue'),0),cmax=num(control.getAttribute('maxValue'),1),raw=num(control.getAttribute('value'),e[key]),x=Math.max(0,Math.min(1,(raw-cmin)/((cmax-cmin)||1)));
    let lo=cmin,hi=cmax,tab=null;if(b.getAttribute('translation')==='linear'||b.hasAttribute('translationOutputMin')){lo=num(b.getAttribute('translationOutputMin'),cmin);hi=num(b.getAttribute('translationOutputMax'),cmax);}
    else if(b.getAttribute('translation')==='table'){const pts=parseTable(b.getAttribute('translationTable'));if(pts.length){tab=pts.map(([px,py])=>[(px-cmin)/((cmax-cmin)||1),py]);lo=Math.min(...pts.map(q=>q[1]));hi=Math.max(...pts.map(q=>q[1]));}}
    else if(b.hasAttribute('factor')){const f=num(b.getAttribute('factor'),1);lo*=f;hi*=f;} // 3.26.23 : « factor » (bouton en pourcentage)
    e[key]=tab?evalTable(tab,x):lo+(hi-lo)*x;const nm=((l=>l.length>2?l:'')(control.getAttribute('label')||'')||control.getAttribute('parameterName')||control.getAttribute('label')||'');
    if(!controls.some(c=>c.el===control))controls.push({el:control,id:'c'+controls.length,label:(FXNAME[nm.toLowerCase()]||nm||'Effet').slice(0,40),d:+x.toFixed(4),kind:'fx',lo,hi,unit:key==='time'?'s':key==='hz'?'Hz':key==='res'?'q':'%',...(tab?{t:tab}:{}),fx:{i,k:key}});
    continue;}
  }
  if(type==='effect'&&level==='group'&&(param==='FX_FILTER_FREQUENCY'||param==='FX_MIX')){const idx=Number(b.getAttribute('effectIndex')??b.getAttribute('position')??0),want=param==='FX_MIX'?'chorus':'highpass';
   const tg=targetsOf(b,level).filter(g=>groupFx.get(g)?.some(q=>q.index===idx&&q.type===want));
   if(tg.length&&control&&/^(control|labeled-knob|knob|slider|labeled-slider|cc)$/i.test(control.nodeName)){
    const cmin=cc?0:num(control.getAttribute('minValue'),0),cmax=cc?1:num(control.getAttribute('maxValue'),1),raw=cc?1:num(control.getAttribute('value'),cmax),x=Math.max(0,Math.min(1,(raw-cmin)/((cmax-cmin)||1)));
    let tab=null,lo=num(b.getAttribute('translationOutputMin'),cmin),hi=num(b.getAttribute('translationOutputMax'),cmax);
    if(b.getAttribute('translation')==='table'){const pts=parseTable(b.getAttribute('translationTable'));if(pts.length>1)tab=pts.map(([px,py])=>[(px-cmin)/((cmax-cmin)||1),py]);}
    const y=tab?evalTable(tab,x):lo+(hi-lo)*x,p=want==='chorus'?'CHORUS_MIX':'HP_FREQ';
    let ctl=controls.find(c=>c.el===control);if(!ctl){ctl={el:control,id:'c'+controls.length,label:nameOf(control,b,param,type),d:+x.toFixed(4),kind:want==='chorus'?'mix':'filter',lo:tab?0:lo,hi:tab?1:hi,...(want==='highpass'?{unit:'Hz'}:{}),...(tab?{t:tab}:{}),...(ccOf.get(control)!=null?{cc:ccOf.get(control)}:{})};controls.push(ctl);}
    for(const g of tg){for(const q of groupFx.get(g))if(q.index===idx&&q.type===want){if(want==='chorus')q.mix=Math.max(0,Math.min(1,y));else q.hz=Math.max(10,Math.min(22000,y));}
     const prev=g.getAttribute('pupitreCtl');g.setAttribute('pupitreCtl',(prev?prev+'!':'')+[ctl.id,p,tab?0:lo,tab?1:hi,ctl.d,tab?tableText(tab):''].join('|'));}
    continue;}
  }
  if(type==='effect'&&!filterParam&&!levelParam){const owner=control?.nodeName==='option'?control.parentElement:control;ignored.push((owner?.getAttribute('label')||owner?.getAttribute('parameterName')||'effet')+' (effet Decent)');continue;}
  // 3.29.26 : une fréquence de filtre ne pilote le passe-bas de la couche que si l'effet visé EST ce passe-bas
  // (Felt & Fog : « Low Cut » vise un passe-haut ; il ne doit pas déplacer le « High Cut »)
  if(filterParam){const idx=Number(b.getAttribute('effectIndex')??0);if(!targetsOf(b,level).some(g=>(lowpassAll.get(g)||[]).some(q=>q.index===idx))){const owner=control;ignored.push((owner?.getAttribute('label')||owner?.getAttribute('parameterName')||'Filtre')+' (filtre de couche non passe-bas, réglage du preset gardé)');continue;}}
  // 3.26.10 : <control> (bouton générique de Decent), <labeled-knob>, <knob>, <slider> : leur valeur par défaut est un état fixe.
  // 3.26.12 : une molette MIDI (<cc>) devient un bouton de piste ; avant tout message, Decent joue le volume écrit (position haute).
  let label=nameOf(control,b,param,type);
  if(cc)label=(level==='tag'?cap(b.getAttribute('identifier')||'Couche'):'Molette')+' · CC'+control.getAttribute('number');
  const MODP={ENV_ATTACK:'FENV_A',ENV_DECAY:'FENV_D',ENV_SUSTAIN:'FENV_S',ENV_RELEASE:'FENV_R',MOD_AMOUNT:'FENV_AMT'};
  // 3.29.26 : vibrato LFO de l'auteur sur la hauteur (Erhu, Pianobook) et glissando : non reproduits par ce lecteur ;
  // réglages ignorés avec leur valeur, plutôt que refuser le preset. Pupitre a son propre vibrato et son portamento.
  if(type==='modulator'&&pitchLfo.has(Number(b.getAttribute('position')??b.getAttribute('modulatorIndex')??0))){const li=Number(b.getAttribute('position')??b.getAttribute('modulatorIndex')??0),L=lfoTargets.get(li),p={FREQUENCY:'VIB_FREQ',MOD_AMOUNT:'VIB_AMOUNT',MOD_DELAY_TIME:'VIB_DELAY',DELAY_TIME:'VIB_DELAY'}[param];
   if(!L||!p||!control||!/^(control|labeled-knob|knob|slider|labeled-slider|cc)$/i.test(control.nodeName)){ignored.push((control?.getAttribute('parameterName')||control?.getAttribute('label')||'LFO')+' (réglage de LFO non reproduit)');continue;}
   const cmin=cc?0:num(control.getAttribute('minValue'),0),cmax=cc?1:num(control.getAttribute('maxValue'),1),raw=cc?1:num(control.getAttribute('value'),cmin),x=Math.max(0,Math.min(1,(raw-cmin)/((cmax-cmin)||1))),lo=num(b.getAttribute('translationOutputMin'),cmin),hi=num(b.getAttribute('translationOutputMax'),cmax),y=lo+(hi-lo)*x;
   const key={VIB_FREQ:'frequency',VIB_AMOUNT:'amount',VIB_DELAY:'delay'}[p];L.vib[key]=key==='amount'?Math.max(0,Math.min(1,y)):Math.max(0,y);
   let ctl=controls.find(c=>c.el===control);if(!ctl){const nm=control.getAttribute('parameterName')||control.getAttribute('label')||'Vibrato';ctl={el:control,id:'c'+controls.length,label:(p==='VIB_FREQ'?'Vitesse du vibrato':p==='VIB_AMOUNT'?'Vibrato':'Délai du vibrato')+(nm.length>2&&!/vibrato/i.test(nm)?' · '+nm:''),d:+x.toFixed(4),kind:'mix',lo,hi,...(p==='VIB_FREQ'?{unit:'Hz'}:p==='VIB_DELAY'?{unit:'s'}:{}),...(ccOf.get(control)!=null?{cc:ccOf.get(control)}:{})};ctl.label=ctl.label.slice(0,40);controls.push(ctl);}
   for(const g of L.tg){const prev=g.getAttribute('pupitreCtl');g.setAttribute('pupitreCtl',(prev?prev+'!':'')+[ctl.id,p,lo,hi,ctl.d,''].join('|'));}
   continue;}
  // 3.29.27 : glissement de l'auteur (Erhu « Glide ») : en jeu monophonique, la nouvelle note part de la hauteur de la
  // précédente et la rejoint en ce temps (secondes, réglage de piste GLIDE)
  if(param==='GLIDE_TIME'&&control&&/^(control|labeled-knob|knob|slider|labeled-slider|cc)$/i.test(control.nodeName)){const cmin=cc?0:num(control.getAttribute('minValue'),0),cmax=cc?1:num(control.getAttribute('maxValue'),1),raw=cc?0:num(control.getAttribute('value'),cmin),x=Math.max(0,Math.min(1,(raw-cmin)/((cmax-cmin)||1))),lo=Math.max(0,num(b.getAttribute('translationOutputMin'),0)),hi=Math.min(10,Math.max(lo,num(b.getAttribute('translationOutputMax'),1)));
   let ctl=controls.find(c=>c.el===control);if(!ctl){ctl={el:control,id:'c'+controls.length,label:'Glissement entre notes',d:+x.toFixed(4),kind:'mix',lo,hi,unit:'s',...(ccOf.get(control)!=null?{cc:ccOf.get(control)}:{})};controls.push(ctl);}
   for(const g of groups.filter(g=>kept.has(g))){const prev=g.getAttribute('pupitreCtl');g.setAttribute('pupitreCtl',(prev?prev+'!':'')+[ctl.id,'GLIDE',lo,hi,ctl.d,''].join('|'));}
   continue;}
  const okType=type==='modulator'?!!MODP[param]&&mods[Number(b.getAttribute('position')||0)]&&fenvOf.size:filterParam||levelParam||['amp','general','group'].includes(type)&&!!PARAMS[param];
  if(!okType||!control||!/^(control|labeled-knob|knob|slider|labeled-slider|cc)$/i.test(control.nodeName))throw Error('Decent Sampler : commande non reproductible ('+label+' → '+type+'/'+param+'). Fournir un preset statique.');
  const cmin=cc?0:num(control.getAttribute('minValue'),0),cmax=cc?1:num(control.getAttribute('maxValue'),1),tr=b.getAttribute('translation')||'fixed_range';
  const raw=cc?cmax:num(control.getAttribute('value')??control.getAttribute('defaultValue'),param==='AMP_VOLUME'?cmax:NaN);
  let x=Math.max(0,Math.min(1,(raw-cmin)/((cmax-cmin)||1)));
  // Cahier « niveau, dynamique et relief » (lot 4) : une molette CC1 (nuance) ou CC11 (expression) qui dose le volume
  // ne démarre jamais à mi-course (valeur 64 enregistrée dans le preset) : départ à 110/127 (~87 %), la course haute
  // reste disponible pour les crescendos. Valeur déjà haute ou basse volontaire : inchangée.
  {const ccn0=cc?Number(control.getAttribute('number')):ccOf.get(control);
   if((ccn0===1||ccn0===11)&&(param==='AMP_VOLUME'||param==='LEVEL')&&x>0.05&&x<=0.55)x=110/127;}
  let v=raw,lo=cmin,hi=cmax,linear=tr==='linear'||tr==='fixed_range',table=null;
  if(linear&&(tr==='linear'||b.hasAttribute('translationOutputMin')||b.hasAttribute('translationOutputMax'))){lo=num(b.getAttribute('translationOutputMin'),cmin);hi=num(b.getAttribute('translationOutputMax'),cmax);v=lo+(hi-lo)*x;}
  else if(tr==='table'){const pts=parseTable(b.getAttribute('translationTable'));if(!pts.length)throw Error('Decent Sampler : table de commande invalide ('+label+')');
   table=pts.map(([px,py])=>[(px-cmin)/((cmax-cmin)||1),py]);v=evalTable(table,x);lo=Math.min(...pts.map(q=>q[1]));hi=Math.max(...pts.map(q=>q[1]));}
  else if(!linear)throw Error('Decent Sampler : traduction de commande non prise en charge '+tr+' ('+label+')');
  if(!Number.isFinite(v)||param==='AMP_VOLUME'&&(v<0||lo<0||hi<0))throw Error('Decent Sampler : valeur par défaut invalide pour '+label);
  let targets;
  if(level==='tag'&&param==='AMP_VOLUME'){
   const tag=b.getAttribute('identifier');
   targets=groups.filter(g=>kept.has(g)).flatMap(g=>[...g.querySelectorAll(':scope > sample')].filter(s=>[groupsEl,g,s].some(e=>(e.getAttribute('tags')||'').split(',').map(t=>t.trim()).includes(tag))));
   // A binding sets its tag's gain; it does not multiply the saved initial tag
   // volume a second time. Other tags and ordinary group/sample gains remain.
   for(const t of root.querySelectorAll(':scope > tags > tag'))if(t.getAttribute('name')===tag)t.setAttribute('volume','1');
  }else targets=type==='modulator'?[...fenvOf.keys()]:targetsOf(b,level);
  if(!targets.length){ignored.push(label+' (aucune couche)');continue;}
  // filtre de couche : la position du bouton (0…1) passe par sa table ; l'enveloppe de filtre s'ajoute à cette position
  let p=param,kind=param==='AMP_VOLUME'?'volume':PARAMS[param],unit=null;
  if(filterParam){if(param==='FX_FILTER_FREQUENCY'){p='FILTER_POS';kind='filter';unit='Hz';const tab=table||[[0,lo],[1,hi]];for(const g of targets){if(!lowpass.has(g))continue;filterTab.set(g,tab);filterX.set(g,x);}table=tab;lo=0;hi=1;}
   else{p='FILTER_RES';kind='res';unit='q';}}
  if(levelParam){p='AMP_DB';kind='volume';unit='dB';for(const g of targets)gainBound.add(g);}
  if(type==='modulator'){p=MODP[param];kind=p.toLowerCase();unit=p==='FENV_S'||p==='FENV_AMT'?'%':'s';for(const g of targets){const e=fenvOf.get(g),k={FENV_A:'a',FENV_D:'d',FENV_S:'s',FENV_R:'r',FENV_AMT:'amt'}[p];e[k]=v;}}
  if(['attack','decay','release'].includes(kind))unit='s';
  const attr=PARAMS[param],isLive=(filterParam||levelParam||type==='modulator'||linear&&live.has(param)||tr==='table'&&param==='AMP_VOLUME')&&Math.abs(hi-lo)>1e-9&&(param!=='ENV_SUSTAIN'||lo>=0&&hi<=1)&&(param==='AMP_VOLUME'||filterParam||levelParam||lo>=0&&hi<=60);
  let ctl=null;
  if(isLive){ctl=controls.find(c=>c.el===control);if(!ctl){const ccn=ccOf.get(control)??(cc&&Number.isInteger(+control.getAttribute('number'))?+control.getAttribute('number'):undefined);ctl={el:control,id:'c'+controls.length,label,d:+x.toFixed(4),kind,lo,hi,...(unit?{unit}:{}),...(table&&unit==='Hz'?{t:table}:{}),...(ccn!=null?{cc:ccn}:{})};controls.push(ctl);}else if(ctl.kind!==kind)ctl.kind='mix';}
  for(const g of targets){
   if(ctl){const prev=g.getAttribute('pupitreCtl');g.setAttribute('pupitreCtl',(prev?prev+'!':'')+[ctl.id,p,lo,hi,ctl.d,table&&p==='AMP_VOLUME'?tableText(table):''].join('|'));}
   if(filterParam||levelParam||type==='modulator')continue;
   if(attr==='volume'){if(!ctl){g.setAttribute('volume',String(lin(g.getAttribute('groupVolume')??g.getAttribute('volume'))*v));g.removeAttribute('groupVolume');}}
   else{const long={attack:'ampEnvAttack',decay:'ampEnvDecay',sustain:'ampEnvSustain',release:'ampEnvRelease',pan:'groupPan',tuning:'groupTuning'}[attr];g.removeAttribute(long);g.setAttribute(attr,String(v));
    if(['attack','decay','sustain','release'].includes(attr))for(const smp of g.querySelectorAll('sample')){smp.removeAttribute(attr);smp.removeAttribute(long);}}
  }
  if(!ctl)applied.push(label+' = '+(+v.toFixed(3)));
 }
 for(const [g,list] of gainFx)if(!gainBound.has(g)){const db=list.reduce((a,q)=>a+q.level,0);if(db)g.setAttribute('volume',String(lin(g.getAttribute('groupVolume')??g.getAttribute('volume'))*10**(db/20))),g.removeAttribute('groupVolume');}
 if(chosen||toggled.off.size)for(const g of groups)if(!kept.has(g))g.remove();
 if(toggled.off.size)applied.push('couches éteintes dans le preset non importées ('+[...toggled.off].map(g=>g.getAttribute('name')||'?').join(', ')+')');
 for(const [g,{btn,on}] of switchable){if(!kept.has(g))continue;let ctl=controls.find(c=>c.el===btn);if(!ctl){ctl={el:btn,id:'c'+controls.length,label:('Couche · '+(g.getAttribute('name')||'sans nom')).slice(0,40),d:on?1:0,kind:'choice',options:['Coupée','Allumée'],lo:0,hi:1};controls.push(ctl);}
  const prev=g.getAttribute('pupitreCtl');g.setAttribute('pupitreCtl',(prev?prev+'!':'')+[ctl.id,'LAYER_ON',0,1,ctl.d,''].join('|'));}
 for(const {vib,tg} of lfoTargets.values())for(const g of tg)if(!g.hasAttribute('pupitreVibrato'))g.setAttribute('pupitreVibrato',JSON.stringify(vib));
 for(const [g,list] of groupFx){const live=list.filter(q=>q.type==='chorus'?q.mix>1e-4||/CHORUS_MIX/.test(g.getAttribute('pupitreCtl')||''):q.type==='highpass'?q.hz>35||/HP_FREQ/.test(g.getAttribute('pupitreCtl')||''):Math.abs(q.gain)>.05||q.type!=='peak');if(live.length)g.setAttribute('pupitreGroupFx',JSON.stringify(live.map(({index,...q})=>q)));}
 for(const [g,list] of lowpassAll)if(list.length>1)g.setAttribute('pupitreExtraFilters',JSON.stringify(list.slice(1).map(q=>({type:q.type,hz:q.hz,res:q.res,velocity:velFilter.get(g)?.effectIndex===q.index}))));
 for(const [g,vf] of velFilter)g.setAttribute('pupitreVf',[vf.full,+vf.x0.toFixed(4),vf.main?1:0,tableText(vf.tab)].join('|'));
 for(const [g,lp] of lowpass){const tab=filterTab.get(g);if(!tab)continue;g.setAttribute('pupitreFtab',tableText(tab));g.setAttribute('pupitreFx0',String(+(filterX.get(g)??invertTable(tab,lp.hz)).toFixed(4)));const e=fenvOf.get(g);if(e)g.setAttribute('pupitreFenv',[e.a,e.d,e.s,e.r,e.amt].join('|'));}
 // Retain every authored convolution room. The saved effect path, not a
 // guessed zero-based menu index, defines the initial room (menus are 1-based).
 for(const menu of root.querySelectorAll(':scope > ui menu')){
  const options=[...menu.querySelectorAll(':scope > option')],links=options.map(o=>[...o.querySelectorAll(':scope > binding')]);
  if(!links.length||!links.every(q=>q.length===1&&q[0].getAttribute('parameter')==='FX_IR_FILE'&&q[0].getAttribute('level')==='instrument'&&q[0].getAttribute('translation')==='fixed_value'))continue;
  const index=Number(links[0][0].getAttribute('effectIndex')??links[0][0].getAttribute('position')??0),e=chain[index];if(e?.type!=='conv'||links.some(q=>Number(q[0].getAttribute('effectIndex')??q[0].getAttribute('position')??0)!==index))continue;
  e.irOptions=options.map((o,i)=>({name:(o.getAttribute('name')||'Salle '+(i+1)).slice(0,64),ir:links[i][0].getAttribute('translationValue')}));
  if(e.irOptions.length>32)throw Error('Decent : trop de réponses impulsionnelles');
  const initial=e.irOptions.findIndex(q=>q.ir===e.ir);if(initial<0)throw Error('Decent : réponse sauvegardée absente du menu');
  controls.push({el:menu,id:'c'+controls.length,label:busImport&&!busImport.sendFolded?'Espace · Air':busImport?.sendFolded?'Salle de l’auteur':(menu.getAttribute('label')||menu.getAttribute('parameterName')||'Espace auteur').slice(0,40),kind:'choice',d:initial/Math.max(1,options.length-1),lo:0,hi:1,options:e.irOptions.map(q=>q.name),fx:{i:index,k:'irChoice'}});
  for(let i=ignored.length-1;i>=0;i--)if(ignored[i]===((menu.getAttribute('label')||menu.getAttribute('parameterName')||'effet')+' (effet Decent)'))ignored.splice(i,1);
 }
 const removed=[];for(const name of ['ui','effects','modulators','midi','buses']){const nodes=[...root.querySelectorAll(':scope > '+name)];if(nodes.length)removed.push(name);nodes.forEach(n=>n.remove());}
 for(const a of [...root.attributes])if(!['minVersion','name'].includes(a.name))root.removeAttribute(a.name);
 const random=root.querySelectorAll('[seqMode="random"], [seqMode="true_random"]').length;
 const unsupportedCC=[...new Set([...ccOf].filter(([el])=>!controls.some(c=>c.el===el)).map(([,cc])=>cc))];
 if(unsupportedCC.length)ignored.push('CC '+unsupportedCC.join(', ')+' : commande auteur non reproduite ; aucune modulation générique substituée');
 // 3.26.31 : un bouton relié à d'autres couches que celles de cette variante n'est pas « ignoré » s'il agit sur au moins une
 for(let k=ignored.length-1;k>=0;k--){const m=/^(.*) \(aucune couche\)$/.exec(ignored[k]);if(m&&controls.some(c=>c.label===m[1]))ignored.splice(k,1);}
 const changed=applied.length||ignored.length||removed.length||random||controls.length||variants.length>1;
 const note=changed?{name:'Version compatible du preset',text:[...new Set(busImport?.notes||[]),busImport&&!busImport.sendFolded?'Micros et filtres routés séparément, puis effets de l’instrument.':'',removed.length?(busImport?'Interface Decent remplacée ; données de routage et paramètres compatibles traduits pour Pupitre.':'Retiré : '+removed.join(', ')+' (interface et molette de Decent ; réverbération et écho de la banque rejoués par Pupitre).'):'',applied.length?'Boutons du preset fixés à leur valeur par défaut : '+applied.join(' ; ')+'.':'',controls.length?'Boutons réglables sur la piste : '+controls.map(c=>c.label).join(', ')+'.':'',ignored.length?'Commandes d’effet ignorées : '+[...new Set(ignored)].join(' ; ')+'.':'',random?'Choix aléatoire des prises conservé selon seqMode ; pas de répétition immédiate en mode random avec plus de deux positions.':'',variants.length>1?'Variante « '+chosen.name+' » parmi '+variants.length+' : '+variants.map(v=>v.name).join(', ')+'.':''].filter(Boolean).join(' ')}:null;
 // 3.29.26 : même nom pour plusieurs couches (« Vol », « High Cut ») : nom de la couche ajouté
 {const count=new Map();for(const c of controls)count.set(c.label,(count.get(c.label)||0)+1);
  for(const c of controls)if(count.get(c.label)>1&&c.el){const bd=[...c.el.querySelectorAll('binding')].find(x=>x.getAttribute('level')==='group');const g=bd&&groups[Number(bd.getAttribute('groupIndex')??bd.getAttribute('position'))];if(g?.getAttribute('name'))c.label=(c.label+' · '+g.getAttribute('name')).slice(0,40);}}
 // 3.29.27 : fiche de fidélité à l'auteur : reproduit / approché / ignoré
 const rep=[],approx=[],has=sel=>!!root.querySelector(sel);
 if(busImport?.sendFolded){rep.push('Bus d’effets de l’auteur (salle, écho) avec le dosage de chaque couche');approx.push('Dosage d’envoi de chaque couche figé à la valeur du preset');}
 else if(busImport?.buses?.length)rep.push('Bus de micros de l’auteur et leurs filtres');
 if(chain.some(e=>e.type==='conv'))approx.push('Réverbération à réponse impulsionnelle : niveau de la salle calibré par Pupitre');
 if(chain.some(e=>e.irOptions))rep.push('Menu de salles de l’auteur');
 const gfxTypes=[...new Set([...groupFx.values()].flat().map(q=>({highpass:'passe-haut',chorus:'chorus',peak:'égaliseur',notch:'coupe-bande',bandpass:'passe-bande'})[q.type]))];
 if(lowpass.size||gfxTypes.length)rep.push('Effets de couche : '+['passe-bas',...gfxTypes].filter((x,i)=>i||lowpass.size).join(', '));
 if(gfxTypes.includes('chorus'))approx.push('Chorus de couche : modèle de Pupitre (retard modulé de 7 ms)');
 if(lfoTargets.size)rep.push('Vibrato LFO de l’auteur, vitesse et quantité réglables');
 if(has('[attackCurve],[decayCurve],[releaseCurve]')){rep.push('Courbes d’enveloppe de l’auteur');approx.push('Courbes d’enveloppe : forme approchée par segments');}
 if(switchable.size)rep.push('Couches allumables ('+[...switchable.keys()].filter(g=>kept.has(g)).length+') comme les cases de l’auteur');
 if(controls.some(c=>/Glissement/.test(c.label)))rep.push('Glissement entre notes en jeu monophonique');
 if(has('[silencedByTags]'))rep.push('Jeu monophonique et étouffement par tags');
 if(fenvOf.size)rep.push('Enveloppe de filtre');
 if(controls.length)rep.push(controls.length+' bouton'+(controls.length>1?'s':'')+' de l’auteur sur la piste');
 if(applied.length)approx.push('Boutons figés à leur valeur du preset : '+applied.slice(0,6).join(' ; ')+(applied.length>6?'…':''));
 if(random)approx.push('Choix aléatoire des prises : sans répétition immédiate quand il y a plus de deux positions');
 // 3.29.27 : interface de l'auteur : position, taille et couleurs de chaque bouton, textes fixes, fond
 const argb=v=>{const m=/^#?([0-9a-f]{8}|[0-9a-f]{6})$/i.exec(v||'');if(!m)return null;const x=m[1].length===6?'FF'+m[1]:m[1],b=i=>parseInt(x.slice(i,i+2),16);return 'rgba('+b(2)+','+b(4)+','+b(6)+','+ +(b(0)/255).toFixed(3)+')';};
 const numA=(el,k)=>{const x=Number(el.getAttribute(k));return el.hasAttribute(k)&&Number.isFinite(x)?x:null;};
 let ui=null;
 if(uiRoot){const W=numA(uiRoot,'width')||812,H=numA(uiRoot,'height')||375,tabs=[...uiRoot.querySelectorAll(':scope > tab')];
  const r4=x=>+x.toFixed(4),box=el=>{const x=numA(el,'x'),y=numA(el,'y');if(x==null||y==null)return null;const w=numA(el,'width')??40,hh=numA(el,'height')??w;if(!(w>0&&hh>0))return null;return {x:r4(Math.min(1,Math.max(0,x/W))),y:r4(Math.min(1,Math.max(0,y/H))),w:r4(Math.min(1,w/W)),h:r4(Math.min(1,hh/H))};};
  const tabOf=el=>Math.max(0,tabs.indexOf(el.closest('tab'))),shown=el=>el.getAttribute('visible')!=='false'&&el.closest('ui')===uiRoot;
  const color=(o,k,v)=>{const c=argb(v);if(c)o[k]=c;};
  const placed=[];for(const c of controls){if(!c.el||!shown(c.el))continue;const b=box(c.el);if(!b)continue;const q={id:c.id,...b,tab:tabOf(c.el),style:(c.el.getAttribute('style')||c.el.nodeName).slice(0,40)};
   color(q,'fg',c.el.getAttribute('trackForegroundColor')||c.el.getAttribute('mainColor'));color(q,'bg',c.el.getAttribute('trackBackgroundColor')||c.el.getAttribute('bgColor'));color(q,'text',c.el.getAttribute('textColor'));
   const lab=c.el.getAttribute('label');if(lab&&c.el.nodeName!=='button')q.label=lab.slice(0,40);placed.push(q);}
  const labels=[...uiRoot.querySelectorAll('label')].filter(shown).slice(0,60).map(l=>{const b=box(l),q={text:(l.getAttribute('text')||'').slice(0,80),...b,tab:tabOf(l)};color(q,'color',l.getAttribute('textColor'));const ts=numA(l,'textSize');if(ts)q.size=r4(ts/H);const al=l.getAttribute('hAlign');if(/^(left|right|center)$/.test(al||''))q.align=al;return b&&q.text.trim()?q:null;}).filter(Boolean);
  if(placed.length){ui={width:W,height:H,tabs:tabs.map(t=>(t.getAttribute('name')||'').slice(0,30)),controls:placed,labels};color(ui,'bgColor',uiRoot.getAttribute('bgColor'));const bgi=uiRoot.getAttribute('bgImage');if(bgi&&/\.(png|jpe?g|webp)$/i.test(bgi))ui.bgImage=bgi.slice(0,300);rep.push('Interface de l’auteur : '+placed.length+' bouton'+(placed.length>1?'s':'')+' à leur place');}
 }
 const fidelity={reproduced:rep.slice(0,20).map(x=>x.slice(0,160)),approximated:approx.slice(0,20).map(x=>x.slice(0,160)),ignored:[...new Set(ignored)].slice(0,20).map(x=>x.slice(0,160))};
 return {buses:busImport?.buses||null,fidelity,ui,polyphonic:!!busImport?.polyphonic,unsupportedCC,text:new XMLSerializer().serializeToString(doc),note,controls:controls.map(({el,...c})=>c),fx:busImport?chain:chain.some(e=>e.type==='conv'&&e.ir||e.type==='reverb'||e.type==='delay'||e.type==='lp'&&(e.hz<20000||controls.some(c=>c.fx?.k==='hz')))?chain:null,variant:busImport?.playingVariant||(chosen?{key:chosen.key,name:chosen.name,count:variants.length}:null)};
}
export const CTL_PARAMS=['GLIDE','LAYER_ON','HP_FREQ','CHORUS_MIX','AMP_VOLUME','ENV_ATTACK','ENV_DECAY','ENV_SUSTAIN','ENV_RELEASE','FILTER_POS','FILTER_RES','FENV_A','FENV_D','FENV_S','FENV_R','FENV_AMT','FILTER_VEL','AMP_DB','AMP_VEL_TRACK','VIB_FREQ','VIB_DELAY','VIB_AMOUNT'];
export function parseDecent(text){
 if(text.length>4*1048576||/<!DOCTYPE|<!ENTITY/i.test(text))throw Error('Decent Sampler : XML trop volumineux ou déclarations externes refusées');
  const doc=parseDecentXml(text),root=doc.documentElement;
 if(doc.querySelector('parsererror')||root.nodeName!=='DecentSampler'||doc.querySelectorAll('*').length>50000)throw Error('Decent Sampler : XML invalide');
 for(const n of root.attributes)if(!['minVersion','name'].includes(n.name))throw Error('Decent Sampler : attribut racine non pris en charge '+n.name);
 for(const el of root.children)if(!['groups','ui','tags'].includes(el.nodeName)&&!(['effects','modulators','midi','buses'].includes(el.nodeName)&&!el.children.length&&!el.attributes.length))throw Error('Decent Sampler : section non prise en charge '+el.nodeName);
 if(root.querySelector('binding,bindings'))throw Error('Decent Sampler : liaisons de commandes non prises en charge ; fournir un preset statique sans bindings');
 const groups=[...root.children].filter(e=>e.nodeName==='groups');if(groups.length!==1)throw Error('Decent Sampler : un seul élément groups est requis');
 let sustainOver=0;
 const notices=[{name:'Compatibilité Decent Sampler',text:'Cartographie, fichiers audio et paramètres statiques importés. Interface Decent non reproduite. Enveloppes : temps/niveaux conservés ; courbes rendues par le moteur Pupitre, sans garantie d’équivalence exacte avec Decent Sampler. Pas d’exécution de scripts ni de déduction de legato enregistré.'}];
 function attrs(el){const a={};for(const x of el.attributes){if(x.name==='ampVelTrack'){a[x.name]=x.value;continue;}if(!allowed.has(x.name))throw Error('Decent Sampler : paramètre non pris en charge '+x.name);a[x.name]=x.value;}return a;}
 function envelope(raw){const a={...raw};for(const [short,long]of [['attack','ampEnvAttack'],['decay','ampEnvDecay'],['sustain','ampEnvSustain'],['release','ampEnvRelease']])if(a[long]!==undefined)a[short]=a[long];return a;}
 const top=attrs(groups[0]),out=[];let disabled=0;
 const tagDefs=new Map([...root.querySelectorAll(':scope > tags > tag')].map(t=>[t.getAttribute('name'),t]));
 let groupIndex=-1;for(const group of groups[0].children){groupIndex++;if(group.nodeName!=='group')throw Error('Decent Sampler : élément groups non pris en charge '+group.nodeName);const ga=attrs(group);
  for(const sample of group.children){if(sample.nodeName!=='sample')throw Error('Decent Sampler : élément group non pris en charge '+sample.nodeName);if(sample.children.length)throw Error('Decent Sampler : sous-éléments audio non pris en charge');const sa=attrs(sample),a={...envelope(top),...envelope(ga),...envelope(sa)};
   if(!bool(top,'enabled',true)||!bool(ga,'enabled',true)||!bool(sa,'enabled',true)){disabled++;continue;}
   if(!a.path||!(/\.(wav|flac|aif|aiff)$/i.test(a.path))||/^(?:[a-z]+:|\/|\\)/i.test(a.path)||a.path.includes('\0'))throw Error('Decent Sampler : chemin audio relatif WAV/FLAC/AIFF requis');
   const tagNames=[...new Set([top.tags,ga.tags,sa.tags].flatMap(s=>String(s||'').split(',').map(t=>t.trim()).filter(Boolean)))];let tagGain=1,tagPan=0,tagOn=true;
   for(const name of tagNames){const t=tagDefs.get(name);if(!t)continue;tagGain*=gain(t.getAttribute('volume')??undefined);tagPan+=numeric(Object.fromEntries([...t.attributes].map(a=>[a.name,a.value])),'pan',0);if(t.getAttribute('enabled')==='false'||t.getAttribute('enabled')==='0')tagOn=false;}
   const product=gain(top.globalVolume??top.volume)*gain(ga.groupVolume??ga.volume)*gain(sa.volume)*tagGain;if(!Number.isFinite(product))throw Error('Decent Sampler : volume hors limites');if(product===0||!tagOn){disabled++;continue;}
   const trigger=a.trigger||'attack';if(!['attack','release'].includes(trigger))throw Error('Decent Sampler : trigger non pris en charge '+trigger);
   const mode=a.seqMode||'always';if(!['always','round_robin','random','true_random'].includes(mode))throw Error('Decent Sampler : seqMode non pris en charge '+mode);
   const rootNote=numeric(a,'rootNote',NaN),track=numeric(a,'pitchKeyTrack',1),loop=bool(a,'loopEnabled',a.loopStart!==undefined||a.loopEnd!==undefined),one=!bool(a,'ampEnvEnabled',true),delay=numeric(a,'delay',0),unit=a.delayUnit||'seconds';if(!['seconds','samples'].includes(unit)||one&&loop)throw Error('Decent Sampler : délai en beats ou one-shot bouclé non pris en charge');
   const sumTune=numeric(top,'globalTuning',0)+numeric(ga,'groupTuning',0)+numeric(a,'tuning',0),volume=20*Math.log10(product);
   const r={...(trigger==='release'?{trigger,releaseHoldLow:numeric(a,'loHoldTime',0),...(a.hiHoldTime!==undefined?{releaseHoldHigh:numeric(a,'hiHoldTime',0)}:{})}:{}),...(one?{ampEnvelope:false}:{}),...(a.releaseCurve!==undefined&&numeric(a,'releaseCurve',100)===0?{linearRelease:true}:{}),root:rootNote,lokey:numeric(a,'loNote',0),hikey:numeric(a,'hiNote',127),lovel:numeric(a,'loVel',0),hivel:numeric(a,'hiVel',127),art:'sus',samplePath:a.path,decentImport:true,
    attack:numeric(a,'attack',.001),decay:numeric(a,'decay',0),sustain:(v=>v>1&&v<=100?(sustainOver=Math.max(sustainOver,v),1):v)(numeric(a,'sustain',1)),release:numeric(a,'release',.05),hold:numeric(a,'ampEnvHold',0),delay:numeric(a,'ampEnvDelay',0),
    sampleDelay:unit==='seconds'?delay:0,sampleDelayFrames:unit==='samples'?delay:0,scaleTuning:track*100,tune:sumTune*100*(bool(a,'tuningIgnoresKeyTrack',false)?1:track),volume,pan:Math.max(-1,Math.min(1,(numeric(a,'pan',0)+numeric(top,'globalPan',0)+numeric(ga,'groupPan',0)+tagPan)/100)),
    velocityMode:'linear',ampVelTrack:numeric(a,'ampVelTrack',1),offset:numeric(a,'start',0),end:a.end===undefined?null:numeric(a,'end',0)+1,loopExplicit:trigger==='release'||one||a.loopEnabled!==undefined||loop,loopMode:trigger==='release'||one?'one_shot':loop?(bool(a,'loopDuringRelease',true)?'loop_continuous':'loop_sustain'):'no_loop',loopStart:a.loopStart===undefined?null:numeric(a,'loopStart',0),loopEnd:a.loopEnd===undefined?null:numeric(a,'loopEnd',0)+1,
    loopCrossfade:numeric(a,'loopCrossfade',0),loopCrossfadeMode:a.loopCrossfadeMode||'equal_power',rrLength:mode==='always'?1:numeric(a,'seqLength',0),seq:mode==='always'?1:numeric(a,'seqPosition',1),decentRR:mode!=='always',...(mode==='random'||mode==='true_random'?{rrMode:mode,decentRRGroup:groupIndex}:{})};
   if(trigger==='release'){if(loop)throw Error('Decent Sampler : release bouclée non bornée non prise en charge');const text=String(a.releaseTriggerDecay??'0');if(/dB$/i.test(text)){r.releaseDecayDb=Math.abs(Number(text.slice(0,-2)));if(!Number.isFinite(r.releaseDecayDb)||r.releaseDecayDb>200)throw Error('Décroissance de release hors limites');}else{r.releaseDecayFactor=Number(text);if(!Number.isFinite(r.releaseDecayFactor)||r.releaseDecayFactor<0||r.releaseDecayFactor>1)throw Error('Décroissance de release hors limites');}if(r.releaseHoldHigh!==undefined&&r.releaseHoldHigh<=r.releaseHoldLow||r.releaseHoldLow<0||r.releaseHoldLow>3600||r.releaseHoldHigh>3600)throw Error('Durée de release hors limites');}
   if(['attackCurve','decayCurve','releaseCurve'].some(k=>a[k]!==undefined)){r.envelopeCurves=[['attackCurve',-100],['decayCurve',100],['releaseCurve',100]].map(([k,d])=>numeric(a,k,d)); /* 3.29.39 : défauts de Decent pour une courbe non écrite */if(r.envelopeCurves.some(x=>Math.abs(x)>100))throw Error('Decent : courbe d’enveloppe hors limites');}
   if(a.silencedByTags!==undefined){const split=x=>String(x||'').split(',').map(t=>t.trim()).filter(Boolean);r.decentChoke={tags:split(a.tags),by:split(a.silencedByTags),mode:a.silencingMode||'fast',...(a.silencingDecay!==undefined?{decay:Math.max(0,Math.min(10,numeric(a,'silencingDecay',0)))}:{})};if(!['fast','normal'].includes(r.decentChoke.mode)||[...r.decentChoke.tags,...r.decentChoke.by].some(t=>t.length>80)||r.decentChoke.by.length>64||r.decentChoke.tags.length>64)throw Error('Decent : étouffement par tags invalide');}
   if(a.pupitreBus!==undefined){r.micBus=Number(a.pupitreBus);if(!Number.isInteger(r.micBus)||r.micBus< -1||r.micBus>15)throw Error('Decent : micro invalide');}
   // 3.29.27 : envois de la couche vers les bus d'effets de l'auteur (k:dosage)
   if(a.pupitreSends!==undefined){r.sends=String(a.pupitreSends).split(',').filter(Boolean).map(x=>{const [k,g]=x.split(':').map(Number);return[k,g];});if(r.sends.length>8||r.sends.some(([k,g])=>!Number.isInteger(k)||k<0||k>15||!(g>=0&&g<=4)))throw Error('Decent : envoi de couche invalide');}
   if(ga.pupitreVibrato){r.vibrato=JSON.parse(ga.pupitreVibrato);if(!['frequency','delay','amount','cents'].every(k=>Number.isFinite(r.vibrato[k]))||r.vibrato.frequency<0||r.vibrato.frequency>50||r.vibrato.delay<0||r.vibrato.delay>60||r.vibrato.amount<0||r.vibrato.amount>1||Math.abs(r.vibrato.cents)>1200)throw Error('Decent : vibrato invalide');}
   if(ga.pupitreFilterVelocity){const [amount,lo,hi]=ga.pupitreFilterVelocity.split('|').map(Number);r.filterVelocity={amount,lo,hi};if(![amount,lo,hi].every(Number.isFinite)||amount<0||amount>1||Math.abs(lo)>22000||Math.abs(hi)>22000)throw Error('Decent : vélocité du filtre invalide');}
   const links=[top.pupitreCtl,ga.pupitreCtl,sa.pupitreCtl].filter(Boolean).join('!');
   if(links){r.ctl=links.split('!').map(q=>{const [c,p,lo,hi,d,t]=q.split('|');return {c,p,lo:Number(lo),hi:Number(hi),d:Number(d),...(t?{t:parseTable(t)}:{})};});if(r.ctl.length>32||r.ctl.some(q=>!/^c\d{1,2}$/.test(q.c)||!CTL_PARAMS.includes(q.p)||!Number.isFinite(q.lo)||!Number.isFinite(q.hi)||!(q.d>=0&&q.d<=1)))throw Error('Decent Sampler : bouton de piste invalide');}
   if(ga.pupitreExtraFilters)r.extraFilters=JSON.parse(ga.pupitreExtraFilters);
   if(ga.pupitreOptional==='1'){r.optionalLayer=true;r.layerName=String(ga.name||'').slice(0,60);}
   if(ga.pupitreGroupFx){r.groupFx=JSON.parse(ga.pupitreGroupFx);if(!Array.isArray(r.groupFx)||r.groupFx.length>8||r.groupFx.some(q=>!['highpass','peak','notch','bandpass','chorus'].includes(q?.type)))throw Error('Decent : effet de couche invalide');}
   if(ga.pupitreFilter){const [hz,res]=ga.pupitreFilter.split('|').map(Number);if(Number.isFinite(hz)&&hz>0){r.filterLinearQ=res||.7;r.filterHz=Math.min(22000,hz);r.filterQ=Math.max(0,Math.min(24,20*Math.log10(Math.max(1e-3,res||.7))));}}
   if(ga.pupitreFtab){r.ftab=parseTable(ga.pupitreFtab);r.fx0=Number(ga.pupitreFx0);if(!r.ftab.length||!Number.isFinite(r.fx0))throw Error('Decent Sampler : filtre de couche invalide');}
   if(ga.pupitreVf){const [amt,x0,main,...rest]=ga.pupitreVf.split('|');r.vf={amt:Number(amt),x0:Number(x0),main:main==='1',tab:parseTable(rest.join('|'))};if(!Number.isFinite(r.vf.amt)||!Number.isFinite(r.vf.x0)||!r.vf.tab.length)throw Error('Decent Sampler : filtre de vélocité invalide');}
   if(ga.pupitreFenv){const [fa,fd,fs,fr,amt]=ga.pupitreFenv.split('|').map(Number);r.fenv={a:fa,d:fd,s:fs,r:fr,amt};if(![fa,fd,fs,fr,amt].every(Number.isFinite))throw Error('Decent Sampler : enveloppe de filtre invalide');}
   if(![r.root,r.lokey,r.hikey,r.lovel,r.hivel].every(n=>Number.isInteger(n)&&n>=0&&n<=127)||r.lokey>r.hikey||r.lovel>r.hivel||track<0||track>1||Math.abs(r.tune)>4800||volume>24||volume< -144||r.ampVelTrack<0||r.ampVelTrack>1||[r.attack,r.decay,r.release,r.hold,r.delay,r.sampleDelay].some(n=>n<0||n>60)||r.sustain<0||r.sustain>1||!Number.isInteger(r.offset)||r.offset<0||!Number.isInteger(r.sampleDelayFrames)||r.sampleDelayFrames<0)throw Error('Decent Sampler : paramètres de zone hors limites');
   if(r.loopCrossfade&&!loop)throw Error('Decent Sampler : fondu sans boucle active');
   if(!Number.isInteger(r.loopCrossfade)||r.loopCrossfade<0||r.loopCrossfade>192000*600||!['linear','equal_power'].includes(r.loopCrossfadeMode))throw Error('Decent Sampler : fondu de boucle invalide');
   out.push(r);if(out.length>10000)throw Error('Decent Sampler : trop de zones');
  }
 }
 if(!out.length)throw Error('Decent Sampler : aucune zone active');
 const sequences=new Map();for(const r of out)if(r.decentRR){const key=[...(r.rrMode?[r.rrMode,r.decentRRGroup]:[]),r.root,r.lokey,r.hikey,r.lovel,r.hivel,r.rrLength,r.trigger||'attack'].join(':');if(!sequences.has(key))sequences.set(key,[]);sequences.get(key).push(r);}
 for(const [key,rs]of sequences){const n=rs[0].rrLength||Math.max(...rs.map(r=>r.seq));if(!Number.isInteger(n)||n<1||n>100||rs.some(r=>!Number.isInteger(r.seq)||r.seq<1||r.seq>n)||Array.from({length:n},(_,i)=>i+1).some(i=>!rs.some(r=>r.seq===i)))throw Error('Decent Sampler : séquence round-robin incomplète');for(const r of rs){r.rrLength=n;r.rrGroup='ds:'+key;}}
 for(const r of out){delete r.decentRR;delete r.decentRRGroup;}
 if(out.some(r=>r.envelopeCurves?.some(x=>x!==0)))notices.push({name:'Courbes d’enveloppe non linéaires',text:'Courbes d’attaque, de déclin et de relâchement de l’auteur reproduites (forme approchée par segments ; relâchement courbé quand il est linéaire chez l’auteur).'});
 // 3.29.26 : maintien supérieur à 1 (DK Solo Cello Spurs, converti depuis Kontakt : sustain="2") : ramené au plein niveau
 if(sustainOver)notices.push({name:'Maintien d’enveloppe',text:'Le preset indique un maintien de '+sustainOver+' (au-delà du maximum 1 de Decent) : ramené à 1, plein niveau.'});
 if(disabled)notices.push({name:'Zones désactivées',text:disabled+' zone(s) désactivée(s) ou muette(s) dans le preset source, non importée(s).'});
 return {name:root.getAttribute('name')||'Instrument Decent Sampler',regions:out,notices};
}


