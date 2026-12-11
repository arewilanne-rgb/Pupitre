// Only the exact supplied Mark preset is interpreted. No XML bindings are executed.
import {violinExperimentsStatic} from './decent-violin-experiments.js';
import {parseDecent} from './decent.js';
export async function violinExperimentsProgram(text,choiceKey=null){
 const legacy=await violinExperimentsStatic(text);if(!legacy)return null;
 const doc=new DOMParser().parseFromString(text,'application/xml'),root=doc.documentElement,groups=root.querySelector('groups'),all=[...groups.children];
 const menu=[...root.querySelector('menu[parameterName="Articulation"]').children];
 const progressive=menu.map(option=>{const tag=[...option.children].find(b=>b.getAttribute('type')==='general'&&b.getAttribute('parameter')==='ENABLED'&&b.getAttribute('translationValue')==='true').getAttribute('tags');return{key:tag+'.mix',label:option.getAttribute('name')+' · Naturel ↔ Expérimental',tag};});
 const notices=[{name:'Violin Experiments — jeu progressif',text:'Les deux couches de l’articulation sont conservées. Experimental / CC1 les mélange linéairement ; Expression / CC11 règle le volume. Boucles avec fondu, filtre et convolution avec l’IR originale actifs. La réverbération est une adaptation Pupitre, sans équivalence sonore garantie avec Decent. Pour une fenêtre de fondu supérieure à la demi-boucle, Pupitre utilise la demi-boucle et le signale. Réglages dans Réglages de la piste → Violin Experiments.'}];
 if(!choiceKey)return{...legacy,choices:[...progressive,...legacy.choices],notices};
 if(!choiceKey.endsWith('.mix'))return violinExperimentsStatic(text,choiceKey);
 const choice=progressive.find(c=>c.key===choiceKey);if(!choice)throw Error('Articulation progressive inconnue');
 const selected=all.filter(g=>g.getAttribute('tags').split(',').includes(choice.tag));if(selected.length!==2)throw Error('Deux couches Mark sont requises');
 const layers=[];for(const g of selected){const layer=g.getAttribute('tags').split(',').includes('raw')?'raw':'ex';layers.push(...[...g.children].map(()=>layer));}
 for(const g of all)if(!selected.includes(g))g.remove();
 // These are the authored UI defaults in the recognized preset (Sustain is clamped to 1).
 groups.setAttribute('attack','0');groups.setAttribute('decay','0.5');groups.setAttribute('sustain','1');groups.setAttribute('release','0.5');
 for(const el of [...root.children])if(!['groups','tags'].includes(el.nodeName))el.remove();
 root.setAttribute('name','Violin Experiments · '+choice.label);
 const parsed=parseDecent(new XMLSerializer().serializeToString(doc));parsed.regions.forEach((r,i)=>{r.markLayer=layers[i];if(r.rrGroup)r.rrGroup+=':'+layers[i];});
 return{...parsed,choices:[...progressive,...legacy.choices],choiceKey,name:root.getAttribute('name'),method:'violin-experiments-progressive',sourcePresetSHA256:legacy.sourcePresetSHA256,mark:{version:1,initialMix:0,filterHz:22000,filterQ:.7,roomMix:.25,reverb:.07,irPath:'IRs/A Bit Roomy 2.wav'},notices:[...notices,...parsed.notices]};
}


