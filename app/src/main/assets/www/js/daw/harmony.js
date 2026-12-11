// Extensions pour le Studio. Les identifiants de triades restent compatibles avec l’École.
import { chordById, getKey, scaleNotes, noteName } from '../theory.js';

export const EXTENSIONS = [
  { value:'', label:'Triade' }, { value:'7', label:'7e' }, { value:'9', label:'9e' },
  { value:'add9', label:'Add9' }, { value:'6', label:'6te' },
  { value:'sus2', label:'Sus2' }, { value:'sus4', label:'Sus4' },
];
const pc = m => ((m % 12) + 12) % 12;
const PCS_CACHE = new Map();
function keyPcs(key) { let v = PCS_CACHE.get(key.id); if (!v) { v = [...new Set(scaleNotes(key, 'key', 0, 127, false).map(pc))]; PCS_CACHE.set(key.id, v); } return v; }
export function resolveChord(entry, keyOrId) {
  if (!entry) return null;
  const key = typeof keyOrId === 'string' ? getKey(keyOrId) : keyOrId;
  const base = chordById(key, entry.id);
  if (!base) return null;
  const extension = EXTENSIONS.some(e => e.value === entry.ext) ? (entry.ext || '') : '';
  const octave = base.rootPc + 60;
  const scalePcs = keyPcs(key);
  // Chercher les degrés par leur distance montante, indépendamment de la tonique.
  const degrees = scalePcs.map(p => ({ p, d:pc(p-base.rootPc) })).sort((a,b)=>a.d-b.d);
  const at = n => degrees[n % 7]?.p ?? pc(base.rootPc + [0,2,4,5,7,9,11][n % 7]);
  let pcs = base.pcs.slice();
  let suffix = extension;
  if (extension === 'sus2' || extension === 'sus4') { pcs[1] = pc(base.rootPc + (extension === 'sus2' ? 2 : 5)); }
  else {
    if (extension === '7' || extension === '9') { pcs.push(at(6)); suffix = (pc(at(6)-base.rootPc) === 11 ? 'maj' : '') + extension; }
    if (extension === '9' || extension === 'add9') pcs.push(pc(base.rootPc+2));
    if (extension === '6') pcs.push(pc(base.rootPc+9));
  }
  pcs = [...new Set(pcs)];
  const inversion = Math.min(pcs.length-1, Math.max(0, Math.trunc(entry.inv || 0)));
  const bassPc = pcs[inversion];
  const name = (base.quality==='dim' && ['7','9'].includes(extension) && pc(at(6)-base.rootPc)===10 ? base.tones[0].name+'ø'+extension : base.name + suffix) + (inversion ? '/' + noteName(octave + pc(bassPc-base.rootPc),key,false) : '');
  return { ...base, pcs, ext:extension, inv:inversion, bassPc, name, roman:base.roman + (extension ? '('+extension+')' : '') };
}

// Voicing de 3 à 5 sons : basse + toutes les couleurs, déplacement limité entre accords.
export function chordVoicings(chords) {
  let prev = [];
  return chords.map(ch => {
    const nearest = (pitchClass, target, low, high) => {
      const list = [];
      for (let m=low;m<=high;m++) if (pc(m) === pitchClass) list.push(m);
      return list.reduce((a,b)=>Math.abs(b-target)<Math.abs(a-target)?b:a,list[0]);
    };
    const bass = nearest(ch.bassPc ?? ch.rootPc,prev[0] ?? 43,28,55);
    const voices = [bass];
    // Les extensions sont conservées, y compris la 7e/9e ; elles ne sont pas réduites à la triade.
    ch.pcs.forEach((p,i)=>voices.push(nearest(p,prev[i+1] ?? 57+i*4,Math.max(48,bass+7),88)));
    const sorted = [bass,...voices.slice(1).sort((a,b)=>a-b)];
    prev = sorted;
    return sorted;
  });
}


