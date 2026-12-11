// Decent's mic buses are summed AFTER each voice's envelope and BEFORE the
// instrument effects. Do not turn BUS_VOLUME into an instrument-wide gain.
import {parseTable,evalTable} from './ctl-table.js';
const num=(el,k,d)=>{const v=el.getAttribute(k);if(v===null)return d;const n=Number(v);if(!Number.isFinite(n))throw Error('Decent : nombre invalide '+k);return n;};
const tags=el=>(el.getAttribute('tags')||'').split(',').map(x=>x.trim());
function translation(b,c){
 const min=num(c,'minValue',0),max=num(c,'maxValue',1),raw=num(c,'value',num(c,'defaultValue',max));
 if(!(max>min))throw Error('Decent : course de commande invalide');
 const d=Math.max(0,Math.min(1,(raw-min)/(max-min))),tr=b.getAttribute('translation')||'linear';
 let lo=num(b,'translationOutputMin',min),hi=num(b,'translationOutputMax',max),t;
 if(tr==='table'){t=parseTable(b.getAttribute('translationTable')).map(([x,y])=>[(x-min)/(max-min),y]);if(t.length<2)throw Error('Decent : table de bus invalide');}
 else if(tr!=='linear')throw Error('Decent : traduction de bus non prise en charge '+tr);
 return{d,lo,hi,...(t?{t}:{}),value:t?evalTable(t,d):lo+(hi-lo)*d};
}
// 3.29.26 : bus d'envoi (Felt & Fog, Renger Koning) : chaque couche envoie une part de son signal vers un bus
// « Reverb » (convolution) ou « Delay » ; ces bus ne sont pas des micros. Ils deviennent les effets de l'instrument
// (écho puis salle, avec les réponses impulsionnelles et le menu de salles de l'auteur), au dosage moyen des couches
// actives × volume du bus. Le niveau du son direct est gardé (la salle Pupitre mélange sec et réverbéré).
export function foldSendBuses(root){
 const busEls=[...root.querySelectorAll(':scope > buses > bus')];if(!busEls.length)return null;
 const fxOf=b=>[...b.querySelectorAll(':scope > effects > effect')];
 const sendBus=b=>{const fx=fxOf(b);return fx.length>0&&fx.every(e=>['convolution','delay'].includes(e.getAttribute('type')))&&(b.getAttribute('output1Target')||'MAIN_OUTPUT')==='MAIN_OUTPUT';};
 if(!busEls.some(sendBus))return null;
 const groupsEl=root.querySelector(':scope > groups'),groups=groupsEl?[...groupsEl.children].filter(e=>e.nodeName==='group'):[];
 const on=g=>!['0','false'].includes(g.getAttribute('enabled'));
 const routeOf=(el,k)=>{const t=el.getAttribute('output'+k+'Target');const m=t&&/^BUS_(\d+)$/.exec(t);return m?+m[1]-1:t==null?null:-1;};
 // une couche dont la sortie principale passe par un bus d'envoi n'est pas un envoi : routage gardé tel quel (refusé ensuite)
 for(const el of [groupsEl,...groups,...root.querySelectorAll('sample')].filter(Boolean)){const i=routeOf(el,1);if(i!=null&&i>=0&&busEls[i]&&sendBus(busEls[i]))return null;}
 const num=(el,k,d)=>{const v=el.getAttribute(k);if(v===null)return d;const n=Number(v);return Number.isFinite(n)?n:d;};
 const notes=[],folded=new Set(),added=[];
 const fxRoot=root.querySelector(':scope > effects')||root.insertBefore(root.ownerDocument.createElement('effects'),root.firstChild);
 // 3.29.27 : vrais bus d'envoi. Chaque effet de bus devient un étage de l'instrument alimenté seulement par les envois
 // (pas par le son direct), avec le dosage propre à chaque couche (outputN de la couche) ; le volume du bus règle le
 // niveau de l'effet. Avant (3.29.26) : moyenne des couches appliquée à tout l'instrument.
 const convIndex=new Map(),delayIndex=new Map(),sendOfBus=new Map();let k=0;
 busEls.forEach((b,i)=>{if(!sendBus(b))return;folded.add(i);
  const level=Math.max(0,Math.min(4,num(b,'busVolume',1)*num(b,'output1Volume',1)));
  const live=fxOf(b).filter(e=>!['0','false'].includes(e.getAttribute('enabled')));if(!live.length||level<=1e-4)return;
  // écho puis salle sur un même bus : l'écho entre dans la salle (ordre de l'auteur conservé)
  sendOfBus.set(i,k);
  live.forEach((e,j)=>{const x=root.ownerDocument.createElement('effect');x.setAttribute('pupitreSend',String(k));
   if(e.getAttribute('type')==='convolution'){x.setAttribute('type','convolution');x.setAttribute('irFile',e.getAttribute('irFile')||'');x.setAttribute('mix',String(+Math.min(1,level).toFixed(4)));convIndex.set(i,fxRoot.children.length);added.push((b.getAttribute('name')||'Bus')+' : salle '+(e.getAttribute('irFile')||'').replace(/^.*\//,'').replace(/\.wav$/i,''));}
   else{delayIndex.set(i,fxRoot.children.length);x.setAttribute('type','delay');for(const a of ['delayTimeFormat','delayTime','feedback','stereoOffset'])if(e.hasAttribute(a))x.setAttribute(a,e.getAttribute(a));x.setAttribute('wetLevel',String(+Math.min(1,level).toFixed(4)));added.push((b.getAttribute('name')||'Bus')+' : écho');}
   if(j>0)notes.push((b.getAttribute('name')||'Bus')+' : plusieurs effets sur le même bus, joués côte à côte');
   fxRoot.appendChild(x);});
  k++;
 });
 // dosage d'envoi propre à chaque couche (ou à chaque zone)
 for(const el of [groupsEl,...groups,...root.querySelectorAll('sample')].filter(Boolean)){const sends=[];
  for(let n=2;n<=16;n++){const i=routeOf(el,n);if(i==null)continue;if(i>=0&&folded.has(i)&&sendOfBus.has(i)){const g=Math.max(0,Math.min(4,num(el,'output'+n+'Volume',1)));if(g>1e-4)sends.push(sendOfBus.get(i)+':'+(+g.toFixed(4)));}
   if(i<0||folded.has(i)){el.removeAttribute('output'+n+'Target');el.removeAttribute('output'+n+'Volume');}}
  if(sends.length)el.setAttribute('pupitreSends',sends.join(','));}
 // sortie principale explicite (MAIN_OUTPUT à plein niveau) : rien à router
 for(const el of [groupsEl,...groups,...root.querySelectorAll('sample')].filter(Boolean))if((el.getAttribute('output1Target')||'')==='MAIN_OUTPUT'&&num(el,'output1Volume',1)===1){el.removeAttribute('output1Target');el.removeAttribute('output1Volume');}
 let dry=1;
 // commandes : menu de salles de l'auteur gardé (réponses de l'instrument) ; réglages de bus et d'envoi figés au dosage importé
 for(const bd of [...root.querySelectorAll(':scope > ui binding')]){const lv=bd.getAttribute('level'),param=bd.getAttribute('parameter')||'',bi=num(bd,'busIndex',num(bd,'position',-1));
  if(lv==='bus'&&folded.has(bi)&&param==='FX_IR_FILE'&&convIndex.has(bi)){bd.setAttribute('level','instrument');bd.setAttribute('effectIndex',String(convIndex.get(bi)));bd.removeAttribute('busIndex');continue;}
  // 3.29.27 : volume du bus → dosage de l'étage ; répétitions et temps de l'écho (en secondes) → réglages de l'écho
  const to=(index,p)=>{bd.setAttribute('level','instrument');bd.setAttribute('type','effect');bd.setAttribute('parameter',p);bd.setAttribute('effectIndex',String(index));bd.setAttribute('position',String(index));bd.removeAttribute('busIndex');};
  if(lv==='bus'&&folded.has(bi)&&param==='BUS_VOLUME'&&(convIndex.has(bi)||delayIndex.has(bi))){const c=bd.parentElement;if(c&&!(c.getAttribute('label')||'').trim()&&!c.getAttribute('parameterName'))c.setAttribute('label',convIndex.has(bi)?'Niveau de la salle':'Niveau de l’écho');if(convIndex.has(bi))to(convIndex.get(bi),'FX_MIX');else to(delayIndex.get(bi),'FX_WET_LEVEL');continue;}
  if(lv==='bus'&&folded.has(bi)&&delayIndex.has(bi)&&(param==='FX_FEEDBACK'||param==='FX_DELAY_TIME')){to(delayIndex.get(bi),param);continue;}
  if(lv==='bus'&&folded.has(bi)||/^OUTPUT_([2-9]|1\d)_VOLUME$/.test(param))bd.setAttribute('data-done','1');}
 // menus de salle dont les options pointent un bus d'envoi sans salle active : retirés
 for(const menu of [...root.querySelectorAll(':scope > ui menu')])if([...menu.querySelectorAll('binding')].some(bd=>bd.getAttribute('level')==='bus'&&folded.has(num(bd,'busIndex',-1))))menu.querySelectorAll('binding').forEach(bd=>bd.setAttribute('data-done','1'));
 folded.forEach(i=>busEls[i].remove());
 // il ne reste qu'un bus principal neutre : plus besoin de bus
 const rest=[...root.querySelectorAll(':scope > buses > bus')];
 if(rest.every(b=>!fxOf(b).length&&(b.getAttribute('output1Target')||'MAIN_OUTPUT')==='MAIN_OUTPUT')&&![...root.querySelectorAll('[output1Target^="BUS_"]')].length&&![...root.querySelectorAll(':scope > ui binding[level="bus"]:not([data-done])')].length){
  const g=rest.reduce((a,b)=>a*num(b,'busVolume',1)*num(b,'output1Volume',1),1);if(rest.length<=1){if(g!==1&&groupsEl)groupsEl.setAttribute('volume',String(num(groupsEl,'volume',1)*g));root.querySelector(':scope > buses')?.remove();}}
 return {notes:[...notes,'Bus d’envoi de l’auteur reproduits, avec le dosage de chaque couche : '+(added.join(', ')||'aucun effet actif')+'.']};
}
export function prepareDecentBuses(root,{variant=null}={}){
 const folded=foldSendBuses(root);
 const elements=[...root.querySelectorAll(':scope > buses > bus')];
 if(!elements.length)return folded?{buses:null,notes:folded.notes,polyphonic:false,playingVariant:null,sendFolded:true,handle(){return false;}}:null;
 if(elements.length>16)throw Error('Decent : plus de 16 bus');
 const notes=[...(folded?.notes||[])],groups=[...root.querySelectorAll(':scope > groups > group')],all=root.querySelector(':scope > groups');
 const buses=elements.map(b=>{
  for(const a of b.attributes)if(!['busVolume','output1Target','output1Volume','name'].includes(a.name))throw Error('Decent : routage de bus non pris en charge '+a.name);
  if((b.getAttribute('output1Target')||'MAIN_OUTPUT')!=='MAIN_OUTPUT')throw Error('Decent : bus en cascade non pris en charge');
  const gain=num(b,'busVolume',1)*num(b,'output1Volume',1);
  if(gain<0||gain>16)throw Error('Decent : gain de bus hors limites');
  // Cahier « niveau, dynamique et relief » (lot 4) : les effets de bus de l'auteur sont instanciés dans le moteur
  // (gain, chorus, réverbération) au lieu de laisser le bus en signal sec. 'tone' reste refusé : ses attributs
  // ne sont pas documentés assez précisément pour être rejoués fidèlement.
  const effects=[...b.querySelectorAll(':scope > effects > effect')].map(e=>{
   const type=e.getAttribute('type');
   if(type==='lowpass'||type==='highpass'||type==='peak')return{type,hz:num(e,'frequency',22000),q:num(e,'q',num(e,'resonance',.70710678)),gain:num(e,'gain',0)};
   if(type==='gain')return{type,gain:Math.max(0,Math.min(4,num(e,'gain',1)))};
   if(type==='chorus')return{type,mix:Math.max(0,Math.min(1,num(e,'mix',num(e,'wetLevel',.5)))),rate:Math.max(.01,Math.min(20,num(e,'rate',.2))),depth:Math.max(0,Math.min(1,num(e,'depth',.2)))};
   if(type==='reverb')return{type,wet:Math.max(0,Math.min(1,num(e,'wetLevel',num(e,'mix',.5)))),room:Math.max(0,Math.min(1,num(e,'roomSize',.7))),damp:Math.max(0,Math.min(1,num(e,'damping',.3)))};
   throw Error('Decent : effet de bus non pris en charge '+type);
  });
  if(effects.length>8)throw Error('Decent : trop d’effets de bus');
  for(const e of effects){
   if(e.type==='lowpass'||e.type==='highpass'||e.type==='peak'){if(e.hz<10||e.hz>22000||e.q<=0||e.q>24||Math.abs(e.gain)>48)throw Error('Decent : filtre de bus hors limites');}
   else if(e.type==='gain'){if(e.gain<=0)throw Error('Decent : gain de bus hors limites');}
   else if(e.type!=='chorus'&&e.type!=='reverb')throw Error('Decent : effet de bus non pris en charge '+e.type);
  }
  return{gain,effects};
 });
 for(const el of [all,...groups,...root.querySelectorAll('sample')].filter(Boolean)){
  for(const a of el.attributes)if(/^output/.test(a.name)&&!['output1Target','output1Volume'].includes(a.name))throw Error('Decent : sorties parallèles non prises en charge');
  if(num(el,'output1Volume',1)!==1)throw Error('Decent : dosage de sortie de couche non pris en charge');
  if(el.hasAttribute('output1Target')){const target=el.getAttribute('output1Target'),i=/^BUS_(\d+)$/.exec(target);if(target!=='MAIN_OUTPUT'&&(!i||+i[1]<1||+i[1]>buses.length))throw Error('Decent : bus de couche absent '+target);el.setAttribute('pupitreBus',i?String(+i[1]-1):'-1');el.removeAttribute('output1Target');}
  el.removeAttribute('output1Volume');
 }
 // Import the author's two explicit playing states, without rewriting tag names.
 const legato=root.querySelector(':scope > ui button[tags="legato_btn"]');
 let polyphonic=false,playingVariant=null;
 if(legato&&groups.some(g=>g.hasAttribute('silencedByTags'))&&groups.some(g=>tags(g).includes('nonleg'))){
  const states=[...legato.querySelectorAll(':scope > state')];
  const saved=num(legato,'value',0),chosen=variant==='bowed-polyphonic'?1:variant==='bowed-legato'?0:saved;
  const state=states[chosen];if(!state)throw Error('Decent : mode de jeu sauvegardé invalide');
  const bindings=[...state.querySelectorAll(':scope > binding')];
  if(bindings.some(x=>x.getAttribute('parameter')!=='ENABLED'||x.getAttribute('translation')!=='fixed_value'))throw Error('Decent : sélecteur de jeu non reproductible');
  for(const g of groups){let on=g.getAttribute('enabled')!=='false';for(const x of bindings)if(tags(g).some(t=>tags(x).includes(t)))on=x.getAttribute('translationValue')==='true';if(on)g.setAttribute('enabled','true');else g.remove();}
  polyphonic=chosen===1;playingVariant={key:polyphonic?'bowed-polyphonic':'bowed-legato',name:polyphonic?'Polyphonique auteur':'Legato auteur',count:2};
  legato.remove();
  notes.push(polyphonic?'Mode polyphonique : groupes nonleg du preset source.':'Mode legato auteur : groupes leg, départs et étouffements par tags conservés. Ce mode ne contient pas d’intervalles de legato enregistrés.');
 }
 const present=g=>g.parentElement===all;
 const targetGroups=b=>{
  const wanted=(b.getAttribute('groupTags')||b.getAttribute('tags')||'').split(',').filter(Boolean);
  if(wanted.length)return groups.filter(g=>present(g)&&tags(g).some(t=>wanted.includes(t)));
  const i=num(b,'groupIndex',num(b,'position',0));return groups[i]&&present(groups[i])?[groups[i]]:[];
 };
 const mods=[...root.querySelectorAll(':scope > modulators > *')],vibratos=new Map(),bypassed=new Set();
 // Pitch-shifter DSP is not emulated. Only a preset with the effect inaudible
 // in its saved state may use this adapter; never discard an audible effect.
 const fx=[...root.querySelectorAll(':scope > effects > effect')];
 fx.forEach((e,i)=>{if(e.getAttribute('type')!=='pitch_shift')return;let mix=num(e,'mix',1);
  for(const b of root.querySelectorAll(':scope > ui binding, :scope > ui * > binding'))if(b.getAttribute('type')==='effect'&&b.getAttribute('level')==='instrument'&&num(b,'effectIndex',num(b,'position',0))===i&&/^(control|knob|labeled-knob|slider)$/.test(b.parentElement.nodeName)){
   if(b.getAttribute('parameter')==='FX_MIX')mix=translation(b,b.parentElement).value;
  }
  if(mix>1e-6)throw Error('Decent : pitch_shift audible non pris en charge ; choisir une variante avec Drift à zéro');
  bypassed.add(i);
 });
 notes.push('Enveloppes : temps conservés, courbes du moteur Pupitre non certifiées identiques à Decent. Pressure, Vibrate et le mélange CC1 agissent aussi pendant la note tenue, selon leurs liaisons importées.');
 if(bypassed.size)notes.push('Drift / Wow / Flutter indisponibles : pitch-shifters inactifs dans l’état sauvegardé, conservé sans ces commandes. Réverbération et vibrato traités séparément.');
 mods.forEach((m,i)=>{
  const bs=[...m.querySelectorAll(':scope > binding')];
  if(m.nodeName==='lfo'&&m.getAttribute('scope')==='voice'&&(m.getAttribute('shape')||'sine')==='sine'&&bs.every(b=>b.getAttribute('parameter')==='GROUP_TUNING'&&b.getAttribute('type')==='amp'&&b.getAttribute('level')==='group'&&(b.getAttribute('modBehavior')||'set')==='set'&&(b.getAttribute('translation')||'linear')==='linear')){
   const targets=[];
   for(const b of bs){const lo=num(b,'translationOutputMin',0),hi=num(b,'translationOutputMax',1);if(Math.abs(lo+hi)>1e-6||Math.abs(hi)>12)throw Error('Decent : vibrato asymétrique non pris en charge');for(const g of targetGroups(b)){const v={frequency:num(m,'frequency',5),delay:num(m,'delayTime',0),amount:num(m,'modAmount',1),cents:hi*100};g.setAttribute('pupitreVibrato',JSON.stringify(v));targets.push(g);}}
   vibratos.set(i,targets);for(const b of bs)b.setAttribute('data-done','1');
  }else if(m.nodeName==='midiVelocity'&&m.getAttribute('scope')==='voice'){
   for(const b of bs){if(b.getAttribute('type')!=='effect'||b.getAttribute('level')!=='group'||b.getAttribute('parameter')!=='FX_FILTER_FREQUENCY'||b.getAttribute('modBehavior')!=='add'||b.getAttribute('translation')!=='linear')throw Error('Decent : modulation de vélocité non prise en charge');
    for(const g of targetGroups(b)){const index=num(b,'effectIndex',0),e=g.querySelectorAll(':scope > effects > effect')[index];if(!e||e.getAttribute('type')!=='lowpass'){notes.push('Liaison de vélocité sans filtre cible : inactive dans ce preset.');continue;}g.setAttribute('pupitreFilterVelocity',[num(m,'modAmount',1),num(b,'translationOutputMin',0),num(b,'translationOutputMax',1)].join('|'));}b.setAttribute('data-done','1');}
  }else if(m.nodeName==='lfo'&&bs.every(b=>b.getAttribute('parameter')==='FX_PITCH_SHIFT'&&bypassed.has(num(b,'effectIndex',0)))){for(const b of bs)b.setAttribute('data-done','1');}
  else throw Error('Decent : modulateur de banque à bus non pris en charge '+m.nodeName);
 });
 const control=(el,b,controls,extra)=>{
  const tr=translation(b,el);let c=controls.find(x=>x.el===el);
  if(!c){c={el,id:'c'+controls.length,label:(el.getAttribute('label')||el.getAttribute('parameterName')||'Micros').slice(0,40),kind:'mix',d:tr.d,lo:tr.lo,hi:tr.hi,...extra};controls.push(c);}return{c,tr};
 };
 return{buses,notes,polyphonic,playingVariant,handle(b,controls){
  const type=b.getAttribute('type'),level=b.getAttribute('level'),param=b.getAttribute('parameter'),el=b.parentElement;
  if(type==='general'&&level==='ui'){return true;}
  if(level==='bus'){
   if(!/^(control|knob|labeled-knob|slider)$/.test(el.nodeName))throw Error('Decent : commande de bus non prise en charge');
   const i=num(b,'busIndex',num(b,'position',0)),bus=buses[i];if(!bus){notes.push('Liaison vers un micro absent : '+(el.getAttribute('parameterName')||i));return true;}
   let index=null,key;
   if(type==='amp'&&param==='BUS_VOLUME')key='gain';
   else if(type==='effect'&&param==='FX_FILTER_FREQUENCY'){index=num(b,'effectIndex',0);key='hz';if(!bus.effects[index]){notes.push('Liaison vers un filtre de micro absent : '+(el.getAttribute('parameterName')||i));return true;}}
   else throw Error('Decent : commande de bus non prise en charge '+type+'/'+param);
   const{c,tr}=control(el,b,controls,{});(c.bus||(c.bus=[])).push({i,index,k:key,lo:tr.lo,hi:tr.hi,...(tr.t?{t:tr.t}:{})});
   if(index===null)bus.gain=tr.value;else bus.effects[index][key]=tr.value;return true;
  }
  if(type==='effect'&&level==='instrument'&&bypassed.has(num(b,'effectIndex',num(b,'position',0)))&&['FX_MIX','FX_PITCH_SHIFT'].includes(param))return true;
  if(type==='modulator'){
   const i=num(b,'modulatorIndex',num(b,'position',0));
   if(vibratos.has(i)){
    const p={FREQUENCY:'VIB_FREQ',MOD_AMOUNT:'VIB_AMOUNT',MOD_DELAY_TIME:'VIB_DELAY'}[param];if(!p)throw Error('Decent : commande de vibrato non prise en charge '+param);
    const {c,tr}=control(el,b,controls,{});for(const g of vibratos.get(i)){const prev=g.getAttribute('pupitreCtl');g.setAttribute('pupitreCtl',(prev?prev+'!':'')+[c.id,p,tr.lo,tr.hi,c.d,''].join('|'));}return true;
   }
   const m=mods[i];if(m&&[...m.querySelectorAll('binding')].every(x=>bypassed.has(num(x,'effectIndex',0))&&x.getAttribute('parameter')==='FX_PITCH_SHIFT'))return true;
  }
  return false;
 }};
}


