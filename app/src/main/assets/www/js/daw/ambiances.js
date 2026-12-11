import {rockPresets} from './rock-presets.js';
import { cinemaPresets, pianoPresets } from '../cinematic.js';
// Presets d'ambiance par instrument : chaque preset règle la couleur de la piste (égaliseur, filtre,
// saturation, envois de réverbération et d'écho, attaque, relâchement, brillance) et parfois la variante
// de son ou le mode de jeu par défaut. Les presets perso sont rangés dans settings.instPresets[instId].
import { inst, artsOf, ART_INFO } from '../instruments.js';
import { TONE_KEYS, signatureFor, adaptAx, describeAx, STYLE_PRESETS, ambiancePlan } from './ambx.js';
import { stageDepthFor, stageZoneWeights } from '../spaces.js';
import { AMB_TRIM } from './ambtrim.js';
import { AMB_BRIGHT } from './ambbright.js';
import { AMB_VARIANT_TRIM } from './ambvariant.js';

export { TONE_KEYS };

export const AMBIANCES = {
  neutre: 'Neutre',
  intime: 'Intime',
  lyrique: 'Lyrique',
  epique: 'Épique',
  heroique: 'Héroïque',
  mystere: 'Mystère',
  sombre: 'Sombre',
  tension: 'Tension',
  horreur: 'Horreur',
  reve: 'Rêve',
  feerie: 'Féerie',
  melancolie: 'Mélancolie',
  lointain: 'Lointain',
  lumineux: 'Lumineux',
  sacre: 'Sacré',
  action: 'Action',
  western: 'Western',
  exotique: 'Voyage',
  aquatique: 'Aquatique',
  scifi: 'Science-fiction',
  nostalgie: 'Vieux film',
  rock: 'Rock',
  style: 'Styles',
};

export function normalizeTone(t) {
  const out = {};
  Object.entries(TONE_KEYS).forEach(([k, m]) => {
    const v = t && typeof t[k] === 'number' && Number.isFinite(t[k]) ? t[k] : m.def;
    out[k] = Math.max(m.min, Math.min(m.max, v));
  });
  return out;
}

export function isNeutralTone(t) {
  if (!t) return true;
  return Object.entries(TONE_KEYS).every(([k, m]) => Math.abs((t[k] ?? m.def) - m.def) < 1e-6);
}

// Groupe de timbre d'un instrument : décide des presets communs
export function toneGroup(I) {
  if (!I) return 'synth';
  const id = I.id;
  if (['saxs', 'saxa', 'saxt', 'saxb'].includes(id)) return 'sax';
  if (['piano', 'pianodroit'].includes(id)) return 'piano';
  if (['orgue', 'harmonium'].includes(id)) return 'organ';
  if (['celesta', 'boite', 'clavecin', 'glock', 'crotales', 'cristal', 'vibra', 'cloches', 'kalimba', 'steel', 'triangle', 'grelots', 'carillon', 'clochesmain', 'arbrecloches', 'glissglock'].includes(id)) return 'shimmer';
  if (['marimba', 'xylo', 'blocs', 'agogo', 'enclume', 'crecelle', 'fouet', 'balafon', 'latines'].includes(id)) return 'wood';
  if (['timp', 'taiko', 'impact', 'cymb', 'cc', 'toms', 'hit', 'tamtam', 'tambourin', 'grossecaisse', 'darbouka', 'tambourcadre'].includes(id)) return 'drums';
  if (I.fam === 'percu') return 'drums';
  if (I.fam === 'rock') {
    if (I.hits || I.drumNames) return 'drums';
    if (/orgue|hammond/.test(id)) return 'organ';
    if (/rhodes|clavinet/.test(id)) return 'piano';
    if (/lead/.test(id)) return 'synth';
    return 'plucked';
  }
  if (I.fam === 'epique') return ['tbfall', 'tbbuzz', 'braam', 'herobrass'].includes(id) ? 'brass' : id === 'epicstrings' ? 'strings' : id === 'epicchoir' ? 'voice' : 'drums';
  if (id === 'dantranh') return 'plucked';
  if (I.fam === 'cordes') return 'strings';
  if (I.fam === 'bois') return 'winds';
  if (I.fam === 'cuivres') return 'brass';
  if (I.fam === 'pincees' || ['koto', 'sitar', 'shamisen', 'cymbalum'].includes(id)) return 'plucked';
  if (I.fam === 'voix') return 'voice';
  if (I.fam === 'synthe') return 'synth';
  if (I.fam === 'rares') return 'rare';
  if (I.fam === 'monde') return ['accordeon', 'bandoneon', 'harmonica'].includes(id) ? 'bellows' : id === 'fiddle' ? 'strings' : 'worldwind';
  return 'synth';
}

const P = (id, nom, amb, aide, tone, extra = {}) => ({ id, nom, amb, aide, tone, ...extra });

// Presets communs à chaque groupe ; {i} est remplacé par le nom de l'instrument
const GROUPS = {
  strings: [
    P('intime', 'Confidence', 'intime', 'Un pupitre réduit, tout près de l\'oreille : chaque frottement d\'archet s\'entend.', { high: -1.5, mid: 1, rev: 0.16, att: 0.3 }, { variant: 'solo' }),
    P('lyrique', 'Chant romantique', 'lyrique', 'Legato ample et chaleureux, les {i} chantent comme chez Tchaïkovski.', { low: 1.5, mid: 2, rev: 0.36, rel: 0.4 }),
    P('epique', 'Grand écran', 'epique', 'Pupitre doublé à l\'octave, large et brillant pour les sommets.', { low: 3, high: 2, rev: 0.42, drive: 0.08 }, { variant: 'epique' }),
    P('mystere', 'Sourdine voilée', 'mystere', 'Les {i} retiennent leur souffle : son feutré, attaque douce.', { cut: 0.62, rev: 0.48, att: 0.6, high: -3 }, { variant: 'sourdine' }),
    P('tension', 'Trémolo nerveux', 'tension', 'Archet frotté très vite, le danger approche.', { high: 3, mid: 1, rev: 0.3 }, { art: 'trem' }),
    P('horreur', 'Grincement', 'horreur', 'Sombre, saturé et lointain : un couloir dans le noir.', { cut: 0.5, drive: 0.28, rev: 0.6, dly: 0.2, low: 2, high: -2 }, { variant: 'sourdine' }),
    P('reve', 'Halo flottant', 'reve', 'Les notes se fondent dans un grand halo, attaque très lente.', { high: 2, rev: 0.72, dly: 0.24, att: 0.9, rel: 0.9 }),
    P('lointain', 'Derrière la colline', 'lointain', 'Comme joués très loin, à travers la brume.', { cut: 0.55, rev: 0.78, low: -4, gain: -2 }),
    P('spiccato', 'Spiccato d\'action', 'action', 'Coups d\'archet courts et rebondis, l\'énergie des musiques d\'action.', { high: 2, mid: 1, rev: 0.26 }, { art: 'stac' }),
    P('malice', 'Pizzicato malicieux', 'lumineux', 'Cordes pincées espiègles : comédie, enquête, pas de loup.', { rev: 0.24, dly: 0.12, high: 1.5 }, { art: 'pizz' }),
    P('nostalgie', 'Vieux film', 'nostalgie', 'Son étroit et chaud d\'une bande des années 40.', { cut: 0.45, drive: 0.22, low: 2, high: -4, rev: 0.3 }),
  ],
  winds: [
    P('intime', 'Souffle proche', 'intime', 'Le micro tout près : on entend l\'air et chaque nuance.', { rev: 0.18, high: 1, mid: 1 }),
    P('pastoral', 'Aube pastorale', 'lumineux', 'Grand air, lumière du matin sur la campagne.', { high: 2, mid: 1.5, rev: 0.36 }),
    P('mystere', 'Voix dans la brume', 'mystere', 'Le {i} sort du brouillard, entouré d\'échos.', { cut: 0.58, rev: 0.56, dly: 0.2, att: 0.5 }),
    P('feerie', 'Conte de fées', 'feerie', 'Scintillant et léger, pour la magie.', { high: 3, rev: 0.6, dly: 0.28 }),
    P('melancolie', 'Mélancolie', 'melancolie', 'Plus sombre et plus lent, une ligne qui pleure.', { low: 2, high: -2.5, rev: 0.46, rel: 0.5, att: 0.3 }),
    P('lointain', 'Écho lointain', 'lointain', 'Un appel au loin, étouffé par la distance.', { cut: 0.5, rev: 0.78, low: -4, gain: -2 }),
    P('sombre', 'Ombre', 'sombre', 'Grave appuyé, aigus coupés : inquiétant.', { low: 3, high: -4.5, cut: 0.6, rev: 0.4 }),
    P('nostalgie', 'Vieux film', 'nostalgie', 'Bande ancienne, chaude et étroite.', { cut: 0.45, drive: 0.2, low: 2, high: -4, rev: 0.28 }),
    P('piquant', 'Notes piquées', 'lumineux', 'Staccato léger et sautillant, comme un scherzo.', { high: 1.5, rev: 0.3 }, { art: 'stac' }),
  ],
  sax: [
    P('noir', 'Film noir', 'mystere', 'Ruelle mouillée, lampadaire et fumée : le saxophone du détective.', { mid: 2, rev: 0.48, dly: 0.16, drive: 0.1 }),
    P('club', 'Club de jazz', 'intime', 'Petite salle, son proche et rond.', { mid: 1, high: 1, rev: 0.2 }),
    P('bolero', 'Boléro', 'lyrique', 'Solo lyrique en salle de concert, comme chez Ravel.', { rev: 0.42, high: 1 }),
    P('rugueux', 'Rugueux', 'action', 'Saturé et mordant, pour une poursuite.', { drive: 0.35, mid: 3, high: 2, rev: 0.22 }),
    P('reve', 'Nuit étoilée', 'reve', 'Grand halo et échos, ville endormie.', { rev: 0.7, dly: 0.3, high: 1, rel: 0.6 }),
    P('nostalgie', 'Vieux film', 'nostalgie', 'Disque 78 tours.', { cut: 0.42, drive: 0.24, low: 2, high: -4, rev: 0.25 }),
  ],
  brass: [
    P('heroique', 'Héroïque', 'heroique', 'Thème du héros : brillant, noble, en avant.', { mid: 2, high: 2.5, rev: 0.4 }),
    P('epique', 'Puissance épique', 'epique', 'Massif et large, toute la section joue fort.', { low: 3, drive: 0.14, rev: 0.48 }, { variant: 'epique' }),
    P('noble', 'Choral noble', 'sacre', 'Rond et solennel, comme un choral dans une église.', { high: -1, rev: 0.55, att: 0.3 }),
    P('sombre', 'Menace', 'sombre', 'Grave et voilé, une armée qui approche.', { low: 3.5, cut: 0.55, rev: 0.45 }),
    P('lointain', 'Appel dans la vallée', 'lointain', 'Sonnerie lointaine entre les montagnes.', { cut: 0.45, rev: 0.82, low: -3, gain: -2 }),
    P('tension', 'Bouché et tendu', 'tension', 'Sourdine nasillarde, aigus pincés.', { high: 3, drive: 0.14, rev: 0.3 }, { variant: 'sourdine' }),
    P('fanfare', 'Fanfare', 'lumineux', 'Attaque franche et éclatante, cérémonie.', { high: 3, att: -0.6, rev: 0.32 }),
    P('marcato', 'Marcato', 'action', 'Notes courtes et accentuées, la marche des héros.', { high: 2, mid: 1.5, rev: 0.32 }, { art: 'stac' }),
    P('braam', 'Braam de bande-annonce', 'action', 'Le grondement cuivré saturé des trailers.', { low: 5, drive: 0.4, rev: 0.6, high: -1 }, { variant: 'epique' }),
  ],
  drums: [
    P('epique', 'Épique', 'epique', 'Gros, grave et saturé : bataille.', { low: 4, drive: 0.16, rev: 0.48 }),
    P('proche', 'Proche et sec', 'intime', 'Sans salle, très précis.', { rev: 0.08, high: 1 }),
    P('cathedrale', 'Cathédrale', 'sacre', 'Chaque coup résonne sous la voûte.', { rev: 0.88, low: 1 }),
    P('tension', 'Tension', 'tension', 'Échos rythmiques qui s\'accumulent.', { dly: 0.36, rev: 0.4, high: 2 }),
    P('action', 'Action', 'action', 'Percutant, compressé, moderne.', { low: 3, high: 2.5, drive: 0.22, rev: 0.3 }),
    P('lointain', 'Tambours lointains', 'lointain', 'Une armée au loin, derrière les collines.', { cut: 0.42, rev: 0.82, low: -2, gain: -2 }),
  ],
  shimmer: [
    P('feerie', 'Poussière d\'étoiles', 'feerie', 'Scintillement magique, échos qui s\'envolent.', { high: 3, rev: 0.62, dly: 0.32 }),
    P('intime', 'Boîte à souvenirs', 'intime', 'Tout près, fragile, presque un murmure.', { rev: 0.2, high: -1, gain: -1 }),
    P('reve', 'Rêve d\'enfant', 'reve', 'Grand halo cotonneux.', { rev: 0.78, dly: 0.25, high: 1, rel: 0.6 }),
    P('horreur', 'Comptine inquiétante', 'horreur', 'Désaccordé, lointain, la chambre d\'enfant la nuit.', { cut: 0.55, drive: 0.15, rev: 0.7, dly: 0.35, high: -2 }),
    P('sacre', 'Lumière sacrée', 'sacre', 'Vaste espace, aigus lumineux.', { rev: 0.88, high: 2 }),
    P('nostalgie', 'Vieux film', 'nostalgie', 'Son étroit et chaud.', { cut: 0.45, drive: 0.18, high: -4, rev: 0.3 }),
  ],
  wood: [
    P('malice', 'Malice', 'lumineux', 'Sec et sautillant : comédie, dessin animé.', { rev: 0.16, high: 2 }),
    P('tension', 'Horloge du suspense', 'tension', 'Chaque coup se répète en écho.', { dly: 0.38, rev: 0.35 }),
    P('exotique', 'Forêt lointaine', 'exotique', 'Ambiance de jungle, espace large.', { rev: 0.55, dly: 0.22, low: 1 }),
    P('reve', 'Gouttes', 'reve', 'Doux et flottant.', { rev: 0.7, dly: 0.28, high: -1, gain: -1 }),
    P('action', 'Rythme d\'action', 'action', 'Percutant et proche.', { high: 2, low: 2, drive: 0.12, rev: 0.18 }),
  ],
  plucked: [
    P('intime', 'Au coin du feu', 'intime', 'Tout près, chaque corde vibre.', { rev: 0.18, mid: 1 }),
    P('reve', 'Rêverie', 'reve', 'Notes qui flottent et se répètent.', { rev: 0.66, dly: 0.3, high: 1.5 }),
    P('western', 'Désert western', 'western', 'Écho de canyon et soleil de plomb.', { dly: 0.36, rev: 0.5, mid: 2, high: 1 }),
    P('exotique', 'Voyage', 'exotique', 'Couleur lointaine et chaude.', { mid: 2, rev: 0.42, dly: 0.18 }),
    P('lointain', 'Souvenir lointain', 'lointain', 'Étouffé par le temps.', { cut: 0.5, rev: 0.72, gain: -2 }),
    P('nostalgie', 'Vieux film', 'nostalgie', 'Disque rayé, son chaud.', { cut: 0.42, drive: 0.22, low: 2, high: -4, rev: 0.25 }),
    P('cristal', 'Cristallin', 'feerie', 'Aigus lumineux et scintillants.', { high: 3.5, rev: 0.5, dly: 0.2 }),
  ],
  piano: [
    P('intime', 'Feutré intime', 'intime', 'Le piano des films intimistes : doux, proche, mécanique audible.', { cut: 0.66, rev: 0.28, high: -2 }, { variant: 'feutre' }),
    P('concert', 'Salle de concert', 'lyrique', 'Grand piano clair dans une belle salle.', { rev: 0.42, high: 1 }, { variant: 'concert' }),
    P('cinema', 'Cinéma ample', 'epique', 'Pédale enfoncée et immense halo.', { rev: 0.72, dly: 0.14, low: 1.5 }, { variant: 'cinema' }),
    P('reve', 'Pluie sur la vitre', 'reve', 'Notes suspendues, échos doux.', { rev: 0.7, dly: 0.3, high: -1, rel: 0.5 }, { variant: 'feutre' }),
    P('horreur', 'Maison vide', 'horreur', 'Piano désaccordé dans une maison abandonnée.', { cut: 0.5, drive: 0.22, rev: 0.75, dly: 0.32 }),
    P('lumineux', 'Lumineux', 'lumineux', 'Brillant et joyeux.', { high: 3, mid: 1, rev: 0.3 }, { variant: 'concert' }),
    P('nostalgie', 'Vieux film', 'nostalgie', 'Piano de bar sur un vieux disque.', { cut: 0.42, drive: 0.25, low: 2, high: -4, rev: 0.22 }),
  ],
  organ: [
    P('sacre', 'Cathédrale', 'sacre', 'Tous les jeux sous une voûte immense.', { rev: 0.88, low: 2 }),
    P('intime', 'Chapelle', 'intime', 'Petit orgue doux et proche.', { rev: 0.35, high: -2, gain: -1 }, { variant: 'doux' }),
    P('horreur', 'Messe noire', 'horreur', 'Saturé et menaçant.', { low: 4, drive: 0.3, rev: 0.7, cut: 0.6 }),
    P('reve', 'Souffle céleste', 'reve', 'Nappe d\'orgue flottante.', { rev: 0.76, dly: 0.22, att: 0.7, rel: 0.7 }, { variant: 'doux' }),
    P('scifi', 'Vaisseau', 'scifi', 'Machine géante, échos métalliques.', { dly: 0.4, rev: 0.65, drive: 0.15, high: 2 }),
  ],
  voice: [
    P('sacre', 'Cathédrale', 'sacre', 'Chœur sous une voûte immense.', { rev: 0.86, att: 0.4 }),
    P('epique', 'Chœur épique', 'epique', 'Puissant et large, bataille finale.', { low: 2, mid: 1.5, drive: 0.1, rev: 0.6 }),
    P('murmure', 'Murmure', 'mystere', 'Bouches fermées, très doux.', { cut: 0.6, rev: 0.5, gain: -1 }, { variant: 'mmm' }),
    P('horreur', 'Voix fantômes', 'horreur', 'Lointain, filtré, avec échos.', { cut: 0.48, rev: 0.75, dly: 0.32, drive: 0.12 }),
    P('reve', 'Anges', 'reve', 'Aérien et lumineux.', { high: 2.5, rev: 0.78, dly: 0.25, att: 0.8 }),
    P('lointain', 'Au loin', 'lointain', 'Un chant qui vient de très loin.', { cut: 0.5, rev: 0.85, low: -3, gain: -2 }),
  ],
  synth: [
    P('atmo', 'Atmosphère', 'reve', 'Grand espace qui respire.', { rev: 0.66, dly: 0.22 }),
    P('sombre', 'Abysses', 'sombre', 'Grave, filtré, menaçant.', { low: 4, cut: 0.45, rev: 0.6 }),
    P('lumineux', 'Aube', 'lumineux', 'Aigus ouverts et clairs.', { high: 3, rev: 0.5 }),
    P('aquatique', 'Sous l\'eau', 'aquatique', 'Filtre fermé et échos ronds.', { cut: 0.38, dly: 0.45, rev: 0.7 }),
    P('tension', 'Tension', 'tension', 'Saturé, échos rapides.', { drive: 0.25, dly: 0.35, high: 2, rev: 0.35 }),
    P('scifi', 'Station spatiale', 'scifi', 'Métallique et immense.', { dly: 0.42, rev: 0.75, high: 2, drive: 0.1 }),
  ],
  worldwind: [
    P('authentique', 'Authentique', 'intime', 'Proche et naturel, comme enregistré sur place.', { rev: 0.16, mid: 1 }),
    P('desert', 'Désert', 'exotique', 'Vent chaud et écho des dunes.', { dly: 0.3, rev: 0.55, mid: 2 }),
    P('montagne', 'Montagne', 'lointain', 'Le son traverse la vallée.', { rev: 0.82, cut: 0.6, gain: -1 }),
    P('rituel', 'Rituel', 'mystere', 'Grave appuyé, grand espace sacré.', { low: 3, rev: 0.65, att: 0.3 }),
    P('reve', 'Méditation', 'reve', 'Lent, flottant, apaisant.', { rev: 0.75, dly: 0.28, rel: 0.6 }),
    P('nostalgie', 'Vieux film', 'nostalgie', 'Enregistrement d\'archive.', { cut: 0.42, drive: 0.2, high: -4, rev: 0.25 }),
  ],
  bellows: [
    P('musette', 'Bal musette', 'lumineux', 'Petite salle animée, son proche.', { rev: 0.22, mid: 1.5 }),
    P('melancolie', 'Mélancolie', 'melancolie', 'Le soir, sur le quai.', { low: 1.5, high: -2, rev: 0.45, rel: 0.4 }),
    P('western', 'Ville fantôme', 'western', 'Seul dans la rue poussiéreuse.', { dly: 0.32, rev: 0.55, cut: 0.7 }),
    P('reve', 'Souvenir', 'reve', 'Lointain et cotonneux.', { rev: 0.72, dly: 0.2, cut: 0.65 }),
    P('nostalgie', 'Vieux film', 'nostalgie', 'Disque d\'avant-guerre.', { cut: 0.4, drive: 0.25, high: -4, low: 2, rev: 0.22 }),
  ],
  rare: [
    P('etrange', 'Étrange', 'mystere', 'Échos qui tournent, espace inconnu.', { dly: 0.4, rev: 0.7 }),
    P('scifi', 'Soucoupe volante', 'scifi', 'Science-fiction des années 50.', { dly: 0.45, rev: 0.66, high: 2, drive: 0.08 }),
    P('fantome', 'Fantôme', 'horreur', 'Filtré, lointain, glaçant.', { cut: 0.5, rev: 0.85, dly: 0.25 }),
    P('proche', 'Proche', 'intime', 'Tout près, chaque détail.', { rev: 0.18 }),
    P('celeste', 'Céleste', 'reve', 'Lumineux et suspendu.', { high: 2.5, rev: 0.78, dly: 0.2, att: 0.4 }),
  ],
};

// Presets signature, propres à un instrument précis
const SIG = {
  vln1: [P('solo', 'Soliste de concert', 'lyrique', 'Un seul violon en avant de l\'orchestre, vibrato expressif.', { mid: 3, high: 1, rev: 0.4 }, { variant: 'solo' }), P('aigu', 'Aigus suspendus', 'tension', 'Notes très hautes, fines et tendues comme un fil.', { high: 4, cut: 0.9, rev: 0.5 }, { variant: 'sourdine' })],
  vln2: [P('soutien', 'Soutien discret', 'intime', 'En retrait pour laisser chanter la mélodie.', { high: -2, gain: -2, rev: 0.3 })],
  vla: [P('ombre', 'Voix de l\'ombre', 'melancolie', 'Le timbre voilé des altos, mis en avant.', { mid: 2.5, high: -1, rev: 0.36 }, { variant: 'solo' })],
  vc: [P('confession', 'Confession', 'melancolie', 'Violoncelle seul, grave et bouleversant.', { low: 2, mid: 2, rev: 0.34 }, { variant: 'solo' }), P('pulsation', 'Pulsation grave', 'action', 'Ostinato percutant des films d\'action.', { low: 3, high: 2, att: -0.8, rev: 0.22 })],
  cb: [P('grondement', 'Grondement', 'sombre', 'La terre tremble sous l\'orchestre.', { low: 5, drive: 0.2, cut: 0.55, rev: 0.3 })],
  fl: [P('oiseau', 'Chant d\'oiseau', 'lumineux', 'Léger et virevoltant.', { high: 3, rev: 0.4, dly: 0.15 }), P('souffle', 'Souffle du monde', 'exotique', 'Beaucoup d\'air, flûte ethnique.', { mid: 2, rev: 0.5 }, { variant: 'aerienne' }), P('flsolo', 'Flûte soliste', 'lyrique', 'Flûte seule au vibrato chantant, très expressive.', { mid: 1, high: 1, rev: 0.45 }, { variant: 'solo' })],
  flalt: [P('nuit', 'Nuit tiède', 'mystere', 'Grave, voilé et sensuel.', { low: 2, high: -1, rev: 0.5 })],
  hb: [P('pastorale', 'Berger', 'lumineux', 'Mélodie champêtre et tendre.', { mid: 2, rev: 0.38 }), P('soliste', 'Hautbois soliste', 'lyrique', 'Un seul hautbois, vibrato tendre, comme au cinéma.', { mid: 1.5, rev: 0.45 }, { variant: 'solo' })],
  ca: [P('nostalgie', 'Nouveau Monde', 'melancolie', 'Le solo nostalgique de Dvořák.', { mid: 1.5, rev: 0.5, rel: 0.4 })],
  cl: [P('klezmer', 'Klezmer', 'exotique', 'Expressive et dansante.', { mid: 2.5, high: 1.5, rev: 0.25 })],
  clb: [P('abime', 'Abîme', 'sombre', 'Grave velouté, mystère profond.', { low: 3, rev: 0.5, cut: 0.7 })],
  bn: [P('comique', 'Basson comique', 'lumineux', 'Staccato espiègle, l\'apprenti sorcier.', { mid: 2, att: -0.6, rev: 0.22 }), P('bnsolo', 'Basson mélancolique', 'melancolie', 'Basson solo, tendre et un peu triste.', { mid: 1.5, rev: 0.42 }, { variant: 'solo' })],
  cbn: [P('ogre', 'Ogre', 'sombre', 'Le plus grave des bois, rugueux.', { low: 4, drive: 0.18, rev: 0.32 })],
  picc: [P('marche', 'Marche militaire', 'heroique', 'Perçant au-dessus de tout l\'orchestre.', { high: 2, rev: 0.32 })],
  flbec: [P('baroque', 'Baroque', 'intime', 'Salon du XVIIᵉ siècle.', { rev: 0.32, mid: 1 }), P('medieval', 'Médiéval', 'exotique', 'Fête au château.', { rev: 0.5, mid: 2 })],
  cor: [P('chasse', 'Cor de chasse', 'heroique', 'Appel noble dans la forêt.', { rev: 0.6, mid: 2 }), P('wagner', 'Wagnérien', 'epique', 'Large et sombre, tout le pupitre.', { low: 3, rev: 0.55 }, { variant: 'epique' })],
  tp: [P('mariachi', 'Mariachi western', 'western', 'Trompette solo dans le désert, comme chez Morricone.', { dly: 0.3, rev: 0.55, mid: 2, high: 2 }), P('jazz', 'Bouchée jazz', 'intime', 'Sourdine, club enfumé.', { rev: 0.25, mid: 2 }, { variant: 'sourdine' }), P('taps', 'Sonnerie aux morts', 'melancolie', 'Seule dans un grand espace.', { rev: 0.75, high: -1 }), P('tpsolo', 'Trompette soliste', 'lyrique', 'Trompette seule au vibrato, l\'hymne qui serre la gorge.', { mid: 1.5, rev: 0.5 }, { variant: 'solo' })],
  tb: [P('fanfare', 'Fanfare grave', 'heroique', 'Puissance noble.', { mid: 2, rev: 0.4 }), P('crooner', 'Trombone chantant', 'intime', 'Trombone solo au vibrato velouté.', { mid: 1.5, rev: 0.4 }, { variant: 'solo' })],
  tu: [P('valse', 'Oompah', 'lumineux', 'Basse sautillante de fanfare.', { att: -0.6, rev: 0.2 })],
  bugle: [P('souvenir', 'Souvenir', 'melancolie', 'Douce sonnerie nostalgique.', { rev: 0.6, high: -1 })],
  euph: [P('kiosque', 'Kiosque à musique', 'lumineux', 'Fanfare du dimanche.', { rev: 0.32, mid: 1.5 })],
  cimb: [P('opera', 'Fosse d\'opéra', 'epique', 'Grave cuivré de Verdi.', { low: 3, rev: 0.45 }), P('trailer', 'Bande-annonce', 'action', 'Saturé et massif.', { low: 5, drive: 0.38, rev: 0.55 })],
  timp: [P('roulement', 'Roulement de tonnerre', 'epique', 'Grondement qui enfle.', { low: 4, rev: 0.6 })],
  taiko: [P('guerre', 'Tambours de guerre', 'action', 'Énergie tribale de bande-annonce.', { low: 5, drive: 0.25, rev: 0.45 })],
  tamtam: [P('apocalypse', 'Apocalypse', 'horreur', 'Le gong de la fin du monde.', { low: 3, rev: 0.85, drive: 0.15 })],
  enclume: [P('forge', 'Forge', 'action', 'Marteau sur l\'enclume, chœur des forgerons.', { rev: 0.35, high: 2 })],
  hit: [P('annees80', 'Années 80', 'nostalgie', 'Le coup d\'orchestre des tubes synthétiques.', { rev: 0.4, dly: 0.2 })],
  piano: [P('satie', 'Gymnopédie', 'melancolie', 'Doux, lent, un peu triste.', { rev: 0.5, high: -2, rel: 0.3 }, { variant: 'feutre' })],
  celesta: [P('dragee', 'Fée Dragée', 'feerie', 'Le célesta de Casse-Noisette.', { rev: 0.5, high: 2 })],
  boite: [P('poupee', 'Poupée hantée', 'horreur', 'La boîte à musique qui joue toute seule.', { cut: 0.6, rev: 0.72, dly: 0.35, drive: 0.12 })],
  clavecin: [P('versailles', 'Versailles', 'intime', 'Salon royal.', { rev: 0.38 }), P('gothique', 'Menuet gothique', 'horreur', 'Château du vampire.', { rev: 0.72, dly: 0.2, low: 2, cut: 0.75 })],
  orgue: [P('toccata', 'Toccata', 'epique', 'Tous les jeux, plein jeu triomphal.', { rev: 0.82, low: 3, high: 2 })],
  choeur: [P('requiem', 'Requiem', 'sacre', 'Dies irae, terrible et immense.', { low: 2, rev: 0.82, drive: 0.08 })],
  pianodroit: [P('salon', 'Salon d\'autrefois', 'nostalgie', 'Le vieux piano de la maison de famille.', { rev: 0.32, high: -1.5, mid: 1 }), P('saloon', 'Saloon', 'western', 'Ragtime poussiéreux au fond du saloon.', { rev: 0.2, mid: 2, high: 1, drive: 0.06 })],
  pianofm: [P('retro', 'Rétro 80', 'nostalgie', 'Chorus et écho, le son des séries des années 80.', { rev: 0.45, dly: 0.25, high: 1 })],
  harpeceltique: [P('legende', 'Légende', 'feerie', 'Un barde raconte au coin du feu.', { rev: 0.5, mid: 1 })],
  clochesmain: [P('noel', 'Nuit de Noël', 'feerie', 'Clochettes dans la neige.', { rev: 0.65, high: 1.5 })],
  latines: [P('fiesta', 'Fiesta', 'lumineux', 'Percussions sèches et dansantes.', { rev: 0.18, high: 1 })],
  hp: [P('cascade', 'Cascade', 'feerie', 'Glissandos et arpèges scintillants.', { high: 2.5, rev: 0.6, dly: 0.2 })],
  guit: [P('espagnole', 'Guitare espagnole', 'exotique', 'Chaleur andalouse.', { mid: 2, rev: 0.3 })],
  guitf: [P('route', 'Sur la route', 'western', 'Grands espaces américains.', { dly: 0.25, rev: 0.45, high: 2 })],
  cbjazz: [P('walking', 'Walking bass', 'intime', 'Club de jazz, contrebasse ronde.', { low: 2, rev: 0.18 }), P('enquete', 'Enquête', 'mystere', 'Suspense feutré.', { low: 2, rev: 0.38, dly: 0.15 })],
  harmonica: [P('cowboy', 'Il était une fois dans l\'Ouest', 'western', 'Plainte solitaire sous le soleil.', { dly: 0.32, rev: 0.6, mid: 2, drive: 0.1 })],
  siffleur: [P('morricone', 'Le Bon, la Brute…', 'western', 'Sifflement héroïque en écho dans le canyon.', { dly: 0.38, rev: 0.6 })],
  accordeon: [P('paris', 'Paris d\'Amélie', 'lumineux', 'Valse musette, Montmartre.', { rev: 0.28, mid: 1 })],
  bandoneon: [P('tango', 'Tango nocturne', 'melancolie', 'Buenos Aires, passion et nostalgie.', { mid: 2, rev: 0.42 })],
  cornemuse: [P('highlands', 'Highlands', 'heroique', 'Les clans descendent des collines.', { rev: 0.7, low: 1 })],
  shakuhachi: [P('zen', 'Jardin zen', 'reve', 'Souffle méditatif, temple dans la brume.', { rev: 0.72, dly: 0.2, mid: 1 })],
  koto: [P('sakura', 'Sakura', 'intime', 'Cerisiers en fleurs.', { rev: 0.42, high: 1 })],
  sitar: [P('transe', 'Transe', 'exotique', 'Résonance hypnotique.', { dly: 0.3, rev: 0.5, mid: 2 })],
  theremine: [P('soucoupe', 'Soucoupe volante', 'scifi', 'Le jour où la Terre s\'arrêta.', { dly: 0.42, rev: 0.7 }), P('noir', 'Hitchcock', 'mystere', 'Vertige et suspense.', { rev: 0.6, mid: 1 })],
  ondes: [P('messiaen', 'Turangalîla', 'sacre', 'Voix céleste et extatique.', { rev: 0.75, high: 1.5 })],
  verre: [P('mozart', 'Pureté', 'feerie', 'Cristal irréel, à la Mozart.', { rev: 0.7, high: 1 })],
  scie: [P('plainte', 'Plainte', 'melancolie', 'Chant fantomatique et tremblant.', { rev: 0.68, dly: 0.2 })],
  waterphone: [P('angoisse', 'Angoisse', 'horreur', 'Le son des films d\'horreur des années 70.', { rev: 0.82, dly: 0.3, low: 1 })],
};

// 3.19.0 : le filtre d'un preset sombre (« cut », 260 Hz × 2^(6,3 × cut), voir cutHz dans audio.js) ne descend pas
// sous le centre de gravité du spectre de l'instrument (ambbright.js) : sous Horreur, des wood-blocks perdaient 27 dB,
// un glockenspiel 17 dB ; le preset reste sombre, l'instrument reste là. Sans effet sur les cordes, les cuivres
// graves, le piano, la harpe, le chœur…
const cutOf = hz => Math.log2(hz / 260) / 6.3;
export function cutFloor(I) {
  const b = I && AMB_BRIGHT[I.id];
  return b ? Math.max(0, Math.min(1, Math.ceil(cutOf(b) * 100) / 100)) : 0;
}
const fitTone = (tone, I) => {
  const f = cutFloor(I);
  return tone && Number.isFinite(tone.cut) && tone.cut < f ? { ...tone, cut: f } : tone;
};
export function presetsFor(instId) {
  const I = inst(instId);
  const name = I ? I.nom.toLowerCase() : 'instrument';
  const styles = STYLE_PRESETS.map(p => ({ id: p.id, nom: p.nom, amb: 'style', aide: p.aide + ' Dans l\'esprit de ' + p.ref + '.', tone: { ...p.tone }, ax: p.ax }));
  const list = [...pianoPresets(I),...cinemaPresets(I), ...(SIG[instId] || []).map(p => ({ ...p, sig: true })), ...(GROUPS[toneGroup(I)] || GROUPS.synth), ...rockPresets(I), ...styles].map(p => ({ ...p, aide: p.aide.replace('{i}', name) }));
  // pas de variante ou de mode de jeu impossible pour cet instrument
  const arts = artsOf(instId);
  const grp = toneGroup(I), trims = AMB_TRIM[grp] || {}, own = AMB_TRIM['@' + instId] || {};
  // 3.18.1 : le mode de jeu que le preset choisit est dit dans son aide (il change bien plus le son que l'égalisation)
  // 3.19.0 : signature de l'ambiance (salle, effets, scène, gestes…) adaptée à l'instrument, décrite dans « desc » ;
  // volume recalé pour sonner aussi fort que Neutre (mesuré : ambtrim.js)
  return list.map(p => {
    const art = p.art && arts.includes(p.art) ? p.art : undefined;
    const ax = p.ax !== undefined ? adaptAx(p.ax, I) : signatureFor(p.amb, I);
    // recalage propre à l'instrument quand il s'écarte de son groupe de timbre, sinon celui du groupe
    const trim = own[p.id] ?? (p.sig ? 0 : trims[p.id] ?? p.trim ?? 0);
    const tone = fitTone(p.tone, I);
    return { ...p, tone, art, ax, trim, desc: describeAx(ax, tone), aide: art && ART_INFO[art] && !/Mode de jeu/.test(p.aide) ? p.aide + ' Mode de jeu : ' + ART_INFO[art].nom.toLowerCase() + '.' : p.aide };
  });
}
// Instruments qui ont des presets signature (recalage du volume : tools/ambiances/calibrate.cjs)
export const sigInstruments = () => Object.keys(SIG);
// 3.19.0 : piste réglée avant la 3.19 (preset sans signature enregistrée) : la signature actuelle de son preset
const legacyAx = new Map();
export function axForTrack(t) {
  if (!t) return null;
  if (t.ax !== undefined) return t.ax;
  if (!t.preset) return null;
  const key = t.inst + '|' + t.preset;
  if (!legacyAx.has(key)) { const p = presetsFor(t.inst).find(x => x.id === t.preset); legacyAx.set(key, p ? p.ax || null : null); }
  return legacyAx.get(key);
}
// Recalage du volume d'un preset (dB, appliqué sur le bus de la piste, après la saturation : vaut pour tous les
// instruments, synthèses comprises) ; piste d'avant la 3.19 : d'après son preset
export function trimFor(instId, presetId) {
  if (!presetId) return 0;
  const I = inst(instId), own = AMB_TRIM['@' + instId] || {}, grp = AMB_TRIM[toneGroup(I)] || {};
  return own[presetId] ?? grp[presetId] ?? 0;
}
export const variantTrimFor = (instId, presetId, variant) => AMB_VARIANT_TRIM[[instId,variant,presetId].join('|')] || 0;
export const trackTrim = t => (Number.isFinite(t && t.trim) ? t.trim : trimFor(t && t.inst, t && t.preset)) + variantTrimFor(t && t.inst,t && t.preset,t && t.variant);
// Piste qui change d'instrument : la signature et le recalage de son preset (et de ses presets de section) sont repris
// pour le nouvel instrument (doublures, bruits de jeu, résonance, scène, volume). Preset propre à l'ancien instrument :
// son égalisation et son recalage restent, sa signature est adaptée au nouvel instrument.
export function refreshAmbiance(t, song = null) {
  if (!t || t.type === 'audio') return t;
  const I = inst(t.inst), list = presetsFor(t.inst);
  const fit = a => {
    if (!a || !a.preset || a.preset === 'neutre' || a.ax === undefined) return;
    const P = list.find(p => p.id === a.preset);
    if (P) { a.ax = P.ax ? JSON.parse(JSON.stringify(P.ax)) : null; a.trim = P.trim || 0; }
    else if (a.ax) a.ax = adaptAx(a.ax, I);
  };
  fit(t);
  ((song && song.sections) || []).forEach(sec => { if (sec.amb && sec.amb[t.id]) fit(sec.amb[t.id]); });
  return t;
}
// A/B : pistes jouées un instant sans leur ambiance (comparaison) ; jamais enregistré dans le projet
export const ambBypass = new Set();
// Plan de l'ambiance d'une piste dans le morceau (sections comprises) : voir ambiancePlan (ambx.js)
const planCache=new Map();
export function trackPlan(song, t, bpb = 4) {
  if (!t || t.type === 'audio' || t.freeze) return { shape: null, segs: [{ from: -Infinity, to: Infinity, tone: null, x: { space: null }, fx: [] }] };
  const tt = { ...t, ax: t.ax === undefined ? axForTrack(t) : t.ax, trim: trackTrim(t) };
  const I=inst(t.inst),key=JSON.stringify([bpb,t.id,t.inst,t.variant,tt.tone,tt.ax,tt.int,tt.preset,tt.trim,ambBypass.has(t.id),(song.sections||[]).map(s=>[s.id,s.start,s.len,s.ambK,s.amb?.[t.id]])]);
  const old=planCache.get(t.id);if(old?.key===key&&old.instrument===I)return old.plan;
  const plan=ambiancePlan(song, tt, { bpb, bypass: ambBypass.has(t.id), depth0: stageDepthFor(I), zonesOf: d => d > 0.02 ? stageZoneWeights(d).map(([z]) => z) : [], sectionTrimOffset: preset => variantTrimFor(t.inst,preset,t.variant) });
  planCache.set(t.id,{key,instrument:I,plan});if(planCache.size>256)planCache.delete(planCache.keys().next().value);return plan;
}

export function neutralPreset() {
  return { id: 'neutre', nom: 'Neutre', amb: 'neutre', aide: 'Le son brut de l\'instrument, sans couleur ajoutée.', tone: {}, ax: null, desc: [] };
}

export function userPresets(settings, instId) {
  return ((settings.instPresets || {})[instId] || []).map(p => ({ ...p, amb: 'perso', user: true, ax: p.ax || null, trim: p.trim || 0, desc: describeAx(p.ax || null, p.tone) }));
}


