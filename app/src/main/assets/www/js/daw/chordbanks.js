// Banques d'accords tout faits pour le mode Accords du clavier, construites sur la tonalité du morceau.
// Chaque accord est décrit par sa distance à la tonique (rel, en demi-tons), son type, son chiffre romain,
// sa fonction (T repos, S préparation, D tension, X couleur) et une étiquette courte pour les débutants.
import { tonicPc, noteName, spellDegree, scaleOf, freeChordId } from '../theory.js';

// Intervalles depuis la fondamentale (au-delà de 12 : note placée à l'octave supérieure, comme la 9e)
export const CHORD_SHAPES = {
  maj: [0, 4, 7], min: [0, 3, 7], dim: [0, 3, 6], aug: [0, 4, 8],
  sus2: [0, 2, 7], sus4: [0, 5, 7], '5': [0, 7, 12],
  add9: [0, 4, 7, 14], madd9: [0, 3, 7, 14], '6': [0, 4, 7, 9], m6: [0, 3, 7, 9],
  maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], '7': [0, 4, 7, 10], m7b5: [0, 3, 6, 10], dim7: [0, 3, 6, 9],
  '7sus4': [0, 5, 7, 10], mMaj7: [0, 3, 7, 11],
  maj9: [0, 4, 7, 11, 14], m9: [0, 3, 7, 10, 14], '9': [0, 4, 7, 10, 14], '13': [0, 4, 10, 14, 21],
  '7b9': [0, 4, 7, 10, 13], '7#9': [0, 4, 7, 10, 15], m11: [0, 3, 7, 10, 14, 17], '69': [0, 4, 7, 9, 14],
  quartes: [0, 5, 10, 15], clust: [0, 1, 2, 7],
};
const SUFFIX = {
  maj: '', min: 'm', dim: '°', aug: '+', sus2: 'sus2', sus4: 'sus4', '5': '5',
  add9: 'add9', madd9: 'm(add9)', '6': '6', m6: 'm6', maj7: 'maj7', m7: 'm7', '7': '7',
  m7b5: 'ø7', dim7: '°7', '7sus4': '7sus4', mMaj7: 'm(maj7)',
  maj9: 'maj9', m9: 'm9', '9': '9', '13': '13', '7b9': '7♭9', '7#9': '7♯9', m11: 'm11', '69': '6/9',
  quartes: ' 4tes', clust: ' cluster',
};
export const CHORD_SUFFIX = SUFFIX;

// [rel, type, chiffre romain, fonction, étiquette]
const BANKS = {
  septiemes: {
    nom: '7e', aide: 'Les accords de la gamme avec une 4e note : plus riches, couleur jazz et musique de film',
    maj: [[0, 'maj7', 'Imaj7', 'T', 'Doux'], [2, 'm7', 'ii7', 'S', 'Préparation'], [4, 'm7', 'iii7', 'T', 'Repos'], [5, 'maj7', 'IVmaj7', 'S', 'Rêveur'],
      [7, '7', 'V7', 'D', 'Appel'], [9, 'm7', 'vi7', 'T', 'Mélancolie'], [11, 'm7b5', 'viiø7', 'D', 'Tension']],
    min: [[0, 'm7', 'i7', 'T', 'Repos'], [2, 'm7b5', 'iiø7', 'S', 'Préparation'], [3, 'maj7', 'IIImaj7', 'T', 'Doux'], [5, 'm7', 'iv7', 'S', 'Mélancolie'],
      [7, '7', 'V7', 'D', 'Appel'], [8, 'maj7', 'VImaj7', 'S', 'Rêveur'], [10, '7', 'VII7', 'D', 'Élan']],
  },
  couleurs: {
    nom: 'Couleurs', aide: 'Accords ouverts ou suspendus : quinte à vide épique, sus, add9 lumineux',
    maj: [[0, '5', 'I5', 'T', 'Quinte à vide'], [0, 'sus2', 'Isus2', 'T', 'Ouvert'], [0, 'sus4', 'Isus4', 'D', 'Suspendu'], [0, 'add9', 'Iadd9', 'T', 'Lumineux'],
      [0, '6', 'I6', 'T', 'Rétro'], [5, 'add9', 'IVadd9', 'S', 'Ciel'], [7, 'sus4', 'Vsus4', 'D', 'Attente'], [7, '7sus4', 'V7sus4', 'D', 'Suspense']],
    min: [[0, '5', 'i5', 'T', 'Quinte à vide'], [0, 'sus2', 'isus2', 'T', 'Ouvert'], [0, 'sus4', 'isus4', 'D', 'Suspendu'], [0, 'madd9', 'iadd9', 'T', 'Mélancolie'],
      [0, 'm6', 'i6', 'T', 'Mystère'], [5, 'madd9', 'ivadd9', 'S', 'Brume'], [7, 'sus4', 'Vsus4', 'D', 'Attente'], [8, 'add9', 'VIadd9', 'S', 'Lumineux']],
  },
  emprunts: {
    nom: 'Emprunts', aide: 'Accords pris au mode voisin (majeur ↔ mineur) : un changement d\'éclairage sans quitter la tonalité',
    maj: [[0, 'min', 'i', 'X', 'Ombre'], [2, 'dim', 'ii°', 'S', 'Inquiet'], [3, 'maj', '♭III', 'X', 'Sombre'], [5, 'min', 'iv', 'S', 'Nostalgie'],
      [7, 'min', 'v', 'X', 'Doux'], [8, 'maj', '♭VI', 'S', 'Épique'], [10, 'maj', '♭VII', 'X', 'Victoire']],
    min: [[0, 'maj', 'I', 'T', 'Picardie'], [2, 'min', 'ii', 'S', 'Dorien'], [5, 'maj', 'IV', 'X', 'Espoir'], [7, 'maj', 'V', 'D', 'Appel'],
      [9, 'dim', 'vi°', 'S', 'Inquiet'], [11, 'dim', 'vii°', 'D', 'Sensible']],
  },
  tension: {
    nom: 'Tension', aide: 'Accords qui appellent une suite : dominantes secondaires, 7e diminuée, napolitain',
    maj: [[7, '7', 'V7', 'D', 'Vers I'], [2, '7', 'V7/V', 'D', 'Vers V'], [0, '7', 'V7/IV', 'D', 'Vers IV'], [4, '7', 'V7/vi', 'D', 'Vers vi'],
      [9, '7', 'V7/ii', 'D', 'Vers ii'], [11, 'dim7', 'vii°7', 'D', 'Suspense'], [1, 'maj', '♭II', 'S', 'Napolitain'], [7, 'aug', 'V+', 'D', 'Étrange']],
    min: [[7, '7', 'V7', 'D', 'Vers i'], [11, 'dim7', 'vii°7', 'D', 'Suspense'], [2, '7', 'V7/V', 'D', 'Vers V'], [0, '7', 'V7/iv', 'D', 'Vers iv'],
      [10, '7', 'V7/III', 'D', 'Vers III'], [2, 'm7b5', 'iiø7', 'S', 'Préparation'], [1, 'maj', '♭II', 'S', 'Napolitain'], [7, 'aug', 'V+', 'D', 'Étrange']],
  },
  cinema: {
    nom: 'Cinéma', aide: 'Les accords des musiques de film : médiantes chromatiques héroïques, magie lydienne, menace',
    maj: [[2, 'maj', 'II', 'X', 'Magie'], [4, 'maj', 'III', 'X', 'Héroïque'], [9, 'maj', 'VI', 'X', 'Lumière'], [8, 'maj', '♭VI', 'X', 'Épique'],
      [3, 'maj', '♭III', 'X', 'Aventure'], [5, 'min', 'iv', 'S', 'Émotion'], [10, 'maj', '♭VII', 'X', 'Victoire'], [1, 'maj', '♭II', 'X', 'Menace']],
    min: [[0, 'mMaj7', 'i(maj7)', 'X', 'Polar'], [8, 'maj', 'VI', 'S', 'Épique'], [10, 'maj', 'VII', 'X', 'Victoire'], [5, 'maj', 'IV', 'X', 'Espoir'],
      [3, 'maj', 'III', 'T', 'Héroïque'], [4, 'maj', '♮III', 'X', 'Étrange'], [1, 'maj', '♭II', 'X', 'Menace'], [6, 'dim7', '♯iv°7', 'D', 'Danger']],
  },
  jazz: {
    nom: 'Jazz', aide: '9es, 13es, accords altérés : du velours, de la soul, des fins de film élégantes',
    maj: [[0, 'maj9', 'Imaj9', 'T', 'Velours'], [2, 'm9', 'ii9', 'S', 'Préparation'], [7, '13', 'V13', 'D', 'Appel'], [5, 'maj9', 'IVmaj9', 'S', 'Rêveur'],
      [9, 'm9', 'vi9', 'T', 'Soul'], [4, '7b9', 'V7♭9/vi', 'D', 'Vers vi'], [1, '7', '♭II7', 'D', 'Substitut'], [0, '69', 'I6/9', 'T', 'Final']],
    min: [[0, 'm9', 'i9', 'T', 'Velours'], [2, 'm7b5', 'iiø7', 'S', 'Préparation'], [7, '7b9', 'V7♭9', 'D', 'Appel'], [5, 'm9', 'iv9', 'S', 'Soul'],
      [3, 'maj9', 'IIImaj9', 'T', 'Doux'], [8, 'maj9', 'VImaj9', 'S', 'Rêveur'], [7, '7#9', 'V7♯9', 'D', 'Mordant'], [0, 'm6', 'i6', 'T', 'Polar']],
  },
  sombre: {
    nom: 'Sombre', aide: 'Horreur et suspense : frottements, triton, accords augmentés, cluster',
    maj: [[0, 'min', 'i', 'X', 'Ombre'], [1, 'maj', '♭II', 'X', 'Menace'], [6, 'dim', '♯iv°', 'D', 'Triton'], [0, 'aug', 'I+', 'X', 'Malaise'],
      [8, 'min', '♭vi', 'X', 'Glacé'], [0, 'mMaj7', 'i(maj7)', 'X', 'Polar'], [11, 'dim7', 'vii°7', 'D', 'Suspense'], [0, 'clust', 'cluster', 'X', 'Angoisse']],
    min: [[0, 'mMaj7', 'i(maj7)', 'X', 'Polar'], [1, 'maj', '♭II', 'X', 'Menace'], [6, 'dim7', '♯iv°7', 'D', 'Danger'], [8, 'min', '♭vi', 'X', 'Glacé'],
      [3, 'aug', 'III+', 'X', 'Malaise'], [4, 'min', '♮iii', 'X', 'Étrange'], [11, 'dim7', 'vii°7', 'D', 'Suspense'], [0, 'clust', 'cluster', 'X', 'Angoisse']],
  },
};

// Suites célèbres : [rel, type, chiffre romain, fonction]
export const PROGRESSIONS = {
  maj: [
    { id: 'pop', nom: 'Pop', aide: 'La suite de mille chansons', steps: [[0, 'maj', 'I', 'T'], [7, 'maj', 'V', 'D'], [9, 'min', 'vi', 'T'], [5, 'maj', 'IV', 'S']] },
    { id: 'ballade', nom: 'Ballade', aide: 'La même, commencée sur la mélancolie', steps: [[9, 'min', 'vi', 'T'], [5, 'maj', 'IV', 'S'], [0, 'maj', 'I', 'T'], [7, 'maj', 'V', 'D']] },
    { id: 'classique', nom: 'Classique', aide: 'Repos, préparation, tension, repos', steps: [[0, 'maj', 'I', 'T'], [5, 'maj', 'IV', 'S'], [7, '7', 'V7', 'D'], [0, 'maj', 'I', 'T']] },
    { id: 'pachelbel', nom: 'Pachelbel', aide: 'Le Canon : une basse qui descend doucement', steps: [[0, 'maj', 'I', 'T'], [7, 'maj', 'V', 'D'], [9, 'min', 'vi', 'T'], [4, 'min', 'iii', 'T'], [5, 'maj', 'IV', 'S'], [0, 'maj', 'I', 'T'], [5, 'maj', 'IV', 'S'], [7, 'maj', 'V', 'D']] },
    { id: 'jazz', nom: 'ii–V–I', aide: 'La cadence du jazz', steps: [[2, 'm7', 'ii7', 'S'], [7, '7', 'V7', 'D'], [0, 'maj7', 'Imaj7', 'T'], [0, '69', 'I6/9', 'T']] },
    { id: 'annees50', nom: 'Années 50', aide: 'Doo-wop, slows, vieux films', steps: [[0, 'maj', 'I', 'T'], [9, 'min', 'vi', 'T'], [5, 'maj', 'IV', 'S'], [7, 'maj', 'V', 'D']] },
    { id: 'victoire', nom: 'Victoire', aide: 'Super-héros et jeux vidéo : ♭VI et ♭VII empruntés', steps: [[0, 'maj', 'I', 'T'], [8, 'maj', '♭VI', 'X'], [10, 'maj', '♭VII', 'X'], [0, 'maj', 'I', 'T']] },
    { id: 'nostalgie', nom: 'Nostalgie', aide: 'Le IV qui devient mineur : un pincement au cœur', steps: [[0, 'maj', 'I', 'T'], [4, 'maj', 'III', 'X'], [5, 'maj', 'IV', 'S'], [5, 'min', 'iv', 'S']] },
    { id: 'royale', nom: 'Route royale', aide: 'Musiques d\'anime : élan puis émotion', steps: [[5, 'maj7', 'IVmaj7', 'S'], [7, '7', 'V7', 'D'], [4, 'm7', 'iii7', 'T'], [9, 'min', 'vi', 'T']] },
    { id: 'magie', nom: 'Magie', aide: 'Le II majeur lydien : émerveillement', steps: [[0, 'maj', 'I', 'T'], [2, 'maj', 'II', 'X'], [0, 'maj', 'I', 'T'], [2, 'maj', 'II', 'X']] },
  ],
  min: [
    { id: 'epique', nom: 'Épique', aide: 'Bandes-annonces et quêtes', steps: [[0, 'min', 'i', 'T'], [8, 'maj', 'VI', 'S'], [3, 'maj', 'III', 'T'], [10, 'maj', 'VII', 'D']] },
    { id: 'andalouse', nom: 'Andalouse', aide: 'Une basse qui descend jusqu\'à la dominante', steps: [[0, 'min', 'i', 'T'], [10, 'maj', 'VII', 'D'], [8, 'maj', 'VI', 'S'], [7, 'maj', 'V', 'D']] },
    { id: 'drame', nom: 'Drame', aide: 'Repos, préparation, tension : la cadence en mineur', steps: [[0, 'min', 'i', 'T'], [5, 'min', 'iv', 'S'], [7, '7', 'V7', 'D'], [0, 'min', 'i', 'T']] },
    { id: 'bataille', nom: 'Bataille', aide: 'Montée par VI et VII : ça charge', steps: [[0, 'min', 'i', 'T'], [8, 'maj', 'VI', 'S'], [10, 'maj', 'VII', 'D'], [0, 'min', 'i', 'T']] },
    { id: 'quete', nom: 'Quête', aide: 'Un voyage qui ne se pose jamais tout à fait', steps: [[0, 'min', 'i', 'T'], [3, 'maj', 'III', 'T'], [10, 'maj', 'VII', 'D'], [5, 'min', 'iv', 'S']] },
    { id: 'espion', nom: 'Espion', aide: 'Une note qui descend dans l\'accord : polar, film d\'espionnage', steps: [[0, 'min', 'i', 'T'], [0, 'mMaj7', 'i(maj7)', 'X'], [0, 'm7', 'i7', 'T'], [0, 'm6', 'i6', 'T']] },
    { id: 'menace', nom: 'Menace', aide: 'Le ♭II phrygien : danger', steps: [[0, 'min', 'i', 'T'], [1, 'maj', '♭II', 'X'], [0, 'min', 'i', 'T'], [7, '7', 'V7', 'D']] },
    { id: 'cycle', nom: 'Cycle', aide: 'Enchaînement par quintes : tout s\'emboîte', steps: [[0, 'min', 'i', 'T'], [5, 'min', 'iv', 'S'], [10, 'maj', 'VII', 'D'], [3, 'maj', 'III', 'T'], [8, 'maj', 'VI', 'S'], [2, 'm7b5', 'iiø7', 'S'], [7, '7', 'V7', 'D'], [0, 'min', 'i', 'T']] },
    { id: 'lumiere', nom: 'Lumière', aide: 'Fin en majeur (tierce picarde) : l\'espoir revient', steps: [[0, 'min', 'i', 'T'], [5, 'min', 'iv', 'S'], [7, '7', 'V7', 'D'], [0, 'maj', 'I', 'T']] },
  ],
};

export const CHORD_BANKS = [
  { id: 'gamme', nom: 'Gamme', aide: 'Les accords de ta gamme' },
  { id: 'suite', nom: '★ Suite', aide: 'Les 8 accords qui vont le mieux après celui que tu viens de jouer, pris dans toutes les familles (et accordés à la mélodie des autres pistes)' },
  { id: 'suites', nom: 'Suites célèbres', aide: 'Joue les pavés dans l\'ordre : le prochain s\'allume' },
  ...Object.entries(BANKS).map(([id, b]) => ({ id, nom: b.nom, aide: b.aide })),
];

const DEG = { I: 0, II: 1, III: 2, IV: 3, V: 4, VI: 5, VII: 6 };
// Orthographe : un degré altéré (♭VI, ♮III, ♯iv) s'écrit sur sa propre lettre (La♭ en do majeur, pas Sol♯)
function rootName(key, roman, rootPc) {
  const m = /^([♭♯♮])([ivIV]+)/.exec(roman);
  if (m && DEG[m[2].toUpperCase()] !== undefined) {
    const d = DEG[m[2].toUpperCase()];
    let alt = rootPc - spellDegree(key, d).pc;
    if (alt > 6) alt -= 12;
    if (alt < -6) alt += 12;
    if (Math.abs(alt) <= 1) return spellDegree(key, d, alt).name;
  }
  return noteName(60 + rootPc, key, false);
}

export function bankChords(bankId, key) {
  const bank = BANKS[bankId];
  if (!bank || !key) return [];
  const t = tonicPc(key);
  return (key.mode === 'min' ? bank.min : bank.maj).map(([rel, type, roman, fn, tag]) => {
    const rootPc = (t + rel) % 12;
    const ivals = CHORD_SHAPES[type];
    const name = rootName(key, roman, rootPc) + SUFFIX[type];
    return { id: `${bankId}:${rel}:${type}`, name, roman, fn, tag, rootPc, ivals, pcs: [...new Set(ivals.map(i => (rootPc + i) % 12))] };
  });
}

const mod = n => ((n % 12) + 12) % 12;

// Suites célèbres de la tonalité : un pavé par étape, numéroté
export function progressionsFor(key) { return PROGRESSIONS[key && key.mode === 'min' ? 'min' : 'maj']; }
export function progressionChords(progId, key) {
  if (!key) return [];
  const list = progressionsFor(key), prog = list.find(p => p.id === progId) || list[0];
  const t = tonicPc(key);
  return prog.steps.map(([rel, type, roman, fn], i) => {
    const rootPc = (t + rel) % 12, ivals = CHORD_SHAPES[type];
    return { id: `suites:${prog.id}:${i}`, step: i, name: rootName(key, roman, rootPc) + SUFFIX[type], roman, fn, tag: 'Étape ' + (i + 1), rootPc, ivals, pcs: [...new Set(ivals.map(x => (rootPc + x) % 12))] };
  });
}

// Tout accord (gamme, banque, piste d'accords) ramené à { rootPc, ivals } (intervalles depuis la fondamentale)
export function normChord(c) {
  if (!c) return null;
  if (c.ivals) return c;
  const root = c.rootPc ?? c.pcs[0];
  return { ...c, rootPc: root, ivals: [...new Set(c.pcs.map(p => mod(p - root)))].sort((a, b) => a - b) };
}
function sameSet(a, b) { if (a.size !== b.size) return false; for (const x of a) if (!b.has(x)) return false; return true; }
export function shapeOf(ivals) {
  const s = new Set(ivals.map(mod));
  return Object.keys(CHORD_SHAPES).find(k => sameSet(s, new Set(CHORD_SHAPES[k].map(mod)))) || null;
}

// Couleurs ajoutées aux accords de la gamme : la note ajoutée est prise dans la gamme (elle sonne toujours juste)
export const CHORD_COLORS = [
  { id: '', nom: 'Simple' }, { id: '7', nom: '+7e' }, { id: '9', nom: '+9e' },
  { id: 'sus4', nom: 'sus4' }, { id: 'sus2', nom: 'sus2' }, { id: 'add9', nom: 'add9' },
];
const ROMAN_SUFFIX = { maj7: 'maj7', m7: '7', '7': '7', m7b5: 'ø7', dim7: '°7', mMaj7: '(maj7)', maj9: 'maj9', m9: '9', '9': '9', sus4: 'sus4', sus2: 'sus2', add9: 'add9', madd9: 'add9', '6': '6', m6: '6', '7sus4': '7sus4' };
export function colorChord(c, color, scalePcs, key) {
  if (!color || !c) return c;
  const n = normChord(c), root = n.rootPc;
  const set = new Set(scalePcs && scalePcs.length ? scalePcs : (key ? scaleOf(key).map(i => (tonicPc(key) + i) % 12) : []));
  const has = i => set.has(mod(root + i));
  let iv = n.ivals.filter(i => i < 12);
  const dim = iv.includes(3) && iv.includes(6), aug = iv.includes(4) && iv.includes(8);
  // diminué : 7e diminuée sur la sensible (vii°7), sinon demi-diminué (iiø7)
  const leading = key && mod(root - tonicPc(key)) === 11;
  const seventh = () => (dim ? (leading ? [9, 10] : [10, 9]) : aug ? [11, 10] : [10, 11]).find(has);
  if (color === '7' || color === '9') {
    const s7 = seventh();
    if (s7 !== undefined && !iv.includes(s7)) iv.push(s7);
    if (color === '9' && s7 !== undefined && has(2)) iv.push(14);
  } else if (color === 'sus4' || color === 'sus2') {
    const t = color === 'sus4' ? 5 : 2;
    if (has(t) && !dim && !aug) iv = iv.filter(i => i !== 3 && i !== 4).concat(t);
  } else if (color === 'add9' && has(2)) iv.push(14);
  iv = [...new Set(iv)].sort((a, b) => a - b);
  if (iv.length === n.ivals.length && iv.every((x, i) => x === n.ivals[i])) return { ...n, id: n.id + '+' + color }; // couleur impossible dans cette gamme
  const shape = shapeOf(iv);
  const base = (c.tones && c.tones[0] && c.tones[0].name) || (key ? noteName(60 + root, key, false) : '');
  const roman = (c.roman || '').replace(/[°+]$/, '') + (shape && ROMAN_SUFFIX[shape] !== undefined ? ROMAN_SUFFIX[shape] : color);
  return { ...n, id: n.id + '+' + color, ivals: iv, pcs: [...new Set(iv.map(i => (root + i) % 12))], name: shape ? base + SUFFIX[shape] : c.name + '(' + color + ')', roman };
}

// ---------- Quel accord ensuite ? ----------
const has = (c, i) => c.ivals.some(x => mod(x) === i);
const isDominant = c => has(c, 4) && has(c, 10);
const isDomSus = c => has(c, 5) && has(c, 10) && !has(c, 3) && !has(c, 4);
const isLeading = c => has(c, 3) && has(c, 6);
const isSus = c => !has(c, 3) && !has(c, 4) && (has(c, 5) || has(c, 2));
const triadOf = c => (has(c, 4) && has(c, 7) ? 'maj' : has(c, 3) && has(c, 7) ? 'min' : null);
const FN_NEXT = { D: { T: 2, S: -1, D: 0 }, S: { D: 1.5, T: 0.8, S: 0 }, T: { S: 1, D: 0.6, T: 0.2 }, X: { T: 0.8, X: 0.3, S: 0.3, D: 0.3 } };

// score d'un accord candidat après prev (null = début de phrase) ; renvoie { score, why }
export function nextScore(prev, cand, key, ctx = {}) {
  const c = normChord(cand), t = tonicPc(key);
  const scale = new Set(ctx.scale && ctx.scale.length ? ctx.scale : scaleOf(key).map(i => (t + i) % 12));
  if (!(ctx.scale && ctx.scale.length) && key.mode === 'min') scale.add((t + 11) % 12); // sensible du mineur harmonique
  let s = 0, why = '';
  const out = c.pcs.filter(p => !scale.has(p)).length;
  s += out ? -0.35 * out : 0.6;
  s -= 0.4 * Math.max(0, c.pcs.length - 3); // à égalité, l'accord le plus simple d'abord
  const tonicTriad = c.rootPc === t && triadOf(c) === (key.mode === 'min' ? 'min' : 'maj');
  if (!prev) {
    if (tonicTriad) { s += 3; why = 'installe la tonalité'; }
    s += { T: 1, S: 0.5, D: 0, X: -0.3 }[c.fn] || 0;
  } else {
    const p = normChord(prev);
    const pset = new Set(p.pcs), cset = new Set(c.pcs);
    if (p.rootPc === c.rootPc && sameSet(pset, cset)) return { score: -9, why: '' };
    const d = mod(c.rootPc - p.rootPc), relP = mod(p.rootPc - t);
    const bump = (v, w) => { s += v; if (w && v >= 1.4 && (!why || v > (bump.top || 0))) { why = w; bump.top = v; } };
    if (d === 5) {
      bump(2.2, 'enchaînement par quinte');
      if (isDominant(p) || isDomSus(p)) bump(3.2, 'résolution naturelle de la tension');
    }
    if (isDominant(p) && d === 11) bump(2.8, 'substitut : glisse d\'un demi-ton vers le repos');
    if (isDominant(p) && (d === 2 || d === 1) && !isDominant(c)) bump(2, 'surprise douce (cadence rompue)');
    if (isLeading(p) && d === 1) bump(3, 'la sensible monte vers sa note');
    if (has(p, 9) && isLeading(p) && [4, 7, 10].includes(d)) bump(1.4, 'la 7e diminuée se résout');
    if (isSus(p) && d === 0 && (has(c, 3) || has(c, 4))) bump(3.4, 'la suspension se pose');
    if (d === 0 && !isSus(p)) {
      if (triadOf(p) === 'min' && (has(c, 11) || has(c, 10) || has(c, 9)) && has(c, 3)) bump(2, 'une note descend dans l\'accord');
      else if (triadOf(p) === 'min' && triadOf(c) === 'maj') bump(1.4, 'passe du sombre au lumineux');
      else bump(0.6);
    }
    if (relP === 10 && c.rootPc === t) bump(1.6, key.mode === 'maj' ? 'cadence épique (♭VII → I)' : 'cadence épique (VII → i)');
    if (relP === 8 && mod(c.rootPc - t) === 10) bump(1.5, key.mode === 'maj' ? 'monte vers ♭VII' : 'monte vers VII');
    if (isSus(c) && !isDomSus(c) && d !== 0) s -= 0.6; // couleur suspendue : plutôt sur la même basse
    if (relP === 5 && triadOf(p) === 'min' && c.rootPc === t && key.mode === 'maj') bump(1.5, 'cadence nostalgique (iv → I)');
    if (relP === 1 && c.rootPc === t) bump(1.4, 'le ♭II retombe sur le repos');
    if (d === 7) bump(1.1);
    if (d === 2 && !isDominant(p)) bump(1.3, 'basse qui monte d\'un ton');
    if (d === 10) bump(1, 'basse qui descend');
    if (d === 8 || d === 9) bump(1.3, 'tierce descendante, tout en douceur');
    if (d === 3 || d === 4) bump(0.7);
    if (d === 6 && !isLeading(p)) bump(-1);
    bump(((FN_NEXT[p.fn] || {})[c.fn]) || 0);
    let common = 0; cset.forEach(x => { if (pset.has(x)) common++; });
    bump(Math.min(1.2, common * 0.35) - (common || d === 2 || d === 10 ? 0 : 0.3));
    if (tonicTriad && p.fn === 'D') bump(0.8);
    if (out && p.pcs.some(x => !scale.has(x))) s += 0.25 * out; // déjà hors gamme : rester dans la couleur
  }
  let mel = null;
  if (ctx.melody && ctx.melody.size) {
    // les notes de base de l'accord comptent entièrement, ses extensions à moitié (sinon les gros accords gagnent toujours)
    const core = new Set(c.ivals.filter(i => { const m = mod(i); return m === 0 || m === 3 || m === 4 || m === 6 || m === 7 || m === 8 || ((m === 2 || m === 5) && isSus(c)); }).map(i => mod(c.rootPc + i)));
    let tot = 0, ok = 0;
    ctx.melody.forEach((w, pc) => { tot += w; if (core.has(pc)) ok += w; else if (c.pcs.includes(pc)) ok += w * 0.5; });
    mel = tot ? ok / tot : 0;
    s += 4 * (mel - 0.45);
    if (mel >= 0.75 && !why) why = 'va avec la mélodie des autres pistes';
  }
  return { score: s, why, mel };
}
export function rankNext(prev, list, key, ctx = {}) {
  return list.map(chord => ({ chord, ...nextScore(prev, chord, key, ctx) })).sort((a, b) => b.score - a.score);
}
// Variété : d'abord le meilleur accord de chaque fondamentale, puis les variantes (Do, Do7, Doadd9…)
export function diverseTop(ranked, n) {
  const first = [], rest = [], roots = new Set();
  ranked.forEach(r => { if (roots.has(r.chord.rootPc)) rest.push(r); else { roots.add(r.chord.rootPc); first.push(r); } });
  return [...first, ...rest].slice(0, n).sort((a, b) => b.score - a.score);
}

// Tous les accords des familles (sans doublons) : la banque « ★ Suite » y choisit les meilleurs
export function allBankChords(key, gamme = []) {
  const seen = new Set(), out = [];
  [...gamme.map(normChord), ...Object.keys(BANKS).flatMap(id => bankChords(id, key))].forEach(c => {
    const sig = c.rootPc + ':' + [...c.pcs].sort((a, b) => a - b).join(',');
    if (seen.has(sig)) return;
    seen.add(sig); out.push(c);
  });
  return out;
}

// Accord → entrée de la piste d'accords { id, ext } (triade + couleur la plus proche)
export function chordEntry(c) {
  const n = normChord(c), s = new Set(n.ivals.map(mod));
  const type = s.has(4) && s.has(8) && !s.has(7) ? 'aug' : s.has(3) && s.has(6) && !s.has(7) ? 'dim' : s.has(3) && !s.has(4) ? 'min'
    : s.has(4) ? 'maj' : s.has(5) ? 'sus4' : s.has(2) ? 'sus2' : 'maj';
  let ext = '';
  if (type !== 'sus4' && type !== 'sus2') {
    if (s.has(10) || s.has(11) || (type === 'dim' && s.has(9))) ext = s.has(2) ? '9' : '7';
    else if (s.has(2)) ext = 'add9';
    else if (s.has(9)) ext = '6';
  }
  return { id: freeChordId(n.rootPc, type), ext };
}


