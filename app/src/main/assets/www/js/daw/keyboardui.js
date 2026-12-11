// Panneau de jeu pour tablette. Les réglages sont appliqués localement puis sauvegardés au relâchement.
import { h, svg, ICONS, haptic } from '../ui.js';
import { chordPadsView } from './chordpads.js';
import { noteName } from '../theory.js';
import { pianoKeys } from './keys.js';
import { keyboardPrefs } from './keyboardprefs.js';

export function keyboardPanel({liveFactory=null,liveConfigured=false,prefs,savePrefs,onDown,key,highlight=()=>'',label=null,onScale=null,scaleName='',modValue=1,modName=null,modMode='nuance',onMod=null,onModMode=null,expressionValue=1,pressureValue=1,onExpression=null,onPressure=null,trackName='',full=false,playing=false,recording=false,onFull=()=>{},onPlay=()=>{},onRecord=()=>{},onPanic=()=>{},onClose=()=>{},onInstrument=null,availableHeight=()=>innerHeight-180,optionsOpen=false,onOptionsOpen=()=>{},chordPads=null}={}) {
  let settings=keyboardPrefs(prefs),destroyed=false,piano=null,pedal=false,layoutFrame=0,resizeCleanup=null;
  const root=h('div',{class:'kb-panel'+(full?' full':''),'aria-label':'Panneau du clavier'});
  const handle=h('div',{class:'kb-resize',role:'separator',tabindex:'0','aria-orientation':'horizontal','aria-label':'Redimensionner la hauteur du clavier'},h('i'),h('span',{},'Glisse vers le haut pour agrandir'));
  const title=h('span',{class:'kb-title'},h('b',{},'Clavier'),h('small',{},trackName));
  const octaveText=h('span',{class:'mono kb-oct'});
  const octaveDown=h('button',{class:'icon-btn small','aria-label':'Octave plus grave',onclick:()=>changeBase(-12)},svg(ICONS.minus));
  const octaveUp=h('button',{class:'icon-btn small','aria-label':'Octave plus aiguë',onclick:()=>changeBase(12)},svg(ICONS.plus));
  const center=h('button',{class:'btn small','aria-label':'Revenir au Do central',onclick:()=>change({base:Math.max(0,60-Math.floor(settings.span/2)*12)})},'Do central');
  const play=h('button',{class:'tb-btn play','aria-label':'Lecture depuis le clavier',onclick:onPlay},svg(playing?ICONS.stop:ICONS.play));
  const rec=h('button',{class:'tb-btn rec'+(recording?' on':''),'aria-label':'Enregistrer depuis le clavier','aria-pressed':String(recording),onclick:onRecord},svg(ICONS.rec));
  const fullBtn=h('button',{class:'btn small',onclick:()=>onFull(!full)},full?'Réduire le clavier':'Plein écran');
  const panicBtn=h('button',{class:'btn small','aria-label':'Couper toutes les notes',onclick:()=>{panic();onPanic();}},'Couper le son');
  const scaleBtn=onScale?h('button',{class:'btn small kb-scale-btn','aria-label':'Choisir la gamme surlignée',onclick:onScale},h('span',{class:'kb-scale-dot'}),h('span',{class:'kb-scale-name'},scaleName||'Gamme')):null;
  // Mode « Accords » : pavés d'accords tout faits à la place des touches
  let kbMode=chordPads&&chordPads.prefs&&chordPads.prefs.mode==='chords'?'chords':'keys',pads=null;
  const modeKeys=h('button',{class:'seg-btn','aria-pressed':'true',onclick:()=>setMode('keys')},'Touches');
  const modeChords=h('button',{class:'seg-btn','aria-pressed':'false',onclick:()=>setMode('chords')},'Accords');
  const modeSeg=chordPads?h('div',{class:'seg tiny kb-mode'},modeKeys,modeChords):null;
  let live=null,liveOn=false;
  const liveButton=liveFactory?h('button',{class:'btn small','aria-label':'Ouvrir Jeu live','aria-pressed':'false',onclick:()=>{liveOn=!liveOn;liveOn?(live||(live=liveFactory(),playRow.append(live)),live.hidden=false):(live.hidden=true,live.cancel());liveButton.setAttribute('aria-pressed',String(liveOn));root.classList.toggle('live-enabled',liveOn);scheduleSize();}},'Jeu live'):null;
  const toolbar=h('div',{class:'kb-toolbar'},title,modeSeg,liveButton,scaleBtn,onInstrument?h('button',{class:'btn small','aria-label':'Changer le son du clavier',onclick:onInstrument},'Changer le son'):null,h('div',{class:'kb-octaves'},octaveDown,octaveText,octaveUp),center,play,rec,fullBtn,panicBtn,h('button',{class:'icon-btn small','aria-label':'Fermer le clavier',onclick:onClose},svg(ICONS.close)));
  const span=h('select',{class:'kb-select','aria-label':'Nombre de touches'},[1,2,3,4,88].map(v=>h('option',{value:String(v),selected:settings.span===v?true:null},v===88?'Piano · 88 touches':v+' octave'+(v>1?'s':'')+' · '+(12*v+1)+' touches')));
  span.addEventListener('change',()=>change({span:+span.value,...(settings.span===88?{base:48}:{})}));
  const width=h('input',{type:'range',min:32,max:128,step:4,value:settings.width,'aria-label':'Largeur des touches'});
  const widthLabel=h('output',{class:'mono kb-value'});
  width.addEventListener('input',()=>{settings.width=+width.value;settings.fit=false;size();});
  width.addEventListener('change',commit);
  const fitBtn=h('button',{class:'btn small',onclick:()=>change({fit:true})},'Adapter à l’écran');
  const smaller=h('button',{class:'icon-btn small','aria-label':'Réduire la hauteur du clavier',onclick:()=>change({height:actualHeight()-30})},svg(ICONS.minus));
  const larger=h('button',{class:'icon-btn small','aria-label':'Agrandir la hauteur du clavier',onclick:()=>change({height:actualHeight()+30})},svg(ICONS.plus));
  const heightLabel=h('output',{class:'mono kb-value'});smaller.disabled=full;larger.disabled=full;
  const sizebar=h('div',{class:'kb-sizebar'},h('label',{},'Touches',span),h('label',{class:'kb-width-control'},'Largeur',width,widthLabel),fitBtn,h('span',{class:'kb-size-title'},full?'Hauteur auto':'Hauteur'),smaller,heightLabel,larger);
  const options=h('details',{class:'kb-options',open:optionsOpen?true:null},h('summary',{},'Options de jeu'));
  const optionBody=h('div',{class:'kb-option-body'});
  const check=(label,value,prop)=>{
    const input=h('input',{type:'checkbox',checked:value?true:null});input.addEventListener('change',()=>change({[prop]:input.checked}));
    return h('label',{},input,label);
  };
  const velocity=h('input',{type:'range',min:20,max:100,step:5,value:Math.round(settings.velocity*100),'aria-label':'Force des notes'});
  velocity.addEventListener('input',()=>{settings.velocity=+velocity.value/100;});velocity.addEventListener('change',()=>{commit();drawKeys();});
  optionBody.append(check('Nom des notes',settings.labels,'labels'),check('Glisser pour jouer',settings.glissando,'glissando'),check('Nuance selon la position du doigt',settings.dynamics,'dynamics'),h('label',{},'Force des notes',velocity));
  const controller=(label,value,onInput,method)=>{if(!onInput)return;const input=h('input',{type:'range',min:0,max:1,step:.005,value,'aria-label':label}),out=h('output',{},Math.round(value*100)+' %');input.addEventListener('input',()=>{out.textContent=Math.round(+input.value*100)+' %';onInput(+input.value);});root[method]=v=>{input.value=String(v);out.textContent=Math.round(v*100)+' %';};optionBody.append(h('label',{},label,input,out));};
  controller('Expression CC11',expressionValue,onExpression,'setExpression');controller('Pression de canal — gain',pressureValue,onPressure,'setPressure');
  options.append(optionBody);options.addEventListener('toggle',()=>{onOptionsOpen(options.open);scheduleSize();});
  const viewport=h('div',{class:'kb-viewport',tabindex:'-1'});
  const left=h('button',{class:'icon-btn small','aria-label':'Voir les notes plus graves',onclick:()=>{viewport.scrollLeft-=viewport.clientWidth*.55;}},svg(ICONS.back));
  const right=h('button',{class:'icon-btn small','aria-label':'Voir les notes plus aiguës',onclick:()=>{viewport.scrollLeft+=viewport.clientWidth*.55;}},svg(ICONS.back));right.classList.add('flip');
  const position=h('input',{type:'range',min:0,max:1000,value:0,'aria-label':'Position de la vue du clavier'});
  position.addEventListener('input',()=>{viewport.scrollLeft=(viewport.scrollWidth-viewport.clientWidth)*+position.value/1000;});
  const sustain=h('button',{class:'btn small','aria-label':'Tenir les notes','aria-pressed':'false',onclick:()=>{pedal=!pedal;piano?.setSustain(pedal);sustain.classList.toggle('on',pedal);sustain.setAttribute('aria-pressed',String(pedal));}},'Tenir les notes');
  const info=h('span',{class:'kb-hint'},'Joue plusieurs notes à la fois.');
  const nav=h('div',{class:'kb-nav'},left,position,right,sustain,info);
  // Roue de modulation : glisser vers le haut ou le bas, comme la molette d'un clavier maître
  const MODES=modName?{nuance:modName}:{nuance:'Nuance',vibrato:'Vibrato',filtre:'Filtre'};
  let modV=Math.max(0,Math.min(1,modValue)),mode=MODES[modMode]?modMode:'nuance';
  const wheelFill=h('i',{class:'kbw-fill'}),wheelMark=h('b',{class:'kbw-mark'});
  const wheel=h('div',{class:'kbw-wheel',role:'slider',tabindex:'0','aria-label':'Roue de modulation','aria-valuemin':'0','aria-valuemax':'100'},h('span',{class:'kbw-ridges'}),wheelFill,wheelMark);
  const modVal=h('output',{class:'mono kbw-val'});
  const modeBtn=h('button',{class:'kbw-mode','aria-label':'Effet de la roue'});
  const drawWheel=()=>{const p=modV*100;wheelFill.style.height=p+'%';wheelMark.style.bottom='calc('+p+'% - 3px)';wheel.style.setProperty('--roll',(modV*120)+'px');wheel.setAttribute('aria-valuenow',String(Math.round(p)));modVal.textContent=Math.round(p)+' %';modeBtn.textContent=MODES[mode];};
  const setV=v=>{modV=Math.max(0,Math.min(1,v));drawWheel();onMod&&onMod(modV,mode);};
  wheel.addEventListener('pointerdown',e=>{
    e.preventDefault();try{wheel.setPointerCapture(e.pointerId);}catch(_){/* WebView */}
    const r=wheel.getBoundingClientRect(),y0=e.clientY,v0=modV;
    const move=ev=>setV(v0+(y0-ev.clientY)/Math.max(60,r.height));
    const up=()=>{wheel.removeEventListener('pointermove',move);wheel.removeEventListener('pointerup',up);wheel.removeEventListener('pointercancel',up);};
    wheel.addEventListener('pointermove',move);wheel.addEventListener('pointerup',up);wheel.addEventListener('pointercancel',up);
  });
  wheel.addEventListener('dblclick',()=>setV(mode==='vibrato'?0:1));
  wheel.addEventListener('keydown',e=>{if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();setV(modV+(e.key==='ArrowUp'?0.05:-0.05));}});
  modeBtn.addEventListener('click',()=>{const ks=Object.keys(MODES);mode=ks[(ks.indexOf(mode)+1)%ks.length];haptic('select');drawWheel();onModMode&&onModMode(mode);});
  const wheelCol=h('div',{class:'kbw'},h('span',{class:'kbw-title'},'Mod'),wheel,modVal,modeBtn);
  drawWheel();
  const padsBox=h('div',{class:'kb-pads'});
  const playRow=h('div',{class:'kb-play'},onMod?wheelCol:null,viewport,padsBox);
  function setMode(m){
    kbMode=m;haptic('select');
    modeKeys.classList.toggle('on',m==='keys');modeChords.classList.toggle('on',m==='chords');
    modeKeys.setAttribute('aria-pressed',String(m==='keys'));modeChords.setAttribute('aria-pressed',String(m==='chords'));
    viewport.style.display=m==='keys'?'':'none';padsBox.style.display=m==='chords'?'':'none';nav.style.display=m==='keys'?'':'none';
    sizebar.style.display=m==='keys'?'':'none'; // taille des touches : inutile en mode Accords
    if(m==='chords'&&!pads){
      pads=chordPadsView({...chordPads,onDown:(n,v)=>onDown(n,v),velocity:()=>settings.velocity,center:()=>Math.max(48,Math.min(72,settings.span===88?60:settings.base+Math.floor(settings.span/2)*12))});
      padsBox.append(pads);
    }
    chordPads&&chordPads.onPrefs&&chordPads.onPrefs({mode:m});
    scheduleSize();
  }
  root.append(handle,toolbar,sizebar,options,playRow,nav);
  root.liveMidi=msg=>{if(!live&&liveConfigured&&liveFactory&&msg.type==='cc'&&msg.cc!==64){live=liveFactory();live.hidden=true;playRow.append(live);}return live?.midi(msg)||false;};root.liveTrack=()=>live?.currentTrack?.();
  root.setMod=v=>{modV=Math.max(0,Math.min(1,v));drawWheel();};
  const keyVelocity=(m,v)=>onDown(m,settings.dynamics?v:settings.velocity);
  function drawKeys() {
    piano?.destroy();pedal=false;sustain.classList.remove('on');sustain.setAttribute('aria-pressed','false');viewport.innerHTML='';
    piano=pianoKeys({base:settings.base,octaves:settings.span,count:settings.span===88?88:null,onDown:keyVelocity,key,highlight,label:settings.labels?label:()=>'',labels:settings.labels,velocity:settings.velocity,dynamics:settings.dynamics,glissando:settings.glissando});
    viewport.append(piano);
    const last=settings.span===88?108:settings.base+settings.span*12;
    octaveText.textContent=settings.span===88?'88 touches':noteName(settings.base,key);
    octaveDown.disabled=settings.span===88||settings.base===0;
    octaveUp.disabled=settings.span===88||settings.base+settings.span*12+12>127;
    center.disabled=settings.span===88;
    info.textContent=noteName(settings.base,key)+' – '+noteName(last,key)+' · plusieurs doigts pour un accord';
    scheduleSize();
  }
  function change(patch) { settings=keyboardPrefs({...settings,...patch});span.value=String(settings.span);width.value=String(settings.width);drawKeys();commit(); }
  function changeBase(delta){change({base:settings.base+delta});haptic('tap');}
  function commit(){if(!destroyed)savePrefs({...settings});}
  function actualHeight(){return viewport.getBoundingClientRect().height||settings.height;}
  function chromeHeight(){return handle.offsetHeight+toolbar.offsetHeight+sizebar.offsetHeight+options.offsetHeight+nav.offsetHeight;}
  function size() {
    if(destroyed||!root.isConnected||!piano)return;
    const max=Math.max(64,availableHeight()-chromeHeight()-2);
    const height=full?max:Math.min(settings.height,max);
    if(live)live.style.height=Math.round(height)+'px';
    viewport.style.height=Math.round(height)+'px';padsBox.style.height=Math.round(height)+'px';
    const canvas=settings.fit?Math.max(viewport.clientWidth,piano.whiteCount*40):piano.whiteCount*settings.width;
    piano.style.width=Math.round(canvas)+'px';piano.style.height='100%';piano.style.minWidth='0';
    const actual=Math.round(canvas/piano.whiteCount);
    heightLabel.textContent=Math.round(height)+' px';widthLabel.textContent=actual+' px';
    fitBtn.classList.toggle('on',settings.fit);
    handle.setAttribute('aria-valuenow',String(Math.round(height)));
    updateScroll();
  }
  function scheduleSize(){cancelAnimationFrame(layoutFrame);layoutFrame=requestAnimationFrame(size);}
  function updateScroll(){const max=viewport.scrollWidth-viewport.clientWidth;position.disabled=max<=1;position.value=max>0?String(Math.round(viewport.scrollLeft/max*1000)):'0';left.disabled=viewport.scrollLeft<=1;right.disabled=viewport.scrollLeft>=max-1;}
  viewport.addEventListener('scroll',updateScroll);
  handle.addEventListener('pointerdown',e=>{
    if(full)return;e.preventDefault();
    try{handle.setPointerCapture(e.pointerId);}catch(_){/* WebView */}
    const y=e.clientY,start=actualHeight();
    const move=ev=>{settings.height=Math.round(Math.max(64,Math.min(600,start+y-ev.clientY)));size();};
    const done=()=>{resizeCleanup?.();commit();};
    resizeCleanup=()=>{handle.removeEventListener('pointermove',move);handle.removeEventListener('pointerup',done);handle.removeEventListener('pointercancel',done);resizeCleanup=null;};
    handle.addEventListener('pointermove',move);handle.addEventListener('pointerup',done);handle.addEventListener('pointercancel',done);
  });
  handle.addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();change({height:actualHeight()+(e.key==='ArrowUp'?20:-20)});}});
  const observer=new ResizeObserver(()=>scheduleSize());observer.observe(root);observer.observe(toolbar);observer.observe(options);observer.observe(viewport);
  function panic(){pads?.panic();piano?.panic();pedal=false;sustain.classList.remove('on');sustain.setAttribute('aria-pressed','false');}
  root.panic=panic;
  root.markMidi=(m,on)=>piano?.markMidi(m,on);
  root.markPlay=(m,on)=>piano?.markPlay(m,on);
  root.clearPlay=()=>piano?.clearPlay();
  root.setHighlight=fn=>{highlight=fn;piano?.setHighlight(fn);};
  root.setLabels=fn=>{label=fn;piano?.setLabels(settings.labels?fn:()=>'');};
  root.setScaleName=n=>{if(scaleBtn)scaleBtn.querySelector('.kb-scale-name').textContent=n;};
  root.sync=(isPlaying,isRecording)=>{live?.refresh();play.innerHTML='';play.append(svg(isPlaying?ICONS.stop:ICONS.play));play.classList.toggle('on',isPlaying);rec.classList.toggle('on',isRecording);rec.setAttribute('aria-pressed',String(isRecording));};
  root.refreshPads=()=>pads?.refresh();
  root.destroy=()=>{if(destroyed)return;destroyed=true;live?.destroy();pads?.destroy();resizeCleanup?.();cancelAnimationFrame(layoutFrame);observer.disconnect();piano?.destroy();};
  drawKeys();root.sync(playing,recording);
  if(chordPads){if(kbMode==='chords')setMode('chords');else{modeKeys.classList.add('on');padsBox.style.display='none';}}else padsBox.style.display='none';
  return root;
}


