// Piano tactile polyphonique : suivi de chaque doigt, glissando facultatif et relâchement sûr.
import { h, haptic } from '../ui.js';
import { noteName } from '../theory.js';
const WHITE = [0,2,4,5,7,9,11];

export function pianoKeys({base=48,octaves=2,count=null,onDown,highlight=()=>'',label=null,key=null,labels=true,velocity=.8,dynamics=false,glissando=false}={}) {
  const end=Math.min(127,count?base+count-1:base+12*octaves);
  base=Math.max(0,Math.min(127,base));
  const wrap=h('div',{class:'piano daw-piano','aria-label':'Clavier de piano tactile'});
  const whites=[];
  for(let m=base;m<=end;m++)if(WHITE.includes(m%12))whites.push(m);
  const keyEls=new Map(),pointers=new Map(),voices=new Map();
  let pedal=false,destroyed=false;
  const visual=m=>{
    const el=keyEls.get(m),v=voices.get(m);if(!el)return;
    el.classList.toggle('down',!!v?.fingers.size);
    el.classList.toggle('sustained',!!v&&!v.fingers.size);
  };
  const releaseVoice=m=>{const v=voices.get(m);if(v){v.release?.();voices.delete(m);}visual(m);};
  const leave=(pointer,m)=>{
    const v=voices.get(m);if(!v)return;
    v.fingers.delete(pointer);
    if(!v.fingers.size){v.release?.keyUp?.();if(!pedal)releaseVoice(m);else visual(m);}else visual(m);
  };
  const enter=(pointer,m,e)=>{
    let v=voices.get(m);
    // Rejouer une touche maintenue par la pédale produit une nouvelle attaque.
    if(v&&!v.fingers.size){releaseVoice(m);v=null;}
    if(!v){
      const r=keyEls.get(m).getBoundingClientRect();
      const vel=dynamics?Math.max(.3,Math.min(1,.3+.7*(e.clientY-r.top)/Math.max(1,r.height))):velocity;
      v={fingers:new Set(),release:onDown?.(m,vel)||null};voices.set(m,v);haptic('tap');
    }
    v.fingers.add(pointer);visual(m);
  };
  const hit=e=>{
    const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('.pk');
    return target&&wrap.contains(target)&&!target.classList.contains('hide')?+target.dataset.midi:null;
  };
  const down=e=>{
    if(destroyed||e.button&&e.button!==0)return;
    const el=e.target.closest('.pk');if(!el||!wrap.contains(el)||el.classList.contains('hide'))return;
    e.preventDefault();
    const m=+el.dataset.midi;pointers.set(e.pointerId,m);
    try{wrap.setPointerCapture(e.pointerId);}catch(_){/* WebView */}
    enter(e.pointerId,m,e);
  };
  const move=e=>{
    if(!pointers.has(e.pointerId)||!glissando)return;
    const m=hit(e),old=pointers.get(e.pointerId);
    if(m===old)return;
    if(old!==null)leave(e.pointerId,old);
    pointers.set(e.pointerId,m);
    if(m!==null)enter(e.pointerId,m,e);
  };
  const up=e=>{
    if(!pointers.has(e.pointerId))return;
    const m=pointers.get(e.pointerId);pointers.delete(e.pointerId);
    if(m!==null)leave(e.pointerId,m);
  };
  wrap.addEventListener('pointerdown',down);
  wrap.addEventListener('pointermove',move);
  wrap.addEventListener('pointerup',up);
  wrap.addEventListener('pointercancel',up);
  wrap.addEventListener('lostpointercapture',up);
  const panic=()=>{pedal=false;pointers.clear();[...voices.keys()].forEach(releaseVoice);keyEls.forEach(el=>el.classList.remove('midi-down'));};
  const hidden=()=>{if(document.hidden)panic();};
  window.addEventListener('blur',panic);document.addEventListener('visibilitychange',hidden);
  wrap.panic=panic;
  wrap.setSustain=on=>{pedal=!!on;if(!pedal)[...voices].filter(([,v])=>!v.fingers.size).forEach(([m])=>releaseVoice(m));};
  wrap.markMidi=(m,on)=>keyEls.get(m)?.classList.toggle('midi-down',!!on);
  // notes jouées par la lecture (distinctes des touches pressées)
  wrap.markPlay=(m,on)=>keyEls.get(m)?.classList.toggle('play-on',!!on);
  wrap.clearPlay=()=>keyEls.forEach(el=>el.classList.remove('play-on'));
  wrap.setHighlight=fn=>keyEls.forEach((el,m)=>{
    el.classList.remove('out','tone','root','in','sroot','hide','out-soft');
    String(fn(m)||'').split(/\s+/).filter(Boolean).forEach(c=>el.classList.add(c));
  });
  const textOf=(m,cls)=>{const custom=label?label(m,cls==='white'):null;return custom!==null&&custom!==undefined?custom:(labels?noteName(m,key,cls==='white'&&m%12===0):'');};
  wrap.setLabels=fn=>{label=fn;keyEls.forEach((el,m)=>{const sp=el.querySelector('span');if(sp)sp.textContent=textOf(m,el.classList.contains('white')?'white':'black');});};
  wrap.destroy=()=>{if(destroyed)return;panic();destroyed=true;window.removeEventListener('blur',panic);document.removeEventListener('visibilitychange',hidden);};
  wrap.whiteCount=whites.length;
  const width=100/Math.max(1,whites.length);
  const make=(m,cls)=>{
    const k=h('button',{class:'pk '+cls+' '+highlight(m),dataset:{midi:m},'aria-label':'Jouer '+noteName(m,key),tabindex:'-1'},
      h('span',{},textOf(m,cls)));
    keyEls.set(m,k);return k;
  };
  whites.forEach((m,i)=>{const k=make(m,'white');k.style.left=i*width+'%';k.style.width=width+'%';wrap.append(k);});
  // Les touches noires sont placées entre les touches blanches, y compris dans le piano de 88 touches.
  whites.forEach((m,i)=>{
    if(m+1>end||![0,2,5,7,9].includes(m%12))return;
    const k=make(m+1,'black');k.style.left=(i+1)*width-width*.31+'%';k.style.width=width*.62+'%';wrap.append(k);
  });
  return wrap;
}


