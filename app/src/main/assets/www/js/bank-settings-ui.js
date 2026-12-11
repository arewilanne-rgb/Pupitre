import {h, toast, confirmSheet} from './ui.js';
import {state, update} from './state.js';
import {saveBlob} from './file-export.js';
import {setTrackControls} from './audio.js';
import {exportBankSettings, importBankSettings, copyBankSettings} from './bank-settings.js';

export function bankSettingsActions(tr, I, values, apply) {
  const input = h('input', {type:'file', accept:'.json,application/json', style:{display:'none'}, 'aria-label':'Fichier de réglages de cet instrument'});
  input.addEventListener('change', async () => {
    try {
      const file = input.files?.[0]; if (!file) return;
      if (file.size > 128 * 1024) throw Error('128 Kio maximum pour les réglages');
      const v = importBankSettings(I, await file.text());
      confirmSheet('Appliquer les réglages', 'Remplacer les boutons de « ' + tr.name + ' » par ceux de ce fichier ? Les courbes d’automation restent prioritaires.', 'Appliquer', () => apply(v,true));
    } catch(e) { toast(e.message); } finally { input.value = ''; }
  });
  return h('div', {}, h('div', {class:'row-gap wrap'},
    h('button', {class:'btn small ghost', onclick:async () => {
      try { const text = JSON.stringify(exportBankSettings(I, values()), null, 2), name = I.nom.replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,70);
        await saveBlob(new Blob([text], {type:'application/json'}), 'Pupitre-reglages-' + name + '.json');
      } catch(e) { toast(e.message); }
    }}, 'Exporter les boutons'),
    h('button', {class:'btn small ghost', onclick:() => input.click()}, 'Importer les boutons'),
    h('button', {class:'btn small ghost', onclick:() => {
      const targets = (state.project.song?.tracks || []).filter(t => t.id !== tr.id && t.inst === I.id && t.type !== 'audio' && !t.freeze);
      if (!targets.length) { toast('Aucune autre piste modifiable avec cet instrument'); return; }
      const v = values();
      confirmSheet('Copier les boutons', 'Appliquer ces réglages aux ' + targets.length + ' autres pistes utilisant « ' + I.nom + ' » ? Leurs automations sont conservées.', 'Copier', () => {
        let n; update(p => { n = copyBankSettings(p.song, tr.id, I, v); });
        for (const t of state.project.song.tracks) if (targets.some(x => x.id === t.id)) setTrackControls(t.id, t.instCtl?.v || null);
        toast(n + ' piste(s) réglée(s)');
      });
    }}, 'Copier aux mêmes instruments')), input,
    h('p', {class:'fine'}, 'Ces petits fichiers contiennent uniquement les positions des boutons de cet instrument, sans échantillons audio.'));
}


