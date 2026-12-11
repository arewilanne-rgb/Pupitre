// 3.26.25 : feuille « Vérifier les effets » (conflits de réverbérations, doublons, ordre, charge)
import { h, sheet, haptic, toast } from '../ui.js';
import { state, update } from '../state.js';
import { auditMix, applyAuditFix } from './fx-audit.js';

const LEVEL = { conflit: 'Conflit', doublon: 'Doublon', attention: 'À vérifier', info: 'Info', charge: 'Charge' };
export function openFxAudit() {
  sheet('Vérifier les effets', body => {
    const draw = () => {
      body.innerHTML = '';
      const r = auditMix(state.project.song, state.project);
      if (!r.issues.length) { body.append(h('p', { class: 'sheet-text' }, `Rien à signaler sur ${r.tracks} piste${r.tracks > 1 ? 's' : ''} : pas de réverbérations empilées, pas de doublon, ordre cohérent.`)); return; }
      const fixes = r.issues.filter(i => i.fix && i.fix.bulk !== false);
      body.append(h('p', { class: 'fine' }, `${r.issues.length} remarque${r.issues.length > 1 ? 's' : ''}. Chaque correction est annulable (bouton Annuler du studio).`));
      if (fixes.length > 1) body.append(h('button', { class: 'btn small', onclick: () => { haptic('select'); update(pr => { for (const i of fixes) applyAuditFix(pr, i.fix); }); toast(`${fixes.length} corrections appliquées`); draw(); } }, `Tout corriger (${fixes.length})`));
      for (const i of r.issues) body.append(h('div', { class: 'fx-audit ' + i.level },
        h('p', { class: 'sheet-label' }, `${LEVEL[i.level] || i.level} · ${i.trackName}`),
        h('p', { class: 'sheet-text' }, i.text),
        i.fix ? h('button', { class: 'btn small ghost', onclick: () => { haptic('tap'); update(pr => applyAuditFix(pr, i.fix)); toast(i.fix.label + ' : fait'); draw(); } }, i.fix.label) : null));
    };
    draw();
  });
}


