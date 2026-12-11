// 3.26.30 : bloc « Articulations de la banque » de la feuille de piste
import { h, haptic, toast } from '../ui.js';
import { update } from '../state.js';
import { ART_INFO } from '../instruments.js';
import { MAP_ARTS, bankSiblings, guessArtMap } from './bank-arts.js';

export function bankArtsBlock(tr, I, redraw) {
  const sib = bankSiblings(tr.inst); if (!sib.length) return null;
  const map = tr.artMap || {}, set = next => { update(pr => { const x = pr.song.tracks.find(y => y.id === tr.id); if (!x) return; const clean = Object.fromEntries(Object.entries(next).filter(([, v]) => v)); if (Object.keys(clean).length) x.artMap = clean; else delete x.artMap; }); redraw(); };
  const short = n => n.replace(new RegExp('^' + (I.nom || '').split(' · ')[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*·\\s*'), '');
  return h('div', { class: 'bank-arts' },
    h('p', { class: 'sheet-label' }, 'Articulations de la banque'),
    h('p', { class: 'fine' }, `Cette banque a ${sib.length} autre${sib.length > 1 ? 's' : ''} articulation${sib.length > 1 ? 's' : ''}. Relie-les aux modes de jeu de Pupitre : une note marquée « Staccato » dans le piano roll jouera l’instrument choisi, sur cette même piste.`),
    ...MAP_ARTS.map(a => h('label', { class: 'bank-art-row' }, h('span', {}, ART_INFO[a].nom),
      (() => { const s = h('select', { onchange: e => { haptic('tap'); set({ ...map, [a]: e.target.value || null }); } }, h('option', { value: '' }, '— son de la piste —'), ...sib.map(x => h('option', { value: x.id, selected: map[a] === x.id ? true : null }, short(x.nom))));
        return s; })())),
    h('div', { class: 'row-gap wrap' },
      h('button', { class: 'btn small', onclick: () => { const g = guessArtMap(tr.inst), n = Object.keys(g).length; if (!n) { toast('Aucun nom d’articulation reconnu : choisis à la main'); return; } set({ ...map, ...g }); toast(`${n} articulation${n > 1 ? 's' : ''} reliée${n > 1 ? 's' : ''}`); } }, 'Deviner d’après les noms'),
      Object.keys(map).length ? h('button', { class: 'btn small ghost', onclick: () => set({}) }, 'Tout délier') : null));
}


