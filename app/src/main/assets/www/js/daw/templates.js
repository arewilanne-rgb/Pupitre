// Modèles de feuille (3.16.1, étendus en 3.17) : des pistes déjà installées et réglées, sans aucune note.
// Chaque modèle reprend l'effectif et les couleurs typiques d'un style de musique de film ou de jeu vidéo ; le
// compositeur de référence n'est cité que comme repère (« dans l'esprit de… ») : aucune œuvre n'est reprise.
import { newTrack, uid } from './song.js';
import { presetFx } from '../fx.js';
import { defaultParams } from '../fxrack.js';
import { presetsFor, normalizeTone, isNeutralTone } from './ambiances.js';
import { TEMPLATE_STYLE } from './ambx.js';
import { AMB_TPL_TRIM } from './ambtpl.js';

const leg = { legato: 'leg' }, port = { legato: 'port' };
const fx = (type, params = {}) => ({ id: uid('fx'), type, on: true, params: { ...defaultParams(type), ...params } });
// [instrument, nom de la piste, réglages de la piste]
export const TEMPLATES = [
  {
    id: 'neoclassique', nom: 'Néo-classique', ref: 'Max Richter, Ólafur Arnalds, Jóhann Jóhannsson',
    aide: 'Piano feutré, cordes de chambre liées (deux pupitres de violoncelles), nappe douce, grande salle feutrée, tempo lent.',
    bpm: 62, keyId: 'Am', fx: 'neoclassique',
    tracks: [['vln1', 'Violons I', { variant: 'chambre', ...leg, vol: 0.72 }], ['vln2', 'Violons II', { variant: 'chambre', ...leg, vol: 0.62 }], ['vla', 'Altos', { variant: 'chambre', ...leg, vol: 0.66 }],
      ['vc', 'Violoncelles I', { variant: 'chambre', ...leg, vol: 0.74 }], ['vc', 'Violoncelles II', { variant: 'chambre', ...leg, vol: 0.6, pan: 0.45 }],
      ['piano', 'Piano', { variant: 'feutre', vol: 0.85, tone: { low: 0, mid: 0, high: -2, cut: 0.8, drive: 0, rev: 0.12, dly: 0, att: 0, rel: 0.3, bright: -0.2, gain: 0 } }], ['nappe', 'Nappe', { variant: 'chaude', vol: 0.4, pan: 0 }]],
  },
  {
    id: 'epique', nom: 'Épopée hybride', ref: 'Hans Zimmer, Lorne Balfe, Junkie XL',
    aide: 'Cordes en ostinato détaché, cuivres héroïques, chœur, basse et pulsation synthétiques, braam, taikos et percussions épiques : bandes-annonces, science-fiction, action.',
    bpm: 100, keyId: 'Dm', fx: 'film',
    tracks: [['vln1', 'Cordes ostinato', { art: 'stac', vol: 0.7 }], ['vc', 'Violoncelles ostinato', { art: 'stac', vol: 0.75 }], ['epicstrings', 'Cordes longues', { ...leg, vol: 0.7 }],
      ['cor', 'Cors', { variant: 'epique', ...leg, vol: 0.75 }], ['herobrass', 'Cuivres héroïques', { variant: 'epique', vol: 0.75 }], ['epicchoir', 'Chœur', { variant: 'aah', ...leg, vol: 0.62 }],
      ['piano', 'Piano', { variant: 'cinema', vol: 0.7 }], ['cin_sub', 'Basse synthé', { vol: 0.7 }], ['cin_pulse', 'Pulsation', { vol: 0.5 }], ['braam', 'Braam', { vol: 0.7 }],
      ['epicperc', 'Percussions épiques', { vol: 0.8 }], ['taiko', 'Taikos', { vol: 0.75 }], ['riser', 'Montée', { vol: 0.55 }]],
  },
  {
    id: 'folkrock', nom: 'Folk-rock de jeu vidéo', ref: 'Darren Korb (Bastion, Transistor, Hades)',
    aide: 'Guitare folk et guitare électrique crunch, basse, batterie, violon folk, cordes pincées méditerranéennes, voix, nappe sombre : western, trip-hop, rock mythologique.',
    bpm: 92, keyId: 'Em', fx: 'folk',
    tracks: [['guitf', 'Guitare folk', { vol: 0.8, pan: -0.35 }], ['guitelec', 'Guitare électrique', { vol: 0.62, pan: 0.35, fx: [fx('amp', { model: 'crunch', gain: 0.5, bass: 1, mid: 1, treble: 1 })] }],
      ['basselec', 'Basse', { vol: 0.8 }], ['batterie', 'Batterie', { vol: 0.8 }], ['fiddle', 'Violon folk', { variant: 'solo', ...port, vol: 0.62, pan: 0.2 }],
      ['cymbalum', 'Cordes pincées (bouzouki)', { vol: 0.62, pan: -0.15 }], ['choeur', 'Voix', { variant: 'ooh', ...leg, vol: 0.6 }],
      ['tambourcadre', 'Tambour sur cadre', { vol: 0.6 }], ['nappe', 'Nappe sombre', { variant: 'sombre', vol: 0.4 }]],
  },
  {
    id: 'feerie', nom: 'Féerie orchestrale', ref: 'Gareth Coker (Ori), Austin Wintory, Kow Otani',
    aide: 'Piano, harpe, célesta, flûte soliste et voix liées, cordes en legato, cors, nappe cristalline et flûte du monde : forêts enchantées, émerveillement, mélancolie lumineuse.',
    bpm: 76, keyId: 'Bm', fx: 'feerie',
    tracks: [['piano', 'Piano', { variant: 'concert', vol: 0.78 }], ['hp', 'Harpe', { vol: 0.72 }], ['celesta', 'Célesta', { variant: 'celesta', vol: 0.55 }],
      ['fl', 'Flûte soliste', { variant: 'solo', ...port, vol: 0.7 }], ['choeur', 'Voix (ooh)', { variant: 'ooh', ...leg, vol: 0.62 }], ['shakuhachi', 'Flûte du monde', { variant: 'aerienne', ...port, vol: 0.55 }],
      ['vln1', 'Violons I', { ...leg, vol: 0.72 }], ['vln2', 'Violons II', { ...leg, vol: 0.62 }], ['vla', 'Altos', { ...leg, vol: 0.64 }], ['vc', 'Violoncelles', { ...leg, vol: 0.7 }],
      ['cb', 'Contrebasses', { ...leg, vol: 0.62 }], ['cor', 'Cors', { variant: 'classique', ...leg, vol: 0.6 }], ['glock', 'Glockenspiel', { variant: 'glock', vol: 0.45 }], ['nappe', 'Nappe cristal', { variant: 'cristal', vol: 0.4 }]],
  },
  {
    id: 'conte', nom: 'Conte animé', ref: 'Joe Hisaishi (films du studio Ghibli)',
    aide: 'Piano au centre, bois chantants, cordes liées, cors, harpe, glockenspiel et accordéon : tendresse, voyage, enfance, valse européenne.',
    bpm: 84, keyId: 'F', fx: 'concert',
    tracks: [['piano', 'Piano', { variant: 'concert', vol: 0.82 }], ['fl', 'Flûte', { ...leg, vol: 0.68 }], ['hb', 'Hautbois', { ...leg, vol: 0.62 }], ['cl', 'Clarinette', { ...leg, vol: 0.6 }],
      ['cor', 'Cors', { variant: 'classique', ...leg, vol: 0.6 }], ['vln1', 'Violons I', { ...leg, vol: 0.74 }], ['vln2', 'Violons II', { ...leg, vol: 0.64 }], ['vla', 'Altos', { ...leg, vol: 0.64 }],
      ['vc', 'Violoncelles', { ...leg, vol: 0.7 }], ['cb', 'Contrebasses', { vol: 0.62 }], ['hp', 'Harpe', { vol: 0.66 }], ['glock', 'Glockenspiel', { variant: 'glock', vol: 0.42 }], ['accordeon', 'Accordéon', { variant: 'doux', ...leg, vol: 0.5 }]],
  },
  {
    id: 'desert', nom: 'Voyage contemplatif', ref: 'Austin Wintory (Journey), Gustavo Santaolalla',
    aide: 'Violoncelle soliste en portamento, harpe, flûte alto aérienne, chœur bouche fermée, cordes en sourdine, cloches et nappe chaude : grands espaces, solitude, élévation.',
    bpm: 68, keyId: 'Dm', fx: 'reve',
    tracks: [['vc', 'Violoncelle soliste', { variant: 'solo', ...port, vol: 0.8 }], ['hp', 'Harpe', { vol: 0.7 }], ['flalt', 'Flûte alto', { variant: 'aerienne', ...leg, vol: 0.62 }],
      ['choeur', 'Chœur (mmm)', { variant: 'mmm', ...leg, vol: 0.55 }], ['vln1', 'Violons en sourdine', { variant: 'sourdine', ...leg, vol: 0.6 }], ['vla', 'Altos', { variant: 'sourdine', ...leg, vol: 0.55 }],
      ['cb', 'Contrebasses', { ...leg, vol: 0.6 }], ['cloches', 'Cloches', { vol: 0.4 }], ['nappe', 'Nappe chaude', { variant: 'chaude', vol: 0.42 }]],
  },
  {
    id: 'saga', nom: 'Saga sombre (série)', ref: 'Ramin Djawadi (Game of Thrones, Westworld)',
    aide: 'Violoncelles en ostinato, violoncelle soliste, cymbalum, cordes graves, cors, chœur, toms de guerre et timbales, anche orientale : intrigues, royaumes, mesure à 3 temps.',
    bpm: 88, keyId: 'Cm', fx: 'film', meter: '3/4',
    tracks: [['vc', 'Violoncelles ostinato', { vol: 0.8 }], ['vc', 'Violoncelle soliste', { variant: 'solo', ...port, vol: 0.75, pan: 0.15 }], ['cymbalum', 'Cymbalum', { vol: 0.62 }],
      ['vln1', 'Violons', { ...leg, vol: 0.66 }], ['vla', 'Altos', { ...leg, vol: 0.62 }], ['cb', 'Contrebasses', { ...leg, vol: 0.66 }], ['cor', 'Cors', { variant: 'epique', ...leg, vol: 0.7 }],
      ['choeur', 'Chœur', { variant: 'aah', ...leg, vol: 0.58 }], ['shehnai', 'Anche orientale', { ...port, vol: 0.55 }], ['wartoms', 'Toms de guerre', { vol: 0.72 }], ['timp', 'Timbales', { vol: 0.72 }], ['piano', 'Piano', { variant: 'cinema', vol: 0.62 }]],
  },
  {
    id: 'rpg', nom: 'Fantaisie héroïque (RPG)', ref: 'Jeremy Soule (Skyrim), Inon Zur, Howard Shore',
    aide: 'Grand chœur, cors, trombones et tuba, cordes liées, bois, harpe, timbales et tambours de guerre dans une salle de pierre : dragons, montagnes, épopée nordique.',
    bpm: 72, keyId: 'Dm', fx: 'cathedrale',
    tracks: [['epicchoir', 'Chœur', { variant: 'aah', ...leg, vol: 0.66 }], ['cor', 'Cors', { variant: 'epique', ...leg, vol: 0.74 }], ['tb', 'Trombones', { variant: 'classique', ...leg, vol: 0.66 }], ['tu', 'Tuba', { ...leg, vol: 0.6 }],
      ['vln1', 'Violons I', { ...leg, vol: 0.72 }], ['vln2', 'Violons II', { ...leg, vol: 0.62 }], ['vla', 'Altos', { ...leg, vol: 0.64 }], ['vc', 'Violoncelles', { ...leg, vol: 0.72 }], ['cb', 'Contrebasses', { ...leg, vol: 0.66 }],
      ['fl', 'Flûte', { ...leg, vol: 0.6 }], ['hb', 'Hautbois', { ...leg, vol: 0.55 }], ['hp', 'Harpe', { vol: 0.62 }], ['timp', 'Timbales', { vol: 0.72 }], ['wartoms', 'Tambours de guerre', { vol: 0.7 }]],
  },
  {
    id: 'guofeng', nom: 'Romance historique chinoise', ref: 'Tigers Sniff the Rose (尚公主) et des génériques de drames historiques chinois',
    aide: 'Cithare (guzheng) en arpèges ondulants, flûte de bambou et violon soliste façon erhu en portamento, piano, cordes liées, harpe, chœur doux, tambours, gong et grande salle : palais, princesse, amour contrarié. Gamme pentatonique de ré (mode yu) installée.',
    bpm: 72, keyId: 'Dm', fx: 'feerie', scale: { id: 'pentamin', root: 2 },
    tracks: [['dantranh', 'Guzheng (cithare)', { vol: 0.78, pan: -0.2 }], ['shakuhachi', 'Dizi / xiao (flûte de bambou)', { variant: 'aerienne', ...port, vol: 0.66, pan: 0.15 }],
      ['vln1', 'Erhu (violon soliste)', { variant: 'solo', ...port, vol: 0.72, pan: 0.1 }], ['piano', 'Piano', { variant: 'cinema', vol: 0.7 }], ['hp', 'Harpe', { vol: 0.58, pan: -0.3 }],
      ['vln1', 'Violons I', { ...leg, vol: 0.68 }], ['vln2', 'Violons II', { ...leg, vol: 0.6 }], ['vla', 'Altos', { ...leg, vol: 0.6 }], ['vc', 'Violoncelles', { ...leg, vol: 0.7 }], ['cb', 'Contrebasses', { ...leg, vol: 0.6 }],
      ['choeur', 'Chœur (ooh)', { variant: 'ooh', ...leg, vol: 0.5 }], ['taiko', 'Tambours (dagu)', { vol: 0.68 }], ['tamtam', 'Gong', { vol: 0.5 }], ['nappe', 'Nappe chaude', { variant: 'chaude', vol: 0.36 }]],
  },
];

export function templateSong(id) {
  const T = TEMPLATES.find(x => x.id === id);
  if (!T) return null;
  // 3.19.0 : chaque modèle installe aussi l'ambiance de son style sur toutes ses pistes (salle, effets, gestes),
  // adaptée à chaque instrument ; un réglage de son propre au modèle (piano feutré…) est gardé
  const style = TEMPLATE_STYLE[T.id];
  const tracks = T.tracks.map(([inst, name, opts], i) => {
    const t = { ...newTrack(inst, name, i), ...JSON.parse(JSON.stringify(opts)) };
    const p = style ? presetsFor(inst).find(x => x.id === style) : null;
    if (p) {
      if (!opts.tone) t.tone = isNeutralTone(p.tone) ? null : normalizeTone(p.tone);
      t.preset = p.id; t.presetName = p.nom; t.ax = p.ax ? JSON.parse(JSON.stringify(p.ax)) : null; t.trim = Math.max(-12, Math.min(18, (p.trim || 0) + (AMB_TPL_TRIM[T.id + ':' + i] || 0)));  // recalage propre à la variante de la piste
      if (opts.tone) t.toneEdited = true;
    }
    return t;
  });
  const song = { v: 1, bars: 32, loop: { on: false, start: 0, end: 16 }, metro: false, grid: 0.5, zoom: 1, chords: [], tracks };
  if (T.meter) song.meter = T.meter;
  if (T.scale) song.scale = { ...T.scale };
  return { song, bpm: T.bpm, keyId: T.keyId, fx: presetFx(T.fx), nom: T.nom };
}


