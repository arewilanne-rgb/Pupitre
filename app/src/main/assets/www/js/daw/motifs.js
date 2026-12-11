// 3.26.30 : bibliothèque de motifs. Un motif est écrit en notes de l'accord (0 = fondamentale, 1 = tierce, 2 = quinte,
// 3 = fondamentale à l'octave… selon le nombre de notes de l'accord), avec un décalage chromatique éventuel (s).
// Posé sur une piste, il suit les accords du morceau mesure par mesure (sinon l'accord de la tonique) et se place dans
// la zone où l'instrument sonne le mieux. « Mes motifs » : un clip enregistré de la même façon (settings.userMotifs).
// 3.26.32 : 36 motifs (styles nordique, tension, jeu vidéo, romance chinoise…), familles conseillées (fams) et énergie
// (e : 1 calme … 3 fort), et réglages au moment de poser : densité, octave, renversement, nuance, évolution, fin de
// phrase, jeu humain.
import { inst } from '../instruments.js';
import { getKey, chordsOf } from '../theory.js';
import { resolveChord } from './harmony.js';
import { chordAt, BEATS_PER_BAR } from './song.js';

const N = (c, t, d, v = .75, o = 0, s = 0) => ({ c, t, d, v, o, s });
const seq = (cs, step, d = step, acc = null) => cs.map((c, i) => N(c, i * step, d * .92, acc ? acc(i) : (i % (1 / step) === 0 ? .85 : .66)));
const chord = (t, d, v, tones = [0, 1, 2], spread = 0) => tones.map((c, i) => N(c, t + i * spread, d - i * spread, v));
const M = (id, nom, style, role, fams, e, len, notes) => ({ id, nom, style, role, fams, e, len, notes });
export const MOTIFS = [
  // Épique (Zimmer, Balfe)
  M('zimmer16', 'Ostinato en doubles croches', 'Épique', 'Cordes graves, violoncelles', ['cordes', 'epique', 'synthe'], 3, 4, seq([0, 0, 3, 0, 0, 0, 3, 0, 0, 0, 3, 0, 0, 3, 0, 3], .25, .25, i => i % 4 === 0 ? .95 : .62)),
  M('gallop', 'Galop héroïque', 'Épique', 'Cordes, cors', ['cordes', 'cuivres', 'epique'], 3, 4, [0, 1, 2, 3].flatMap(b => { const c = b === 2 ? 2 : 0; return [N(c, b, .45, .9), N(c, b + .5, .22, .65), N(c, b + .75, .22, .7)]; })),
  M('pulse8', 'Pulsation de croches', 'Épique', 'Basses, synthé', ['cordes', 'synthe', 'epique'], 2, 4, seq([0, 0, 0, 0, 0, 0, 2, 2], .5, .5, i => i % 2 ? .6 : .85)),
  M('g332', 'Ostinato 3+3+2', 'Épique', 'Cordes, synthé', ['cordes', 'synthe', 'epique'], 3, 4, [0, .75, 1.5, 2, 2.75, 3.5].map((t, i) => N(i % 3 === 2 ? 2 : 0, t, .4, [.95, .7, .85, .95, .7, .85][i])).concat([.25, .5, 1, 1.25, 2.25, 2.5, 3, 3.25, 3.75].map(t => N(0, t, .2, .55)))),
  M('stabs', 'Accords de cuivres martelés', 'Épique', 'Cors, trombones', ['cuivres', 'epique'], 3, 4, [...chord(0, .45, .95), ...chord(1.5, .45, .85), ...chord(2, 1.9, .95)]),
  M('rise', 'Montée héroïque', 'Épique', 'Cors, violons', ['cuivres', 'cordes'], 3, 8, [N(0, 0, 1, .7), N(1, 1, 1, .75), N(2, 2, 1, .8), N(3, 3, 1, .85), N(4, 4, 3.8, .95)]),
  M('horncall', 'Appel de cors', 'Épique', 'Cors, trombones', ['cuivres', 'epique'], 2, 8, [N(0, 0, 1.5, .8), N(2, 1.5, .5, .75), N(3, 2, 2, .9), N(2, 4, 1, .75), N(1, 5, 1, .7), N(0, 6, 2, .8)]),
  M('fanfare', 'Fanfare héroïque', 'Épique', 'Trompettes, cors', ['cuivres'], 3, 4, [N(0, 0, 1 / 3 * .9, .85), N(0, 1 / 3, 1 / 3 * .9, .7), N(0, 2 / 3, 1 / 3 * .9, .75), N(2, 1, .95, .85), N(3, 2, 1.9, .95)]),
  M('timp', 'Pédale de timbales', 'Épique', 'Timbales', ['percu', 'epique'], 3, 4, [N(0, 0, .9, .9), N(0, 1, .9, .7), N(0, 2, .9, .75), N(0, 3, .2, .6), N(0, 3.25, .2, .65), N(0, 3.5, .2, .72), N(0, 3.75, .2, .8)]),
  // Néo-classique (Richter, Arnalds)
  M('richter', 'Arpège lent qui tourne', 'Néo-classique', 'Piano, harpe', ['claviers', 'pincees'], 1, 4, seq([0, 2, 4, 2, 0, 2, 4, 2], .5, .9, i => i % 4 === 0 ? .7 : .55)),
  M('wide', 'Arpège large 1-5-8-10', 'Néo-classique', 'Piano', ['claviers'], 1, 4, seq([0, 2, 3, 4, 5, 4, 3, 2], .5, 1, i => i === 0 ? .72 : .52)),
  M('breath', 'Tenues qui respirent', 'Néo-classique', 'Cordes, nappe', ['cordes', 'synthe', 'voix'], 1, 4, chord(0, 3.9, .55)),
  M('alberti', 'Basse d’Alberti', 'Néo-classique', 'Piano', ['claviers'], 1, 4, seq([0, 2, 1, 2, 0, 2, 1, 2], .5, .5, i => i % 2 ? .5 : .62)),
  M('ripple', 'Ondulations', 'Néo-classique', 'Piano, harpe', ['claviers', 'pincees'], 1, 4, seq([0, 2, 3, 4, 3, 2, 0, 2, 3, 4, 3, 2, 0, 2, 3, 2], .25, .5, i => i % 4 === 0 ? .6 : .45)),
  M('sparse', 'Notes isolées', 'Néo-classique', 'Piano, célesta', ['claviers'], 1, 4, [N(0, 0, 1.6, .6), N(4, 2, 1, .5), N(2, 3, 1, .48)]),
  M('cello-line', 'Ligne de violoncelle', 'Néo-classique', 'Violoncelle, alto', ['cordes'], 1, 8, [N(0, 0, 2, .65), N(1, 2, 1, .6), N(2, 3, 1, .62), N(3, 4, 3, .7), N(2, 7, 1, .55)]),
  // Féerie (Coker)
  M('harp', 'Cascade de harpe', 'Féerie', 'Harpe, célesta', ['pincees', 'claviers'], 2, 4, seq([0, 1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2, 1, 0, 1], .25, .6, i => i === 0 ? .7 : .5)),
  M('twinkle', 'Scintillement en triolets', 'Féerie', 'Célesta, glockenspiel', ['claviers', 'percu'], 2, 4, seq([5, 4, 3, 5, 4, 3, 5, 4, 3, 6, 5, 4], 1 / 3, 1 / 3, i => i % 3 === 0 ? .62 : .48)),
  M('musicbox', 'Boîte à musique', 'Féerie', 'Célesta, piano aigu', ['claviers'], 1, 4, seq([5, 3, 4, 2, 3, 1, 2, 0], .5, .45, i => i % 2 ? .45 : .58).map(n => ({ ...n, o: 1 }))),
  M('shimmer', 'Frémissement aigu', 'Féerie', 'Violons, flûtes', ['cordes', 'bois'], 1, 4, Array.from({ length: 16 }, (_, i) => N(i % 2 ? 4 : 3, i * .25, .22, .4))),
  // Folk de jeu vidéo (Korb)
  M('folk', 'Picking folk', 'Folk', 'Guitare, mandoline', ['pincees', 'monde'], 2, 4, seq([0, 3, 1, 3, 2, 3, 1, 3], .5, .5, i => i % 2 ? .55 : .75)),
  M('strum', 'Grattage bas-bas-haut', 'Folk', 'Guitare acoustique', ['pincees', 'monde'], 2, 4, [0, 1, 1.5, 2.5, 3, 3.5].flatMap((t, i) => chord(t, i % 2 ? .4 : .9, i % 2 ? .55 : .75, [0, 1, 2, 3], .015))),
  M('banjo', 'Roulement de banjo', 'Folk', 'Banjo, mandoline', ['pincees', 'monde'], 2, 4, seq([0, 2, 3, 0, 2, 3, 0, 2], .5, .4, i => i % 3 === 0 ? .72 : .55)),
  // Nordique / viking
  M('drone', 'Bourdon et quinte', 'Nordique', 'Cordes graves, voix, synthé', ['cordes', 'voix', 'synthe', 'monde'], 1, 8, [N(0, 0, 7.9, .6, -1), N(2, 0, 7.9, .5, -1)]),
  M('warhorn', 'Cor de guerre', 'Nordique', 'Cors, cuivres graves', ['cuivres', 'epique'], 3, 8, [N(0, 0, 3, .95, -1), N(2, 3.5, .45, .8, -1), N(0, 4, 3.8, .95, -1)]),
  M('nordic', 'Danse nordique', 'Nordique', 'Vièle, flûte, violon', ['cordes', 'bois', 'monde'], 2, 4, seq([0, 1, 2, 3, 2, 1, 0, 2, 4, 3, 2, 1], 1 / 3, 1 / 3, i => i % 3 === 0 ? .8 : .58)),
  M('chant', 'Chant de guerre', 'Nordique', 'Chœur d’hommes, tambours', ['voix', 'epique'], 3, 4, [N(0, 0, .9, .9, -1), N(0, 1, .9, .8, -1), N(2, 2, .45, .85, -1), N(2, 2.5, .45, .8, -1), N(3, 3, .9, .95, -1)]),
  // Tension et horreur
  M('semitone', 'Pulsation au demi-ton', 'Tension', 'Cordes graves, piano', ['cordes', 'claviers', 'synthe'], 2, 4, Array.from({ length: 8 }, (_, i) => N(0, i * .5, .45, i % 2 ? .55 : .75, 0, i % 4 === 3 ? 1 : 0))),
  M('cluster', 'Cluster grave', 'Tension', 'Cordes, nappe', ['cordes', 'synthe'], 2, 4, [N(0, 0, 3.9, .55, -1), N(0, 0, 3.9, .5, -1, 1), N(0, 0, 3.9, .45, -1, 2)]),
  M('heartbeat', 'Battement de cœur', 'Tension', 'Grosse caisse, basses', ['percu', 'synthe', 'cordes'], 2, 4, [N(0, 0, .25, .9, -1), N(0, .4, .25, .65, -1), N(0, 2, .25, .9, -1), N(0, 2.4, .25, .65, -1)]),
  M('tremolo', 'Accord frémissant', 'Tension', 'Cordes en trémolo', ['cordes'], 2, 4, [0, .5, 1, 1.5, 2, 2.5, 3, 3.5].flatMap(t => [N(0, t, .45, .5), N(1, t, .45, .45)])),
  // Romance chinoise
  M('cascade', 'Cascade descendante', 'Romance chinoise', 'Guzheng, harpe, piano', ['monde', 'pincees', 'claviers'], 2, 4, seq([7, 6, 5, 4, 3, 2, 1, 0], .25, .5, i => .75 - i * .03).concat([N(2, 2, 1.8, .6)])),
  M('erhu', 'Phrase d’erhu', 'Romance chinoise', 'Erhu, violon, flûte', ['cordes', 'bois', 'monde'], 2, 8, [N(3, 0, 1.5, .7), N(2, 1.5, .5, .6), N(1, 2, 2, .65), N(2, 4, 1, .6), N(0, 5, 3, .7)]),
  M('gliss', 'Glissando de guzheng', 'Romance chinoise', 'Guzheng, harpe', ['monde', 'pincees'], 2, 4, seq([0, 1, 2, 3, 4, 5], 1 / 6, .5, i => .5 + i * .05).concat([N(5, 1, 2.9, .7)])),
  // Jeu vidéo (RPG, combat)
  M('rpgarp', 'Arpège d’aventure', 'Jeu vidéo', 'Harpe, synthé, piano', ['pincees', 'synthe', 'claviers'], 2, 4, seq([0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 4, 3, 2, 1, 2, 3], .25, .25, i => i % 4 === 0 ? .7 : .52)),
  M('boss', 'Ostinato de combat', 'Jeu vidéo', 'Cordes graves, synthé', ['cordes', 'synthe', 'epique'], 3, 4, Array.from({ length: 16 }, (_, i) => N(0, i * .25, .22, i % 4 === 0 ? .95 : .62, -1, [0, 0, 1, 0, 0, 0, 3, 0, 0, 0, 1, 0, 6, 5, 3, 1][i]))),
  // Basses
  M('bass15', 'Basse fondamentale-quinte', 'Basses', 'Contrebasses, violoncelles', ['cordes', 'claviers', 'synthe'], 1, 4, [N(0, 0, 1.9, .8), N(2, 2, 1.9, .7, -1)]),
  M('octbass', 'Basse en octaves', 'Basses', 'Basse, synthé, piano', ['cordes', 'synthe', 'claviers'], 2, 4, seq([0, 3, 0, 3, 0, 3, 0, 3], .5, .45, i => i % 2 ? .6 : .8).map(n => ({ ...n, o: -1 }))),
  M('pedal', 'Pédale tenue', 'Basses', 'Contrebasses, orgue, synthé', ['cordes', 'claviers', 'synthe'], 1, 4, [N(0, 0, 3.95, .7, -1)]),
];
export const MOTIF_STYLES = [...new Set(MOTIFS.map(m => m.style))];

// notes de l'accord en hauteurs relatives montantes depuis la fondamentale (index 3 = fondamentale à l'octave pour une triade)
function tones(chord) {
  const rel = [...new Set(chord.pcs.map(p => ((p - chord.rootPc) % 12 + 12) % 12))].sort((a, b) => a - b);
  return i => rel[((i % rel.length) + rel.length) % rel.length] + 12 * Math.floor(i / rel.length);
}
function chordFor(song, keyId, beat) {
  const c = song.chords?.length ? chordAt(song, keyId, beat) : null;
  if (c) return c;
  const first = chordsOf(getKey(keyId))[0];
  return resolveChord({ id: first.id }, keyId);
}
// motifs conseillés pour un instrument : famille, puis rôle qui cite l'instrument
export function suggestedFor(instId, list = MOTIFS) {
  const I = inst(instId) || {}, name = (I.nom || '').toLowerCase().split(/\s+/)[0] || '#';
  return list.filter(m => (m.fams || []).includes(I.fam) || (m.role || '').toLowerCase().includes(name));
}
export const MOTIF_DEFAULTS = Object.freeze({ density: 1, octave: 0, inversion: 0, dynamic: 'moyenne', shape: 'stable', ending: 'aucune', human: true });
const DYN = { douce: .72, moyenne: 1, forte: 1.2 };
const hash = (a, b) => { let h = 2166136261 ^ Math.round(a * 1000); h = Math.imul(h ^ Math.round(b * 1000), 16777619); h ^= h >>> 13; return ((h >>> 0) % 10000) / 10000 - .5; };
// notes du motif sur [start, start + bars), relatives au début du clip ; octave choisie pour la zone confortable
export function motifNotes(motif, song, keyId, start, bars, instId, options = {}) {
  const o = { ...MOTIF_DEFAULTS, ...options }, B = BEATS_PER_BAR, total = bars * B, I = inst(instId) || {}, zone = I.comfort || I.range || [48, 72];
  // densité : ½ = deux fois plus lent (valeurs doublées), 2 = deux fois plus serré
  const k = o.density > 0 ? 1 / o.density : 1, len = motif.len * k, notes = motif.notes.map(n => ({ ...n, t: n.t * k, d: n.d * k }));
  const raw = [];
  for (let off = 0; off < total - 1e-6; off += len) for (const n of notes) {
    const t = off + n.t; if (t >= total - 1e-6) continue;
    const ch = chordFor(song, keyId, start + t), at = tones(ch);
    raw.push({ rel: ch.rootPc + at(n.c + o.inversion) + n.s + 12 * n.o, t: Math.round(t * 1000) / 1000, d: Math.min(n.d, total - t), v: n.v, c: n.c });
  }
  if (!raw.length) return [];
  // fin de phrase sur la dernière mesure : une tenue (fondamentale et quinte de l'accord) ou un silence (respiration)
  if (o.ending !== 'aucune' && bars >= 2) {
    const last = total - B, keep = raw.filter(r => r.t < (o.ending === 'silence' ? total - B / 2 : last));
    if (o.ending === 'tenue') { const ch = chordFor(song, keyId, start + last), at = tones(ch), low = Math.min(...raw.map(r => r.rel)), base = ch.rootPc + 12 * Math.round((low - ch.rootPc) / 12);
      keep.push({ rel: base + at(o.inversion), t: last, d: B * .95, v: .72 }, { rel: base + at(2 + o.inversion), t: last, d: B * .95, v: .6 }); }
    raw.length = 0; raw.push(...keep);
  }
  // octave : la médiane du motif au centre de la zone confortable, puis le choix de l'utilisateur (±1 octave)
  const med = [...raw].map(r => r.rel).sort((a, b) => a - b)[Math.floor(raw.length / 2)], target = (zone[0] + zone[1]) / 2;
  const base = Math.round((target - med) / 12) * 12 + 12 * o.octave, lo = (I.range || [0, 127])[0], hi = (I.range || [0, 127])[1];
  const dyn = DYN[o.dynamic] || 1;
  return raw.map(r => {
    let m = r.rel + base; while (m < lo) m += 12; while (m > hi) m -= 12;
    const x = total > 0 ? r.t / total : 0, shape = o.shape === 'crescendo' ? .7 + .5 * x : o.shape === 'decrescendo' ? 1.15 - .5 * x : 1;
    // jeu humain : un léger retard (0 à 1/40 de temps), jamais d'avance, pour qu'une note reste dans sa mesure et son accord
    const h = o.human ? hash(r.t, m) : 0, t = r.t + (o.human && r.t > 0 ? (h + .5) * .025 : 0);
    return { m, t: Math.round(t * 1000) / 1000, d: Math.max(.05, r.d), v: Math.max(.08, Math.min(1, r.v * dyn * shape * (1 + h * .12))) };
  }).sort((a, b) => a.t - b.t);
}
// clip → motif personnel (notes rapportées à l'accord de leur mesure)
export function clipToMotif(clip, song, keyId, name, instId = null) {
  const B = BEATS_PER_BAR, len = Math.max(B, Math.ceil(clip.len / B) * B), notes = [];
  for (const n of clip.notes || []) {
    if (n.t >= clip.len) continue;
    const ch = chordFor(song, keyId, clip.start + n.t), at = tones(ch), rel = n.m - ch.rootPc;
    // note de l'accord la plus proche en dessous (ou égale), écart chromatique gardé pour les notes de passage
    let i = Math.floor(rel / 12) * 3 - 3; while (at(i + 1) + ch.rootPc <= n.m) i++;
    notes.push(N(i, n.t, n.d, n.v ?? .75, 0, n.m - (ch.rootPc + at(i))));
  }
  const I = inst(instId);
  return { id: 'u' + Date.now().toString(36), nom: String(name || 'Mon motif').slice(0, 40), style: 'Mes motifs', role: I?.nom || '', fams: I?.fam ? [I.fam] : [], e: 2, len, notes, user: true };
}


