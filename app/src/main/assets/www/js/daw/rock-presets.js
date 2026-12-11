import {ROCK_LEVELS} from './rock-levels.js';
const fx=(type,params)=>({type,params});
const STYLES=[
 {id:'classic',nom:'Rock classique',aide:'Crunch chaleureux, médiums présents et petite salle.',model:'crunch',gain:.4,mid:1.8,high:1,rev:.16},
 {id:'hard',nom:'Hard rock',aide:'Riffs denses, attaque franche et sustain serré.',model:'lead',gain:.55,mid:2.2,high:1.2,rev:.1},
 {id:'punk',nom:'Punk rock',aide:'Son direct, mordant et sec pour les rythmiques rapides.',model:'crunch',gain:.62,mid:2.8,high:1.8,rev:.06},
 {id:'alternative',nom:'Rock alternatif',aide:'Grain modéré et léger chorus, entre arpèges et accords.',model:'crunch',gain:.28,mid:1,high:1.3,rev:.2,chorus:.12},
 {id:'grunge',nom:'Grunge',aide:'Saturation épaisse, médiums rugueux et aigus contenus.',model:'lead',gain:.7,mid:2.4,high:-1.2,rev:.12},
 {id:'progressive',nom:'Rock progressif',aide:'Son articulé, espace stéréo et écho rythmique discret.',model:'crunch',gain:.25,mid:1.4,high:1.4,rev:.23,echo:.15,phaser:.09},
 {id:'post',nom:'Post-rock',aide:'Arpèges clairs et nappes de guitare à longues résonances.',model:'clair',gain:.32,mid:.3,high:1,rev:.44,echo:.28,chorus:.1},
 {id:'ballad',nom:'Ballade rock',aide:'Son clair et rond, chorus doux et espace chaleureux.',model:'clair',gain:.2,mid:.7,high:.6,rev:.28,echo:.1,chorus:.16}
];
export const ROCK_IDS=STYLES.map(p=>'rock_'+p.id);
export function rockPresets(I){
 if(!I||I.missing)return [];
 const guitar=['guitelec','guitf','guit','guitn'].includes(I.id),bass=I.id==='basselec',organ=['orgue','harmonium'].includes(I.id),drums=!!(I.kit||I.hits||I.drum||I.fam==='percu'),piano=['piano','pianodroit'].includes(I.id),strings=I.fam==='cordes';
 return STYLES.map(s=>{
  const id='rock_'+s.id,spacious=s.id==='post',clean=['post','ballad'].includes(s.id);
  const tone={low:bass?1.5:drums?1.2:guitar?-.5:0,mid:s.mid*(strings?.55:1),high:s.high*(bass?.25:1),rev:bass?.06:drums?Math.min(.22,s.rev):s.rev,gain:-2};
  const effects=[];
  if(guitar)effects.push(fx('amp',{model:s.model,gain:s.gain,bass:clean?0:1,mid:s.mid,treble:s.high,cab:clean?'1x12':'4x12',mix:I.id==='guitelec'?1:.65}));
  else if(organ)effects.push(fx('amp',{model:clean?'clair':'crunch',gain:.22,bass:0,mid:1,treble:s.high*.5,cab:'1x12',mix:.4}));
  else if(bass){tone.drive=clean?.04:s.id==='grunge'?.18:.1;tone.high=-1;tone.rel=-.12;effects.push(fx('transient',{attack:.13,sustain:-.08,gain:0}));}
  else if(drums){tone.rev=Math.min(.22,s.rev);tone.rel=-.15;effects.push(fx('transient',{attack:s.id==='punk'?.3:.18,sustain:-.12,gain:0}));}
  else{tone.drive=clean?.015:strings?.035:.06;if(piano){tone.high=Math.max(.8,s.high);tone.mid=1.3;tone.rev=Math.min(.25,s.rev);}}
  if(!bass&&!drums){
   if(s.chorus)effects.push(fx('chorus',{rate:.35,depth:.5,mix:s.chorus*(strings?.65:1)}));
   if(s.echo)effects.push(fx('echo',{time:spacious?430:320,fb:spacious?.38:.22,wow:.12,tone:spacious?4200:3200,mix:s.echo}));
   if(s.phaser)effects.push(fx('phaser',{rate:.16,depth:.35,fb:.15,mix:s.phaser}));
  }
  if(spacious&&!bass&&!drums){tone.att=.15;tone.rel=.35;}
  const ax={space:bass||drums?'studio':spacious?'halo':s.id==='ballad'?'chaude':'studio',stage:{d:bass?.08:drums?.24:.1},fx:effects};
  return{id,nom:s.nom,amb:'rock',aide:s.aide+(bass?' Basse : grave conservé et saturation dosée.':drums?' Batterie : attaques renforcées, sans écho.':strings?' Cordes : coloration légère, jeu conservé.':''),tone,ax,trim:ROCK_LEVELS[I.id+'|'+id]??0};
 });
}


