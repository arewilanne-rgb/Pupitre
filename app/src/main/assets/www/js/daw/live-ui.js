import {readyToPlay} from './live-ready.js';
import {expressionProfile,mapExpression,midiPickup,padSettings,bankExpressionFacts} from '../bank-expression.js';
import {h} from '../ui.js';
import {ART_INFO} from '../instruments.js';
import {expressionCandidates,liveState,liveTargets,liveMacros,liveValue,liveArts,unit,liveTimbres,timbreAbsence,colorRoleName} from './live-model.js';
export function livePanel({track,instrument,meta,write,gesture,commit,onArt,onRecord,isRecording=()=>false}){
 const targets=liveTargets(instrument,meta),macros=liveMacros(instrument,targets,track()),timbres=liveTimbres(targets);
 if(timbres.some(c=>c.id===liveState(track()).timbre))macros.timbre=liveState(track()).timbre;
 let dead=false,pending=null,frame=0,morph=0,morphEnd=0,activePointer=null,midiCommit=0,padOrigin=null,returnFrame=0;const pickup=new Map();
 const root=h('section',{class:'live-panel','aria-label':'Jeu live'}),status=h('p',{class:'live-status','aria-live':'polite'}),rows=new Map();
 const exists=target=>targets.some(c=>c.id===target),value=target=>liveValue(track(),target,targets);
 const set=(target,v)=>{if(dead||!exists(target))return;write(target,unit(v));gesture(target,unit(v),targets.find(c=>c.id===target)?.record);refreshValues();};
 const finish=()=>{if(!dead)commit();};
 const learn=target=>{pending=pending===target?null:target;status.textContent=pending?'Bouge un contrôleur MIDI · CC64 réservé à la pédale':'Apprentissage annulé';};
 const row=(title,target)=>{
  if(!target){rows.delete(title);return h('div',{class:'live-unavailable'},h('b',{},title),h('small',{},title==='Nuance / matière'?'À l’attaque : règle la force des prochaines notes.':timbreAbsence(instrument,meta)));}
  const c=targets.find(c=>c.id===target),out=h('output'),input=h('input',{type:'range',min:0,max:1,step:.005,value:value(target),'aria-label':'Live · '+title});
  input.addEventListener('input',()=>{cancelAnimationFrame(returnFrame);pickup.clear();cancelMorph();set(target,+input.value);});input.addEventListener('change',finish);input.addEventListener('pointercancel',finish);
  const note=c.held?'Pendant la tenue':'Prochaine attaque';rows.set(title,{target,input,out});
  return h('label',{class:'live-control'},h('span',{},h('b',{},title),out),input,h('small',{},c.id[0]!=='$'?c.label+' · ':'',note,c.record?' · enregistrable':' · direct seulement'),target==='$velocity'?h('button',{type:'button',class:'btn small',onclick:e=>{e.preventDefault();write('$velocity',null);finish();refreshValues();}},'Suivre le clavier'):null,h('button',{type:'button',class:'btn small',onclick:e=>{e.preventDefault();learn(target);}},'MIDI…'));
 };
 const colorBox=h('div',{class:'live-color'}),colorChoice=timbres.length>1?h('select',{'aria-label':'Commande de couleur'},...timbres.map(c=>h('option',{value:c.id,selected:c.id===macros.timbre?true:null},c.label+' · '+colorRoleName[c.colorRole]))):null;
 const drawColor=()=>{colorBox.replaceChildren();if(colorChoice)colorBox.append(h('label',{class:'live-color-choice'},'Commande de couleur',colorChoice));rows.delete('Timbre auteur');if(macros.timbre&&macros.timbre===macros.expression)colorBox.append(h('small',{},'Le timbre et l’expression partagent la commande originale « '+targets.find(c=>c.id===macros.timbre).label+' ». Utilise Expression.'));else colorBox.append(row('Timbre auteur',macros.timbre));if(macros.timbre)colorBox.append(h('small',{},colorRoleName[targets.find(c=>c.id===macros.timbre)?.colorRole]));};
 if(colorChoice)colorChoice.addEventListener('change',()=>{cancelMorph();macros.timbre=colorChoice.value;write('$timbre',macros.timbre);finish();drawColor();drawNuance();refreshValues();});
 drawColor();
 const expressionChoices=expressionCandidates(targets);
 const exprChoice=h('select',{'aria-label':'Source de l’expression'},...expressionChoices.map(c=>h('option',{value:c.id,selected:c.id===macros.expression?true:null},c.label+(c.id==='$gain'?' · volume uniquement':' · preset'))));
 const expressionBox=h('div');
 function drawExpression(){expressionBox.replaceChildren(row('Expression',macros.expression));}
 exprChoice.addEventListener('change',()=>{cancelMorph();pickup.clear();macros.expression=exprChoice.value;write('$expression',macros.expression);finish();drawExpression();drawColor();drawNuance();refreshValues();status.textContent='Expression : '+targets.find(c=>c.id===macros.expression).label;});
 drawExpression();
 const nuanceBox=h('div');function drawNuance(){rows.delete('Nuance / matière');nuanceBox.replaceChildren();if(macros.nuance&&(macros.nuance===macros.expression||macros.nuance===macros.timbre))nuanceBox.append(h('small',{},'La nuance partage la commande « '+targets.find(c=>c.id===macros.nuance).label+' » du preset. Aucun réglage indépendant n’est inventé.'));else nuanceBox.append(row('Nuance / matière',macros.nuance));}drawNuance();
 const controls=h('div',{class:'live-controls'},expressionBox,nuanceBox,colorBox,row('Force des notes','$velocity'));
 const profileBox=h('details',{},h('summary',{},'Adapter mon geste · sans effet ajouté'));
 let profile=expressionProfile(liveState(track()).profile),padPrefs=padSettings(liveState(track()).pad);
 const saveProfile=()=>{pickup.clear();write('$profile',{...profile});finish();};
 profileBox.append(h('label',{class:'live-option'},'Commande principale',exprChoice),h('small',{},'Expression gain = volume uniquement. Une seule nuance enregistrée ne devient pas une nouvelle prise. Ces réglages adaptent le geste MIDI de la commande principale.'));
 for(const [key,label]of [['min','Minimum MIDI'],['max','Maximum MIDI']]){const input=h('input',{type:'range',min:0,max:1,step:.01,value:profile[key],'aria-label':label});const out=h('output',{},Math.round(profile[key]*100)+' %');input.addEventListener('input',()=>{profile[key]=key==='min'?Math.min(+input.value,profile.max):Math.max(+input.value,profile.min);input.value=profile[key];out.textContent=Math.round(profile[key]*100)+' %';});input.addEventListener('change',()=>{profile=expressionProfile(profile);saveProfile();});profileBox.append(h('label',{class:'live-control'},label,out,input));}
 const curve=h('select',{'aria-label':'Courbe d’expression MIDI'},...['linear','gentle','direct'].map((v,i)=>h('option',{value:v,selected:profile.curve===v?true:null},['Linéaire','Progressive','Réponse rapide'][i])));curve.addEventListener('change',()=>{profile.curve=curve.value;saveProfile();});profileBox.append(h('label',{class:'live-option'},'Courbe du geste',curve));
 const toggle=(label,checked,change)=>{const input=h('input',{type:'checkbox',checked});input.addEventListener('change',()=>change(input.checked));return h('label',{class:'live-option'},input,label);};
 profileBox.append(toggle('Inverser le geste MIDI',profile.invert,v=>{profile.invert=v;saveProfile();}),toggle('Reprise douce MIDI · rejoindre la position avant d’agir',profile.pickup,v=>{profile.pickup=v;saveProfile();}),toggle('Pad relatif · aucun saut au premier contact',padPrefs.relative,v=>{padPrefs.relative=v;write('$pad',{...padPrefs});finish();}),toggle('Pad · revenir à la position de départ au relâchement',padPrefs.returnOnRelease,v=>{padPrefs.returnOnRelease=v;write('$pad',{...padPrefs});finish();}));
 if(!targets.some(c=>c.cc===1)&&!instrument.unsupportedCC?.includes(1))profileBox.append(h('small',{},'CC1 sans liaison auteur : pilote la commande Expression choisie, sans modulation ajoutée.'));
 const facts=bankExpressionFacts(instrument,meta),sourceBox=h('details',{},h('summary',{},'Ce que permet cette banque'),h('p',{class:'fine'},facts.status),h('p',{class:'fine'},facts.transition),h('p',{class:'fine'},facts.release),h('p',{class:'fine'},facts.effects));
 for(const issue of facts.issues)sourceBox.append(h('p',{class:'fine'},issue));
 for(const c of targets.filter(c=>c.id[0]!=='$'))sourceBox.append(h('p',{class:'fine'},c.label+' · '+(c.held?'agit pendant la tenue':'prochaines notes uniquement')+(c.cc!==undefined?' · CC'+c.cc:'')));
 const used=new Set([macros.expression,macros.nuance,macros.timbre]);
 const other=h('details',{},h('summary',{},'Attaque, maintien et espace · commandes du preset'));
 for(const c of targets.filter(c=>c.id[0]!=='$'&&!used.has(c.id)))other.append(row(c.label,c.id));
 controls.append(other,profileBox,sourceBox);

 const axes={...{x:macros.x||macros.nuance||macros.timbre||'$velocity',y:macros.y||macros.expression},...(liveState(track()).axes||{})};for(const a of ['x','y'])if(!exists(axes[a]))axes[a]=a==='x'?'$velocity':macros.expression;
 const dot=h('i'),pad=h('div',{class:'live-xy',tabindex:0,role:'group','aria-label':'Pad XY expressif'},h('span',{},'X → · Y ↑'),dot),selectors=h('div',{class:'live-axis-selects'});
 for(const axis of ['x','y']){const select=h('select',{'aria-label':'Axe '+axis.toUpperCase()},...targets.map(c=>h('option',{value:c.id,selected:axes[axis]===c.id?true:null},c.label)));select.addEventListener('change',()=>{axes[axis]=select.value;write('$axes',{...axes});finish();refreshValues();});selectors.append(h('label',{},axis.toUpperCase(),select));}
 const move=e=>{const box=pad.getBoundingClientRect();if(padPrefs.relative&&padOrigin){set(axes.x,padOrigin.x+(e.clientX-padOrigin.clientX)/Math.max(1,box.width));set(axes.y,padOrigin.y-(e.clientY-padOrigin.clientY)/Math.max(1,box.height));}else{set(axes.x,(e.clientX-box.left)/Math.max(1,box.width));set(axes.y,1-(e.clientY-box.top)/Math.max(1,box.height));}};
 pad.addEventListener('pointerdown',e=>{if(activePointer!==null)return;e.preventDefault();cancelMorph();cancelAnimationFrame(returnFrame);activePointer=e.pointerId;padOrigin={clientX:e.clientX,clientY:e.clientY,x:value(axes.x),y:value(axes.y),velocityFollow:liveState(track()).velocity==null};pad.setPointerCapture(e.pointerId);if(!padPrefs.relative)move(e);});
 pad.addEventListener('pointermove',e=>{if(activePointer===e.pointerId){e.preventDefault();move(e);}});
 const up=e=>{if(activePointer!==e.pointerId)return;activePointer=null;const origin=padOrigin;padOrigin=null;if(padPrefs.returnOnRelease&&origin){const from={x:value(axes.x),y:value(axes.y)},start=performance.now();const back=now=>{if(dead)return;const u=unit((now-start)/160);set(axes.x,from.x+(origin.x-from.x)*u);set(axes.y,from.y+(origin.y-from.y)*u);if(u<1)returnFrame=requestAnimationFrame(back);else{returnFrame=0;if(origin.velocityFollow&&(axes.x==='$velocity'||axes.y==='$velocity')){write('$velocity',null);refreshValues();}finish();}};returnFrame=requestAnimationFrame(back);}else finish();};
 pad.addEventListener('pointerup',up);pad.addEventListener('pointercancel',up);pad.addEventListener('lostpointercapture',up);

 pad.addEventListener('keydown',e=>{const a={ArrowLeft:['x',-.03],ArrowRight:['x',.03],ArrowUp:['y',.03],ArrowDown:['y',-.03]}[e.key];if(a){e.preventDefault();set(axes[a[0]],value(axes[a[0]])+a[1]);finish();}});
 const plan=readyToPlay(instrument,meta,track()),ready=h('div',{class:'live-ready'});let previousSetup=null;
 const refreshSetup=()=>{exprChoice.value=macros.expression;drawExpression();drawColor();drawNuance();for(const axis of ['x','y'])selectors.querySelector('[aria-label="Axe '+axis.toUpperCase()+'"]').value=axes[axis];pickup.clear();refreshValues();};
 const undoReady=h('button',{class:'btn small',hidden:true,onclick:()=>{if(!previousSetup)return;cancelMorph();macros.expression=previousSetup.expression;Object.assign(axes,previousSetup.axes);write('$expression',macros.expression);write('$routes',previousSetup.routes);write('$axes',{...axes});previousSetup=null;undoReady.hidden=true;finish();refreshSetup();status.textContent='Configuration précédente rétablie.';}},'Annuler la configuration');
 ready.append(h('b',{},'Prêt à jouer'),h('small',{},plan.description.join(' · ')),h('button',{class:'btn primary',onclick:()=>{cancelMorph();cancelAnimationFrame(returnFrame);previousSetup={expression:macros.expression,axes:{...axes},routes:{...(liveState(track()).routes||{})}};macros.expression=plan.expression;Object.assign(axes,plan.axes);write('$expression',macros.expression);write('$routes',{...plan.routes});write('$axes',{...axes});finish();refreshSetup();undoReady.hidden=false;status.textContent='Commandes conseillées appliquées. Aucun volume, timbre ou effet modifié.';}},'Utiliser les commandes conseillées'),undoReady,h('small',{},'Aucun apprentissage MIDI requis. Cette action configure les commandes de cette piste ; les réglages sonores restent à leur position actuelle.'));controls.prepend(ready);
 const slots=h('div',{class:'live-slots'});function drawSlots(){slots.replaceChildren();['Retenu','Ouvert','Intense'].forEach((name,i)=>{
  const snap=liveState(track()).slots?.[i];slots.append(h('div',{},h('button',{class:'btn small',disabled:!snap,onclick:()=>recall(snap)},name),h('button',{class:'btn small','aria-label':'Mémoriser '+name,onclick:()=>{const values=Object.fromEntries(targets.map(c=>[c.id,c.id==='$velocity'&&liveState(track()).velocity==null?null:value(c.id)]));const saved=[...(liveState(track()).slots||[])];saved[i]={values};write('$slots',saved);finish();drawSlots();status.textContent='Position « '+name+' » mémorisée pour cette piste.';}},'Mémoriser')));
 });}
 function cancelMorph(){cancelAnimationFrame(morph);morph=0;if(morphEnd){clearTimeout(morphEnd);morphEnd=0;}}
 function recall(snap){cancelMorph();const start=performance.now();let last=0;const initial=Object.fromEntries(targets.map(c=>[c.id,value(c.id)]));const run=at=>{if(dead)return;if(at-last<32){morph=requestAnimationFrame(run);return;}last=at;const u=unit((at-start)/240);for(const c of targets)if(Number.isFinite(snap.values?.[c.id]))set(c.id,initial[c.id]+(snap.values[c.id]-initial[c.id])*u);if(u<1)morph=requestAnimationFrame(run);else{morph=0;if(snap.values?.$velocity===null)write('$velocity',null);finish();}};morph=requestAnimationFrame(run);}
 const arts=h('div',{class:'live-arts'});for(const art of liveArts(instrument,meta))arts.append(h('button',{class:'btn small','data-art':art,'aria-label':'Articulation '+art,'aria-pressed':String((track().art||meta?.defaultArt)===art),onclick:()=>{onArt(art);for(const b of arts.children){b.classList.toggle('on',b.dataset.art===art);b.setAttribute('aria-pressed',String(b.dataset.art===art));}status.textContent='Articulation '+(ART_INFO[art]?.nom||art)+' · prochaines notes';}},ART_INFO[art]?.nom||art));
 const rec=h('button',{class:'btn small','aria-label':'Enregistrer les gestes live',onclick:onRecord},'● Gestes et notes');
 const xyBox=h('div',{},selectors,pad),positions=h('div',{},slots,arts),tabs=h('nav',{class:'live-tabs','aria-label':'Sections du jeu live'});const panes=[controls,xyBox,positions];
 const selectPane=i=>{panes.forEach((p,j)=>p.hidden=j!==i);[...tabs.children].forEach((b,j)=>{b.classList.toggle('on',j===i);b.setAttribute('aria-pressed',String(j===i));});root.scrollTop=0;};
 ['Curseurs','Pad XY','Positions'].forEach((label,i)=>tabs.append(h('button',{class:'btn small',onclick:()=>selectPane(i)},label)));
 root.append(h('header',{},h('b',{},'Jeu live'),rec),tabs,...panes,status,h('small',{class:'live-help'},'● enregistre expression et mélanges de couches avec les notes. Timbre/effets : direct seulement. Pédale : « Tenir les notes » du clavier.'));
 selectPane(macros.x&&macros.y?1:0);
 if(instrument.unsupportedCC?.length)root.append(h('small',{},'CC '+instrument.unsupportedCC.join(', ')+' auteur indisponible · aucun effet substitué.'));
 function refreshValues(){for(const r of rows.values()){const target=r.target,v=value(target);r.input.value=String(v);r.out.textContent=target==='$velocity'&&liveState(track()).velocity==null?'Clavier':Math.round(v*100)+' %';}dot.style.left=(value(axes.x)*100)+'%';dot.style.bottom=(value(axes.y)*100)+'%';rec.classList.toggle('on',isRecording());}
 root.midi=msg=>{if(msg.type!=='cc'||msg.cc===64||msg.cc>=120)return false;
  if(pending){const routes={...(liveState(track()).routes||{})};for(const cc in routes)if(routes[cc]===pending)delete routes[cc];routes[msg.cc]=pending;write('$routes',routes);status.textContent='CC'+msg.cc+' → '+targets.find(c=>c.id===pending).label;pending=null;finish();return true;}
  const target=liveState(track()).routes?.[msg.cc],bound=exists(target)?[target]:targets.filter(c=>c.cc===msg.cc).map(c=>c.id);
  if(!bound.length&&(msg.cc===11||msg.cc===1)&&!instrument.unsupportedCC?.includes(msg.cc))bound.push(macros.expression);
  if(!bound.length){if(msg.cc===1&&!macros.nuance){status.textContent='Nuance au déclenchement : utilise la vélocité. Aucune modulation ajoutée.';return true;}return false;}
  for(const key of bound){const v=key===macros.expression?mapExpression(msg.val,profile):unit(msg.val),id=msg.cc+':'+key,old=pickup.get(id),current=value(key);const ready=!profile.pickup||midiPickup(old?.value,v,current,old?.latched&&Math.abs(current-old?.output)<.04);pickup.set(id,{value:v,latched:ready,output:ready?v:current});if(ready)set(key,v);else status.textContent='Rejoins '+Math.round(current*100)+' % pour reprendre '+targets.find(c=>c.id===key).label;}clearTimeout(midiCommit);midiCommit=setTimeout(finish,180);return true;
 };
 root.refresh=refreshValues;root.cancel=()=>{pending=null;cancelAnimationFrame(returnFrame);activePointer=null;padOrigin=null;cancelMorph();clearTimeout(midiCommit);finish();};root.destroy=()=>{clearTimeout(midiCommit);cancelMorph();cancelAnimationFrame(frame);cancelAnimationFrame(returnFrame);dead=true;pending=null;};
 drawSlots();refreshValues();return root;
}


