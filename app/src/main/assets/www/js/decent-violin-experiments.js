// Explicit static conversion of the exact preset supplied by the user.
// The original XML/audio are never edited; unknown revisions stay unsupported.
import {parseDecent} from './decent.js';
const DIGEST='ea1e454aa577d8d8fac077868137f7596b2318d7f06b928f37152f4b619dc72b';
const hex=ab=>Array.from(new Uint8Array(ab),x=>x.toString(16).padStart(2,'0')).join('');
export async function violinExperimentsStatic(text,choiceKey=null){
 if(text.length>4*1048576)return null;
 const digest=hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text.replace(/\r\n/g,'\n').trim())));
 if(digest!==DIGEST)return null;
 const doc=new DOMParser().parseFromString(text,'application/xml'),root=doc.documentElement;
 const groups=root.querySelector('groups'),all=[...groups.children];
 const options=[...root.querySelector('menu[parameterName="Articulation"]').children];
 const choices=options.flatMap(option=>{
  const tag=[...option.children].find(b=>b.getAttribute('type')==='general'&&b.getAttribute('parameter')==='ENABLED'&&b.getAttribute('translationValue')==='true').getAttribute('tags');
  return ['raw','ex'].map(layer=>({key:tag+'.'+layer,label:option.getAttribute('name')+' · '+(layer==='raw'?'Naturel':'Expérimental enregistré')+' · durée finie',tag,layer}));
 });
 const notices=[{name:'Violin Experiments — conversion statique à choisir',text:'Choisis une articulation et une couche enregistrée. Les huit articulations et les deux couches sont proposées séparément. Les WAV, nuances et prises alternées de la sélection sont conservés. Le contrôle progressif Experimental/CC1 et Expression/CC11, les effets lowpass/convolution/reverb et leur interface Decent ne sont pas reproduits. Les boucles avec loopCrossfade ne sont pas reproduites : chaque WAV joue à durée finie et s’arrête à la fin du fichier ou au relâchement. Ce rendu diffère du preset Decent original.'}];
 if(!choiceKey)return{needsChoice:true,choices,notices,name:'Violin Experiments',sourcePresetSHA256:digest};
 const choice=choices.find(c=>c.key===choiceKey);if(!choice)throw Error('Variante Violin Experiments inconnue');
 const selected=all.filter(g=>{const tags=g.getAttribute('tags').split(',');return tags.includes(choice.tag)&&tags.includes(choice.layer);});
 if(selected.length!==1)throw Error('Groupes Violin Experiments incohérents');
 for(const g of all)if(g!==selected[0])g.remove();
 let finiteLoops=0;
 for(const sample of selected[0].children){
  if(sample.getAttribute('loopEnabled')==='true')finiteLoops++;
  for(const key of ['loopEnabled','loopStart','loopEnd','loopCrossfade'])sample.removeAttribute(key);
  sample.setAttribute('loopEnabled','false');
 }
 for(const element of [...root.children])if(!['groups','tags'].includes(element.nodeName))element.remove();
 root.setAttribute('name','Violin Experiments · '+choice.label);
 const parsed=parseDecent(new XMLSerializer().serializeToString(doc));
 return{...parsed,notices:[...notices,...parsed.notices,{name:'Sélection conservée',text:parsed.regions.length+' zones ; '+finiteLoops+' boucle(s) remplacée(s) explicitement par une lecture finie. Aucun son d’une autre articulation ou couche n’est superposé.'}],choices,choiceKey,method:'violin-experiments-static-finite',finiteLoops,sourcePresetSHA256:digest};
}


