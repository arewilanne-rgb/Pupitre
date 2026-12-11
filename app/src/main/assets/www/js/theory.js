// Théorie musicale : tonalités, accords diatoniques, orthographe des notes,
// conduite des voix et analyses. Convention : Do4 = do central = MIDI 60.

export const MAJOR = [0, 2, 4, 5, 7, 9, 11];
export const MINOR = [0, 2, 3, 5, 7, 8, 10];

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
const FR = { C: 'Do', D: 'Ré', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };

// letter: index dans LETTERS ; acc: altération de la tonique
export const KEYS = [
  { id: 'C', letter: 0, acc: 0, mode: 'maj' },
  { id: 'G', letter: 4, acc: 0, mode: 'maj' },
  { id: 'D', letter: 1, acc: 0, mode: 'maj' },
  { id: 'F', letter: 3, acc: 0, mode: 'maj' },
  { id: 'Bb', letter: 6, acc: -1, mode: 'maj' },
  { id: 'Eb', letter: 2, acc: -1, mode: 'maj' },
  { id: 'Am', letter: 5, acc: 0, mode: 'min' },
  { id: 'Em', letter: 2, acc: 0, mode: 'min' },
  { id: 'Dm', letter: 1, acc: 0, mode: 'min' },
  { id: 'Gm', letter: 4, acc: 0, mode: 'min' },
  { id: 'Cm', letter: 0, acc: 0, mode: 'min' },
  { id: 'Bm', letter: 6, acc: 0, mode: 'min' },
];

let notation = 'fr';
export function setNotation(n) { notation = n === 'en' ? 'en' : 'fr'; }
export function getNotation() { return notation; }

export function getKey(id) { return KEYS.find(k => k.id === id) || KEYS[6]; }
export function tonicPc(key) { return (LETTER_PC[key.letter] + key.acc + 12) % 12; }
export function scaleOf(key) { return key.mode === 'maj' ? MAJOR : MINOR; }

function accSymbol(a) {
  if (a === 0) return '';
  if (a === 1) return '♯';
  if (a === -1) return '♭';
  if (a === 2) return '𝄪';
  return '♭♭';
}

function letterName(letterIdx, acc) {
  const L = LETTERS[letterIdx];
  const base = notation === 'fr' ? FR[L] : L;
  return base + accSymbol(acc);
}

// Orthographie le degré deg (0..6) de la tonalité, avec une altération chromatique éventuelle
export function spellDegree(key, deg, alter = 0) {
  const d = ((deg % 7) + 7) % 7;
  const letterIdx = (key.letter + d) % 7;
  const pc = (tonicPc(key) + scaleOf(key)[d] + alter + 12) % 12;
  let acc = pc - LETTER_PC[letterIdx];
  if (acc > 6) acc -= 12;
  if (acc < -6) acc += 12;
  return { pc, name: letterName(letterIdx, acc), letterIdx, acc };
}

export function keyLabel(key) {
  const t = spellDegree(key, 0).name;
  if (notation === 'fr') return `${t} ${key.mode === 'maj' ? 'majeur' : 'mineur'}`;
  return `${t} ${key.mode === 'maj' ? 'major' : 'minor'}`;
}

export function keyShort(key) {
  const t = spellDegree(key, 0).name;
  return key.mode === 'maj' ? t : t + 'm';
}

// Nom d'une note MIDI dans le contexte d'une tonalité (orthographe correcte si diatonique)
export function noteName(midi, key, withOctave = true) {
  const pc = ((midi % 12) + 12) % 12;
  const oct = Math.floor(midi / 12) - 1;
  let name = null;
  if (key) {
    for (let d = 0; d < 7; d++) {
      const s = spellDegree(key, d);
      if (s.pc === pc) { name = s.name; break; }
    }
    if (!name && key.mode === 'min') {
      const s = spellDegree(key, 6, 1);
      if (s.pc === pc) name = s.name;
    }
  }
  if (!name) {
    const sharp = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'][pc];
    name = notation === 'fr' ? sharp.replace(/^[A-G]/, m => FR[m]) : sharp;
  }
  // Évite "Si♯3" vs "Do4" : on garde l'octave du MIDI réel
  return withOctave ? name + oct : name;
}

// ---- Accords diatoniques ----

const FN_MAJ = ['T', 'S', 'T', 'S', 'D', 'T', 'D'];
const FN_MIN = ['T', 'S', 'T', 'S', 'D', 'S', 'D'];
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

export const FN_LABEL = { T: 'Repos', S: 'Préparation', D: 'Tension', X: 'Couleur' };

function quality(pcs) {
  const third = (pcs[1] - pcs[0] + 12) % 12;
  const fifth = (pcs[2] - pcs[0] + 12) % 12;
  if (third === 4 && fifth === 7) return 'maj';
  if (third === 3 && fifth === 7) return 'min';
  if (third === 3 && fifth === 6) return 'dim';
  if (third === 4 && fifth === 8) return 'aug';
  return 'maj';
}

function buildChord(key, deg, alter7 = false) {
  const tones = [0, 2, 4].map(i => {
    const d = (deg + i) % 7;
    const alt = alter7 && d === 6 ? 1 : 0;
    return spellDegree(key, d, alt);
  });
  const pcs = tones.map(t => t.pc);
  const q = quality(pcs);
  let roman = ROMAN[deg];
  if (q === 'min' || q === 'dim') roman = roman.toLowerCase();
  if (q === 'dim') roman += '°';
  if (q === 'aug') roman += '+';
  const fn = key.mode === 'maj' ? FN_MAJ[deg] : (alter7 && deg === 4 ? 'D' : FN_MIN[deg]);
  const suffix = q === 'min' ? 'm' : q === 'dim' ? '°' : q === 'aug' ? '+' : '';
  return {
    id: roman, roman, deg, pcs, tones, quality: q, fn,
    name: tones[0].name + suffix,
    rootPc: pcs[0],
    harmonic: alter7,
  };
}

// Les accords d'une tonalité ne changent jamais : calculés une fois, puis réutilisés
const CHORDS_CACHE = new Map();
export function chordsOf(key) {
  const ck = key.id + '|' + notation;
  const hit = CHORDS_CACHE.get(ck);
  if (hit) return hit;
  const list = buildChordsOf(key);
  CHORDS_CACHE.set(ck, list);
  return list;
}
function buildChordsOf(key) {
  const list = [];
  for (let d = 0; d < 7; d++) {
    list.push(buildChord(key, d));
    if (key.mode === 'min' && d === 4) list.push(buildChord(key, 4, true)); // V majeur (mineur harmonique)
  }
  return list;
}

export function chordById(key, id) {
  if (typeof id === 'string' && id.startsWith('x:')) return freeChord(key, id);
  return chordsOf(key).find(c => c.id === id) || null;
}

// ---- Accords construits sur n'importe quelle gamme (identifiant « x:<tonique>:<type> ») ----
const CHORD_TYPES = { maj: [0, 4, 7], min: [0, 3, 7], dim: [0, 3, 6], aug: [0, 4, 8], sus4: [0, 5, 7], sus2: [0, 2, 7] };
const TYPE_SUFFIX = { maj: '', min: 'm', dim: '°', aug: '+', sus4: 'sus4', sus2: 'sus2' };
const DEG_ROMAN = ['I', '♭II', 'II', '♭III', 'III', 'IV', '♯IV', 'V', '♭VI', 'VI', '♭VII', 'VII'];
function freeChord(key, id) {
  const [, r, type] = id.split(':');
  const root = ((+r % 12) + 12) % 12;
  if (!CHORD_TYPES[type] || !Number.isFinite(root)) return null;
  const pcs = CHORD_TYPES[type].map(i => (root + i) % 12);
  // même notes qu'un accord de la tonalité : on reprend son nom et son rôle
  const same = chordsOf(key).find(c => c.pcs.length === 3 && c.pcs.every((p, i) => p === pcs[i]));
  if (same) return { ...same, id };
  const tones = pcs.map(pc => ({ pc, name: noteName(60 + pc, key, false) }));
  const t = tonicPc(key);
  let roman = DEG_ROMAN[(root - t + 12) % 12];
  if (type === 'min' || type === 'dim') roman = roman.toLowerCase();
  roman += type === 'dim' ? '°' : type === 'aug' ? '+' : type.startsWith('sus') ? type : '';
  return { id, roman, deg: -1, pcs, tones, quality: type, fn: 'X', name: tones[0].name + TYPE_SUFFIX[type], rootPc: root, harmonic: false, free: true };
}
export function freeChordId(rootPc, type) { return `x:${((rootPc % 12) + 12) % 12}:${type}`; }

// Accords qui ne contiennent que des notes de la gamme donnée (pcs), dans l'ordre de la gamme à partir de rootPc.
// Gamme de 7 notes : accords par tierces, comme en classique. Autres gammes : toutes les triades qui y tiennent.
export function scaleChords(key, pcs, rootPc) {
  const set = new Set(pcs);
  const order = [...set].sort((a, b) => ((a - rootPc + 12) % 12) - ((b - rootPc + 12) % 12));
  const out = [], seen = new Set();
  const add = (root, type) => {
    const c = chordById(key, freeChordId(root, type));
    if (!c) return;
    const sig = c.pcs.join(',');
    if (seen.has(sig)) return;
    seen.add(sig);
    // un accord de la tonalité garde son identifiant habituel
    const diat = chordsOf(key).find(d => d.pcs.join(',') === sig);
    out.push(diat ? { ...diat, inScale: true } : { ...c, inScale: true });
  };
  if (order.length === 7) {
    order.forEach((root, i) => {
      const third = (order[(i + 2) % 7] - root + 12) % 12, fifth = (order[(i + 4) % 7] - root + 12) % 12;
      const type = Object.keys(CHORD_TYPES).find(k => CHORD_TYPES[k][1] === third && CHORD_TYPES[k][2] === fifth);
      if (type) add(root, type);
    });
  } else {
    order.forEach(root => {
      const fits = ['maj', 'min', 'sus4', 'sus2', 'dim', 'aug'].filter(k => CHORD_TYPES[k].every(i => set.has((root + i) % 12)));
      const main = fits.filter(k => k === 'maj' || k === 'min');
      (main.length ? main : fits.slice(0, 1)).forEach(k => add(root, k));
    });
  }
  return out;
}
export function chordFitsScale(chord, pcs) { const set = new Set(pcs); return !!chord && chord.pcs.every(p => set.has(p)); }

// Convertit une progression d'une tonalité à une autre en gardant les degrés
export function mapProgression(ids, fromKey, toKey) {
  // 3.29.39 : les accords libres « x:<hauteur>:<type> » sont absolus ; ils suivent la tonique (même mode ou non)
  // au lieu d'être laissés en place (même mode) ou remplacés par le premier degré (changement de mode).
  const shift = (tonicPc(toKey) - tonicPc(fromKey) + 12) % 12;
  const free = id => {
    if (typeof id !== 'string' || !id.startsWith('x:')) return null;
    const [, root, ...type] = id.split(':');
    return Number.isFinite(+root) ? freeChordId(+root + shift, type.join(':')) : id;
  };
  if (fromKey.mode === toKey.mode) return ids.map(id => free(id) ?? id);
  const from = chordsOf(fromKey);
  const to = chordsOf(toKey);
  return ids.map(id => {
    const x = free(id);
    if (x !== null) return x;
    const c = from.find(x => x.id === id);
    if (!c) return to[0].id;
    const cand = to.filter(x => x.deg === c.deg);
    const pick = cand.find(x => x.fn === c.fn) || cand[0];
    return pick.id;
  });
}

export function progressionChords(key, ids) {
  return ids.map(id => chordById(key, id)).filter(Boolean);
}

// Notes de la gamme entre lo et hi (inclus). harmonic : septième élevée en mineur
export function scaleMidis(key, lo, hi, harmonic = false) {
  const out = [];
  const t = tonicPc(key);
  const sc = scaleOf(key).slice();
  if (harmonic && key.mode === 'min') sc[6] = 11;
  for (let m = lo; m <= hi; m++) {
    const rel = ((m - t) % 12 + 12) % 12;
    if (sc.includes(rel)) out.push(m);
  }
  return out;
}

export function isChordTone(chord, midi) {
  return chord.pcs.includes(((midi % 12) + 12) % 12);
}

// ---- Analyse de progression ----

export function cadenceOf(key, chords) {
  if (chords.length < 2) return null;
  const a = chords[chords.length - 2];
  const b = chords[chords.length - 1];
  const isTonic = c => c.deg === 0;
  const isDom = c => c.deg === 4 && (c.quality === 'maj');
  if (isDom(a) && isTonic(b)) return { type: 'parfaite', label: 'Cadence parfaite', text: 'V vers I : la résolution la plus forte, comme un point final.' };
  if (a.deg === 4 && isTonic(b)) return { type: 'parfaite-faible', label: 'Cadence mineure douce', text: 'v vers i : résolution plus feutrée qu\'avec un V majeur. Essaie le V pour plus de force.' };
  if (a.deg === 3 && isTonic(b)) return { type: 'plagale', label: 'Cadence plagale', text: 'IV vers I : la cadence « Amen », douce et apaisée.' };
  if (b.deg === 4) return { type: 'demi', label: 'Demi-cadence', text: 'La phrase s\'arrête sur V : elle reste suspendue et appelle une suite.' };
  if (isDom(a) && b.deg === 5) return { type: 'rompue', label: 'Cadence rompue', text: 'V vers VI au lieu de I : une surprise qui relance la musique.' };
  if (key.mode === 'min' && a.deg === 6 && isTonic(b)) return { type: 'eolienne', label: 'Résolution éolienne', text: 'VII vers i : typique des musiques de film et du rock épique.' };
  if (isTonic(b)) return { type: 'tonique', label: 'Retour au repos', text: 'La phrase revient sur la tonique, sans cadence classique.' };
  return { type: 'ouverte', label: 'Fin ouverte', text: 'La phrase finit loin de la tonique : idéal pour enchaîner, moins pour conclure.' };
}

export const TENSION = { T: 0, S: 1, D: 2 };

export function progressionInsights(key, chords) {
  const notes = [];
  if (!chords.length) return notes;
  if (chords[0].deg === 0) notes.push({ kind: 'good', text: 'Départ sur la tonique : l\'oreille sait tout de suite où est la maison.' });
  else notes.push({ kind: 'info', text: `Départ sur ${chords[0].roman} : ouverture ambiguë, l\'oreille cherche la tonique.` });

  for (let i = 0; i < chords.length - 1; i++) {
    const a = chords[i], b = chords[i + 1];
    if (a.id === b.id) { notes.push({ kind: 'warn', text: `${a.roman} est répété deux fois de suite : rien ne bouge à cet endroit.` }); break; }
  }
  const fns = chords.map(c => c.fn).join('');
  if (/S+D+T/.test(fns)) notes.push({ kind: 'good', text: 'Tu as le trajet complet : préparation, tension, puis résolution.' });
  else if (/S+D+$/.test(fns)) notes.push({ kind: 'info', text: 'Préparation puis tension : il ne manque que le retour au repos pour conclure.' });
  else if (fns.includes('D')) notes.push({ kind: 'info', text: 'Il y a de la tension. Place un accord de préparation (IV ou ii) juste avant pour qu\'elle soit amenée.' });
  else notes.push({ kind: 'warn', text: 'Aucun accord de tension (V ou VII) : la progression risque de flotter sans direction.' });

  const hasDim = chords.some(c => c.quality === 'dim');
  if (hasDim) notes.push({ kind: 'info', text: 'L\'accord diminué est instable : il veut presque toujours aller vers la tonique.' });

  if (key.mode === 'min' && chords.some(c => c.deg === 5) && chords.some(c => c.deg === 6)) {
    notes.push({ kind: 'good', text: 'VI et VII en mineur : la couleur épique des bandes originales.' });
  }
  return notes;
}

// ---- Conduite des voix ----
// Une voix SATB : [basse, ténor, alto, soprano]
export const VOICE_NAMES = ['Basse', 'Ténor', 'Alto', 'Soprano'];
const RANGES = [[40, 55], [48, 67], [55, 74], [60, 79]];

function midisOfPc(pc, lo, hi) {
  const out = [];
  for (let m = lo; m <= hi; m++) if (((m % 12) + 12) % 12 === pc) out.push(m);
  return out;
}

const PERMS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];

export function parallels(v1, v2) {
  const found = [];
  for (let i = 0; i < 4; i++) {
    for (let j = i + 1; j < 4; j++) {
      const i1 = Math.abs(v1[j] - v1[i]) % 12;
      const i2 = Math.abs(v2[j] - v2[i]) % 12;
      const mi = v2[i] - v1[i], mj = v2[j] - v1[j];
      if (mi === 0 || mj === 0) continue;
      if (Math.sign(mi) !== Math.sign(mj)) continue;
      if (i1 === 7 && i2 === 7) found.push({ type: 'quintes', voices: [i, j] });
      if (i1 === 0 && i2 === 0) found.push({ type: 'octaves', voices: [i, j] });
    }
  }
  return found;
}

function voicingCost(prev, cand) {
  let cost = 0;
  for (let i = 0; i < 4; i++) cost += Math.abs(cand[i] - prev[i]) * (i === 0 ? 0.35 : 1);
  cost += parallels(prev, cand).length * 9;
  return cost;
}

function candidates(chord, bass) {
  const out = [];
  for (const p of PERMS) {
    const ts = midisOfPc(chord.pcs[p[0]], ...RANGES[1]);
    const as = midisOfPc(chord.pcs[p[1]], ...RANGES[2]);
    const ss = midisOfPc(chord.pcs[p[2]], ...RANGES[3]);
    for (const t of ts) for (const a of as) for (const s of ss) {
      if (!(bass <= t && t <= a && a <= s)) continue;
      if (a - t > 12 || s - a > 12) continue;
      if (t - bass > 24) continue;
      out.push([bass, t, a, s]);
    }
  }
  return out;
}

function bassFor(chord, prevBass) {
  const opts = midisOfPc(chord.rootPc, RANGES[0][0], RANGES[0][1]);
  if (prevBass == null) return opts.reduce((a, b) => (Math.abs(b - 45) < Math.abs(a - 45) ? b : a));
  return opts.reduce((a, b) => (Math.abs(b - prevBass) < Math.abs(a - prevBass) ? b : a));
}

export function voiceProgression(chords) {
  const res = [];
  let prev = null;
  for (const c of chords) {
    const bass = bassFor(c, prev ? prev[0] : null);
    const cands = candidates(c, bass);
    let best = null, bestCost = Infinity;
    for (const v of cands) {
      const cost = prev ? voicingCost(prev, v) : Math.abs(v[3] - 69) + Math.abs(v[1] - 57) * 0.5 + (v[3] - v[1]) * 0.2;
      if (cost < bestCost) { bestCost = cost; best = v; }
    }
    if (!best) {
      const r = bass + 12;
      best = [bass, r, r + ((c.pcs[1] - c.pcs[0] + 12) % 12), r + ((c.pcs[2] - c.pcs[0] + 12) % 12)];
    }
    res.push(best);
    prev = best;
  }
  return res;
}

// Version « blocs » : position fondamentale serrée, sans souci de conduite (pour comparer)
export function blockVoicing(chords) {
  return chords.map(c => {
    const b = midisOfPc(c.rootPc, 43, 54)[0];
    let r = midisOfPc(c.rootPc, 60, 71)[0];
    const third = r + ((c.pcs[1] - c.pcs[0] + 12) % 12);
    const fifth = r + ((c.pcs[2] - c.pcs[0] + 12) % 12);
    return [b, r, third, fifth];
  });
}

export function analyseVoiceLeading(chords, voicings) {
  const steps = [];
  for (let i = 0; i < voicings.length - 1; i++) {
    const a = voicings[i], b = voicings[i + 1];
    const moves = a.map((m, k) => b[k] - m);
    const upperMove = moves.slice(1).reduce((s, x) => s + Math.abs(x), 0);
    const common = moves.slice(1).filter(x => x === 0).length;
    const par = parallels(a, b);
    const leaps = moves.map((x, k) => ({ k, x })).filter(o => o.k > 0 && Math.abs(o.x) > 4);
    steps.push({ moves, upperMove, common, par, leaps });
  }
  const spacing = voicings.map((v, i) => {
    const issues = [];
    if (v[2] - v[1] > 12) issues.push('Plus d\'une octave entre ténor et alto');
    if (v[3] - v[2] > 12) issues.push('Plus d\'une octave entre alto et soprano');
    if (v[1] < v[0]) issues.push('Le ténor passe sous la basse');
    if (v[2] < v[1] || v[3] < v[2]) issues.push('Croisement de voix');
    if (v[0] < 48 && v[1] - v[0] > 0 && v[1] - v[0] < 7 && v[1] < 52) issues.push('Intervalle serré dans le grave : son brouillé');
    const pcsPresent = new Set(v.map(m => ((m % 12) + 12) % 12));
    if (chords[i] && !chords[i].pcs.every(p => pcsPresent.has(p))) issues.push('Accord incomplet');
    return issues;
  });
  return { steps, spacing };
}

// ---- Zones et tessitures ----
export const MUD_LIMIT = 48; // sous Do3, les tierces sonnent troubles

export function mudIssues(notesAtOnce) {
  // notesAtOnce : tableau de MIDI joués ensemble
  const sorted = [...new Set(notesAtOnce)].sort((a, b) => a - b);
  const issues = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    const lo = sorted[i], hi = sorted[i + 1];
    if (hi < MUD_LIMIT + 2 && hi - lo > 0 && hi - lo < 5) issues.push([lo, hi]);
  }
  return issues;
}

// Transposition diatonique : garde le degré de chaque note d'une tonalité à l'autre
export function transposeDiatonic(midi, fromKey, toKey) {
  const t1 = tonicPc(fromKey), t2 = tonicPc(toKey);
  const s1 = scaleOf(fromKey), s2 = scaleOf(toKey);
  let shift = t2 - t1;
  if (shift > 6) shift -= 12;
  if (shift < -6) shift += 12;
  const rel = ((midi - t1) % 12 + 12) % 12;
  const base = midi - rel; // tonique de l'ancienne tonalité sous la note
  let d = 0;
  for (let i = 0; i < 7; i++) if (s1[i] <= rel) d = i;
  const offset = rel - s1[d];
  return base + shift + s2[d] + offset;
}

export function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }

// ---------- Suggestions d'accords ----------
// Poids des enchaînements usuels entre degrés (0 = I, 4 = V…), tirés de la pratique tonale et du cinéma
const NEXT = {
  maj: {
    0: { 3: 3, 4: 3, 5: 2.5, 1: 2, 2: 1, 6: 0.8 },
    1: { 4: 3.5, 6: 2, 3: 1, 0: 0.5 },
    2: { 5: 3, 3: 2.5, 1: 1.5 },
    3: { 4: 3.5, 0: 3, 1: 2.5, 6: 1.2, 5: 1 },
    4: { 0: 4, 5: 2.5, 3: 0.8 },
    5: { 1: 3, 3: 3, 4: 2, 2: 1.2 },
    6: { 0: 4, 2: 1 },
  },
  min: {
    0: { 3: 3, 4: 3, 5: 3, 6: 2.5, 2: 2, 1: 1 },
    1: { 4: 3.5, 0: 1 },
    2: { 5: 3, 6: 2.5, 3: 2 },
    3: { 4: 3.5, 0: 3, 6: 2, 5: 1.5 },
    4: { 0: 4, 5: 2.5 },
    5: { 6: 3, 2: 2.5, 3: 2.5, 4: 2, 1: 1.5 },
    6: { 2: 3.5, 0: 3, 5: 2 },
  },
};

function trans(key, a, b) {
  if (!a || !b) return 0;
  let w = (NEXT[key.mode][a.deg] || {})[b.deg] || 0.3;
  if (a.id === b.id) w = -1.2;
  if (key.mode === 'min' && a.harmonic && b.deg === 0) w += 0.8; // la sensible veut monter vers la tonique
  if (key.mode === 'min' && a.deg === 4 && !a.harmonic && b.deg === 0) w -= 0.6;
  return w;
}

// Part de la mélodie de la mesure qui appartient à l'accord (temps forts comptés double, pondéré par la durée)
// 3.19.1 : grille de la mesure { slots: croches par mesure, strong: cases fortes } ; par défaut le 4/4 (8 croches, temps 1 et 3)
export const GRID_44 = { slots: 8, strong: [0, 4] };
const isStrongSlot = (s, grid) => { const p = ((s % grid.slots) + grid.slots) % grid.slots; return grid.strong.some(x => Math.abs(p - x) < 0.02); };
export function melodyFit(chord, barNotes, grid = GRID_44) {
  if (!barNotes.length) return null;
  let tot = 0, ok = 0, hits = 0, clash = 0;
  barNotes.forEach(n => {
    const strong = isStrongSlot(n.s, grid);
    const w = (strong ? 2 : 1) * Math.min(4, n.l);
    tot += w;
    if (chord.pcs.includes(((n.m % 12) + 12) % 12)) { ok += w; hits++; } else if (strong) clash += w;
  });
  // une note étrangère sur un temps fort frotte : elle pénalise l'accord
  return { ratio: Math.max(0, (ok - clash * 0.5) / tot), hits, count: barNotes.length };
}

function barOf(notes, bar, grid = GRID_44) { return notes.filter(n => Math.floor(n.s / grid.slots + 1e-9) === bar); }

// Classe les accords possibles pour une case de la progression, avec la raison principale
export function suggestChords(key, ids, slot, melody = [], grid = GRID_44) {
  const all = chordsOf(key);
  const prog = ids.map(id => all.find(c => c.id === id));
  const prev = slot > 0 ? prog[slot - 1] : null;
  const next = slot < prog.length - 1 ? prog[slot + 1] : null;
  const last = slot === prog.length - 1;
  const bar = barOf(melody, slot, grid);
  return all.map(c => {
    const tPrev = prev ? trans(key, prev, c) : (c.deg === 0 ? 2.5 : 0.5);
    const tNext = next ? trans(key, c, next) * 0.4 : 0;
    const fit = melodyFit(c, bar, grid);
    let score = tPrev + tNext + (fit ? fit.ratio * 7 - 1.5 : 0);
    if (last && prev && prev.deg === 4 && c.deg === 0) score += 1.2;
    if (last && c.deg === 4) score += 0.6;
    if (c.quality === 'dim') score -= 0.5; // instable, à réserver aux passages
    const reasons = [];
    if (fit && fit.hits && fit.ratio >= 0.5) reasons.push(`contient ${fit.hits} des ${fit.count} notes de ta mélodie dans cette mesure`);
    if (prev && tPrev >= 3) reasons.push(`s'enchaîne naturellement après ${prev.roman}`);
    if (next && tNext >= 1.2) reasons.push(`prépare bien ${next.roman}`);
    if (last && prev && prev.deg === 4 && c.deg === 0) reasons.push('ferme la phrase sur une cadence parfaite');
    if (!prev && c.deg === 0) reasons.push('installe la tonalité dès le départ');
    return { chord: c, score, fit, reasons };
  }).sort((a, b) => b.score - a.score);
}

// Harmonise toute la mélodie : meilleur chemin d'accords mesure par mesure (algorithme de Viterbi)
export function harmonizeMelody(key, melody, bars, grid = GRID_44) {
  const all = chordsOf(key);
  const local = (c, b) => {
    const f = melodyFit(c, barOf(melody, b, grid), grid);
    let s = f ? f.ratio * 7 : 0;
    if (b === 0 && c.deg === 0) s += 2;
    if (b === bars - 1 && c.deg === 0) s += 1.5;
    return s;
  };
  let best = all.map(c => ({ s: local(c, 0), path: [c] }));
  for (let b = 1; b < bars; b++) {
    best = all.map(c => {
      let top = null;
      best.forEach(prev => {
        const sc = prev.s + trans(key, prev.path[prev.path.length - 1], c) + local(c, b);
        if (!top || sc > top.s) top = { s: sc, path: [...prev.path, c] };
      });
      return top;
    });
  }
  best.sort((a, b) => b.s - a.s);
  // deux propositions différentes
  const out = [];
  for (const cand of best) {
    const ids = cand.path.map(c => c.id);
    if (!out.some(o => o.join() === ids.join())) out.push(ids);
    if (out.length === 2) break;
  }
  return out;
}

// ---------- Gammes pour le clavier ----------
export const SCALES = [
  { id: 'key', nom: 'Tonalité du projet', aide: 'Les notes de ta tonalité, aucune ne sonne faux avec tes accords' },
  { id: 'majeur', nom: 'Majeure', iv: [0, 2, 4, 5, 7, 9, 11], aide: 'Lumineuse et stable' },
  { id: 'mineur', nom: 'Mineure naturelle', iv: [0, 2, 3, 5, 7, 8, 10], aide: 'Sombre, épique' },
  { id: 'harm', nom: 'Mineure harmonique', iv: [0, 2, 3, 5, 7, 8, 11], aide: 'Dramatique, couleur orientale' },
  { id: 'melo', nom: 'Mineure mélodique', iv: [0, 2, 3, 5, 7, 9, 11], aide: 'Un mineur qui s\'élève vers la lumière' },
  { id: 'pentamaj', nom: 'Pentatonique majeure', iv: [0, 2, 4, 7, 9], aide: 'Cinq notes sans frottement : folk, Asie, aventure' },
  { id: 'pentamin', nom: 'Pentatonique mineure', iv: [0, 3, 5, 7, 10], aide: 'Cinq notes, mélancolique et sûre' },
  { id: 'blues', nom: 'Blues', iv: [0, 3, 5, 6, 7, 10], aide: 'La pentatonique avec la « note bleue »' },
  { id: 'dorien', nom: 'Dorien', iv: [0, 2, 3, 5, 7, 9, 10], aide: 'Mineur lumineux, celtique, médiéval' },
  { id: 'phrygien', nom: 'Phrygien', iv: [0, 1, 3, 5, 7, 8, 10], aide: 'Espagnol, menaçant, guerrier' },
  { id: 'lydien', nom: 'Lydien', iv: [0, 2, 4, 6, 7, 9, 11], aide: 'Merveilleux et magique, le son du cinéma fantastique' },
  { id: 'mixo', nom: 'Mixolydien', iv: [0, 2, 4, 5, 7, 9, 10], aide: 'Héroïque, grands espaces' },
  { id: 'locrien', nom: 'Locrien', iv: [0, 1, 3, 5, 6, 8, 10], aide: 'Instable et sombre, sans vrai repos', groupe: 'modes' },
  { id: 'majharm', nom: 'Majeure harmonique', iv: [0, 2, 4, 5, 7, 8, 11], aide: 'Majeur teinté d\'ombre, très cinéma', groupe: 'classiques' },
  { id: 'espagnol', nom: 'Phrygien dominant', iv: [0, 1, 4, 5, 7, 8, 10], aide: 'Flamenco, désert, mille et une nuits', groupe: 'monde' },
  { id: 'arabe', nom: 'Double harmonique', iv: [0, 1, 4, 5, 7, 8, 11], aide: 'Orientale, byzantine, envoûtante', groupe: 'monde' },
  { id: 'hongroise', nom: 'Mineure hongroise', iv: [0, 2, 3, 6, 7, 8, 11], aide: 'Tzigane, passionnée, un peu sorcière', groupe: 'monde' },
  { id: 'hirajoshi', nom: 'Hirajoshi (japonaise)', iv: [0, 2, 3, 7, 8], aide: 'Cinq notes du Japon traditionnel', groupe: 'monde' },
  { id: 'insen', nom: 'In-sen (japonaise)', iv: [0, 1, 5, 7, 10], aide: 'Japon mélancolique, temple et brume', groupe: 'monde' },
  { id: 'egyptienne', nom: 'Pentatonique égyptienne', iv: [0, 2, 5, 7, 10], aide: 'Suspendue, antique, ni gaie ni triste', groupe: 'monde' },
  { id: 'tons', nom: 'Par tons', iv: [0, 2, 4, 6, 8, 10], aide: 'Flottante comme un rêve, chez Debussy', groupe: 'etranges' },
  { id: 'dim', nom: 'Diminuée (ton, demi-ton)', iv: [0, 2, 3, 5, 6, 8, 9, 11], aide: 'Suspense de film d\'espionnage', groupe: 'etranges' },
  { id: 'promethee', nom: 'Prométhée', iv: [0, 2, 4, 6, 9, 10], aide: 'L\'accord mystique de Scriabine', groupe: 'etranges' },
  { id: 'enigme', nom: 'Énigmatique', iv: [0, 1, 4, 6, 8, 10, 11], aide: 'Étrange et irrésolue, comme son nom', groupe: 'etranges' },
  { id: 'chroma', nom: 'Chromatique', iv: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], aide: 'Les 12 notes, pour tout essayer' },
];

export const SCALE_GROUPS = { classiques: 'Classiques', modes: 'Modes', monde: 'Couleurs du monde', etranges: 'Étranges et modernes' };
const DEFAULT_GROUP = { key: 'classiques', majeur: 'classiques', mineur: 'classiques', harm: 'classiques', melo: 'classiques', pentamaj: 'classiques', pentamin: 'classiques', blues: 'classiques', dorien: 'modes', phrygien: 'modes', lydien: 'modes', mixo: 'modes', chroma: 'etranges' };
export function scaleGroup(sc) { return sc.groupe || DEFAULT_GROUP[sc.id] || 'classiques'; }

// Classes de hauteur d'une gamme posée sur n'importe quelle tonique (rootPc null = tonique du projet)
export function scalePcs(key, id, rootPc = null, harmonicHint = false) {
  const sc = scaleById(id);
  // en mineur, la tonalité accepte la septième naturelle et la sensible (mineur harmonique)
  if (sc.id === 'key') return [...new Set([...scaleMidis(key, 60, 71, false), ...(key.mode === 'min' ? scaleMidis(key, 60, 71, true) : [])].map(m => m % 12))];
  const t = rootPc === null || rootPc === undefined ? tonicPc(key) : rootPc;
  return sc.iv.map(i => (t + i) % 12);
}

export function scaleById(id) { return SCALES.find(s => s.id === id) || SCALES[0]; }

export function scaleNotes(key, id, lo, hi, harmonicHint = false) {
  const sc = scaleById(id);
  if (sc.id === 'key') return scaleMidis(key, lo, hi, harmonicHint);
  const t = tonicPc(key);
  const out = [];
  for (let m = lo; m <= hi; m++) if (sc.iv.includes(((m - t) % 12 + 12) % 12)) out.push(m);
  return out;
}

// ---------- Harmonisation d'une ligne ----------
// Ajoute une voix parallèle (tierce, sixte) ou deux voix de choral sous la mélodie,
// en visant les notes de l'accord sur les temps forts et les notes longues.
export function harmonizeLine(key, chords, notes, mode) {
  const scale = scaleMidis(key, 24, 108, chords.some(c => c.harmonic));
  const idxOf = m => { let i = scale.indexOf(m); if (i >= 0) return i; i = scale.findIndex(x => x > m); return Math.max(0, i - 1); };
  const tonesBelow = (c, m, minGap) => { const out = []; for (let x = m - minGap; x >= m - 14; x--) if (c.pcs.includes(((x % 12) + 12) % 12)) out.push(x); return out; };
  const tonesAbove = (c, m, minGap) => { const out = []; for (let x = m + minGap; x <= m + 14; x++) if (c.pcs.includes(((x % 12) + 12) % 12)) out.push(x); return out; };
  const nearest = (list, target) => list.reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a), list[0]);
  const v1 = [], v2 = [];
  notes.forEach(n => {
    const c = chords[Math.floor(n.s / 8) % chords.length];
    const important = n.s % 4 === 0 || n.l >= 4;
    const i = idxOf(n.m);
    const ok = m => c.pcs.includes(((m % 12) + 12) % 12);
    if (mode === 'choral') {
      const below = tonesBelow(c, n.m, 3);
      const a = below.find(x => ((x % 12) + 12) % 12 !== ((n.m % 12) + 12) % 12) ?? below[0] ?? scale[Math.max(0, i - 2)];
      const below2 = tonesBelow(c, a, 3);
      const b = below2.find(x => ((x % 12) + 12) % 12 !== ((a % 12) + 12) % 12 && ((x % 12) + 12) % 12 !== ((n.m % 12) + 12) % 12) ?? below2[0] ?? scale[Math.max(0, i - 4)];
      v1.push({ s: n.s, l: n.l, m: a });
      v2.push({ s: n.s, l: n.l, m: b });
      return;
    }
    const step = mode === 'sixte-dessous' ? -5 : mode === 'tierce-dessus' ? 2 : -2;
    let m = scale[Math.max(0, Math.min(scale.length - 1, i + step))];
    if (important && !ok(m)) {
      const target = m;
      const cands = step > 0 ? tonesAbove(c, n.m, 3) : tonesBelow(c, n.m, 3);
      if (cands.length) m = nearest(cands, target);
    }
    v1.push({ s: n.s, l: n.l, m });
  });
  return mode === 'choral' ? [v1, v2] : [v1];
}


