import {h,sheet,toast} from './ui.js';
import {decentArchiveSource,inspectDecentArchive} from './decent-staged.js';

// Only the ZIP directory is read here. Audio is copied after the user's choice.
export async function chooseDecentContents(file,{signal=null,onProgress=()=>{}}={}) {
  if (!/\.(zip|dslibrary)$/i.test(file.name)) return {};
  const source = await decentArchiveSource(file);
  if (!source) return {};
  const presets=await inspectDecentArchive(source,{signal,onProgress});
  const usable=presets.filter(p=>p.compatible);
  if(!usable.length){const e=Error('Aucun preset compatible dans cette archive.\n'+presets.map(p=>p.issue).join('\n'));e.presetIssues=presets;throw e;}
  if (presets.length === 1&&!presets[0].notes?.length) return {decentSource:source};
  return new Promise(resolve=>{
    let chosen=false,settled=false,closeSheet;
    const finish=value=>{if(settled)return;settled=true;signal?.removeEventListener('abort',cancel);resolve(value);};
    const cancel=()=>{closeSheet?.();finish(null);};
    closeSheet=sheet('Instruments à importer',(body,close)=>{
      const checks=presets.map(p=>({name:p.name,compatible:p.compatible,issue:p.issue,notes:p.notes,input:h('input',{type:'checkbox',checked:p.compatible,disabled:!p.compatible,'aria-label':p.name})})),count=h('p',{class:'fine',role:'status'});
      const refresh=()=>{count.textContent=checks.filter(x=>x.input.checked).length+' / '+checks.length+' presets sélectionnés';};
      body.append(h('p',{class:'sheet-text'},'Choisis les presets de cette banque à installer. Seuls leurs échantillons seront copiés, à leur résolution d’origine. Un preset incompatible reste signalé pendant la vérification.'),count,
        h('p',{class:'fine'},usable.length+' preset(s) compatible(s) · '+(presets.length-usable.length)+' incompatible(s). Les adaptations éventuelles et les motifs de refus figurent sous chaque preset.'),
        h('div',{class:'row-gap wrap'},...[[true,'Tout sélectionner'],[false,'Tout désélectionner']].map(([value,label])=>h('button',{class:'btn small ghost',onclick:()=>{checks.forEach(x=>{x.input.checked=value&&x.compatible;});refresh();}},label))));
      for(const item of checks){item.input.addEventListener('change',refresh);body.append(h('div',{class:'bank-import-choice',style:{display:'block'}},h('label',{style:{display:'flex',gap:'12px',alignItems:'center'}},item.input,h('span',{},item.name,item.issue?h('small',{class:'fine',style:{display:'block'}},item.issue):null)),item.notes?.length?h('details',{style:{marginLeft:'34px'}},h('summary',{},'Adaptations et limites'),...item.notes.map(n=>h('p',{class:'fine'},n))):null));}
      body.append(h('button',{class:'btn primary',onclick:()=>{
        const names=checks.filter(x=>x.compatible&&x.input.checked).map(x=>x.name);
        if(!names.length){toast('Choisis au moins un preset');return;}
        chosen=true;close();finish({decentSource:source,decentPresets:names});
      }},'Importer la sélection'));refresh();
    },{onClose:()=>{if(!chosen)finish(null);}});
    signal?.addEventListener('abort',cancel,{once:true});if(signal?.aborted)cancel();
  });
}


