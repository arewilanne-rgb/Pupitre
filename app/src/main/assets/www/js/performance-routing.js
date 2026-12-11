import {performanceOn,performanceSettings} from './performance.js';
export function performanceSource(id,variant,opts,manifest){
  if(!performanceOn()||!performanceSettings().sources||opts.reverse||opts.realism===false||!manifest)return null;
  if(['vln1','vln2'].includes(id)&&performanceSettings().violinColor!=='native')return null;
  if(variant&& !['solo','chambre','ensemble','classique','feutre','concert','cinema'].includes(variant))return null;
  const names={vln1:variant==='solo'?'pr_violin_solo':'pr_violins',vln2:variant==='solo'?'pr_violin_solo':'pr_violins',vc:variant==='solo'?'pr_cello_solo':'pr_cellos',piano:'pr_piano',fl:'pr_flute',cor:'pr_horn'};
  const name=names[id],e=manifest[name];if(!name||!e)return null;
  const m=opts.noteMidi;
  const art=opts.pizz?'pizz':opts.stac||opts.art==='spic'?'stac':opts.trem?'trem':'sus';
  // 3.29.41 : distance mesurée aux prises de CETTE articulation. Avant, toutes les prises comptaient (sourdine
  // comprise) : le cor tenu de do♯4 à la4 (prises tenues 60 puis 74) était envoyé vers la prise native, qui ne
  // trouvait aucune note assez proche et restait muette, au lieu de jouer le cor d'origine.
  const takes=e.regions.filter(r=>r.art===art);if(!takes.length)return null;
  const own=takes.map(r=>r.root).filter(Number.isFinite),roots=own.length?own:e.keys||[];
  if(!roots.length)return null;
  if(Number.isFinite(m)&&Math.min(...roots.map(k=>Math.abs(k-m)))>(e.maxTranspose??4))return null;
  return name;
}


