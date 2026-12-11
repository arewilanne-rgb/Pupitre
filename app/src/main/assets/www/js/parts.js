// Parties A / B / C : chaque partie a sa propre progression, sa mélodie, ses pistes et ses voix.
// La partie en cours d'écriture est « chargée » dans les champs habituels du projet, si bien que
// tous les ateliers fonctionnent sans changement ; les autres attendent dans project.parts.
import { getKey, chordsOf } from './theory.js';

export const PART_IDS = ['A', 'B', 'C'];
export const PART_FIELDS = ['prog', 'melody', 'voicings', 'voicingsSig', 'tracks', 'melodyInst', 'melodyOct', 'melodyDyn', 'melodyStack', 'melodyMute', 'melodyScale'];
export const PART_LABELS = { A: 'Partie A', B: 'Partie B', C: 'Pont C' };

const clone = x => JSON.parse(JSON.stringify(x === undefined ? null : x));

export function pickPart(p) {
  const out = {};
  PART_FIELDS.forEach(k => { out[k] = clone(p[k]); });
  return out;
}

export function editPart(p) { return p.editPart || 'A'; }

// Données d'une partie, qu'elle soit chargée ou en attente (null si elle n'existe pas encore)
export function partData(p, id) {
  if (editPart(p) === id) {
    const out = {};
    PART_FIELDS.forEach(k => { out[k] = p[k]; });
    return out;
  }
  return (p.parts && p.parts[id]) || null;
}

// Projet « vu » à travers une partie : même tonalité, tempo et orchestration, autres notes
export function partProject(p, id) {
  const d = partData(p, id);
  if (!d || !d.prog || !d.prog.length) return null;
  return { ...p, ...d };
}

export function partOf(src) {
  if (src === 'main' || src === 'A') return 'A';
  if (src === 'B' || src === 'C') return src;
  return null;
}

export function partExists(p, id) { return !!partData(p, id); }

// Nouvelle partie : une progression de contraste, mélodie vide, mêmes instruments que la partie en cours
function freshPart(p, id) {
  const key = getKey(p.keyId);
  const all = chordsOf(key).map(c => c.id);
  const minor = key.mode === 'min';
  const prog = id === 'B'
    ? (minor ? ['III', 'VII', 'VI', 'V'] : ['vi', 'IV', 'I', 'V'])
    : (minor ? ['iv', 'VI', 'VII', 'V'] : ['IV', 'V', 'iii', 'vi']);
  const base = pickPart(p);
  return {
    ...base,
    prog: prog.filter(x => all.includes(x)),
    melody: [], voicings: null, voicingsSig: '', tracks: [],
  };
}

export function switchPart(p, id) {
  const cur = editPart(p);
  if (cur === id) return;
  p.parts = p.parts || {};
  p.parts[cur] = pickPart(p);
  const next = p.parts[id] || freshPart(p, id);
  PART_FIELDS.forEach(k => { p[k] = clone(next[k]); });
  if (!Array.isArray(p.tracks)) p.tracks = [];
  if (!Array.isArray(p.melody)) p.melody = [];
  if (!Array.isArray(p.melodyStack)) p.melodyStack = [];
  delete p.parts[id];
  p.editPart = id;
}

// Applique une transformation à toutes les parties (changement de tonalité, par exemple)
export function forEachPart(p, fn) {
  fn(p, editPart(p));
  Object.entries(p.parts || {}).forEach(([id, d]) => { if (d) fn(d, id); });
}


