import {disposeDspNode} from './dsp-dispose.js';
import {STUDIO_EFFECTS} from './fx-studio-catalog.js';
import {createStudioEffect} from './fx-studio.js';
// Effets d'insert empilables, par piste et sur le master : delay, écho à bande, chorus, flanger, phaser,
// trémolo, auto-filtre, saturation, lo-fi, réverbération, compresseur… et la chaîne de mastering
// (égaliseur, compresseurs de bus et multibande, exciteur, bande, image stéréo, limiteur).
// Chaque effet : { input, output, set, stop }.
import { makeIR, prepareRoomIR } from './fx.js';

const DIVS = { '1/2': 2, '1/4': 1, '1/4.': 1.5, '1/4T': 2 / 3, '1/8': 0.5, '1/8.': 0.75, '1/8T': 1 / 3, '1/16': 0.25 };
const pct = v => Math.round(v * 100) + ' %';
const hz = v => (v >= 1000 ? (v / 1000).toFixed(1).replace('.', ',') + ' kHz' : Math.round(v) + ' Hz');
const ms = v => Math.round(v) + ' ms';
const db = v => (v > 0 ? '+' : '') + String(v).replace('.', ',') + ' dB';
const dbLin = d => Math.pow(10, d / 20);
// Le compresseur WebAudio ajoute un gain automatique d'environ (1 / gain à 0 dBFS)^0,6 : facteur qui l'annule
const compMakeupTrim = (threshold, ratio) => dbLin(0.6 * threshold * (1 - 1 / ratio));
// Retard du compresseur WebAudio (anticipation de 6 ms) : le signal direct d'un mélange parallèle doit l'attendre
const COMP_LOOKAHEAD = 0.006;
// Réglage d'un paramètre : valeur directe à la création de l'effet, puis rampes courtes qui se terminent.
// Une automation « setTargetAtTime » ne finit jamais : les filtres recalculaient alors leurs coefficients
// à chaque échantillon, ce qui chargeait le processeur (grésillements sur téléphone avec le mastering).
let instant = false;
// 3.19.0 : changement programmé à l'avance (ambiance d'une section) : le réglage glisse vers sa nouvelle valeur à
// l'instant schedAt (constante de 0,15 s, puis valeur figée : l'automation se termine), sans annuler ce qui est
// programmé avant. Les paramètres touchés sont notés pour pouvoir tout annuler à l'arrêt de la lecture.
let schedAt = null, schedTouched = null;
export function scheduleSet(fx, params, at, touched = null) {
  schedAt = at; schedTouched = touched;
  try { fx.set(params); } finally { schedAt = null; schedTouched = null; }
}
function tgt(param, v, now, tc = 0.02) {
  if (!Number.isFinite(v)) return;
  if (schedAt !== null) {
    try { param.setTargetAtTime(v, schedAt, 0.15); param.setValueAtTime(v, schedAt + 1.05); } catch (_) { /* hors limites */ }
    if (schedTouched) schedTouched.add(param);
    return;
  }
  if (instant) { try { param.cancelScheduledValues(0); } catch (_) { /* rien */ } param.value = v; return; }
  param.cancelScheduledValues(now);
  param.setValueAtTime(param.value, now);
  param.linearRampToValueAtTime(v, now + Math.max(0.005, tc * 3));
}

function lr4(ctx, type, freq) { // filtre Linkwitz-Riley 24 dB/oct (deux Butterworth en série)
  const a = ctx.createBiquadFilter(), b = ctx.createBiquadFilter();
  a.type = b.type = type; a.Q.value = b.Q.value = Math.SQRT1_2; a.frequency.value = b.frequency.value = freq;
  a.connect(b);
  return { input: a, output: b, nodes: [a, b], set: (f, now) => { tgt(a.frequency, f, now, 0.03); tgt(b.frequency, f, now, 0.03); } };
}

// Motifs du gate rythmique : 16 doubles croches (x = son, . = silence), 12 pour les triolets
const GATE_PATTERNS = {
  'croches': 'x.x.x.x.x.x.x.x.', 'doubles': 'xxxxxxxxxxxxxxxx', 'pointé': 'x..x..x.x..x..x.', 'syncopé': 'x.xx.x.xx.xx.x.x',
  'galop': 'x.xxx.xxx.xxx.xx', 'pompe': '..x...x...x...x.', 'trance': 'xx.xx.x.xx.xx.x.', 'triolets': 'x.xx.xx.xx.x',
};
// Catalogue : paramètres { min, max, step, def, fmt } ou { options, def } pour les choix
export const EFFECTS = {
  delay: {
    nom: 'Delay', aide: 'Répétitions calées sur le tempo, en ping-pong gauche-droite si tu veux.',
    params: {
      div: { nom: 'Durée', options: Object.keys(DIVS), def: '1/8.' },
      fb: { nom: 'Répétitions', min: 0, max: 0.9, step: 0.01, def: 0.38, fmt: pct },
      tone: { nom: 'Couleur', min: 800, max: 12000, step: 50, def: 4500, fmt: hz },
      pingpong: { nom: 'Ping-pong', options: ['oui', 'non'], def: 'oui' },
      mix: { nom: 'Dosage', min: 0, max: 1, step: 0.01, def: 0.3, fmt: pct },
    },
  },
  echo: {
    nom: 'Écho à bande', aide: 'Le son chaud et un peu instable des vieux échos à bande : chaque répétition s\'assombrit.',
    params: {
      time: { nom: 'Temps', min: 60, max: 900, step: 5, def: 340, fmt: ms },
      fb: { nom: 'Répétitions', min: 0, max: 0.92, step: 0.01, def: 0.5, fmt: pct },
      wow: { nom: 'Usure de la bande', min: 0, max: 1, step: 0.01, def: 0.35, fmt: pct },
      tone: { nom: 'Couleur', min: 600, max: 8000, step: 50, def: 2600, fmt: hz },
      mix: { nom: 'Dosage', min: 0, max: 1, step: 0.01, def: 0.32, fmt: pct },
    },
  },
  chorus: {
    nom: 'Chorus', aide: 'Double le son avec de légers écarts : plus large, plus soyeux.',
    params: {
      rate: { nom: 'Vitesse', min: 0.05, max: 3, step: 0.01, def: 0.6, fmt: v => v.toFixed(2).replace('.', ',') + ' Hz' },
      depth: { nom: 'Profondeur', min: 0, max: 1, step: 0.01, def: 0.5, fmt: pct },
      mix: { nom: 'Dosage', min: 0, max: 1, step: 0.01, def: 0.45, fmt: pct },
    },
  },
  flanger: {
    nom: 'Flanger', aide: 'Balayage métallique d\'avion à réaction, psychédélique.',
    params: {
      rate: { nom: 'Vitesse', min: 0.02, max: 2, step: 0.01, def: 0.2, fmt: v => v.toFixed(2).replace('.', ',') + ' Hz' },
      depth: { nom: 'Profondeur', min: 0, max: 1, step: 0.01, def: 0.7, fmt: pct },
      fb: { nom: 'Résonance', min: 0, max: 0.9, step: 0.01, def: 0.5, fmt: pct },
      mix: { nom: 'Dosage', min: 0, max: 1, step: 0.01, def: 0.5, fmt: pct },
    },
  },
  phaser: {
    nom: 'Phaser', aide: 'Creux qui tournent dans le spectre, son qui ondule.',
    params: {
      rate: { nom: 'Vitesse', min: 0.02, max: 3, step: 0.01, def: 0.35, fmt: v => v.toFixed(2).replace('.', ',') + ' Hz' },
      depth: { nom: 'Profondeur', min: 0, max: 1, step: 0.01, def: 0.7, fmt: pct },
      fb: { nom: 'Résonance', min: 0, max: 0.85, step: 0.01, def: 0.4, fmt: pct },
      mix: { nom: 'Dosage', min: 0, max: 1, step: 0.01, def: 0.5, fmt: pct },
    },
  },
  tremolo: {
    nom: 'Trémolo', aide: 'Le volume (ou la place gauche-droite) pulse en rythme.',
    params: {
      div: { nom: 'Vitesse', options: ['1/4', '1/8', '1/8T', '1/16', 'libre'], def: '1/8' },
      rate: { nom: 'Vitesse libre', min: 0.5, max: 12, step: 0.1, def: 5, fmt: v => v.toFixed(1).replace('.', ',') + ' Hz' },
      depth: { nom: 'Profondeur', min: 0, max: 1, step: 0.01, def: 0.6, fmt: pct },
      stereo: { nom: 'Mouvement', options: ['volume', 'gauche-droite'], def: 'volume' },
    },
  },
  autofilter: {
    nom: 'Auto-filtre', aide: 'Un filtre qui s\'ouvre et se ferme tout seul : vague, wah, respiration.',
    params: {
      type: { nom: 'Filtre', options: ['passe-bas', 'passe-bande', 'passe-haut'], def: 'passe-bas' },
      freq: { nom: 'Fréquence', min: 120, max: 8000, step: 10, def: 900, fmt: hz },
      depth: { nom: 'Amplitude', min: 0, max: 1, step: 0.01, def: 0.6, fmt: pct },
      rate: { nom: 'Vitesse', min: 0.03, max: 8, step: 0.01, def: 0.5, fmt: v => v.toFixed(2).replace('.', ',') + ' Hz' },
      q: { nom: 'Résonance', min: 0.5, max: 18, step: 0.1, def: 5, fmt: v => v.toFixed(1).replace('.', ',') },
    },
  },
  drive: {
    nom: 'Saturation', aide: 'Chaleur à lampes jusqu\'à la distorsion franche.',
    params: {
      amount: { nom: 'Grain', min: 0, max: 1, step: 0.01, def: 0.4, fmt: pct },
      tone: { nom: 'Couleur', min: 800, max: 16000, step: 50, def: 6000, fmt: hz },
      mix: { nom: 'Dosage', min: 0, max: 1, step: 0.01, def: 1, fmt: pct },
    },
  },
  lofi: {
    nom: 'Lo-fi', aide: 'Son abîmé de vieux jouet ou de jeu vidéo : résolution réduite.',
    params: {
      bits: { nom: 'Résolution', min: 2, max: 12, step: 1, def: 6, fmt: v => Math.round(v) + ' bits' },
      tone: { nom: 'Couleur', min: 600, max: 12000, step: 50, def: 4000, fmt: hz },
      mix: { nom: 'Dosage', min: 0, max: 1, step: 0.01, def: 0.7, fmt: pct },
    },
  },
  reverb: {
    nom: 'Réverbération', aide: 'Une salle rien que pour cette piste : petite pièce ou cathédrale.',
    params: {
      size: { nom: 'Taille', min: 0.3, max: 8, step: 0.1, def: 2.4, fmt: v => v.toFixed(1).replace('.', ',') + ' s' },
      tone: { nom: 'Clarté', min: 0, max: 1, step: 0.01, def: 0.55, fmt: pct },
      pre: { nom: 'Pré-délai', min: 0, max: 200, step: 1, def: 25, fmt: ms },
      mix: { nom: 'Dosage', min: 0, max: 1, step: 0.01, def: 0.35, fmt: pct },
    },
  },
  amp: {
    nom: 'Ampli guitare', aide: 'Un ampli à lampes et son baffle : du son clair au métal. Pour guitares, basses, orgues.',
    params: {
      model: { nom: 'Ampli', options: ['clair', 'crunch', 'lead', 'métal'], def: 'crunch' },
      gain: { nom: 'Gain', min: 0, max: 1, step: 0.01, def: 0.5, fmt: pct },
      bass: { nom: 'Graves', min: -12, max: 12, step: 0.5, def: 2, fmt: v => (v > 0 ? '+' : '') + v + ' dB' },
      mid: { nom: 'Médiums', min: -12, max: 12, step: 0.5, def: 0, fmt: v => (v > 0 ? '+' : '') + v + ' dB' },
      treble: { nom: 'Aigus', min: -12, max: 12, step: 0.5, def: 1, fmt: v => (v > 0 ? '+' : '') + v + ' dB' },
      cab: { nom: 'Baffle', options: ['4x12', '1x12', 'aucun'], def: '4x12' },
      mix: { nom: 'Dosage', min: 0, max: 1, step: 0.01, def: 1, fmt: pct },
    },
  },
  fuzz: {
    nom: 'Fuzz', aide: 'Distorsion écrasée des années 60-70, avec octave en option : riffs rock, basse grasse.',
    params: {
      fuzz: { nom: 'Fuzz', min: 0, max: 1, step: 0.01, def: 0.6, fmt: pct },
      tone: { nom: 'Couleur', min: 600, max: 9000, step: 50, def: 3200, fmt: hz },
      octave: { nom: 'Octave', options: ['non', 'oui'], def: 'non' },
      mix: { nom: 'Dosage', min: 0, max: 1, step: 0.01, def: 1, fmt: pct },
    },
  },
  wah: {
    nom: 'Wah-wah', aide: 'La pédale qui fait « ouah » : balayage automatique calé sur le tempo, funk et rock.',
    params: {
      div: { nom: 'Vitesse', options: ['1/2', '1/4', '1/8', '1/16', 'libre'], def: '1/8' },
      rate: { nom: 'Vitesse libre', min: 0.2, max: 10, step: 0.1, def: 2, fmt: v => v.toFixed(1).replace('.', ',') + ' Hz' },
      low: { nom: 'Talon', min: 200, max: 1200, step: 10, def: 400, fmt: hz },
      high: { nom: 'Pointe', min: 800, max: 4000, step: 10, def: 2200, fmt: hz },
      q: { nom: 'Résonance', min: 1, max: 15, step: 0.1, def: 6, fmt: v => v.toFixed(1).replace('.', ',') },
      mix: { nom: 'Dosage', min: 0, max: 1, step: 0.01, def: 1, fmt: pct },
    },
  },
  eq: {
    nom: 'Égaliseur', aide: 'Quatre bandes pour sculpter le son : enlever la boue, faire briller, couper le grave inutile.',
    params: {
      cut: { nom: 'Coupe-bas', min: 20, max: 400, step: 5, def: 30, fmt: hz },
      low: { nom: 'Graves (100 Hz)', min: -15, max: 15, step: 0.5, def: 0, fmt: v => (v > 0 ? '+' : '') + v + ' dB' },
      lowmid: { nom: 'Bas-médiums (400 Hz)', min: -15, max: 15, step: 0.5, def: 0, fmt: v => (v > 0 ? '+' : '') + v + ' dB' },
      himid: { nom: 'Haut-médiums (2,5 kHz)', min: -15, max: 15, step: 0.5, def: 0, fmt: v => (v > 0 ? '+' : '') + v + ' dB' },
      high: { nom: 'Aigus (8 kHz)', min: -15, max: 15, step: 0.5, def: 0, fmt: v => (v > 0 ? '+' : '') + v + ' dB' },
    },
  },
  limiter: {
    nom: 'Limiteur', aide: 'Plus fort sans jamais dépasser le plafond : idéal en dernier sur le master ou la batterie.',
    params: {
      drive: { nom: 'Gain d\'entrée', min: 0, max: 12, step: 0.5, def: 3, fmt: v => '+' + v + ' dB' },
      ceiling: { nom: 'Plafond', min: -12, max: 0, step: 0.5, def: -1, fmt: v => v + ' dB' },
    },
  },
  autopan: {
    nom: 'Auto-pan', aide: 'Le son se promène de gauche à droite, en rythme ou lentement.',
    params: {
      div: { nom: 'Vitesse', options: ['2/1', '1/1', '1/2', '1/4', '1/8', 'libre'], def: '1/2' },
      rate: { nom: 'Vitesse libre', min: 0.05, max: 8, step: 0.05, def: 0.5, fmt: v => v.toFixed(2).replace('.', ',') + ' Hz' },
      depth: { nom: 'Largeur', min: 0, max: 1, step: 0.01, def: 0.8, fmt: pct },
    },
  },
  ringmod: {
    nom: 'Modulateur en anneau', aide: 'Son métallique de robot ou de cloche étrange : science-fiction, Dalek.',
    params: {
      freq: { nom: 'Fréquence', min: 20, max: 2000, step: 1, def: 180, fmt: hz },
      mix: { nom: 'Dosage', min: 0, max: 1, step: 0.01, def: 0.6, fmt: pct },
    },
  },
  vibrato: {
    nom: 'Vibrato', aide: 'La hauteur ondule légèrement : chanteur, vieille cassette, son qui flotte.',
    params: {
      rate: { nom: 'Vitesse', min: 0.5, max: 10, step: 0.1, def: 5.5, fmt: v => v.toFixed(1).replace('.', ',') + ' Hz' },
      depth: { nom: 'Profondeur', min: 0, max: 1, step: 0.01, def: 0.35, fmt: pct },
    },
  },
  widener: {
    nom: 'Élargisseur stéréo', aide: 'Étale le son sur toute la largeur : guitares en mur, nappes immenses.',
    params: {
      width: { nom: 'Largeur', min: 0, max: 1, step: 0.01, def: 0.7, fmt: pct },
      time: { nom: 'Écart', min: 5, max: 30, step: 1, def: 14, fmt: ms },
    },
  },
  comp: {
    nom: 'Compresseur', aide: 'Resserre la dynamique : plus présent et plus régulier.',
    params: {
      threshold: { nom: 'Seuil', min: -50, max: 0, step: 1, def: -22, fmt: v => v + ' dB' },
      ratio: { nom: 'Taux', min: 1, max: 20, step: 0.5, def: 4, fmt: v => v + ':1' },
      makeup: { nom: 'Gain', min: -12, max: 12, step: 0.5, def: -3, fmt: v => (v > 0 ? '+' : '') + v + ' dB' },
    },
  },
  // ---------- 3.16 ----------
  // 3.26.21 : grand espace à réseau de retards réinjectés (dans l'esprit des réverbérations « massives » des plugins
  // ambient) : de l'écho qui s'étire à la nappe sans fin, modulée, jusqu'au gel du son.
  abyss: {
    nom: 'Espace infini', aide: 'Réverbération et échos immenses qui s’étirent, se modulent et peuvent tenir sans fin : ambient, musique de film, nappes.',
    params: {
      mode: { nom: 'Caractère', options: ['nébuleuse', 'galaxie', 'trou noir', 'écho cosmique', 'cristal'], def: 'nébuleuse' },
      size: { nom: 'Taille', min: 0.25, max: 2, step: 0.01, def: 1, fmt: v => '× ' + v.toFixed(2).replace('.', ',') },
      decay: { nom: 'Durée', min: 0.5, max: 60, step: 0.1, def: 8, fmt: v => v.toFixed(1).replace('.', ',') + ' s' },
      density: { nom: 'Densité', min: 0, max: 1, step: 0.01, def: 0.7, fmt: pct },
      mod: { nom: 'Modulation', min: 0, max: 1, step: 0.01, def: 0.4, fmt: pct },
      rate: { nom: 'Vitesse de modulation', min: 0.05, max: 3, step: 0.01, def: 0.35, fmt: v => v.toFixed(2).replace('.', ',') + ' Hz' },
      tone: { nom: 'Clarté', min: 800, max: 16000, step: 50, def: 7500, fmt: hz },
      lowcut: { nom: 'Coupe-bas', min: 20, max: 800, step: 5, def: 120, fmt: hz },
      width: { nom: 'Largeur', min: 0, max: 1, step: 0.01, def: 0.9, fmt: pct },
      pre: { nom: 'Pré-délai', min: 0, max: 500, step: 1, def: 20, fmt: ms },
      freeze: { nom: 'Gel', options: ['non', 'oui'], def: 'non' },
      mix: { nom: 'Dosage', min: 0, max: 1, step: 0.01, def: 0.35, fmt: pct },
    },
  },
  shimmer: {
    nom: 'Réverbération scintillante', aide: 'Une grande salle dont la queue monte à l\'octave, comme une nappe d\'étoiles : musique de film, ambient, harpe et piano célestes.',
    params: {
      size: { nom: 'Taille', min: 2, max: 10, step: 0.1, def: 5.5, fmt: v => v.toFixed(1).replace('.', ',') + ' s' },
      shimmer: { nom: 'Scintillement', min: 0, max: 0.8, step: 0.01, def: 0.45, fmt: pct },
      interval: { nom: 'Intervalle', options: ['octave', 'quinte', 'deux octaves'], def: 'octave' },
      tone: { nom: 'Clarté', min: 1500, max: 12000, step: 50, def: 6500, fmt: hz },
      pre: { nom: 'Pré-délai', min: 0, max: 200, step: 1, def: 40, fmt: ms },
      mix: { nom: 'Dosage', min: 0, max: 1, step: 0.01, def: 0.4, fmt: pct },
    },
  },
  transient: {
    nom: 'Transitoires', aide: 'Plus ou moins de claquant à l\'attaque, plus ou moins de résonance après : timbales qui claquent, pizzicati nets, piano plus doux.',
    params: {
      attack: { nom: 'Attaque', min: -1, max: 1, step: 0.01, def: 0.4, fmt: v => (v > 0 ? '+' : '') + Math.round(v * 100) + ' %' },
      sustain: { nom: 'Résonance', min: -1, max: 1, step: 0.01, def: 0, fmt: v => (v > 0 ? '+' : '') + Math.round(v * 100) + ' %' },
      gain: { nom: 'Volume', min: -12, max: 6, step: 0.5, def: 0, fmt: db },
    },
  },
  gate: {
    nom: 'Gate rythmique', aide: 'Le son est haché en rythme, calé sur la mesure : nappes et cordes qui pulsent comme dans les musiques de film modernes.',
    params: {
      pattern: { nom: 'Motif', options: Object.keys(GATE_PATTERNS), def: 'croches' },
      depth: { nom: 'Profondeur', min: 0, max: 1, step: 0.01, def: 0.85, fmt: pct },
      smooth: { nom: 'Douceur', min: 1, max: 60, step: 1, def: 8, fmt: ms },
      len: { nom: 'Longueur des notes', min: 0.2, max: 1, step: 0.01, def: 0.7, fmt: pct },
      mix: { nom: 'Dosage', min: 0, max: 1, step: 0.01, def: 1, fmt: pct },
    },
  },
  // ---------- Mastering ----------
  meq: {
    nom: 'Égaliseur de mastering', master: true, aide: 'Retouches douces sur tout le morceau : grave plus rond, médium moins boueux, aigus aérés, balance générale.',
    params: {
      cut: { nom: 'Coupe-bas', min: 15, max: 150, step: 1, def: 25, fmt: hz },
      low: { nom: 'Grave (90 Hz)', min: -6, max: 6, step: 0.5, def: 0, fmt: db },
      mud: { nom: 'Boue (300 Hz)', min: -6, max: 6, step: 0.5, def: 0, fmt: db },
      presence: { nom: 'Présence (3 kHz)', min: -6, max: 6, step: 0.5, def: 0, fmt: db },
      air: { nom: 'Air (12 kHz)', min: -6, max: 6, step: 0.5, def: 0, fmt: db },
      tilt: { nom: 'Balance grave / aigu', min: -4, max: 4, step: 0.5, def: 0, fmt: v => v === 0 ? 'neutre' : v > 0 ? 'aigu +' + v : 'grave +' + -v },
    },
  },
  glue: {
    nom: 'Compresseur de bus', master: true, aide: '« La colle » : tient tout l\'orchestre ensemble, comme une seule masse. 1 à 3 dB de compression suffisent.',
    params: {
      threshold: { nom: 'Seuil', min: -30, max: 0, step: 0.5, def: -12, fmt: v => v + ' dB' },
      ratio: { nom: 'Taux', options: ['1,5:1', '2:1', '4:1', '10:1'], def: '2:1' },
      attack: { nom: 'Attaque', options: ['1 ms', '3 ms', '10 ms', '30 ms'], def: '10 ms' },
      release: { nom: 'Relâchement', options: ['0,1 s', '0,3 s', '0,6 s', '1,2 s'], def: '0,3 s' },
      makeup: { nom: 'Gain', min: 0, max: 12, step: 0.5, def: 1, fmt: v => '+' + v + ' dB' },
      mix: { nom: 'Dosage (parallèle)', min: 0, max: 1, step: 0.01, def: 1, fmt: pct },
    },
  },
  mbcomp: {
    nom: 'Compresseur multibande', master: true, aide: 'Trois compresseurs, un par zone (grave, médium, aigu) : tient les basses sans étouffer les violons.',
    params: {
      xlow: { nom: 'Séparation grave', min: 60, max: 500, step: 5, def: 200, fmt: hz },
      xhigh: { nom: 'Séparation aigu', min: 1500, max: 9000, step: 50, def: 4000, fmt: hz },
      threshold: { nom: 'Seuil', min: -40, max: 0, step: 0.5, def: -20, fmt: v => v + ' dB' },
      ratio: { nom: 'Taux', min: 1, max: 6, step: 0.1, def: 2, fmt: v => v.toFixed(1).replace('.', ',') + ':1' },
      low: { nom: 'Volume du grave', min: -6, max: 6, step: 0.5, def: 0, fmt: db },
      mid: { nom: 'Volume du médium', min: -6, max: 6, step: 0.5, def: 0, fmt: db },
      high: { nom: 'Volume de l\'aigu', min: -6, max: 6, step: 0.5, def: 0, fmt: db },
    },
  },
  exciter: {
    nom: 'Exciteur', master: true, aide: 'Ajoute des harmoniques brillantes dans l\'aigu : plus de détail et d\'éclat sans monter l\'égaliseur.',
    params: {
      freq: { nom: 'À partir de', min: 1500, max: 10000, step: 50, def: 5000, fmt: hz },
      drive: { nom: 'Grain', min: 0, max: 1, step: 0.01, def: 0.5, fmt: pct },
      mix: { nom: 'Dosage', min: 0, max: 1, step: 0.01, def: 0.25, fmt: pct },
    },
  },
  tape: {
    nom: 'Bande magnétique', master: true, aide: 'Le passage sur une bande analogique : saturation douce, grave plus chaud, aigus arrondis.',
    params: {
      drive: { nom: 'Saturation', min: 0, max: 1, step: 0.01, def: 0.3, fmt: pct },
      warmth: { nom: 'Chaleur', min: 0, max: 1, step: 0.01, def: 0.5, fmt: pct },
      mix: { nom: 'Dosage', min: 0, max: 1, step: 0.01, def: 1, fmt: pct },
    },
  },
  imager: {
    nom: 'Image stéréo', master: true, aide: 'Règle la largeur du morceau et garde le grave au centre (indispensable pour les enceintes et le vinyle).',
    params: {
      width: { nom: 'Largeur', min: 0, max: 2, step: 0.01, def: 1.1, fmt: pct },
      mono: { nom: 'Grave au centre sous', min: 0, max: 300, step: 5, def: 120, fmt: v => v < 20 ? 'non' : hz(v) },
    },
  },
  mlimit: {
    nom: 'Limiteur de mastering', master: true, aide: 'Le dernier maillon : monte le volume du morceau et garantit qu\'il ne dépasse jamais le plafond. À placer en dernier.',
    params: {
      gain: { nom: 'Gain', min: -12, max: 18, step: 0.5, def: 4, fmt: db },
      ceiling: { nom: 'Plafond', min: -3, max: 0, step: 0.1, def: -1, fmt: v => v.toFixed(1).replace('.', ',') + ' dB' },
      release: { nom: 'Relâchement', options: ['rapide', 'auto', 'lent'], def: 'auto' },
    },
  },
};
Object.assign(EFFECTS,STUDIO_EFFECTS);

// Effets « mastering » : l'ordre conseillé dans la chaîne
export const MASTER_ORDER = ['meq', 'tape', 'mbcomp', 'glue', 'exciter', 'imager', 'mlimit'];

export function defaultParams(type) {
  const out = {};
  if (!EFFECTS[type]) return out; // effet interne (niveleur de la finition)
  Object.entries(EFFECTS[type].params).forEach(([k, p]) => { out[k] = p.def; });
  return out;
}

function lfo(ctx, rate, amount, target) {
  const o = ctx.createOscillator(); o.frequency.value = rate;
  const g = ctx.createGain(); g.gain.value = amount;
  o.connect(g); g.connect(target); o.start();
  return { o, g };
}
function shaper(amount) {
  const k = 1 + amount * 30, n = 1024, c = new Float32Array(n), norm = Math.tanh(k);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(k * x) / norm; }
  return c;
}
// saturation douce de gain unitaire pour les petits signaux (pas d'emballement dans une boucle de réinjection)
function softClip() {
  const n = 1024, c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(1.3 * x) / 1.3; }
  return c;
}
function crusher(bits) {
  const n = 4096, c = new Float32Array(n), steps = Math.pow(2, Math.round(bits) - 1);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.round(x * steps) / steps; }
  return c;
}

// env : { bpm: () => tempo actuel }
export function createEffect(ctx, type, params, env) {
  if(STUDIO_EFFECTS[type])return createStudioEffect(ctx,type,params,env);
  const P = { ...defaultParams(type), ...(params || {}) };
  const input = ctx.createGain(), output = ctx.createGain();
  const dry = ctx.createGain(), wet = ctx.createGain();
  input.connect(dry); dry.connect(output); wet.connect(output);
  const nodes = [input, output, dry, wet], oscs = [];
  const setMix = m => { const now = ctx.currentTime; tgt(dry.gain, Math.cos(m * Math.PI / 2), now, 0.02); tgt(wet.gain, Math.sin(m * Math.PI / 2) * 1.15, now, 0.02); };
  let set = () => {};
  let retime = () => {};
  // 3.29.38 : réponse de salle d'une réverbération ou d'un shimmer réglés pendant l'écoute : calculée par le fil de
  // calcul des salles, 120 ms après le dernier mouvement (avant : calcul complet sur le fil principal à chaque cran du
  // bouton Taille ou Clarté). Construction de l'effet et rendu hors ligne : calcul immédiat, comme avant.
  let irTimer = null, irGen = 0;
  const loadIR = (conv, size, tone) => {
    if (instant || (typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext)) { conv.buffer = makeIR(ctx, size, tone); return; }
    const gen = ++irGen; clearTimeout(irTimer);
    irTimer = setTimeout(() => { prepareRoomIR(ctx, size, tone).then(buf => { if (gen === irGen && buf) conv.buffer = buf; }, () => { if (gen === irGen) conv.buffer = makeIR(ctx, size, tone); }); }, 120);
  };

  if (type === 'delay') {
    const dl = ctx.createDelay(4), dr = ctx.createDelay(4), fb = ctx.createGain(), lp = ctx.createBiquadFilter(), hp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; hp.type = 'highpass'; hp.frequency.value = 150;
    const pl = ctx.createStereoPanner(), pr = ctx.createStereoPanner();
    input.connect(hp); hp.connect(dl);
    dl.connect(lp); lp.connect(pl); pl.connect(wet);
    lp.connect(dr); dr.connect(pr); pr.connect(wet); dr.connect(fb); fb.connect(dl);
    nodes.push(dl, dr, fb, lp, hp, pl, pr);
    set = p => {
      const t = (DIVS[p.div] || 0.75) * 60 / env.bpm(), now = ctx.currentTime, ping = p.pingpong !== 'non';
      tgt(dl.delayTime, t, now, 0.03); tgt(dr.delayTime, ping ? t : 0.0001, now, 0.03);
      tgt(fb.gain, p.fb, now, 0.02); tgt(lp.frequency, p.tone, now, 0.02);
      pl.pan.value = ping ? -0.8 : 0; pr.pan.value = ping ? 0.8 : 0;
      setMix(p.mix);
    };
    retime = () => set(P);
  } else if (type === 'echo') {
    const d = ctx.createDelay(2), fb = ctx.createGain(), lp = ctx.createBiquadFilter(), hp = ctx.createBiquadFilter(), sat = ctx.createWaveShaper();
    lp.type = 'lowpass'; hp.type = 'highpass'; hp.frequency.value = 220; sat.curve = softClip();
    input.connect(d); d.connect(lp); lp.connect(hp); hp.connect(sat); sat.connect(wet); sat.connect(fb); fb.connect(d);
    const w = lfo(ctx, 0.9, 0, d.delayTime), fl = lfo(ctx, 6.5, 0, d.delayTime);
    oscs.push(w.o, fl.o); nodes.push(d, fb, lp, hp, sat, w.g, fl.g);
    set = p => {
      const now = ctx.currentTime;
      tgt(d.delayTime, p.time / 1000, now, 0.05); tgt(fb.gain, p.fb, now, 0.02);
      tgt(lp.frequency, p.tone, now, 0.02); tgt(w.g.gain, p.wow * 0.004, now, 0.05); tgt(fl.g.gain, p.wow * 0.0004, now, 0.05);
      setMix(p.mix);
    };
  } else if (type === 'chorus') {
    const a = ctx.createDelay(0.1), b = ctx.createDelay(0.1), pa = ctx.createStereoPanner(), pb = ctx.createStereoPanner();
    a.delayTime.value = 0.018; b.delayTime.value = 0.024; pa.pan.value = -0.7; pb.pan.value = 0.7;
    input.connect(a); input.connect(b); a.connect(pa); b.connect(pb); pa.connect(wet); pb.connect(wet);
    const la = lfo(ctx, 0.6, 0, a.delayTime), lb = lfo(ctx, 0.71, 0, b.delayTime);
    oscs.push(la.o, lb.o); nodes.push(a, b, pa, pb, la.g, lb.g);
    set = p => {
      const now = ctx.currentTime;
      tgt(la.o.frequency, p.rate, now, 0.05); tgt(lb.o.frequency, p.rate * 1.17, now, 0.05);
      tgt(la.g.gain, p.depth * 0.006, now, 0.05); tgt(lb.g.gain, p.depth * 0.006, now, 0.05);
      setMix(p.mix);
    };
  } else if (type === 'flanger') {
    const d = ctx.createDelay(0.05), fb = ctx.createGain();
    d.delayTime.value = 0.004;
    input.connect(d); d.connect(wet); d.connect(fb); fb.connect(d);
    const l = lfo(ctx, 0.2, 0, d.delayTime);
    oscs.push(l.o); nodes.push(d, fb, l.g);
    set = p => {
      const now = ctx.currentTime;
      tgt(l.o.frequency, p.rate, now, 0.05); tgt(l.g.gain, p.depth * 0.0035, now, 0.05);
      tgt(fb.gain, p.fb, now, 0.02); setMix(p.mix);
    };
  } else if (type === 'phaser') {
    const stages = [0, 1, 2, 3, 4, 5].map(() => { const f = ctx.createBiquadFilter(); f.type = 'allpass'; f.frequency.value = 900; f.Q.value = 0.7; return f; });
    const fb = ctx.createGain();
    input.connect(stages[0]);
    for (let i = 0; i < stages.length - 1; i++) stages[i].connect(stages[i + 1]);
    const last = stages[stages.length - 1];
    last.connect(wet); last.connect(fb); fb.connect(stages[0]);
    const ls = stages.map(s => lfo(ctx, 0.35, 0, s.frequency));
    ls.forEach(x => { oscs.push(x.o); nodes.push(x.g); });
    nodes.push(...stages, fb);
    set = p => {
      const now = ctx.currentTime;
      ls.forEach(x => { tgt(x.o.frequency, p.rate, now, 0.05); tgt(x.g.gain, p.depth * 750, now, 0.05); });
      tgt(fb.gain, p.fb, now, 0.02); setMix(p.mix);
    };
  } else if (type === 'tremolo') {
    const amp = ctx.createGain(), pan = ctx.createStereoPanner();
    input.disconnect(dry); input.connect(amp); amp.connect(pan); pan.connect(output);
    dry.gain.value = 0; wet.gain.value = 0;
    const la = lfo(ctx, 5, 0, amp.gain), lp = lfo(ctx, 5, 0, pan.pan);
    oscs.push(la.o, lp.o); nodes.push(amp, pan, la.g, lp.g);
    set = p => {
      const now = ctx.currentTime;
      const r = p.div === 'libre' ? p.rate : (1 / ((DIVS[p.div] || 0.5) * 60 / env.bpm()));
      tgt(la.o.frequency, r, now, 0.05); tgt(lp.o.frequency, r, now, 0.05);
      const lr = p.stereo === 'gauche-droite';
      tgt(amp.gain, lr ? 1 : 1 - p.depth / 2, now, 0.02);
      tgt(la.g.gain, lr ? 0 : p.depth / 2, now, 0.05);
      tgt(lp.g.gain, lr ? p.depth : 0, now, 0.05);
    };
    retime = () => set(P);
  } else if (type === 'autofilter') {
    const f = ctx.createBiquadFilter();
    input.disconnect(dry); input.connect(f); f.connect(output); dry.gain.value = 0;
    const l = lfo(ctx, 0.5, 0, f.frequency);
    oscs.push(l.o); nodes.push(f, l.g);
    set = p => {
      const now = ctx.currentTime;
      f.type = p.type === 'passe-bande' ? 'bandpass' : p.type === 'passe-haut' ? 'highpass' : 'lowpass';
      tgt(f.frequency, p.freq, now, 0.03); tgt(f.Q, p.q, now, 0.03);
      tgt(l.o.frequency, p.rate, now, 0.05); tgt(l.g.gain, p.freq * 0.95 * p.depth, now, 0.05);
    };
  } else if (type === 'tremor' || type === 'drift' || type === 'spread') {
    // 3.19.0 (effets internes des ambiances) : frisson du volume, son qui dérive de gauche à droite, image élargie.
    // Le signal est d'abord mis en stéréo (copie du mono sur les deux côtés) : au réglage nul, l'effet est
    // transparent (même volume que sans effet), ce que le trémolo, l'auto-pan et l'élargisseur du rack ne sont pas
    // pour un son mono (−3 dB par le panoramique, ou +3 dB pour deux chemins additionnés).
    const up = ctx.createGain(); up.channelCount = 2; up.channelCountMode = 'explicit'; up.channelInterpretation = 'speakers';
    input.disconnect(dry); dry.gain.value = 0; input.connect(up); nodes.push(up);
    if (type === 'tremor') {
      const amp = ctx.createGain(); up.connect(amp); amp.connect(output); nodes.push(amp);
      const la = lfo(ctx, 5, 0, amp.gain); oscs.push(la.o); nodes.push(la.g);
      set = p => {
        const now = ctx.currentTime, r = p.div === 'libre' ? p.rate : (1 / ((DIVS[p.div] || 0.25) * 60 / env.bpm()));
        tgt(la.o.frequency, r, now, 0.05); tgt(amp.gain, 1 - (p.depth || 0) / 2, now, 0.02); tgt(la.g.gain, (p.depth || 0) / 2, now, 0.05);
      };
      retime = () => set(P);
    } else if (type === 'drift') {
      const pan = ctx.createStereoPanner(); up.connect(pan); pan.connect(output); nodes.push(pan);
      const l = lfo(ctx, 0.06, 0, pan.pan); oscs.push(l.o); nodes.push(l.g);
      set = p => { const now = ctx.currentTime; tgt(l.o.frequency, p.rate || 0.06, now, 0.05); tgt(l.g.gain, p.depth || 0, now, 0.05); };
    } else {
      // côté (différence gauche-droite) = copie retardée : gauche = x − s, droite = x + s
      const d = ctx.createDelay(0.05), neg = ctx.createGain(), pos = ctx.createGain(), merge = ctx.createChannelMerger(2), mono = ctx.createGain();
      mono.channelCount = 1; mono.channelCountMode = 'explicit'; mono.channelInterpretation = 'speakers';
      up.connect(output); input.connect(mono); mono.connect(d); d.connect(neg); d.connect(pos); neg.connect(merge, 0, 0); pos.connect(merge, 0, 1); merge.connect(output);
      nodes.push(d, neg, pos, merge, mono);
      set = p => { const now = ctx.currentTime, w = Math.max(0, Math.min(1, p.width || 0)) * 0.5; tgt(d.delayTime, (p.time || 14) / 1000, now, 0.02); tgt(neg.gain, -w, now, 0.02); tgt(pos.gain, w, now, 0.02); };
    }
  } else if (type === 'breathe') {
    // 3.19.0 (effet interne des ambiances) : un passe-bas qui s'ouvre et se ferme très lentement, mêlé au son direct
    // (amt) : le son « respire » sans devenir un effet de wah. amt 0 = son direct seul, sans aucune coloration.
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.7;
    input.connect(f); f.connect(wet);
    const l = lfo(ctx, 0.08, 0, f.frequency);
    oscs.push(l.o); nodes.push(f, l.g);
    set = p => {
      const now = ctx.currentTime, a = Math.max(0, Math.min(1, p.amt ?? 0.5)), fr = p.freq || 2000;
      tgt(f.frequency, fr, now, 0.05); tgt(l.o.frequency, p.rate || 0.08, now, 0.05); tgt(l.g.gain, fr * 0.8 * (p.depth ?? 0.4), now, 0.05);
      tgt(dry.gain, 1 - a, now, 0.02); tgt(wet.gain, a, now, 0.02);
    };
  } else if (type === 'drive') {
    const pre = ctx.createGain(), sh = ctx.createWaveShaper(), lp = ctx.createBiquadFilter(), post = ctx.createGain();
    sh.oversample = '2x'; lp.type = 'lowpass';
    input.connect(pre); pre.connect(sh); sh.connect(lp); lp.connect(post); post.connect(wet);
    nodes.push(pre, sh, lp, post);
    let amt = -1;
    set = p => {
      if (Math.abs(p.amount - amt) > 0.01) { sh.curve = shaper(p.amount); amt = p.amount; }
      const now = ctx.currentTime;
      tgt(lp.frequency, p.tone, now, 0.02); tgt(post.gain, Math.min(1, 2.2 / (1 + p.amount * 30)), now, 0.02);
      setMix(p.mix);
    };
  } else if (type === 'lofi') {
    const sh = ctx.createWaveShaper(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    input.connect(sh); sh.connect(lp); lp.connect(wet);
    nodes.push(sh, lp);
    let bits = -1;
    set = p => {
      if (Math.round(p.bits) !== bits) { bits = Math.round(p.bits); sh.curve = crusher(bits); }
      tgt(lp.frequency, p.tone, ctx.currentTime, 0.02); setMix(p.mix);
    };
  } else if (type === 'reverb') {
    const pre = ctx.createDelay(0.5), conv = ctx.createConvolver();
    input.connect(pre); pre.connect(conv); conv.connect(wet);
    nodes.push(pre, conv);
    let sig = '';
    set = p => {
      const s = p.size.toFixed(1) + '/' + p.tone.toFixed(2);
      if (s !== sig) { sig = s; loadIR(conv, p.size, p.tone); }
      tgt(pre.delayTime, p.pre / 1000, ctx.currentTime, 0.02); setMix(p.mix);
    };
  } else if (type === 'amp') {
    const MODEL = { clair: 0.06, crunch: 0.35, lead: 0.7, 'métal': 1 };
    const hp = ctx.createBiquadFilter(), pre = ctx.createGain(), sh = ctx.createWaveShaper();
    const bass = ctx.createBiquadFilter(), mid = ctx.createBiquadFilter(), tre = ctx.createBiquadFilter();
    const cabLp = ctx.createBiquadFilter(), cabHp = ctx.createBiquadFilter(), cabDip = ctx.createBiquadFilter(), post = ctx.createGain();
    hp.type = 'highpass'; hp.frequency.value = 70; sh.oversample = '4x';
    bass.type = 'lowshelf'; bass.frequency.value = 120; mid.type = 'peaking'; mid.frequency.value = 750; mid.Q.value = 0.8; tre.type = 'highshelf'; tre.frequency.value = 3200;
    cabLp.type = 'lowpass'; cabLp.Q.value = 0.9; cabHp.type = 'highpass'; cabHp.frequency.value = 85; cabDip.type = 'peaking'; cabDip.frequency.value = 420; cabDip.Q.value = 1.2;
    input.connect(hp); hp.connect(pre); pre.connect(sh); sh.connect(bass); bass.connect(mid); mid.connect(tre); tre.connect(cabHp); cabHp.connect(cabDip); cabDip.connect(cabLp); cabLp.connect(post); post.connect(wet);
    nodes.push(hp, pre, sh, bass, mid, tre, cabLp, cabHp, cabDip, post);
    let sig = '';
    set = p => {
      const drive = Math.min(1, (MODEL[p.model] ?? 0.35) * (0.4 + p.gain * 1.2));
      const s = drive.toFixed(3);
      if (s !== sig) { sig = s; sh.curve = shaper(drive); }
      const now = ctx.currentTime;
      tgt(pre.gain, 1 + drive * 3, now, 0.02);
      tgt(bass.gain, p.bass, now, 0.02); tgt(mid.gain, p.mid + (p.model === 'métal' ? -4 : 0), now, 0.02); tgt(tre.gain, p.treble, now, 0.02);
      const cab = p.cab || '4x12';
      tgt(cabLp.frequency, cab === 'aucun' ? 18000 : cab === '1x12' ? 5600 : 4300, now, 0.02);
      tgt(cabDip.gain, cab === 'aucun' ? 0 : -3, now, 0.02);
      tgt(post.gain, 1 / (1 + drive * 14), now, 0.02);
      setMix(p.mix);
    };
  } else if (type === 'fuzz') {
    const pre = ctx.createGain(), oct = ctx.createWaveShaper(), sh = ctx.createWaveShaper(), lp = ctx.createBiquadFilter(), hp = ctx.createBiquadFilter(), post = ctx.createGain();
    sh.oversample = '4x'; lp.type = 'lowpass'; hp.type = 'highpass'; hp.frequency.value = 60;
    const lin = new Float32Array([-1, 1]), rect = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = (i / 1023) * 2 - 1; rect[i] = Math.abs(x) * 1.6 - 0.5; } // redressement : octave au-dessus
    input.connect(pre); pre.connect(oct); oct.connect(sh); sh.connect(hp); hp.connect(lp); lp.connect(post); post.connect(wet);
    nodes.push(pre, oct, sh, lp, hp, post);
    let sig = '';
    set = p => {
      const s = p.fuzz.toFixed(2) + p.octave;
      if (s !== sig) {
        sig = s; oct.curve = p.octave === 'oui' ? rect : lin;
        const k = 2 + p.fuzz * 60, c = new Float32Array(1024);
        for (let i = 0; i < 1024; i++) { const x = (i / 1023) * 2 - 1; c[i] = Math.max(-1, Math.min(1, Math.tanh(k * x) * 1.2)); }
        sh.curve = c;
      }
      const now = ctx.currentTime;
      tgt(pre.gain, 1 + p.fuzz * 4, now, 0.02); tgt(lp.frequency, p.tone, now, 0.02); tgt(post.gain, 0.09, now, 0.02);
      setMix(p.mix);
    };
  } else if (type === 'wah') {
    const f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'bandpass';
    input.connect(f); f.connect(g); g.connect(wet);
    const l = lfo(ctx, 2, 0, f.frequency);
    oscs.push(l.o); nodes.push(f, g, l.g);
    set = p => {
      const now = ctx.currentTime, lo = Math.min(p.low, p.high - 100), hi = Math.max(p.high, lo + 100);
      const r = p.div === 'libre' ? p.rate : 1 / ((DIVS[p.div] || 0.5) * 60 / env.bpm());
      tgt(l.o.frequency, r, now, 0.05);
      tgt(f.frequency, (lo + hi) / 2, now, 0.03); tgt(l.g.gain, (hi - lo) / 2, now, 0.05);
      tgt(f.Q, p.q, now, 0.03); tgt(g.gain, 1 + p.q * 0.18, now, 0.02);
      setMix(p.mix);
    };
    retime = () => set(P);
  } else if (type === 'eq') {
    const cut = ctx.createBiquadFilter(), lo = ctx.createBiquadFilter(), lm = ctx.createBiquadFilter(), hm = ctx.createBiquadFilter(), hi = ctx.createBiquadFilter();
    cut.type = 'highpass'; cut.Q.value = 0.7; lo.type = 'lowshelf'; lo.frequency.value = 100;
    lm.type = 'peaking'; lm.frequency.value = 400; lm.Q.value = 0.9; hm.type = 'peaking'; hm.frequency.value = 2500; hm.Q.value = 0.9;
    hi.type = 'highshelf'; hi.frequency.value = 8000;
    input.disconnect(dry); dry.gain.value = 0;
    input.connect(cut); cut.connect(lo); lo.connect(lm); lm.connect(hm); hm.connect(hi); hi.connect(output);
    nodes.push(cut, lo, lm, hm, hi);
    set = p => {
      const now = ctx.currentTime;
      tgt(cut.frequency, p.cut, now, 0.02); tgt(lo.gain, p.low, now, 0.02); tgt(lm.gain, p.lowmid, now, 0.02);
      tgt(hm.gain, p.himid, now, 0.02); tgt(hi.gain, p.high, now, 0.02);
    };
  } else if (type === 'limiter') {
    const pre = ctx.createGain(), c = ctx.createDynamicsCompressor(), trim = ctx.createGain();
    input.disconnect(dry); dry.gain.value = 0;
    input.connect(pre); pre.connect(c); c.connect(trim); trim.connect(output);
    c.knee.value = 0; c.ratio.value = 20; c.attack.value = 0.002; c.release.value = 0.09;
    nodes.push(pre, c, trim);
    set = p => {
      const now = ctx.currentTime;
      tgt(pre.gain, Math.pow(10, p.drive / 20), now, 0.02); tgt(c.threshold, p.ceiling - 1, now, 0.02);
      tgt(trim.gain, Math.pow(10, -(Math.abs(p.ceiling - 1) * 0.6) / 20), now, 0.02); // retire le gain automatique du compresseur WebAudio
    };
  } else if (type === 'autopan') {
    const pan = ctx.createStereoPanner();
    input.disconnect(dry); dry.gain.value = 0;
    input.connect(pan); pan.connect(output);
    const l = lfo(ctx, 0.5, 0, pan.pan);
    oscs.push(l.o); nodes.push(pan, l.g);
    const PDIV = { '2/1': 8, '1/1': 4, '1/2': 2, '1/4': 1, '1/8': 0.5 };
    set = p => {
      const now = ctx.currentTime;
      const r = p.div === 'libre' ? p.rate : 1 / ((PDIV[p.div] || 2) * 60 / env.bpm());
      tgt(l.o.frequency, r, now, 0.05); tgt(l.g.gain, p.depth, now, 0.05);
    };
    retime = () => set(P);
  } else if (type === 'ringmod') {
    const ring = ctx.createGain();
    ring.gain.value = 0;
    input.connect(ring); ring.connect(wet);
    const l = lfo(ctx, 180, 1, ring.gain);
    oscs.push(l.o); nodes.push(ring, l.g);
    set = p => { tgt(l.o.frequency, p.freq, ctx.currentTime, 0.02); setMix(p.mix); };
  } else if (type === 'vibrato') {
    const d = ctx.createDelay(0.05);
    d.delayTime.value = 0.008;
    input.disconnect(dry); dry.gain.value = 0;
    input.connect(d); d.connect(output);
    const l = lfo(ctx, 5.5, 0, d.delayTime);
    oscs.push(l.o); nodes.push(d, l.g);
    set = p => { const now = ctx.currentTime; tgt(l.o.frequency, p.rate, now, 0.05); tgt(l.g.gain, p.depth * 0.003, now, 0.05); };
  } else if (type === 'widener') {
    const pl = ctx.createStereoPanner(), pr = ctx.createStereoPanner(), d = ctx.createDelay(0.1);
    input.disconnect(dry); dry.gain.value = 0;
    input.connect(pl); pl.connect(output); input.connect(d); d.connect(pr); pr.connect(output);
    nodes.push(pl, pr, d);
    set = p => {
      const now = ctx.currentTime;
      tgt(pl.pan, -p.width, now, 0.02); tgt(pr.pan, p.width, now, 0.02);
      tgt(d.delayTime, p.time / 1000 * p.width, now, 0.02);
      tgt(output.gain, 0.72, now, 0.02);
    };
  } else if (type === 'comp') {
    const c = ctx.createDynamicsCompressor(), mk = ctx.createGain();
    input.disconnect(dry); input.connect(c); c.connect(mk); mk.connect(output); dry.gain.value = 0;
    c.attack.value = 0.008; c.release.value = 0.2; c.knee.value = 8;
    nodes.push(c, mk);
    set = p => {
      const now = ctx.currentTime;
      tgt(c.threshold, p.threshold, now, 0.02); tgt(c.ratio, p.ratio, now, 0.02);
      tgt(mk.gain, Math.pow(10, p.makeup / 20), now, 0.02);
    };
  } else if (type === 'meq') {
    const hp1 = ctx.createBiquadFilter(), hp2 = ctx.createBiquadFilter(), lo = ctx.createBiquadFilter(), mud = ctx.createBiquadFilter();
    const pres = ctx.createBiquadFilter(), air = ctx.createBiquadFilter(), tl = ctx.createBiquadFilter(), th = ctx.createBiquadFilter();
    hp1.type = hp2.type = 'highpass'; hp1.Q.value = 0.54; hp2.Q.value = 1.31; // 24 dB/oct Butterworth
    lo.type = 'lowshelf'; lo.frequency.value = 90;
    mud.type = 'peaking'; mud.frequency.value = 300; mud.Q.value = 0.8;
    pres.type = 'peaking'; pres.frequency.value = 3000; pres.Q.value = 0.7;
    air.type = 'highshelf'; air.frequency.value = 12000;
    tl.type = 'lowshelf'; tl.frequency.value = 700; th.type = 'highshelf'; th.frequency.value = 1400;
    input.disconnect(dry); dry.gain.value = 0;
    const list = [hp1, hp2, lo, mud, pres, air, tl, th];
    nodes.push(...list);
    // 3.8 : seuls les filtres utiles sont branchés (un réglage à 0 dB ne coûte plus de calcul)
    let wired = '';
    const wire = p => {
      const use = [hp1, hp2, p.low && lo, p.mud && mud, p.presence && pres, p.air && air, p.tilt && tl, p.tilt && th].filter(Boolean);
      const sigW = use.map(f => list.indexOf(f)).join(',');
      if (sigW === wired) return;
      wired = sigW;
      try { input.disconnect(); } catch (_) { /* rien */ }
      list.forEach(f => { try { f.disconnect(); } catch (_) { /* rien */ } });
      input.connect(use[0]); use.reduce((a, b) => { a.connect(b); return b; }).connect(output);
    };
    set = p => {
      wire(p);
      const now = ctx.currentTime;
      tgt(hp1.frequency, p.cut, now, 0.02); tgt(hp2.frequency, p.cut, now, 0.02);
      tgt(lo.gain, p.low, now, 0.02); tgt(mud.gain, p.mud, now, 0.02);
      tgt(pres.gain, p.presence, now, 0.02); tgt(air.gain, p.air, now, 0.02);
      tgt(tl.gain, -p.tilt / 2, now, 0.02); tgt(th.gain, p.tilt / 2, now, 0.02);
    };
  } else if (type === 'glue') {
    const c = ctx.createDynamicsCompressor(), mk = ctx.createGain(), dd = ctx.createDelay(0.05);
    c.knee.value = 6;
    dd.delayTime.value = COMP_LOOKAHEAD; // direct calé sur le signal compressé (pas d'effet de filtre en peigne)
    input.disconnect(dry); input.connect(dd); dd.connect(dry);
    input.connect(c); c.connect(mk); mk.connect(wet);
    nodes.push(c, mk, dd);
    const RATIO = { '1,5:1': 1.5, '2:1': 2, '4:1': 4, '10:1': 10 }, ATT = { '1 ms': 0.001, '3 ms': 0.003, '10 ms': 0.01, '30 ms': 0.03 }, REL = { '0,1 s': 0.1, '0,3 s': 0.3, '0,6 s': 0.6, '1,2 s': 1.2 };
    set = p => {
      const now = ctx.currentTime, r = RATIO[p.ratio] || 2;
      tgt(c.threshold, p.threshold, now, 0.02); tgt(c.ratio, r, now, 0.02);
      tgt(c.attack, ATT[p.attack] || 0.01, now, 0.02); tgt(c.release, REL[p.release] || 0.3, now, 0.02);
      tgt(mk.gain, compMakeupTrim(p.threshold, r) * dbLin(p.makeup), now, 0.02);
      tgt(dry.gain, 1 - p.mix, now, 0.02); tgt(wet.gain, p.mix, now, 0.02);
    };
  } else if (type === 'mbcomp') {
    input.disconnect(dry); dry.gain.value = 0;
    // 3.8 : sans la compensation passe-tout du grave (4 filtres de moins par canal) : le grave, coupé à 24 dB/oct
    // sous 200 Hz, n'a plus d'énergie vers 4 kHz ; l'écart de phase à la séparation grave reste inaudible.
    const loL = lr4(ctx, 'lowpass', 200), loH = lr4(ctx, 'highpass', 200), miL = lr4(ctx, 'lowpass', 4000), hiH = lr4(ctx, 'highpass', 4000);
    input.connect(loL.input); input.connect(loH.input);
    loH.output.connect(miL.input); loH.output.connect(hiH.input);
    const bands = [[loL.output, 0.03, 0.3], [miL.output, 0.012, 0.2], [hiH.output, 0.006, 0.12]].map(([src, att, rel]) => {
      const c = ctx.createDynamicsCompressor(), g = ctx.createGain();
      c.knee.value = 6; c.attack.value = att; c.release.value = rel;
      src.connect(c); c.connect(g); g.connect(output);
      nodes.push(c, g);
      return { c, g };
    });
    nodes.push(...loL.nodes, ...loH.nodes, ...miL.nodes, ...hiH.nodes);
    set = p => {
      const now = ctx.currentTime, xl = Math.min(p.xlow, p.xhigh / 2), trim = compMakeupTrim(p.threshold, p.ratio);
      loL.set(xl, now); loH.set(xl, now); [miL, hiH].forEach(f => f.set(p.xhigh, now));
      [p.low, p.mid, p.high].forEach((gdb, i) => {
        const { c, g } = bands[i];
        tgt(c.threshold, p.threshold, now, 0.02); tgt(c.ratio, p.ratio, now, 0.02);
        tgt(g.gain, trim * dbLin(gdb), now, 0.02);
      });
    };
  } else if (type === 'exciter') {
    const h1 = ctx.createBiquadFilter(), pre = ctx.createGain(), sh = ctx.createWaveShaper(), h2 = ctx.createBiquadFilter();
    h1.type = h2.type = 'highpass'; h1.Q.value = h2.Q.value = 0.7; sh.oversample = '2x';
    // courbe légèrement dissymétrique : harmoniques paires (douces) et impaires. Elle couvre ±4 (entrée réduite d'autant) :
    // le signal poussé ne bute plus sur le bord de la courbe (écrêtage sec qui grésillait).
    const c = new Float32Array(4096);
    for (let i = 0; i < 4096; i++) { const x = ((i / 4095) * 2 - 1) * 4; c[i] = Math.tanh(1.6 * x + 0.12 * x * x) / Math.tanh(1.6); }
    sh.curve = c;
    input.disconnect(dry); input.connect(dry); dry.gain.value = 1;
    input.connect(h1); h1.connect(pre); pre.connect(sh); sh.connect(h2); h2.connect(wet);
    nodes.push(h1, pre, sh, h2);
    set = p => {
      const now = ctx.currentTime;
      tgt(h1.frequency, p.freq, now, 0.02); tgt(h2.frequency, p.freq, now, 0.02);
      tgt(pre.gain, (1 + p.drive * 6) / 4, now, 0.02);
      tgt(dry.gain, 1, now, 0.02); tgt(wet.gain, p.mix * 0.35 / (1 + p.drive * 2), now, 0.02);
    };
  } else if (type === 'tape') {
    const pre = ctx.createGain(), sh = ctx.createWaveShaper(), lo = ctx.createBiquadFilter(), hs = ctx.createBiquadFilter(), hd = ctx.createBiquadFilter(), post = ctx.createGain();
    sh.oversample = '2x'; lo.type = 'peaking'; lo.frequency.value = 75; lo.Q.value = 0.9; hs.type = 'highshelf'; hs.frequency.value = 9000; hd.type = 'lowpass'; hd.Q.value = 0.6;
    input.connect(pre); pre.connect(sh); sh.connect(lo); lo.connect(hs); hs.connect(hd); hd.connect(post); post.connect(wet);
    nodes.push(pre, sh, lo, hs, hd, post);
    let sig = '';
    set = p => {
      // 3.8 : saturation plus douce (une bande chauffe, elle ne grésille pas) ; courbe sur ±4 : pas de bord dur
      // marge de 6 dB (hr) : saturation nette seulement quand le signal est poussé, comme une vraie bande
      const k = 1 + p.drive * 1.2, hr = 0.5, s = k.toFixed(2);
      if (s !== sig) { sig = s; const c = new Float32Array(4096); for (let i = 0; i < 4096; i++) { const x = ((i / 4095) * 2 - 1) * 4; c[i] = Math.tanh(k * hr * x) / (k * hr); } sh.curve = c; }
      const now = ctx.currentTime;
      tgt(pre.gain, 0.25, now, 0.02); tgt(post.gain, 1, now, 0.02);
      tgt(lo.gain, p.warmth * 2.5, now, 0.02); tgt(hs.gain, -p.warmth * 3, now, 0.02);
      tgt(hd.frequency, 20000 - p.warmth * 6000, now, 0.02);
      setMix(p.mix); tgt(wet.gain, Math.sin(p.mix * Math.PI / 2), now, 0.02);
    };
  } else if (type === 'imager') {
    input.channelCount = 2; input.channelCountMode = 'explicit'; input.channelInterpretation = 'speakers';
    input.disconnect(dry); dry.gain.value = 0;
    const sp = ctx.createChannelSplitter(2), mg = ctx.createChannelMerger(2);
    const lM = ctx.createGain(), rM = ctx.createGain(), lS = ctx.createGain(), rS = ctx.createGain();
    lM.gain.value = 0.5; rM.gain.value = 0.5; lS.gain.value = 0.5; rS.gain.value = -0.5;
    const mid = ctx.createGain(), side = ctx.createGain(), sideW = ctx.createGain(), inv = ctx.createGain();
    const shp1 = ctx.createBiquadFilter(), shp2 = ctx.createBiquadFilter();
    shp1.type = shp2.type = 'highpass'; shp1.Q.value = 0.54; shp2.Q.value = 1.31;
    inv.gain.value = -1;
    input.connect(sp);
    sp.connect(lM, 0); sp.connect(rM, 1); sp.connect(lS, 0); sp.connect(rS, 1);
    lM.connect(mid); rM.connect(mid); lS.connect(side); rS.connect(side);
    side.connect(shp1); shp1.connect(shp2); shp2.connect(sideW);
    mid.connect(mg, 0, 0); mid.connect(mg, 0, 1); sideW.connect(mg, 0, 0); sideW.connect(inv); inv.connect(mg, 0, 1);
    mg.connect(output);
    nodes.push(sp, mg, lM, rM, lS, rS, mid, side, sideW, inv, shp1, shp2);
    set = p => {
      const now = ctx.currentTime, f = p.mono < 20 ? 10 : p.mono;
      tgt(shp1.frequency, f, now, 0.02); tgt(shp2.frequency, f, now, 0.02);
      tgt(sideW.gain, p.width, now, 0.02);
    };
  } else if (type === 'level') {
    // niveleur de la finition automatique (interne, pas proposé dans la liste des effets)
    input.disconnect(dry); dry.gain.value = 0;
    if (ctx.__dspReady && typeof AudioWorkletNode !== 'undefined') {
      const lv = new AudioWorkletNode(ctx, 'pupitre-leveler', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
      input.connect(lv); lv.connect(output); nodes.push(lv);
      set = p => { const now = ctx.currentTime; lv.parameters.get('target').setValueAtTime(p.target ?? -16, now); lv.parameters.get('maxBoost').setValueAtTime(p.maxBoost ?? 9, now); lv.parameters.get('maxCut').setValueAtTime(p.maxCut ?? 4, now); };
    } else {
      const g = ctx.createGain(); input.connect(g); g.connect(output); nodes.push(g);
      set = p => { g.gain.value = dbLin(p.fallbackGain ?? 3); };
    }
  } else if (type === 'transient') {
    input.disconnect(dry); dry.gain.value = 0;
    if (ctx.__dspReady && typeof AudioWorkletNode !== 'undefined') {
      const tr = new AudioWorkletNode(ctx, 'pupitre-transient', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
      input.connect(tr); tr.connect(output); nodes.push(tr);
      set = p => { const now = ctx.currentTime; tr.parameters.get('attack').setValueAtTime(p.attack, now); tr.parameters.get('sustain').setValueAtTime(p.sustain, now); tr.parameters.get('output').setValueAtTime(dbLin(p.gain), now); };
    } else {
      // repli sans AudioWorklet : passage direct (seul le volume s'applique)
      const g = ctx.createGain(); input.connect(g); g.connect(output); nodes.push(g);
      set = p => tgt(g.gain, dbLin(p.gain), ctx.currentTime, 0.02);
    }
  } else if (type === 'shimmer') {
    // pré-délai → salle ; la queue de la salle est transposée (octave), filtrée et réinjectée dans la salle
    const pre = ctx.createDelay(0.5), sum = ctx.createGain(), conv = ctx.createConvolver(), lp = ctx.createBiquadFilter(), hp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; hp.type = 'highpass'; hp.frequency.value = 350; lp.Q.value = 0.5;
    input.connect(hp); hp.connect(pre); pre.connect(sum); sum.connect(conv); conv.connect(lp); lp.connect(wet);
    nodes.push(pre, sum, conv, lp, hp);
    let pitch = null, fb = null;
    if (ctx.__dspReady && typeof AudioWorkletNode !== 'undefined') {
      pitch = new AudioWorkletNode(ctx, 'pupitre-pitch', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
      const loop = ctx.createDelay(0.2), clip = ctx.createWaveShaper(), fhp = ctx.createBiquadFilter(), flp = ctx.createBiquadFilter();
      fb = ctx.createGain(); loop.delayTime.value = 0.045; clip.curve = softClip();
      fhp.type = 'highpass'; fhp.frequency.value = 500; flp.type = 'lowpass'; flp.frequency.value = 7000;
      conv.connect(pitch); pitch.connect(fhp); fhp.connect(flp); flp.connect(fb); fb.connect(clip); clip.connect(loop); loop.connect(sum);
      nodes.push(pitch, loop, clip, fhp, flp, fb);
    }
    let sig = '';
    const RATIO = { octave: 2, quinte: 1.5, 'deux octaves': 4 };
    set = p => {
      const now = ctx.currentTime, k = p.size.toFixed(1);
      if (k !== sig) { sig = k; loadIR(conv, p.size, 0.75); }
      tgt(pre.delayTime, p.pre / 1000, now, 0.02); tgt(lp.frequency, p.tone, now, 0.02);
      if (pitch) { pitch.parameters.get('ratio').setValueAtTime(RATIO[p.interval] || 2, now); tgt(fb.gain, p.shimmer * 0.9, now, 0.05); }
      setMix(p.mix);
    };
  } else if (type === 'abyss') {
    // Diffusion (4 passe-tout de Schroeder) → réseau de 8 retards réinjectés par une matrice de Householder (sans perte),
    // amortis par un passe-bas dans la boucle, modulés par deux oscillateurs lents. Sortie stéréo : lignes paires / impaires.
    const N = 8, MODES = {
      'nébuleuse': { t: [0.0297, 0.0371, 0.0411, 0.0437, 0.0533, 0.0601, 0.0677, 0.0797], diff: 1 },
      'galaxie': { t: [0.0613, 0.0797, 0.0911, 0.1031, 0.1193, 0.1373, 0.1531, 0.1777], diff: 0.85 },
      'trou noir': { t: [0.0911, 0.1093, 0.1297, 0.1511, 0.1777, 0.2039, 0.2357, 0.2711], diff: 1 },
      'écho cosmique': { t: [0.1531, 0.2011, 0.2503, 0.3001, 0.3511, 0.4013, 0.4507, 0.6007], diff: 0.35 },
      'cristal': { t: [0.0193, 0.0233, 0.0271, 0.0313, 0.0347, 0.0389, 0.0431, 0.0479], diff: 0.9 },
    };
    const hp = ctx.createBiquadFilter(), pre = ctx.createDelay(1), feed = ctx.createGain(); hp.type = 'highpass';
    input.connect(hp); hp.connect(pre); pre.connect(feed); nodes.push(hp, pre, feed);
    // diffusion : w = x + g·w(n−D) ; y = −g·w + w(n−D)
    const AP = [0.0073, 0.0113, 0.0171, 0.0239], aps = [];
    let node = feed;
    for (const d of AP) {
      const wsum = ctx.createGain(), del = ctx.createDelay(0.1), fbk = ctx.createGain(), ff = ctx.createGain(), y = ctx.createGain();
      del.delayTime.value = d; node.connect(wsum); wsum.connect(del); del.connect(fbk); fbk.connect(wsum); wsum.connect(ff); ff.connect(y); del.connect(y);
      nodes.push(wsum, del, fbk, ff, y); aps.push({ fbk, ff, del, d }); node = y;
    }
    const sum = ctx.createGain(), outL = ctx.createGain(), outR = ctx.createGain(), crossL = ctx.createGain(), crossR = ctx.createGain(), merge = ctx.createChannelMerger(2);
    sum.gain.value = -2 / N; nodes.push(sum, outL, outR, crossL, crossR, merge);
    const lines = [];
    for (let i = 0; i < N; i++) {
      const inG = ctx.createGain(), d = ctx.createDelay(2), lp = ctx.createBiquadFilter(), fb = ctx.createGain();
      lp.type = 'lowpass'; lp.Q.value = -6; inG.gain.value = 1 / Math.sqrt(N); // Q en dB, sans bosse : gain ≤ 1 dans la boucle (stabilité)
      node.connect(inG); inG.connect(d); d.connect(lp); lp.connect(fb); fb.connect(d); fb.connect(sum); sum.connect(d);
      (i % 2 ? outR : outL).connect(merge, 0, i % 2); lp.connect(i % 2 ? outR : outL); lp.connect(i % 2 ? crossL : crossR);
      nodes.push(inG, d, lp, fb); lines.push({ d, lp, fb, inG });
    }
    crossL.connect(merge, 0, 0); crossR.connect(merge, 0, 1); merge.connect(wet);
    const m1 = lfo(ctx, 0.35, 0, lines[0].d.delayTime), m2 = lfo(ctx, 0.35 * 1.37, 0, lines[1].d.delayTime);
    for (let i = 2; i < N; i++) (i % 2 ? m2 : m1).g.connect(lines[i].d.delayTime);
    oscs.push(m1.o, m2.o); nodes.push(m1.g, m2.g);
    set = p => {
      const now = ctx.currentTime, M = MODES[p.mode] || MODES['nébuleuse'], frozen = p.freeze === 'oui', k = Math.max(0.25, Math.min(2, p.size));
      tgt(hp.frequency, p.lowcut, now, 0.02); tgt(pre.delayTime, Math.min(0.99, p.pre / 1000), now, 0.02);
      tgt(feed.gain, frozen ? 0 : 1, now, 0.08);
      const g = Math.min(0.72, p.density * 0.75) * M.diff;
      for (const a of aps) { tgt(a.fbk.gain, g, now, 0.02); tgt(a.ff.gain, -g, now, 0.02); }
      lines.forEach((l, i) => {
        const t = Math.max(0.004, M.t[i] * k), fbv = frozen ? 0.9995 : Math.pow(10, -3 * t / Math.max(0.3, p.decay));
        tgt(l.d.delayTime, t, now, 0.05); tgt(l.fb.gain, Math.min(0.9995, fbv), now, 0.05); tgt(l.lp.frequency, frozen ? Math.max(p.tone, 6000) : p.tone, now, 0.02);
      });
      const depth = p.mod * 0.004 * Math.min(1.5, k);
      tgt(m1.g.gain, depth, now, 0.05); tgt(m2.g.gain, -depth, now, 0.05);
      m1.o.frequency.setValueAtTime(p.rate, now); m2.o.frequency.setValueAtTime(p.rate * 1.37, now);
      const tm = M.t.reduce((x, y) => x + y, 0) / N * k, w = Math.max(0, Math.min(1, p.width)), lvl = 0.45 * Math.max(0.5, Math.min(2.2, Math.sqrt(tm / 0.05) * Math.pow(8 / Math.max(0.5, frozen ? 60 : p.decay), 0.25))); // niveau comparable d'un caractère à l'autre
      tgt(outL.gain, lvl * (0.5 + 0.5 * w), now, 0.02); tgt(outR.gain, lvl * (0.5 + 0.5 * w), now, 0.02);
      tgt(crossL.gain, lvl * 0.5 * (1 - w), now, 0.02); tgt(crossR.gain, lvl * 0.5 * (1 - w), now, 0.02);
      setMix(p.mix);
    };
  } else if (type === 'gate') {
    // Forme du gate calculée pour une mesure de 4 temps et jouée en boucle, calée sur le début du morceau
    // (env.origin) : précise à l'échantillon, même hors ligne, sans calcul dans le fil principal.
    const vca = ctx.createGain(); vca.gain.value = 0;
    input.connect(vca); vca.connect(wet); nodes.push(vca);
    let src = null, sig = '';
    const build = p => {
      const bpm = env.bpm(), steps = GATE_PATTERNS[p.pattern] || GATE_PATTERNS.croches, n = steps.length;
      const k = [bpm, p.pattern, p.depth, p.smooth, p.len].join('|');
      if (k === sig && src) return;
      sig = k;
      const barSec = 4 * 60 / bpm, len = Math.max(128, Math.round(barSec * ctx.sampleRate)), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
      const floor = 1 - p.depth, ramp = Math.max(1, Math.round(p.smooth / 1000 * ctx.sampleRate)), stepLen = len / n;
      for (let i = 0; i < len; i++) {
        const st = Math.floor(i / stepLen), pos = i - st * stepLen, on = steps[st] === 'x', open = stepLen * p.len;
        let a = 0;
        if (on && pos < open) a = Math.min(1, pos / ramp, (open - pos) / ramp);
        d[i] = floor + (1 - floor) * Math.max(0, Math.min(1, a));
      }
      if (src) { try { src.stop(); src.disconnect(); } catch (_) { /* déjà arrêtée */ } }
      src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.connect(vca.gain);
      const origin = env.origin ? env.origin() : ctx.currentTime, now = ctx.currentTime;
      const at = Math.max(now, origin), offset = ((at - origin) % barSec + barSec) % barSec;
      src.start(at, offset);
    };
    set = p => { build(p); setMix(p.mix); };
    retime = () => { sig = ''; build(P); };
    const stop0 = () => { if (src) try { src.stop(); src.disconnect(); } catch (_) { /* déjà */ } };
    oscs.push({ stop: stop0 });
  } else if (type === 'mlimit') {
    input.disconnect(dry); dry.gain.value = 0;
    const pre = ctx.createGain();
    input.connect(pre);
    const REL = { rapide: 0.08, auto: 0.2, lent: 0.45 };
    if (ctx.__dspReady && typeof AudioWorkletNode !== 'undefined') {
      // 3.8 : limiteur à anticipation (AudioWorklet, worklets/pupitre-dsp.js) : gain lissé, aucune distorsion
      const lim = new AudioWorkletNode(ctx, 'pupitre-limiter', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
      pre.connect(lim); lim.connect(output);
      nodes.push(pre, lim);
      set = p => {
        const now = ctx.currentTime;
        tgt(pre.gain, dbLin(p.gain), now, 0.02);
        lim.parameters.get('ceiling').setValueAtTime(dbLin(p.ceiling), now);
        lim.parameters.get('release').setValueAtTime(REL[p.release] || 0.2, now);
      };
    } else {
      // repli (WebView trop ancienne) : compresseur à attaque plus lente (pas de modulation dans les graves),
      // puis écrêtage doux qui ne sert qu'aux dépassements
      const c = ctx.createDynamicsCompressor(), trim = ctx.createGain(), sc = ctx.createGain(), clip = ctx.createWaveShaper();
      c.knee.value = 1; c.ratio.value = 20; c.attack.value = 0.006;
      clip.oversample = '2x'; sc.gain.value = 0.25;
      pre.connect(c); c.connect(trim); trim.connect(sc); sc.connect(clip); clip.connect(output);
      nodes.push(pre, c, trim, sc, clip);
      let sig = '';
      set = p => {
        const now = ctx.currentTime, T = p.ceiling - 2.5;
        tgt(pre.gain, dbLin(p.gain), now, 0.02);
        tgt(c.threshold, T, now, 0.02);
        tgt(c.release, Math.max(0.12, (REL[p.release] || 0.2) * 1.5), now, 0.02);
        tgt(trim.gain, compMakeupTrim(T, 20), now, 0.02);
        const s = p.ceiling.toFixed(2);
        if (s !== sig) {
          sig = s;
          const cl = dbLin(p.ceiling), k = dbLin(p.ceiling - 0.6), n = 4096, cv = new Float32Array(n);
          for (let i = 0; i < n; i++) { const x = ((i / (n - 1)) * 2 - 1) * 4, a = Math.abs(x); cv[i] = Math.sign(x) * (a <= k ? a : k + (cl - k) * Math.tanh((a - k) / (cl - k))); }
          clip.curve = cv;
        }
      };
    }
  }
  instant = true;
  try { set(P); } finally { instant = false; }
  return {
    input, output,
    set(p) { Object.assign(P, p); set(P); },
    retime,
    stop() {
      clearTimeout(irTimer); irGen++;
      oscs.forEach(o => { try { o.stop(); } catch (_) { /* déjà arrêté */ } });
      nodes.forEach(disposeDspNode);
    },
  };
}


