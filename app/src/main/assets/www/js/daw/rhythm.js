// Créateur de rythmes (3.7.1) : motifs pas à pas entièrement personnalisables.
//
// Motif = { v: 2, bars, res, lines: [ligne] }
//   bars : 1, 2 ou 4 mesures ; res : pas par noire (2 croches, 3 triolets, 4 doubles croches, 6 sextolets, 8 triples croches).
// Ligne = { id, role, label, src, vol, nudge, len, gate, mute, solo, vel: [0..1], prob?: [0..1], rat?: [1..4] }
//   src : { kind: 'hit', midi } (un son de batterie ou de percussion), ou pour un instrument mélodique
//         { kind: 'bass' | 'chord' | 'top' | 'arp', oct } (suivent la piste d'accords) ou { kind: 'note', midi } ;
//   vol : volume de la ligne (0 à 1,5) ; nudge : décalage en millisecondes (− en avance, + en retard) ;
//   len : longueur propre de la ligne en pas (0 = celle du motif ; sinon elle boucle seule : polyrythmie) ;
//   gate : durée des notes d'un instrument mélodique (fraction de l'écart jusqu'à la note suivante) ;
//   vel : force de chaque pas (0 = vide) ; prob : chance de jouer ; rat : répétitions dans le pas (roulé, fla).
import { inst } from '../instruments.js';
import { getKey, tonicPc, noteName } from '../theory.js';
import { chordAt, newClip, BEATS_PER_BAR, currentMeter } from './song.js';
import { splitAt } from './sections.js';

export const LEVELS = { normal: 0.7, fort: 0.95, leger: 0.42 };
const CH = { '.': 0, '-': 0, x: LEVELS.normal, X: LEVELS.fort, o: LEVELS.leger };
export const RESOLUTIONS = [
  { res: 2, nom: 'Croches', court: '♪' },
  { res: 3, nom: 'Triolets', court: '3' },
  { res: 4, nom: 'Doubles croches', court: '♬' },
  { res: 6, nom: 'Sextolets', court: '6' },
  { res: 8, nom: 'Triples croches', court: '32' },
];

// ---------- Sons disponibles selon l'instrument ----------
const KIT = [
  { role: 'crash', label: 'Crash', keys: [49, 57, 55] },
  { role: 'ride', label: 'Ride', keys: [51, 59, 53] },
  { role: 'open', label: 'Charleston ouvert', keys: [46] },
  { role: 'hat', label: 'Charleston', keys: [42, 44] },
  { role: 'tomH', label: 'Tom aigu', keys: [50, 48] },
  { role: 'tomL', label: 'Tom grave', keys: [45, 47, 43, 41] },
  { role: 'clap', label: 'Clap', keys: [39] },
  { role: 'perc', label: 'Rimshot', keys: [37] },
  { role: 'snare', label: 'Caisse claire', keys: [38, 40] },
  { role: 'kick', label: 'Grosse caisse', keys: [36, 35] },
];
const ROLE_ORDER = ['kick', 'snare', 'hat', 'tomL', 'tomH', 'clap', 'open', 'ride', 'perc', 'crash'];
const FALLBACK = { kick: ['tomL', 'low'], snare: ['clap', 'mid', 'perc'], clap: ['snare', 'mid'], tomL: ['kick', 'low'], tomH: ['snare', 'tomL', 'mid'],
  hat: ['ride', 'high'], ride: ['hat', 'high'], open: ['hat', 'high'], perc: ['high', 'tomH'], crash: [] };
const PRIMARY = new Set(['kick', 'snare', 'clap', 'tomL', 'tomH']);
const WHITE = [60, 62, 64, 65, 67, 69, 71];
const LONG_HIT = /roul|mont|frott|crash|gong|inversé|archet|allumage|bourdon|vrombiss|hyperespace|explosion|passage|bavard/i;
const ROLE_ALIASES = { kick: ['kick', 'low', 'tomL'], snare: ['snare', 'mid', 'clap'], hat: ['hat', 'high', 'ride', 'open'], perc: ['perc', 'tomH'] };
export const PITCHED_KINDS = [
  { kind: 'bass', label: 'Basse', role: 'kick', aide: 'La fondamentale de l\'accord, dans le grave' },
  { kind: 'chord', label: 'Accord', role: 'snare', aide: 'Toutes les notes de l\'accord ensemble' },
  { kind: 'top', label: 'Aigu', role: 'hat', aide: 'Une note de l\'accord, en haut' },
  { kind: 'arp', label: 'Arpège', role: 'perc', aide: 'Une note de l\'accord à chaque coup, en montant' },
  { kind: 'note', label: 'Note précise', role: 'perc', aide: 'Toujours la même note, choisie par toi' },
];

export function instrumentKind(instId) {
  const I = inst(instId) || inst('piano');
  if (I.drumNames) return 'kit';
  if (I.hits) return 'hits';
  if (I.drum || I.preview === 'rythme' || I.preview === 'coup' || (I.stack && I.preview) || ['taiko', 'impact'].includes(I.preset)) return 'coup';
  return 'pitched';
}
export const isPitched = instId => instrumentKind(instId) === 'pitched';

// Tous les sons qu'une ligne peut jouer : { src, label, roles }
export function soundChoices(instId) {
  const I = inst(instId) || inst('piano');
  const kind = instrumentKind(instId);
  if (kind === 'kit') {
    return Object.keys(I.drumNames).map(Number).sort((a, b) => a - b).map(m => {
      const k = KIT.find(x => x.keys.includes(m));
      return { src: { kind: 'hit', midi: m }, label: I.drumNames[m], roles: k ? [k.role] : ['perc'] };
    });
  }
  if (kind === 'hits') {
    const list = I.hits.slice(0, 7).map((label, i) => ({ label, midi: WHITE[i], long: LONG_HIT.test(label) && I.hits.length > 1 }));
    if (list.every(x => x.long)) list.forEach(x => { x.long = false; });
    const order = [['kick', 'low', 'tomL'], ['snare', 'mid', 'clap'], ['hat', 'high', 'ride', 'open'], ['perc', 'tomH'], ['tomH'], ['open'], ['ride']];
    let s = 0, l = 0;
    return list.map(x => ({ src: { kind: 'hit', midi: x.midi }, label: x.label, long: x.long, roles: x.long ? [l++ ? 'crash' + l : 'crash'] : (list.filter(y => !y.long).length === 1 ? ['kick', 'snare', 'low', 'mid', 'tomL', 'tomH', 'clap'] : order[s++] || ['perc']) }));
  }
  if (kind === 'coup') {
    // grands tambours accordables (taikos) : une frappe grave et une aiguë
    if (I.preset === 'taiko') return [
      { src: { kind: 'hit', midi: I.comfort[0] }, label: 'Grave', roles: ['kick', 'low', 'tomL'] },
      { src: { kind: 'hit', midi: Math.min(I.range[1], I.comfort[0] + 9) }, label: 'Aigu', roles: ['snare', 'mid', 'tomH', 'clap', 'perc', 'hat'] },
    ];
    return [{ src: { kind: 'hit', midi: Math.round((I.comfort[0] + I.comfort[1]) / 2) }, label: 'Coup', roles: ['kick', 'snare', 'low', 'mid', 'tomL', 'tomH', 'clap'] }];
  }
  return PITCHED_KINDS.map(p => ({ src: p.kind === 'note' ? { kind: 'note', midi: defaultNote(I) } : { kind: p.kind, oct: 0 }, label: p.label, roles: ROLE_ALIASES[p.role] || [p.role], aide: p.aide }));
}
const defaultNote = I => { let m = 60; while (m < I.comfort[0]) m += 12; while (m > I.comfort[1]) m -= 12; return m; };
export function srcLabel(instId, src) {
  if (src.kind === 'hit') { const c = soundChoices(instId).find(x => x.src.midi === src.midi); return c ? c.label : 'Son ' + src.midi; }
  if (src.kind === 'note') return noteName(src.midi);
  const p = PITCHED_KINDS.find(x => x.kind === src.kind);
  return (p ? p.label : src.kind) + (src.oct ? ` ${src.oct > 0 ? '+' : '−'}${Math.abs(src.oct)} oct.` : '');
}
const sameSrc = (a, b) => a.kind === b.kind && (a.kind === 'hit' || a.kind === 'note' ? a.midi === b.midi : (a.oct || 0) === (b.oct || 0));

// ---------- Mesure et résolution ----------
export const ternary = () => currentMeter().pulse === 1.5;
export function resolutionsForMeter() { return RESOLUTIONS.filter(r => !ternary() || r.res % 3 !== 0); }
export const stepsPerBar = (res = 4) => Math.max(2, Math.round(BEATS_PER_BAR * res));
export const groupSize = (res = 4) => Math.max(1, Math.round(currentMeter().pulse * res));
export const totalSteps = p => stepsPerBar(p.res) * p.bars;
export function meterKind() {
  const m = currentMeter();
  if (m.pulse === 1.5) return 'ter';
  if (m.beats === 3) return '3';
  if (m.beats === 5) return '5'; // 3.26.19 : 5/4 avait les rythmes à 4 temps, décalés d'une mesure à l'autre
  if (m.beats === 2) return '2';
  return 'bin';
}

let lineSeq = 0;
export const lid = () => 'l' + Date.now().toString(36) + (lineSeq++).toString(36);
export function newLine(choice, n) {
  return { id: lid(), role: choice.roles[0], roles: choice.roles.slice(), label: choice.label, src: { ...choice.src }, vol: 1, nudge: 0, len: 0, gate: 0.88, mute: false, solo: false, vel: new Array(n).fill(0) };
}
// Lignes de départ : celles qu'un style utilise le plus (batterie : 10 éléments au plus)
export function defaultLines(instId, n) {
  const kind = instrumentKind(instId);
  const all = soundChoices(instId);
  let pick;
  if (kind === 'kit') pick = KIT.map(k => all.find(c => k.keys.includes(c.src.midi))).filter(Boolean);
  else if (kind === 'pitched') pick = all.filter(c => ['top', 'chord', 'bass'].includes(c.src.kind));
  else pick = all.slice().reverse();
  return pick.map(c => newLine(c, n));
}
export function emptyPattern(instId, bars = 1, res = 4) {
  return { v: 2, bars, res, lines: defaultLines(instId, stepsPerBar(res) * bars) };
}
export const patternNotes = p => p.lines.reduce((a, l) => a + l.vel.filter(Boolean).length, 0);
const clone = p => JSON.parse(JSON.stringify(p));

// ---------- Styles ----------
export const RHYTHM_STYLES = [
  { id: 'bataille', nom: 'Bataille épique', groupe: 'Cinéma', meter: 'bin', aide: 'Tambours lourds, caisse claire qui relance', rows: { kick: 'X..x..x.X.x.x...', snare: '....X.......X.xx', tomL: '..x...x...x..x..', crash: 'X...............' } },
  { id: 'trailer', nom: 'Ostinato de bande-annonce', groupe: 'Cinéma', meter: 'bin', aide: 'Accents 3 + 3 + 2 qui poussent en avant', rows: { kick: 'X..x..x.X..x..x.', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.' } },
  { id: 'marche', nom: 'Marche militaire', groupe: 'Cinéma', meter: 'bin', aide: 'Caisse claire en fla, grosse caisse sur les temps forts', rows: { snare: 'X.oxX.x.X.oxX.xx', kick: 'X.......X.......' } },
  { id: 'galop', nom: 'Galop / poursuite', groupe: 'Cinéma', meter: 'bin', aide: 'Long-court-court sans s\'arrêter : cavalerie, course', rows: { snare: 'X.xxX.xxX.xxX.xx', kick: 'X...X...X...X...' } },
  { id: 'suspense', nom: 'Suspense', groupe: 'Cinéma', meter: 'bin', aide: 'Deux battements sourds, du vide autour', rows: { kick: 'X..o....X..o....', perc: '..............o.' } },
  { id: 'tribal', nom: 'Tribal', groupe: 'Cinéma', meter: 'bin', aide: 'Tambours entremêlés, transe', rows: { kick: 'X..x..x.X.x..x..', snare: '..x...x...x...x.', tomH: 'x.ox.x.ox.x.ox.x' } },
  { id: 'rock', nom: 'Rock', groupe: 'Pop et rock', meter: 'bin', aide: 'Le rythme de base : grosse caisse, caisse claire sur 2 et 4', rows: { kick: 'X.....x.X.......', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.' } },
  { id: 'pop', nom: 'Pop ballade', groupe: 'Pop et rock', meter: 'bin', aide: 'Simple et posé', rows: { kick: 'X.......X.x.....', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.' } },
  { id: 'demi', nom: 'Demi-tempo lourd', groupe: 'Pop et rock', meter: 'bin', aide: 'Caisse claire au milieu de la mesure : massif, lent', rows: { kick: 'X.........x.....', snare: '........X.......', hat: 'x.x.x.x.x.x.x.x.' } },
  { id: 'disco', nom: 'Disco / dance', groupe: 'Pop et rock', meter: 'bin', aide: 'Grosse caisse sur chaque temps, charleston ouvert entre', rows: { kick: 'X...X...X...X...', snare: '....X.......X...', open: '..x...x...x...x.', hat: 'x...x...x...x...' } },
  { id: 'hiphop', nom: 'Hip-hop', groupe: 'Pop et rock', meter: 'bin', aide: 'Grosse caisse décalée, gros claquement', rows: { kick: 'X......x..X.....', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.' } },
  { id: 'funk', nom: 'Funk', groupe: 'Pop et rock', meter: 'bin', aide: 'Doubles croches et notes fantômes', rows: { kick: 'X..x..x...x..x..', snare: '....X..o.o..X..o', hat: 'xoxoxoxoxoxoxoxo' } },
  { id: 'shuffle', nom: 'Shuffle', groupe: 'Pop et rock', meter: 'bin', aide: 'Balancé ternaire du blues (swing réglé à 70 %)', swing: 0.7, rows: { kick: 'X.....x.X.....x.', snare: '....X.......X...', hat: 'x.xxx.xxx.xxx.xx' } },
  { id: 'bossa', nom: 'Bossa nova', groupe: 'Monde', meter: 'bin', aide: 'Brésil feutré, rimshot qui dessine la clave', rows: { kick: 'X..xX..xX..xX..x', perc: 'x..x..x...x..x..', hat: 'xoxoxoxoxoxoxoxo' } },
  { id: 'samba', nom: 'Samba', groupe: 'Monde', meter: 'bin', aide: 'Carnaval, tambourins qui roulent', rows: { kick: 'X..xX..xX..xX..x', snare: 'x.xx.x.xx.xx.x.x', hat: 'xxxxxxxxxxxxxxxx' } },
  { id: 'reggae', nom: 'Reggae', groupe: 'Monde', meter: 'bin', aide: 'One drop : tout tombe sur le 3e temps', rows: { kick: '........X.......', snare: '........X.......', hat: 'x.x.x.x.x.x.x.x.' } },
  { id: 'clave', nom: 'Clave afro-cubaine', groupe: 'Monde', meter: 'bin', aide: 'Clave son 3-2 et congas', rows: { perc: 'x..x..x...x.x...', kick: 'X.......X.......', tomH: '......xx......xx' } },
  { id: 'maqsoum', nom: 'Maqsoum (Orient)', groupe: 'Monde', meter: 'bin', aide: 'Dum-tek du Moyen-Orient', rows: { kick: 'X.......X.......', snare: '..x...x.....x...', hat: '....o.......o.o.' } },
  { id: 'valse', nom: 'Valse', groupe: 'Trois temps', meter: '3', aide: 'Boum-tchac-tchac', rows: { kick: 'X...........', snare: '....x...x...' } },
  { id: 'valselente', nom: 'Valse lente', groupe: 'Trois temps', meter: '3', aide: 'Plus souple, charleston en croches', rows: { kick: 'X.......x...', snare: '....x.......', hat: 'x.x.x.x.x.x.' } },
  { id: 'mazurka', nom: 'Mazurka', groupe: 'Trois temps', meter: '3', aide: 'Accent sur le 2e temps', rows: { kick: 'X...........', snare: '....X...x...', hat: 'x.xxx...x...' } },
  { id: 'epique3', nom: 'Épique à trois temps', groupe: 'Trois temps', meter: '3', aide: 'Grand galop en 3/4', rows: { kick: 'X..x..x.X...', snare: '....X.....x.', hat: 'x.x.x.x.x.x.', crash: 'X...........' } },
  { id: 'bolero', nom: 'Rythme de boléro', groupe: 'Trois temps', meter: '3', aide: 'Caisse claire obstinée sur deux mesures', bars: 2, rows: { snare: 'X.xxx.xxx.x.' + 'x.xxx.xxxxxx', kick: 'X...x...x...X...x...x...' } },
  { id: 'ballade68', nom: 'Ballade à 6/8', groupe: 'Six-huit', meter: 'ter', aide: 'Balancement lent', rows: { kick: 'X...........', snare: '......X.....', hat: 'x.x.x.x.x.x.' } },
  { id: 'gigue', nom: 'Gigue / tarentelle', groupe: 'Six-huit', meter: 'ter', aide: 'Danse rapide et sautillante', rows: { kick: 'X.....X.....', snare: '....x.....x.', hat: 'x.xx.xx.xx.x' } },
  { id: 'chevauchee', nom: 'Chevauchée', groupe: 'Six-huit', meter: 'ter', aide: 'Cavalcade épique à 6/8', rows: { kick: 'X...x.X...x.', snare: '......X...xx', crash: 'X...........' } },
  { id: 'afro68', nom: 'Afro 6/8', groupe: 'Six-huit', meter: 'ter', aide: 'Cloche d\'Afrique de l\'Ouest', rows: { perc: 'x.x.xx.x.x.x', kick: 'X.....X.....', tomL: '..x.....x...' } },
  { id: 'berceuse', nom: 'Berceuse', groupe: 'Six-huit', meter: 'ter', aide: 'Très doux, presque rien', rows: { kick: 'o...........', hat: '....o.....o.' } },
  // 3.26.19 : nouveaux points de départ (cinéma, électro, jazz, monde, 2/4 et 5/4)
  { id: 'hybride', nom: 'Hybride moderne', groupe: 'Cinéma', meter: 'bin', aide: 'Percussions de bande-annonce actuelle, claps et charleston serré', rows: { kick: 'X..x...xX..x.x..', snare: '....X.......X...', clap: '....X.......X.x.', hat: 'x.xxx.xxx.xxx.xx' } },
  { id: 'coeur', nom: 'Battement de cœur', groupe: 'Cinéma', meter: 'bin', aide: 'Double battement sourd : angoisse, attente', rows: { kick: 'X.o.............', perc: '........o.......' } },
  { id: 'montee', nom: 'Montée de tension', groupe: 'Cinéma', meter: 'bin', aide: 'Caisse claire qui accélère sur deux mesures avant l’impact', bars: 2, rows: { snare: 'x...x...x...x...' + 'x.x.x.x.xxxxXXXX', kick: 'X.......X.......' + 'X...X...X.X.XXXX', crash: '................' + '................' } },
  { id: 'action', nom: 'Poursuite moderne', groupe: 'Cinéma', meter: 'bin', aide: 'Action rapide : toms nerveux, charleston continu', rows: { kick: 'X.x...x.X.x...x.', snare: '....X..x....X...', tomH: '..x...x...x.x.xx', hat: 'xxxxxxxxxxxxxxxx' } },
  { id: 'rituel', nom: 'Rituel lent', groupe: 'Cinéma', meter: 'bin', aide: 'Grands tambours espacés, mystère ancien', rows: { kick: 'X.......o.......', tomL: '....x.......x..x', perc: '..o.....o.....o.' } },
  { id: 'espion', nom: 'Espionnage', groupe: 'Cinéma', meter: 'bin', aide: 'Feutré et syncopé, façon film d’espion', rows: { ride: 'x.xx.xx.x.xx.xx.', kick: 'X......x..X.....', perc: '....x.......x...' } },
  { id: 'taiko', nom: 'Taiko', groupe: 'Cinéma', meter: 'bin', aide: 'Grands tambours japonais qui se répondent', rows: { kick: 'X.x.X...X.xxX...', tomL: '..x...x...x...x.', tomH: 'x...x.x.x...x.x.' } },
  { id: 'fanfare', nom: 'Fanfare héroïque', groupe: 'Cinéma', meter: 'bin', aide: 'Caisse claire de parade, cymbale d’entrée', rows: { snare: 'X.xxX.x.X.xxX.xx', kick: 'X...X...X...X...', crash: 'X...............' } },
  { id: 'house', nom: 'House', groupe: 'Électro', meter: 'bin', aide: 'Grosse caisse sur chaque temps, clap sur 2 et 4', rows: { kick: 'X...X...X...X...', clap: '....X.......X...', open: '..x...x...x...x.', hat: 'x.x.x.x.x.x.x.x.' } },
  { id: 'trap', nom: 'Trap', groupe: 'Électro', meter: 'bin', aide: 'Basse lourde, caisse claire sur le 3, charleston qui roule', rows: { kick: 'X......x..x.....', snare: '........X.......', hat: 'x.x.x.xxx.x.xxxx' } },
  { id: 'dnb', nom: 'Drum and bass', groupe: 'Électro', meter: 'bin', aide: 'Cassé et rapide (à jouer vers 170)', rows: { kick: 'X.........X.x...', snare: '....X..x....X...', hat: 'x.x.x.x.x.x.x.x.' } },
  { id: 'breakbeat', nom: 'Breakbeat', groupe: 'Électro', meter: 'bin', aide: 'Grosse caisse cassée, caisse claire qui rebondit', rows: { kick: 'X.x.......x.....', snare: '....X..x.x..X...', hat: 'x.x.x.x.x.x.x.x.' } },
  { id: 'synthwave', nom: 'Synthwave', groupe: 'Électro', meter: 'bin', aide: 'Années 80, grosse caisse régulière, charleston à contretemps', rows: { kick: 'X...X...X...X...', snare: '....X.......X...', open: '..x...x...x...x.' } },
  { id: 'lofi', nom: 'Lo-fi', groupe: 'Électro', meter: 'bin', aide: 'Paresseux et balancé, notes fantômes', swing: 0.62, rows: { kick: 'X......x.x......', snare: '....X.......X..o', hat: 'x.xox.xox.xox.xo' } },
  { id: 'indie', nom: 'Toms indé', groupe: 'Pop et rock', meter: 'bin', aide: 'Toms qui roulent à la place de la grosse caisse', rows: { tomL: 'X..x..x.X..x..x.', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.' } },
  { id: 'country', nom: 'Train country', groupe: 'Pop et rock', meter: 'bin', aide: 'Caisse claire continue, comme une locomotive', rows: { snare: 'oxoxXxoxoxoxXxox', kick: 'X.......X.......' } },
  { id: 'punk', nom: 'Punk', groupe: 'Pop et rock', meter: 'bin', aide: 'Rapide et frontal, tout en croches', rows: { kick: 'X.x.X.x.X.x.X.x.', snare: '..X...X...X...X.', hat: 'xxxxxxxxxxxxxxxx' } },
  { id: 'motown', nom: 'Motown', groupe: 'Pop et rock', meter: 'bin', aide: 'Soul des années 60, tambourin sur 2 et 4', rows: { kick: 'X.x...x.X.x...x.', snare: '....X.......X...', perc: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' } },
  { id: 'swing', nom: 'Swing', groupe: 'Jazz', meter: 'bin', aide: 'Ride « ding-dinga-ding », charleston au pied sur 2 et 4', swing: 0.66, rows: { ride: 'x.xxx.xxx.xxx.xx', hat: '....x.......x...', kick: 'o...o...o...o...' } },
  { id: 'balais', nom: 'Ballade aux balais', groupe: 'Jazz', meter: 'bin', aide: 'Caisse claire frottée, très doux', swing: 0.6, rows: { snare: 'oooooooooooooooo', hat: '....x.......x...', kick: 'o.......o.......' } },
  { id: 'bebop', nom: 'Bebop', groupe: 'Jazz', meter: 'bin', aide: 'Rapide, relances de caisse claire', swing: 0.62, rows: { ride: 'x.xxx.xxx.xxx.xx', snare: '......o....o..o.', kick: '..........o.....', hat: '....x.......x...' } },
  { id: 'latinjazz', nom: 'Latin jazz', groupe: 'Jazz', meter: 'bin', aide: 'Clave, cloche et congas', rows: { perc: 'x..x..x...x.x...', ride: 'x.x.xx.xx.x.xx.x', kick: '...x...x...x...x', tomH: '......xx......xx' } },
  { id: 'afrobeat', nom: 'Afrobeat', groupe: 'Monde', meter: 'bin', aide: 'Nigeria, Fela : charleston serré et cloche', rows: { kick: 'X..x..x...x.....', snare: '....X..o..o.X...', hat: 'x.xxx.xxx.xxx.xx', perc: 'x..x..x...x..x..' } },
  { id: 'cumbia', nom: 'Cumbia', groupe: 'Monde', meter: 'bin', aide: 'Colombie : güiro continu, contretemps', rows: { kick: 'X.......X.......', perc: 'x.xxx.xxx.xxx.xx', tomH: '......x.......x.', snare: '....x.......x...' } },
  { id: 'tango', nom: 'Tango (habanera)', groupe: 'Monde', meter: 'bin', aide: 'Argentine : pas pointé de la habanera', rows: { kick: 'X..xX...X..xX...', snare: '....x.......x...' } },
  { id: 'baiao', nom: 'Baião', groupe: 'Monde', meter: 'bin', aide: 'Nordeste brésilien, zabumba et triangle', rows: { kick: 'X..x....X..x....', tomL: '......x.......x.', hat: 'x.xxx.xxx.xxx.xx' } },
  { id: 'dembow', nom: 'Dembow / reggaeton', groupe: 'Monde', meter: 'bin', aide: 'Grosse caisse régulière, caisse claire « boum-tchic »', rows: { kick: 'X...X...X...X...', snare: '...x..x....x..x.' } },
  { id: 'tabla', nom: 'Tabla (Inde)', groupe: 'Monde', meter: 'bin', aide: 'Grave et aigu de la tabla qui dialoguent', rows: { kick: 'X..x..x.X..x..x.', tomH: 'x.xxx.x.x.xxx.x.', perc: '..o...o...o...o.' } },
  { id: 'reel', nom: 'Reel celtique', groupe: 'Monde', meter: 'bin', aide: 'Bodhrán irlandais en doubles croches', rows: { tomL: 'X.xxX.xxX.xxX.xx', tomH: '..o...o...o...o.' } },
  { id: 'valsejazz', nom: 'Valse jazz', groupe: 'Trois temps', meter: '3', aide: 'Ride balancée, charleston sur 2 et 3', swing: 0.62, rows: { ride: 'x...x.x.x.x.', hat: '....x...x...', kick: 'o...........' } },
  { id: 'menuet', nom: 'Menuet', groupe: 'Trois temps', meter: '3', aide: 'Danse de cour, léger et noble', rows: { kick: 'X...........', perc: '....o...o...' } },
  { id: 'polonaise', nom: 'Polonaise', groupe: 'Trois temps', meter: '3', aide: 'Fière, caisse claire qui découpe le premier temps', rows: { snare: 'X.xxx.x.x.x.', kick: 'X...........' } },
  { id: 'tension3', nom: 'Tension à trois temps', groupe: 'Trois temps', meter: '3', aide: 'Tambours graves qui hésitent : film', rows: { kick: 'X..x....X...', tomL: '....x..x....', crash: 'X...........' } },
  { id: 'rock68', nom: 'Rock à 6/8', groupe: 'Six-huit', meter: 'ter', aide: 'Ballade rock balancée', rows: { kick: 'X...x.X.....', snare: '......X.....', hat: 'x.x.x.x.x.x.' } },
  { id: 'cortege', nom: 'Cortège', groupe: 'Six-huit', meter: 'ter', aide: 'Marche à 6/8, caisse claire d’apparat', rows: { snare: 'X.xx.xX.xx.x', kick: 'X.....X.....' } },
  { id: 'nocturne', nom: 'Nocturne', groupe: 'Six-huit', meter: 'ter', aide: 'Léger, rien que des effleurements', rows: { perc: 'x...o.x...o.', kick: 'o.....o.....' } },
  { id: 'bembe', nom: 'Bembé cubain', groupe: 'Six-huit', meter: 'ter', aide: 'Cloche et tambours rituels de Cuba', rows: { tomH: 'x..x.xx..x.x', kick: 'X.....X.....', tomL: '...x.....x..' } },
  { id: 'mars', nom: 'Ostinato de guerre (Mars)', groupe: 'Cinq temps', meter: '5', aide: 'Martèlement obstiné à 5 temps, façon Holst', rows: { snare: 'X.xxX...X...X.x.X...', kick: 'X...X...X...X...X...', tomL: 'X.xx................' } },
  { id: 'mission', nom: 'Mission secrète', groupe: 'Cinq temps', meter: '5', aide: 'Deux noires pointées puis deux noires : suspense d’espionnage', rows: { kick: 'X.....X.....X...X...', snare: '..x.....x...x.x.x.x.', hat: 'x.x.x.x.x.x.x.x.x.x.' } },
  { id: 'trois2', nom: '3 + 2', groupe: 'Cinq temps', meter: '5', aide: 'La mesure se coupe en trois puis deux temps', rows: { kick: 'X...........X.......', snare: '....x...x.......x...', hat: 'x.x.x.x.x.x.x.x.x.x.' } },
  { id: 'deux3', nom: '2 + 3', groupe: 'Cinq temps', meter: '5', aide: 'Deux temps puis trois temps', rows: { kick: 'X.......X...........', snare: '....x.......x...x...', hat: 'x.x.x.x.x.x.x.x.x.x.' } },
  { id: 'jazz5', nom: 'Jazz à 5 temps', groupe: 'Cinq temps', meter: '5', aide: 'Balancé, dans l’esprit de « Take Five »', swing: 0.64, rows: { ride: 'x.xxx.xxx.xxx.xxx.xx', snare: '....o.....o.....o...', kick: 'X...........X.......' } },
  { id: 'polka', nom: 'Polka', groupe: 'Deux temps', meter: '2', aide: 'Boum-tchac sautillant', rows: { kick: 'X...X...', snare: '..x...x.' } },
  { id: 'marche2', nom: 'Marche à deux temps', groupe: 'Deux temps', meter: '2', aide: 'Pas cadencé, caisse claire en fla', rows: { snare: 'X.xxX.x.', kick: 'X...X...' } },
  { id: 'batucada', nom: 'Batucada', groupe: 'Deux temps', meter: '2', aide: 'Samba de rue, surdos et tambourins', rows: { kick: 'X..xX..x', snare: 'x.xx.x.x', hat: 'xxxxxxxx' } },
  { id: 'cancan', nom: 'Galop / cancan', groupe: 'Deux temps', meter: '2', aide: 'Opérette endiablée', rows: { kick: 'X...X...', snare: '..X...X.', hat: 'x.x.x.x.' } },
];
export function stylesForMeter(kind = meterKind()) { return RHYTHM_STYLES.filter(s => s.meter === kind || kind === '2' && s.meter === 'bin'); }

function parse(str, n) {
  const a = [...str].map(c => CH[c] ?? 0);
  return Array.from({ length: n }, (_, i) => (a.length ? a[i % a.length] : 0));
}
// Ligne qui reçoit un rôle : d'abord celle dont c'est le rôle, puis les replis
function lineForRole(lines, role, taken) {
  const free = l => !taken.has(l.id);
  let l = lines.find(x => x.role === role && free(x)) || lines.find(x => (rolesOf(x)).includes(role) && free(x));
  if (!l) for (const f of FALLBACK[role] || []) { l = lines.find(x => rolesOf(x).includes(f) && free(x)); if (l) break; }
  if (!l && PRIMARY.has(role)) l = lines.find(x => rolesOf(x).includes(role)) || (FALLBACK[role] || []).map(f => lines.find(x => rolesOf(x).includes(f))).find(Boolean);
  return l;
}
const rolesOf = l => (l.roles && l.roles.length ? l.roles : [l.role, ...(ROLE_ALIASES[l.role] || [])]);

// Remplit les lignes du motif avec un style. Les lignes gardent leurs réglages (son, volume…) ;
// un rôle sans ligne fait apparaître le son correspondant s'il existe pour cet instrument.
export function applyStyle(p, style, instId) {
  const q = clone(p);
  q.bars = style.bars || 1; q.res = 4;
  const n = totalSteps(q);
  q.lines.forEach(l => { l.vel = new Array(n).fill(0); delete l.prob; delete l.rat; l.len = 0; });
  const choices = soundChoices(instId);
  const roles = Object.keys(style.rows).sort((a, b) => (ROLE_ORDER.indexOf(a) + 99) % 99 - (ROLE_ORDER.indexOf(b) + 99) % 99);
  const taken = new Set();
  roles.forEach(role => {
    let l = lineForRole(q.lines, role, taken);
    if (!l || (taken.has(l.id) && !PRIMARY.has(role))) {
      const c = choices.find(x => x.roles[0] === role) || (instrumentKind(instId) !== 'pitched' && choices.find(x => x.roles.includes(role)));
      if (c && !q.lines.some(x => sameSrc(x.src, c.src))) { l = newLine(c, n); q.lines.push(l); sortLines(q.lines); }
      else if (!l || (taken.has(l.id) && !PRIMARY.has(role))) return;
    }
    taken.add(l.id);
    parse(style.rows[role], n).forEach((v, i) => { if (v && (!l.vel[i] || v > l.vel[i])) l.vel[i] = v; });
  });
  return q;
}
// garde l'ordre d'affichage du rythme gardé
function sortLinesKeep(lines, saved) {
  const pos = l => { const i = saved.findIndex(s => s.role === l.role); return i < 0 ? 99 : i; };
  lines.sort((a, b) => pos(a) - pos(b));
}
function sortLines(lines) {
  const rank = l => { const i = ROLE_ORDER.indexOf(l.role); return i < 0 ? 50 : i; };
  // affichage de haut en bas : cymbales en haut, grosse caisse en bas
  lines.sort((a, b) => rank(b) - rank(a));
}

// ---------- Mes rythmes : enregistrement et relecture ----------
const r2 = x => Math.round(x * 100) / 100;
export function packPattern(p, extra = {}) {
  return { v: 2, bars: p.bars, res: p.res, ...extra, lines: p.lines.map(l => ({ role: l.role, roles: l.roles, label: l.label, src: l.src, vol: l.vol, nudge: l.nudge, len: l.len, gate: l.gate, mute: !!l.mute,
    vel: l.vel.map(r2), ...(l.prob && l.prob.some(x => x < 1) ? { prob: l.prob.map(r2) } : {}), ...(l.rat && l.rat.some(x => x > 1) ? { rat: l.rat.slice() } : {}) })) };
}
// Relit un rythme gardé sur n'importe quel instrument : même son si possible, sinon le son du même rôle
export function unpackPattern(saved, instId) {
  if (!saved.v) return applyStyle(emptyPattern(instId), saved, instId); // ancien format (3.7.0) : lignes par rôle
  const n = stepsPerBar(saved.res) * saved.bars;
  const choices = soundChoices(instId), pitched = instrumentKind(instId) === 'pitched';
  const lines = [];
  // les lignes jouées d'abord (grosse caisse, caisse claire… avant les autres) ; une ligne vide n'est gardée que si son son existe tel quel
  const prio = s => { const i = ROLE_ORDER.indexOf(s.role); return (s.vel.some(Boolean) ? 0 : 100) + (i < 0 ? 50 : i); };
  const order = saved.lines.slice().sort((a, b) => prio(a) - prio(b));
  order.forEach(s => {
    const exact = choices.find(x => sameSrc(x.src, s.src)) || (pitched && s.src.kind !== 'hit');
    if (!s.vel.some(Boolean) && (!exact || lines.some(x => sameSrc(x.src, s.src)))) return;
    let c = exact && { src: s.src, label: pitched && s.src.kind !== 'hit' ? srcLabel(instId, s.src) : s.label, roles: Array.isArray(s.roles) && s.roles.length ? s.roles : [s.role] };
    if (!c) {
      c = choices.find(x => x.roles[0] === s.role) || choices.find(x => x.roles.includes(s.role)) || (PRIMARY.has(s.role) ? choices[choices.length - 1] : null);
    }
    if (!c) return;
    const l = newLine(c, n);
    Object.assign(l, { vol: s.vol ?? 1, nudge: s.nudge || 0, len: s.len || 0, gate: s.gate || 0.88, mute: !!s.mute, role: s.role || l.role, roles: Array.isArray(s.roles) && s.roles.length ? s.roles.slice(0, 8) : l.roles });
    l.vel = Array.from({ length: n }, (_, i) => s.vel[i] || 0);
    if (s.prob) l.prob = Array.from({ length: n }, (_, i) => s.prob[i] ?? 1);
    if (s.rat) l.rat = Array.from({ length: n }, (_, i) => s.rat[i] || 1);
    // deux lignes sur le même son : la seconde prend un son libre de la même famille, sinon elle rejoint la première
    const twin = lines.find(x => sameSrc(x.src, l.src));
    if (twin && !pitched) {
      const free = choices.find(x => !lines.some(y => sameSrc(y.src, x.src)) && x.roles.some(r => rolesOf(l).includes(r)))
        || choices.find(x => !lines.some(y => sameSrc(y.src, x.src)) && !x.long);
      if (free) { l.src = { ...free.src }; l.label = free.label; lines.push(l); }
      else if (twin.len === l.len) l.vel.forEach((v, i) => { if (v > twin.vel[i]) twin.vel[i] = v; });
    } else lines.push(l);
  });
  sortLinesKeep(lines, saved.lines);
  return { v: 2, bars: saved.bars, res: saved.res, lines: lines.length ? lines : defaultLines(instId, n) };
}
// Nettoyage d'un motif rangé dans un clip (fichier projet)
export function sanitizePattern(x) {
  try {
    if (!x || typeof x !== 'object' || ![1, 2, 4].includes(x.bars) || !RESOLUTIONS.some(r => r.res === x.res) || !Array.isArray(x.lines) || x.lines.length > 32) return undefined;
    const num = (v, a, b, d) => (typeof v === 'number' && isFinite(v) ? Math.max(a, Math.min(b, v)) : d);
    const out = { v: 2, bars: x.bars, res: x.res, sig: String(x.sig || '').slice(0, 40), opts: {} };
    const o = x.opts || {};
    out.opts = { swing: num(o.swing, 0, 1, 0), human: num(o.human, 0, 1, 0), vary: [0, 2, 4].includes(o.vary) ? o.vary : 0, fill: [0, 2, 4, 8].includes(o.fill) ? o.fill : 0, fillLen: [1, 2].includes(o.fillLen) ? o.fillLen : 1, crash: o.crash !== false };
    out.lines = x.lines.slice(0, 32).map(l => {
      const src = l.src || {};
      const kinds = ['hit', 'note', 'bass', 'chord', 'top', 'arp'];
      if (!kinds.includes(src.kind)) throw new Error('src');
      const L = Math.min(512, (l.vel || []).length);
      return { role: String(l.role || 'perc').slice(0, 12), roles: Array.isArray(l.roles) ? l.roles.slice(0, 8).map(r => String(r).slice(0, 12)) : undefined, label: String(l.label || '').slice(0, 40),
        src: src.kind === 'hit' || src.kind === 'note' ? { kind: src.kind, midi: Math.round(num(src.midi, 0, 127, 60)) } : { kind: src.kind, oct: Math.round(num(src.oct, -2, 2, 0)) },
        vol: num(l.vol, 0, 1.5, 1), nudge: num(l.nudge, -60, 60, 0), len: Math.round(num(l.len, 0, 512, 0)), gate: num(l.gate, 0.1, 1.5, 0.88), mute: !!l.mute,
        vel: Array.from({ length: L }, (_, i) => num(l.vel[i], 0, 1, 0)),
        ...(Array.isArray(l.prob) ? { prob: Array.from({ length: L }, (_, i) => num(l.prob[i], 0, 1, 1)) } : {}),
        ...(Array.isArray(l.rat) ? { rat: Array.from({ length: L }, (_, i) => Math.round(num(l.rat[i], 1, 4, 1))) } : {}) };
    });
    return out;
  } catch (e) { return undefined; }
}

// ---------- Changer la taille du motif ----------
// Change la longueur (mesures) : les mesures ajoutées reprennent les premières
export function setBars(p, bars) {
  const q = clone(p), spb = stepsPerBar(q.res), n = spb * bars, old = spb * q.bars;
  q.lines.forEach(l => {
    const rs = arr => arr && Array.from({ length: n }, (_, i) => arr[i % old]);
    l.vel = rs(l.vel); if (l.prob) l.prob = rs(l.prob); if (l.rat) l.rat = rs(l.rat);
  });
  q.bars = bars;
  return q;
}
// Change la résolution : chaque coup va au pas le plus proche (en temps)
export function setResolution(p, res) {
  const q = clone(p), oldN = totalSteps(p), n = stepsPerBar(res) * p.bars, f = res / p.res;
  q.res = res;
  q.lines.forEach(l => {
    const vel = new Array(n).fill(0), prob = l.prob ? new Array(n).fill(1) : null, rat = l.rat ? new Array(n).fill(1) : null;
    for (let i = 0; i < oldN; i++) {
      if (!l.vel[i]) continue;
      const j = Math.round(i * f);
      if (j >= n) continue;
      if (l.vel[i] > vel[j]) { vel[j] = l.vel[i]; if (prob) prob[j] = l.prob[i]; if (rat) rat[j] = l.rat[i]; }
    }
    l.vel = vel; if (prob) l.prob = prob; if (rat) l.rat = rat;
    if (l.len) l.len = Math.max(1, Math.round(l.len * f));
  });
  return q;
}
export function copyFirstBar(p) {
  const q = clone(p), spb = stepsPerBar(q.res), n = totalSteps(q);
  q.lines.forEach(l => ['vel', 'prob', 'rat'].forEach(k => { if (l[k]) for (let i = spb; i < n; i++) l[k][i] = l[k][i % spb]; }));
  return q;
}
export function shiftLine(l, d) {
  ['vel', 'prob', 'rat'].forEach(k => {
    if (!l[k]) return;
    const L = l.len || l[k].length, c = l[k].slice(0, L);
    for (let i = 0; i < L; i++) l[k][(i + d + L * 4) % L] = c[i];
  });
}
// Remplissages rapides d'une ligne
export function fillLine(l, how, p, seed = 1) {
  const n = l.len || totalSteps(p), g = groupSize(p.res), R = rand(seed);
  for (let i = 0; i < l.vel.length; i++) {
    if (i >= n) { l.vel[i] = 0; continue; }
    if (how === 'temps') l.vel[i] = i % g === 0 ? (i % (g * 2) === 0 ? LEVELS.fort : LEVELS.normal) : 0;
    else if (how === 'contre') l.vel[i] = g % 2 === 0 && i % g === g / 2 ? LEVELS.normal : 0;
    else if (how === 'tous') l.vel[i] = i % g === 0 ? LEVELS.fort : LEVELS.normal;
    else if (how === 'hasard') l.vel[i] = i % g === 0 ? (R() < 0.6 ? LEVELS.normal : 0) : (R() < 0.28 ? (R() < 0.5 ? LEVELS.leger : LEVELS.normal) : 0);
    else l.vel[i] = 0;
  }
}

// ---------- Générateurs ----------
function rand(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
export function euclid(k, n, rot = 0) {
  const out = new Array(n).fill(0);
  if (k <= 0 || n <= 0) return out;
  if (k >= n) return out.fill(1);
  for (let i = 0; i < n; i++) if (i === 0 || Math.floor((i * k) / n) !== Math.floor(((i - 1) * k) / n)) out[i] = 1;
  const r = ((rot % n) + n) % n;
  return out.map((_, i) => out[(i - r + n) % n]);
}
// Coups répartis au mieux sur la ligne (sa longueur propre, sinon une mesure répétée)
export function setEuclid(l, p, k, rot = 0) {
  const n = l.len || stepsPerBar(p.res), e = euclid(k, n, rot), r = ((rot % n) + n) % n;
  for (let i = 0; i < l.vel.length; i++) l.vel[i] = e[i % n] ? (i % n === r ? LEVELS.fort : LEVELS.normal) : 0;
}
export function lineCount(l, p) { const n = l.len || stepsPerBar(p.res); return l.vel.slice(0, n).filter(Boolean).length; }

// Variante légère : quelques notes ajoutées, déplacées ou retirées ; temps forts et accents gardés
export function vary(p, seed = 1, amount = 1) {
  const R = rand(seed * 7919 + 13), spb = stepsPerBar(p.res), g = groupSize(p.res);
  const q = clone(p);
  q.lines.forEach(l => {
    const c = l.vel, role = l.role;
    if (l.len || !c.some(Boolean) || /crash/.test(role)) return;
    const changes = Math.max(1, Math.round((1 + R() * 2) * amount));
    for (let t = 0; t < changes; t++) {
      const i = Math.floor(R() * c.length), strong = (i % spb) % g === 0;
      if ((strong && c[i]) || c[i] >= 0.85) continue;
      const half = g % 2 === 0 && (i % spb) % (g / 2) === 0;
      if (/hat|high|ride|open|perc|tomH/.test(role)) c[i] = c[i] ? (R() < 0.5 ? 0 : LEVELS.leger) : (half ? LEVELS.normal : LEVELS.leger);
      else if (/snare|mid|clap/.test(role)) c[i] = c[i] ? (c[i] < 0.5 ? 0 : c[i]) : LEVELS.leger;
      else if (/kick|low|tomL/.test(role)) {
        if (c[i] && !strong) { const j = (i + (R() < 0.5 ? -1 : 1) * Math.max(1, g / 2) + c.length) % c.length; if (!c[j]) { c[j] = c[i]; c[i] = 0; } }
        else if (!c[i] && half) c[i] = LEVELS.normal;
      } else if (!c[i]) c[i] = LEVELS.leger;
    }
  });
  return q;
}

// Roulement sur la fin d'une mesure du motif : « beats » temps (1 ou 2) de caisse claire et de toms
export function withFill(p, bar = p.bars - 1, seed = 1, beats = 1) {
  const spb = stepsPerBar(p.res), g = groupSize(p.res), len = Math.min(spb, g * beats), from = bar * spb + spb - len;
  const q = clone(p);
  const ok = q.lines.filter(l => !l.len && !l.mute);
  const by = r => ok.find(l => l.role === r) || ok.find(l => rolesOf(l).includes(r));
  const snare = by('snare') || by('mid') || ok.find(l => !/crash/.test(l.role)) || ok[0];
  if (!snare) return q;
  const tomH = ok.find(l => l.role === 'tomH'), tomL = ok.find(l => l.role === 'tomL');
  ok.filter(l => /hat|open|ride|high|perc/.test(l.role) && l !== snare).forEach(l => { for (let i = from; i < from + len; i++) l.vel[i] = 0; });
  const R = rand(seed + 5), dense = R() < 0.5 && len / g < 2;
  for (let i = 0; i < len; i++) {
    if (len > g && i < len - g && i % Math.max(1, g / 2)) continue;  // 1er temps d'un roulement de 2 : plus aéré
    if (!dense && g >= 4 && i % 2 && i < len - g / 2) continue;
    const at = from + i, last = i === len - 1, v = last ? LEVELS.fort : i < len / 2 ? LEVELS.leger : LEVELS.normal;
    let l = snare;
    if (tomH && tomL) l = i < len / 3 ? snare : i < (2 * len) / 3 ? tomH : tomL;
    else if (tomH || tomL) l = i < len / 2 ? snare : (tomH || tomL);
    if (l !== snare && snare.vel[at] && snare.vel[at] < 0.5) snare.vel[at] = 0;
    l.vel[at] = Math.max(l.vel[at], v);
  }
  return q;
}

// Surprends-moi : un rythme neuf sur les lignes actuelles, cohérent avec la mesure
export function surprise(p, seed = Date.now(), density = 0.5) {
  const R = rand(seed), spb = stepsPerBar(p.res), g = groupSize(p.res), beats = spb / g;
  const q = clone(p);
  q.lines.forEach(l => { l.vel.fill(0); delete l.prob; delete l.rat; l.len = 0; });
  const ls = q.lines.filter(l => !l.mute);
  const by = r => ls.find(l => l.role === r) || ls.find(l => rolesOf(l).includes(r));
  const kick = by('kick'), snare = by('snare') || by('mid'), hat = by('hat') || by('high'), perc = ls.find(l => l.role === 'perc' || l.role === 'tomH');
  const set = (l, i, v) => { if (l && !l.vel[i]) l.vel[i] = v; };
  const half = Math.max(1, Math.round(g / 2));
  if (kick) {
    set(kick, 0, LEVELS.fort);
    for (let i = half; i < spb; i += half) if (R() < 0.18 + density * 0.25 && !(snare && snare !== kick && i % (g * 2) === g)) set(kick, i, R() < 0.25 ? LEVELS.leger : LEVELS.normal);
  }
  if (snare) {
    let back = [];
    for (let b = 1; b < beats; b += 2) back.push(b);
    if (meterKind() === '3') back = [1, 2];
    else if (beats >= 4 && R() < 0.22) back = [Math.floor(beats / 2)];
    back.forEach(b => set(snare, b * g, snare === kick ? LEVELS.normal : LEVELS.fort));
    for (let i = 1; i < spb; i++) if (R() < density * 0.08) set(snare, i, LEVELS.leger);
  }
  if (hat && hat !== kick && hat !== snare) {
    const fine = R() < density * 0.6, step = fine ? 1 : half;
    for (let i = 0; i < spb; i += step) set(hat, i, i % g === 0 ? LEVELS.normal : fine && i % half ? LEVELS.leger : LEVELS.normal);
    if (R() < 0.3) for (let i = 0; i < spb; i++) if (R() < 0.15) hat.vel[i] = 0;
  }
  if (perc && perc !== kick && perc !== snare && perc !== hat) {
    const k = 3 + Math.floor(R() * Math.min(5, spb / 2 - 2)), rot = Math.floor(R() * spb);
    euclid(k, spb, rot).forEach((v, i) => { if (v) perc.vel[i] = R() < 0.3 ? LEVELS.leger : LEVELS.normal; });
  }
  return setBars({ ...q, bars: 1, lines: q.lines.map(l => ({ ...l, vel: l.vel.slice(0, spb) })) }, p.bars);
}

// ---------- Notes ----------
function fitPc(pc, lo, hi) { let m = lo + ((pc - lo) % 12 + 12) % 12; while (m > hi) m -= 12; return m; }
export function harmonyAt(song, keyId, beat, instId) {
  let ch = song && song.chords && song.chords.length ? chordAt(song, keyId, beat) : null;
  if (!ch) { const key = getKey(keyId), t = tonicPc(key); ch = { rootPc: t, pcs: [t, (t + (key.mode === 'maj' ? 4 : 3)) % 12, (t + 7) % 12] }; }
  return voiceChord(ch, instId);
}
// Notes d'un accord ({ rootPc, bassPc?, pcs }) placées dans la tessiture de l'instrument
export function voiceChord(ch, instId) {
  const I = inst(instId) || inst('piano');
  const [lo, hi] = I.comfort;
  const root = ch.bassPc ?? ch.rootPc;
  const bass = fitPc(root, lo, Math.min(hi, lo + 11));
  const mid = Math.round((lo + hi) / 2);
  const pcs = [...new Set(ch.pcs)];
  const chord = pcs.map(p => fitPc(p, mid - 5, mid + 6)).sort((a, b) => a - b);
  let top = fitPc(pcs[Math.min(2, pcs.length - 1)], Math.max(lo, chord[chord.length - 1] + 1), hi + 12);
  if (top > hi) top -= 12;
  return { bass, chord, top, arp: chord };
}
const anyActive = p => p.lines.some(l => l.solo && !l.mute);
export const audible = (p, l) => !l.mute && (!anyActive(p) || l.solo);

// Notes d'une ligne au pas absolu « abs » (compté depuis le début de l'écriture ou de l'écoute).
// Renvoie [{ t (temps en noires, relatif au début), d, m, v }]
export function lineNotesAt(p, l, abs, ctx) {
  const n = totalSteps(p), L = l.len || n, idx = l.len ? abs % L : abs % n;
  const v0 = l.vel[idx];
  if (!v0) return [];
  const R = ctx.R;
  const prob = l.prob ? l.prob[idx] ?? 1 : 1;
  if (prob < 1 && R() >= prob) return [];
  const res = p.res, step = 1 / res;
  let t = abs * step;
  // swing (mesures binaires) : contretemps de croche ou de double croche retardés, jusqu'au triolet
  if (ctx.swing && !ternary() && res % 2 === 0) {
    const f = Math.round(((t % 1) + 1) % 1 * 1000) / 1000;
    if (ctx.fine) { if (f === 0.25 || f === 0.75) t += ctx.swing / 12; }
    else if (f === 0.5) t += ctx.swing / 6;
  }
  t += (l.nudge || 0) / 1000 * (ctx.bpm / 60);
  let vel = Math.min(1, v0 * (l.vol ?? 1));
  if (ctx.human) { t += (R() - 0.5) * 0.06 * ctx.human; vel = Math.min(1, Math.max(0.15, vel + (R() - 0.5) * 0.2 * ctx.human)); }
  t = Math.max(0, t);
  const rat = l.rat ? l.rat[idx] || 1 : 1;
  const src = l.src;
  let ms;
  if (src.kind === 'hit' || src.kind === 'note') ms = [src.midi];
  else {
    const h = ctx.harm(abs * step), o = (src.oct || 0) * 12;
    if (src.kind === 'bass') ms = [h.bass + o];
    else if (src.kind === 'top') ms = [h.top + o];
    else if (src.kind === 'chord') ms = h.chord.map(m => m + o);
    else { ctx.arp = ctx.arp || {}; const k = ctx.arp[l.id] = ((ctx.arp[l.id] ?? -1) + 1); ms = [h.arp[k % h.arp.length] + o + 12 * (Math.floor(k / h.arp.length) % 2)]; }
  }
  // durée : un pas pour une frappe ; pour un instrument mélodique, jusqu'au prochain coup de la ligne
  let d;
  if (src.kind === 'hit') d = l.role && /crash/.test(l.role) ? Math.max(step, 2) : step * 0.9;
  else {
    let j = 1; while (j < L && !l.vel[(idx + j) % L]) j++;
    d = Math.min(4, j * step) * (l.gate || 0.88);
  }
  const out = [];
  for (let r = 0; r < rat; r++) {
    const dt = r * step / rat, vr = vel * Math.pow(0.86, r);
    ms.forEach(m => { if (m >= 0 && m <= 127) out.push({ t: t + dt, d: Math.max(0.03, rat > 1 ? Math.min(d, step / rat) : d), m, v: vr }); });
  }
  return out;
}
// Le contretemps de double croche est-il utilisé ? (choisit le swing de croche ou de double)
export const fineSwing = p => p.res % 4 === 0 && p.lines.some(l => l.vel.some((v, i) => v && (i * 4 / p.res) % 2 === 1));

// Toutes les notes à écrire. opts : { bars, swing, human, vary (0|2|4), fill (0|2|4|8), fillLen, crash, seed, song, keyId, startBeat, bpm, instId }
export function patternEvents(p, opts) {
  const spb = stepsPerBar(p.res), bars = opts.bars || p.bars;
  const R = rand((opts.seed || 1) * 31 + 7);
  const hcache = new Map();
  const ctx = { R, swing: opts.swing || 0, fine: fineSwing(p), human: opts.human || 0, bpm: opts.bpm || 100,
    harm: b => { const bar = Math.floor(b / BEATS_PER_BAR); if (!hcache.has(bar)) hcache.set(bar, opts.harm ? opts.harm(bar) : harmonyAt(opts.song, opts.keyId, (opts.startBeat || 0) + bar * BEATS_PER_BAR, opts.instId)); return hcache.get(bar); } };
  const notes = [];
  const crashLine = p.lines.find(l => /crash/.test(l.role) && audible(p, l));
  let afterFill = false;
  for (let b = 0; b < bars; b++) {
    const fillHere = (opts.fill && (b + 1) % opts.fill === 0) || (opts.fillLast && bars > 1 && b === bars - 1);
    let q = p;
    if (opts.vary && b % opts.vary === opts.vary - 1 && !fillHere) q = vary(p, (opts.seed || 1) + b);
    if (fillHere) q = withFill(q, b % p.bars, (opts.seed || 1) + b, opts.fillLen || 1);
    q.lines.forEach((l, li) => {
      if (!audible(q, l)) return;
      for (let i = 0; i < spb; i++) {
        const abs = b * spb + i;
        let got = lineNotesAt(q, l, abs, ctx);
        if (!got.length && (afterFill || (opts.crashStart && b === 0)) && opts.crash !== false && i === 0 && crashLine && l.id === crashLine.id) got = [{ t: b * BEATS_PER_BAR, d: 2, m: l.src.midi, v: Math.min(1, 0.95 * (l.vol ?? 1)) }];
        got.forEach(x => notes.push({ t: Math.round(x.t * 1000) / 1000, d: Math.round(x.d * 1000) / 1000, m: x.m, v: Math.round(x.v * 100) / 100 }));
      }
    });
    afterFill = fillHere;
  }
  return notes.sort((a, b) => a.t - b.t || a.m - b.m);
}

// Signature des notes d'un clip : sert à savoir si le clip a été retouché depuis l'écriture du rythme
export function notesSig(notes) {
  let s = 0; notes.forEach((n, i) => { s = (s * 31 + Math.round(n.t * 96) * 7 + n.m * 13 + Math.round(n.v * 100) + i) % 1000000007; });
  return notes.length + ':' + s;
}

// Écrit le rythme dans la piste : un clip à partir de startBar ; les clips qui débordent de la zone sont coupés
export function writeRhythm(song, keyId, track, p, { startBar, bars, name = 'Rythme', ...opts }) {
  const start = startBar * BEATS_PER_BAR, len = bars * BEATS_PER_BAR;
  const notes = patternEvents(p, { ...opts, bars, song, keyId, startBeat: start, instId: track.inst });
  splitAt({ tracks: [track] }, start, opts.bpm || 100); splitAt({ tracks: [track] }, start + len, opts.bpm || 100);
  track.clips = track.clips.filter(c => !(c.start >= start - 1e-6 && c.start < start + len - 1e-6));
  const clip = newClip(start, len, notes, name);
  // le motif est gardé dans le clip : « Grille rythmique » le rouvre tel quel
  clip.rhythm = { ...packPattern(p), opts: { swing: opts.swing || 0, human: opts.human || 0, vary: opts.vary || 0, fill: opts.fill || 0, fillLen: opts.fillLen || 1, crash: opts.crash !== false }, sig: notesSig(notes) };
  track.clips.push(clip);
  track.clips.sort((a, b) => a.start - b.start);
  if (song.bars < startBar + bars) song.bars = startBar + bars;
  return clip;
}

// Relit un clip comme motif : celui qui y est rangé s'il n'a pas été retouché, sinon d'après ses notes (percussions)
export function patternFromClip(clip, instId) {
  if (clip.rhythm && clip.rhythm.sig === notesSig(clip.notes)) return { pattern: unpackPattern(clip.rhythm, instId), opts: clip.rhythm.opts || {}, exact: true };
  if (isPitched(instId)) return null;
  const bars = Math.max(1, Math.min(4, Math.round(clip.len / BEATS_PER_BAR)));
  const nb = bars === 3 ? 2 : bars;
  const onGrid = r => clip.notes.every(n => Math.abs(n.t * r - Math.round(n.t * r)) < 0.02);
  const res = [4, 3, 6, 8].find(onGrid) || 4;
  const p = { v: 2, bars: nb, res, lines: [] };
  const n = totalSteps(p), choices = soundChoices(instId);
  clip.notes.forEach(nt => {
    const i = Math.round(nt.t * res);
    if (i < 0 || i >= n) return;
    let l = p.lines.find(x => x.src.midi === nt.m);
    if (!l) { const c = choices.find(x => x.src.midi === nt.m) || { src: { kind: 'hit', midi: nt.m }, label: 'Son ' + nt.m, roles: ['perc'] }; l = newLine(c, n); p.lines.push(l); }
    l.vel[i] = Math.max(l.vel[i], nt.v);
  });
  defaultLines(instId, n).forEach(d => { if (!p.lines.some(l => sameSrc(l.src, d.src))) p.lines.push(d); });
  sortLines(p.lines);
  return { pattern: p, opts: {}, exact: false };
}
