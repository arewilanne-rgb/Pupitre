import {recordedControlIds} from './live-model.js';
import {sampleMeta as liveSampleMeta} from '../samples.js';
import {performanceOn,strength,phraseForNote,stableNoise} from '../performance.js';
// Modèle du morceau pour le DAW. Le temps est compté en temps (noires) ; une mesure = BEATS_PER_BAR temps
// (4 en 4/4, 3 en 3/4 ou 6/8…), selon song.meter. Tempo de départ : project.bpm ; changements : song.tempo.
// song = { bars, loop:{on,start,end}, chords:[{bar,id}], tracks:[{id,name,inst,variant,vol,pan,mute,solo,clips:[...]}] }
// clip = { id, start, len, name, notes:[{ t, d, m, v }] }   (t relatif au début du clip)
import { arrangement, ctxOf } from '../render.js';
import { inst } from '../instruments.js';
import { applyTrackDefaults } from '../bank-config.js';
import { wantsPresenceRelief, presenceReliefFx } from '../fx-presets.js';
import { trackPlan } from './ambiances.js';
import { segmentAt, layersFor, lifeKind, isPercussive } from './ambx.js';
import { getKey, chordById, chordsOf, KEYS, tonicPc } from '../theory.js';

import { resolveChord } from './harmony.js';
import { artInstrument } from './bank-arts.js';

// Mesures proposées. beats = longueur d'une mesure en noires ; pulse = battue du métronome (noire pointée en 6/8).
export const METERS = [
  { id: '4/4', num: 4, den: 4, beats: 4, pulse: 1, strong: [0, 2], aide: 'Marche, pop, la plupart des musiques de film' },
  { id: '3/4', num: 3, den: 4, beats: 3, pulse: 1, strong: [0], aide: 'Valse, menuet : un temps fort, deux temps faibles' },
  { id: '2/4', num: 2, den: 4, beats: 2, pulse: 1, strong: [0], aide: 'Marche rapide, polka, galop' },
  { id: '5/4', num: 5, den: 4, beats: 5, pulse: 1, strong: [0, 3], aide: 'Mesure boiteuse : Mars de Holst, Mission impossible' },
  { id: '6/8', num: 6, den: 8, beats: 3, pulse: 1.5, strong: [0, 1.5], aide: 'Balancement en deux temps de trois croches : barcarolle, gigue' },
  { id: '12/8', num: 12, den: 8, beats: 6, pulse: 1.5, strong: [0, 3], aide: 'Quatre temps de trois croches : blues lent, ballade, berceuse' },
];
// Valeur vivante (les modules qui l'importent voient la mise à jour) : toujours appeler syncMeter(song) quand le morceau change
export let BEATS_PER_BAR = 4;
let METER = METERS[0];
export function meterOf(song) { return METERS.find(m => m.id === (song && song.meter)) || METERS[0]; }
export function syncMeter(song) { METER = meterOf(song); BEATS_PER_BAR = METER.beats; return METER; }
export const currentMeter = () => METER;
// 3.19.1 : temps forts de la mesure (en temps, depuis le début de la mesure) : 4/4 sur les temps 1 et 3, 3/4 et 2/4 sur le
// premier seulement, 5/4 en 3 + 2, 6/8 sur les deux noires pointées, 12/8 sur la première et la troisième.
export const strongBeats = song => meterOf(song).strong;
// Grille des harmonisations (theory.js) : cases de croche par mesure et cases fortes
export const meterGrid = song => { const m = meterOf(song); return { slots: Math.round(m.beats * 2), strong: m.strong.map(b => b * 2) }; };
export const DEFAULT_BARS = 32;

let seq = 0;
export const uid = p => p + Date.now().toString(36) + (seq++).toString(36);

export const COLORS = ['#df7b64', '#e3b25e', '#94c383', '#7fb5e1', '#c9a1e2', '#e98fb0', '#6fd0d6', '#e8d6b0'];

export function newTrack(instId, name, colorIndex = 0) {
  const I = inst(instId);
  // 3.28.1 : réglages choisis pour cet instrument de banque (jeu lié, roue) donnés à la nouvelle piste
  // Cahier lot 5 : les banques acoustiques de base (cordes, piano, vents, chœurs) reçoivent d'office le profil
  // EQ « Relief & Présence » ; effet « ip_ » remplacé par un préréglage ou retiré par « Origine ».
  const relief = wantsPresenceRelief(I) ? presenceReliefFx() : null;
  return applyTrackDefaults({ id: uid('t'), name: name || (I ? I.nom : 'Piste'), inst: instId, variant: null, vol: 0.8, pan: I ? Math.round((I.pan || 0) * 100) / 100 : 0, mute: false, solo: false, color: COLORS[colorIndex % COLORS.length], clips: [], ...(relief ? { fx: relief } : {}) });
}

export function newClip(start, len, notes = [], name = '') {
  return { id: uid('c'), start, len, name, notes };
}

export function emptySong(p) {
  return {
    v: 1,
    bars: DEFAULT_BARS,
    loop: { on: false, start: 0, end: 4 * BEATS_PER_BAR },
    metro: false,
    grid: 0.5,
    zoom: 1,
    chords: (p && p.prog ? p.prog : []).map((id, i) => ({ bar: i, id })),
    tracks: [newTrack('vln1', 'Mélodie', 0), newTrack('vla', 'Harmonie', 1), newTrack('vc', 'Basse', 2), newTrack('piano', 'Piano', 3)],
  };
}

// Convertit le travail des ateliers (arrangement complet) en pistes et clips, une piste par instrument
export function songFromProject(p) {
  const arr = arrangement(p);
  const byInst = new Map();
  arr.events.forEach(e => {
    if (!byInst.has(e.inst)) byInst.set(e.inst, []);
    byInst.get(e.inst).push(e);
  });
  const song = emptySong(p);
  const totalBeats = Math.max(arr.length, 4);
  song.bars = Math.max(DEFAULT_BARS, Math.ceil(totalBeats / BEATS_PER_BAR) + 4);
  song.tracks = [];
  // piste d'accords : progression de chaque section de l'arrangement
  song.chords = [];
  arr.timeline.forEach(sec => {
    (sec.chords || []).forEach((id, b) => song.chords.push({ bar: Math.floor(sec.start / BEATS_PER_BAR) + b, id }));
  });
  // les parties de l'arrangement deviennent des sections sélectionnables
  const SEC_NAME = { intro: 'Intro', A: 'Couplet', B: 'Refrain', C: 'Pont', A2: 'Couplet', coda: 'Final' };
  const SEC_COL = { Intro: '#7fb5e1', Couplet: '#94c383', Refrain: '#e3b25e', Pont: '#c9a1e2', Final: '#b7e07a' };
  song.sections = arr.timeline.filter(sec => sec.bars > 0).map(sec => { const n = SEC_NAME[sec.id] || sectionName(sec.id); return { id: uid('s'), name: n, start: Math.floor(sec.start / BEATS_PER_BAR), len: sec.bars, color: SEC_COL[n] || '#6fd0d6' }; });
  const order = ['vln1', 'vln2', 'vla', 'vc', 'cb', 'picc', 'fl', 'hb', 'ca', 'cl', 'clb', 'bn', 'cbn', 'cor', 'tp', 'tb', 'tu', 'piano', 'hp', 'guit', 'celesta', 'orgue', 'choeur', 'nappe', 'vibra', 'marimba', 'cloches', 'timp', 'taiko', 'impact', 'cymb', 'cc'];
  const ids = [...byInst.keys()].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  ids.forEach((id, i) => {
    const t = newTrack(id, inst(id).nom, i);
    t.variant = (p.variants && p.variants[id]) || null;
    if (p.mix && p.mix[id]) { t.vol = Math.min(1, 0.8 * (p.mix[id].vol ?? 1)); t.mute = !!p.mix[id].mute; }
    // un clip par section de l'arrangement, pour garder la forme visible
    arr.timeline.forEach(sec => {
      const s0 = sec.start, s1 = sec.start + sec.bars * BEATS_PER_BAR;
      const notes = byInst.get(id).filter(e => e.beat >= s0 && e.beat < s1)
        .map(e => ({ t: e.beat - s0, d: e.dur, m: e.midi, v: Math.round(e.vel * 100) / 100, ...(e.opts && e.opts.pizz ? { art: 'pizz' } : e.opts && e.opts.trem ? { art: 'trem' } : e.opts && e.opts.roll ? { art: 'roll' } : {}) }));
      if (notes.length) t.clips.push(newClip(s0, s1 - s0, notes, sectionName(sec.id)));
    });
    song.tracks.push(t);
  });
  if (!song.tracks.length) return emptySong(p);
  return song;
}

function sectionName(id) { return { intro: 'Intro', A: 'A', B: 'B', C: 'Pont', A2: 'A\'', coda: 'Coda' }[id] || id; }

export function songLength(song) { return song.bars * BEATS_PER_BAR; }

// Clips superposés sur une même piste : chaque groupe de clips qui se chevauchent est rangé en rangées
// (row = rangée du clip, rows = nombre de rangées du groupe). Les clips seuls ont { row: 0, rows: 1 }.
export function clipLayers(clips) {
  const out = new Map();
  const list = clips.slice().sort((a, b) => a.start - b.start || b.len - a.len);
  let group = [], ends = [], groupEnd = -Infinity;
  const flush = () => { group.forEach(([c, row]) => out.set(c.id, { row, rows: ends.length })); group = []; ends = []; };
  for (const c of list) {
    if (c.start >= groupEnd) { flush(); groupEnd = -Infinity; }
    let row = ends.findIndex(e => e <= c.start + 1e-6);
    if (row < 0) { row = ends.length; ends.push(0); }
    ends[row] = c.start + c.len;
    group.push([c, row]);
    groupEnd = Math.max(groupEnd, c.start + c.len);
  }
  flush();
  return out;
}

export function findClip(song, clipId) {
  for (const t of song.tracks) for (const c of t.clips) if (c.id === clipId) return { track: t, clip: c };
  return null;
}

// Événements jouables pour le transport (sons de chaque piste routés vers son bus)
// 3.17.7 : jeu expressif d'une piste (phrasé + vibrato vivant). Réglage track.expr (true / false) ; absent = actif
// pour les pistes jouées « Lié » ou « Portamento ». Jamais pour les percussions.
export function expressive(t) {
  const I = inst(t.inst);
  if (!I || I.hits || I.drum || I.kit || I.hybrid) return false;
  // 3.18.1 : actif par défaut pour toutes les pistes de cordes, bois, cuivres, voix et sons épiques (avec ou sans
  // liaison) ; ailleurs, seulement si la piste est jouée liée
  return t.expr === undefined ? (!!t.legato || EXPR_FAMS.has(I.fam)) : !!t.expr;
}
const EXPR_FAMS = new Set(['cordes', 'bois', 'cuivres', 'voix', 'epique']);
// Ampleur du moteur d'expression par famille. g : volume ; b : brillance suivant la phrase ; v : brillance suivant
// la nuance écrite (dB par unité de vélocité) ; lo/hi : bornes de l'étagère d'aigus (dB) ; f : sa fréquence (Hz).
// Calibré sur les deux enregistrements (doux et fort) des banques VSCO, à niveau égal : du doux au fort, les
// pupitres de cordes gagnent 5 à 9 dB au-dessus de 2 kHz (contrebasses 3 à 4), le hautbois 2 à 5 dB, la trompette
// 12 à 24 dB au-dessus de 1,6 kHz et le trombone jusqu'à 30 : un cuivre joué p est rond et sombre, joué f il éclate.
const EXPR_SCALE = {
  cordes: { g: 1, b: 1, v: 9, lo: -8, hi: 2.5, f: 2200 },
  bois: { g: 0.8, b: 0.7, v: 6, lo: -5, hi: 2.5, f: 2400 },
  cuivres: { g: 1.1, b: 1.5, v: 20, lo: -12, hi: 5, f: 1500 },
  voix: { g: 0.9, b: 0.8, v: 8, lo: -6, hi: 3, f: 2800 },
  epique: { g: 1.1, b: 1.2, v: 12, lo: -9, hi: 4, f: 1800 },
};
const EXPR_OTHER = { g: 0.8, b: 0.6, v: 0, lo: -5, hi: 2, f: 2200 };
// Fréquence de l'étagère par instrument, là où les deux prises diffèrent (mesuré) : violons surtout au-dessus de
// 3 kHz (on laisse aussi intacte la zone nasale de 1,6 kHz), violoncelles dès 800 Hz, trompette de 1,6 à 6 kHz
const EXPR_FREQ = { vln1: 3000, vln2: 3000, vla: 2200, vc: 1600, cb: 1200, tp: 2000, tb: 1700, cor: 1500, tu: 1200 };
// Phrases d'une piste : groupes de notes simultanées, séparés par un silence d'au moins une demi-noire ; une phrase
// sans silence est coupée sur une barre de mesure au-delà de 8 temps (ostinato, accords enchaînés)
export function phrasesOf(t) {
  const notes = [];
  t.clips.forEach(c => { if (c.audio) return; c.notes.forEach(n => { if (n.t < c.len) notes.push({ n, b: c.start + n.t, e: c.start + Math.min(n.t + n.d, c.len), m: n.m }); }); });
  notes.sort((x, y) => x.b - y.b || y.m - x.m);
  const groups = [];
  for (const x of notes) { const g = groups[groups.length - 1]; if (g && Math.abs(x.b - g.b) < 1 / 32) { g.items.push(x); g.m = Math.max(g.m, x.m); g.e = Math.max(g.e, x.e); } else groups.push({ b: x.b, e: x.e, m: x.m, items: [x] }); }
  const phrases = []; let cur = [];
  groups.forEach((g, i) => {
    const prev = groups[i - 1], onBar = Math.abs(g.b / BEATS_PER_BAR - Math.round(g.b / BEATS_PER_BAR)) < 1e-6;
    // coupure sur la barre : après 8 temps dans un passage dense (ostinato), 16 temps dans un chant
    const dense = cur.length && (prev.e - cur[0].b) / cur.length < 0.75;
    if (prev && (g.b - prev.e >= 0.5 || (cur.length && g.b - cur[0].b >= (dense ? 8 : 16) && onBar) || cur.length >= 32)) { phrases.push(cur); cur = []; }
    cur.push(g);
  });
  if (cur.length) phrases.push(cur);
  return phrases;
}
// Sommet d'une phrase : la note la plus haute, de préférence longue, pas tout à la fin
function peakOf(ph) {
  const k = ph.length; let p = 0, best = -Infinity;
  ph.forEach((g, i) => { const sc = g.m + 1.5 * Math.min(2, g.e - g.b) - (i > 0.8 * (k - 1) && k > 2 ? 3 : 0); if (sc >= best) { best = sc; p = i; } });
  return p;
}
// 3.18.1 : moteur d'expression. Comme un musicien (ou un compositeur qui dessine ses courbes de nuance dans un
// séquenceur), chaque phrase part retenue, monte vers son sommet, puis s'apaise ; chaque note longue enfle puis se
// retire (messa di voce). L'ampleur dépend du caractère : grande dans un chant lent, faible dans un passage rapide.
// Renvoie des points d'intensité { b (temps absolus), i } ; 0,7 = la nuance écrite.
export function expressionCurve(t) {
  const pts = [];
  for (const ph of phrasesOf(t)) {
    const b0 = ph[0].b, b1 = Math.max(...ph.map(g => g.e)), k = ph.length;
    if (b1 - b0 < 0.75) continue; // trait trop bref pour être phrasé
    const meanDur = ph.reduce((s, g) => s + (g.e - g.b), 0) / k, lyric = Math.max(0, Math.min(1, (meanDur - 0.25) / 1.25)), depth = (0.5 + 0.5 * lyric)*(performanceOn() ? .5+strength('phrase') : 1);
    const pk = ph[peakOf(ph)], tp = Math.min(b1 - 0.05, pk.b + Math.min(1, (pk.e - pk.b) * 0.5));
    const iS = 0.7 - 0.25 * depth, iP = 0.7 + 0.3 * depth, iE = 0.7 - 0.27 * depth;
    const arc = b => b <= tp ? iS + (iP - iS) * Math.max(0, (b - b0) / Math.max(0.01, tp - b0)) : iP + (iE - iP) * Math.min(1, (b - tp) / Math.max(0.01, b1 - tp));
    const local = [{ b: b0, i: k === 1 ? 0.7 - 0.22 * depth : iS }];
    if (k === 1) { const mid = b0 + (b1 - b0) * 0.55; local.push({ b: mid, i: 0.7 + 0.2 * depth }, { b: b1, i: iE }); }
    else {
      ph.forEach(g => { const d = g.e - g.b; if (d >= 1.5 && g !== pk) { const mid = g.b + d * 0.5; local.push({ b: g.b + 0.02, i: arc(g.b) }, { b: mid, i: arc(mid) + 0.12 * depth }, { b: g.e - 0.02, i: arc(g.e) }); } });
      local.push({ b: tp, i: iP }, { b: b1, i: iE });
    }
    local.sort((x, y) => x.b - y.b);
    const last = pts[pts.length - 1];
    if (last) pts.push({ b: Math.max(last.b + 0.001, b0 - 0.06), i: last.i }); // tenir jusqu'à la phrase suivante, puis 60 ms pour y aller
    local.forEach(x => { if (!pts.length || x.b > pts[pts.length - 1].b + 1e-4) pts.push(x); });
  }
  return pts;
}
export function expressionScale(t) { const I = inst(t.inst), sc = EXPR_SCALE[I && I.fam] || EXPR_OTHER; return EXPR_FREQ[t.inst] ? { ...sc, f: EXPR_FREQ[t.inst] } : sc; }
// Intensité → volume (gain linéaire) ; intensité et nuance écrite (vélocité lissée) → brillance (étagère, dB)
export const exprGain = (i, sc) => Math.pow(10, 8 * (i - 0.7) * sc.g / 20);
export const exprBright = (i, w, sc) => Math.max(sc.lo, Math.min(sc.hi, 11 * (i - 0.72) * sc.b + sc.v * (w - 0.75)));
// Nuance écrite d'une piste au fil du temps : vélocités des attaques (la plus forte d'un accord), lissées sur un temps
// environ (un accent isolé compte peu, un passage p ou f compte entièrement) ; points { b, w }, en marches de 60 ms
export function writtenDynamics(t) {
  const groups = new Map();
  t.clips.forEach(c => { if (c.audio) return; c.notes.forEach(n => { if (n.t >= c.len) return; const b = Math.round((c.start + n.t) * 48) / 48; groups.set(b, Math.max(groups.get(b) || 0, n.v ?? 0.75)); }); });
  const on = [...groups.entries()].sort((x, y) => x[0] - y[0]), pts = [];
  let w = null, lb = 0;
  for (const [b, v] of on) {
    const nw = w === null ? v : w + (v - w) * (1 - Math.exp(-Math.max(0.05, b - lb) / 1.0));
    if (w === null) pts.push({ b, w: nw });
    else if (Math.abs(nw - w) > 0.015) { pts.push({ b: Math.max(pts[pts.length - 1].b + 1e-3, b - 0.06), w }, { b, w: nw }); }
    else continue;
    w = nw; lb = b;
  }
  return pts;
}
// 3.17.8 : piste de cordes jouée en pupitre (pas en solo) avec le jeu expressif : traitement « pupitre » sur son bus
// (audio.js, setTrackSection) au lieu d'un vibrato commun
export function stringSection(t) {
  const I = inst(t.inst);
  if (!I || !expressive(t)) return false;
  // 3.18.1 : pas pour les contrebasses (jeu expressif désormais activé d'office) : leurs copies, limitées à 230 Hz -
  // 4 kHz, ne touchaient que quelques harmoniques, pour le coût d'un pupitre entier
  return t.inst === 'epicstrings' || (I.fam === 'cordes' && t.variant !== 'solo' && !I.pack && t.inst !== 'cb');
}
// Phrasé : un musicien ne joue pas toutes les notes à la même force. Les notes sont regroupées en phrases (un silence
// d'une demi-noire ou plus les sépare) ; la nuance monte vers la note culminante de la phrase (la plus haute, de
// préférence longue) puis redescend, la dernière note s'éteint en douceur (opts.taper), les temps forts sont à
// peine appuyés et les notes brèves à contretemps allégées. Environ ±1,5 dB : la vélocité écrite reste la base.
// Renvoie Map note → { k (facteur de vélocité), taper }. Déterministe (un export redonne le même jeu).
export function phrasing(t) {
  const phrases = phrasesOf(t);
  const out = new Map(), hash = b => { let x = Math.round(b * 96) * 2654435761 | 0; x = Math.imul(x ^ (x >>> 15), 2246822519); return ((x >>> 0) / 4294967296) * 2 - 1; };
  for (const ph of phrases) {
    const k = ph.length, p = peakOf(ph);
    ph.forEach((g, i) => {
      let arc = 0;
      if (k >= 3) arc = i <= p ? (p ? -0.5 + i / p : 0.3) : 0.5 - 1.2 * (i - p) / Math.max(1, k - 1 - p);
      const pos = ((g.b % BEATS_PER_BAR) + BEATS_PER_BAR) % BEATS_PER_BAR, dur = g.e - g.b;
      const metric = pos < 1e-3 ? 0.04 : Math.abs(pos - Math.round(pos)) < 1e-3 ? 0.015 : dur < 0.5 ? -0.03 : 0;
      const f = Math.max(0.6, Math.min(1.25, 1 + 0.14 * arc + metric + 0.02 * hash(g.b)));
      const taper = k >= 2 && i === k - 1 && dur >= 0.5;
      g.items.forEach(x => out.set(x.n, { k: f, taper }));
    });
  }
  return out;
}

// 3.19.0 : premières notes de chaque phrase, avec le silence qui les précède (en temps) : bruits de respiration et
// souffle avant la note
function phraseStarts(t) {
  const out = new Map();
  let prevEnd = -Infinity;
  phrasesOf(t).forEach(ph => { const g = ph[0]; g.items.forEach(x => out.set(x.n, Math.min(4, g.b - prevEnd))); prevEnd = Math.max(...ph.map(q => q.e)); });
  return out;
}
export function songEvents(song, { from = 0, to = Infinity } = {}) {
  const ev = [];
  // les pistes coupées restent dans la partition : leur bus est à zéro, ce qui rend mute et solo instantanés
  song.tracks.forEach(t => {
    const expr = expressive(t), shape = expr ? phrasing(t) : null;
    // 3.19.0 : ambiance de la piste (section par section) : doublures, bruits de jeu, souffle avant la note, réglage
    // de la section porté par chaque note quand le morceau change d'ambiance
    const plan = t.type === 'audio' ? null : trackPlan(song, t, BEATS_PER_BAR), I = inst(t.inst);
    const amb = plan && plan.shape ? plan : null, multi = !!amb && amb.segs.length > 1, lk = lifeKind(I);
    const perfCurve=performanceOn()&&expr?expressionCurve(t):null;
    const chordOnsets=new Map();if(performanceOn())for(const c of t.clips)if(!c.audio)for(const n of c.notes){const key=Math.round((c.start+n.t)*10000);chordOnsets.set(key,(chordOnsets.get(key)||0)+1);}
    const starts = amb && amb.segs.some(g => g.x.life > 0 || g.x.pre > 0) ? phraseStarts(t) : null;
    t.clips.forEach(c => {
      if(c.audio)return;
      c.notes.forEach(n => {
        if (n.t >= c.len) return; // note masquée par un clip raccourci
        const b = c.start + n.t;
        const end = Math.min(b + n.d, c.start + c.len, to);
        const onset = Math.max(b, from);
        if (onset >= end || b >= to) return;
        const opts = { bus: t.id,...(t.external?{external:{...t.external}}:{}) };
        if (t.variant) opts.variant = t.variant;
        const art = n.art || t.art; // mode de jeu de la note, sinon celui du preset de la piste
        if (art === 'pizz') opts.pizz = true;
        if (art === 'trem') opts.trem = true;
        if (art === 'stac') opts.stac = true;
        if (art === 'roll') { opts.roll = true; opts.cresc = true; }
        if (EXPR_ARTS.includes(art)) opts.art = art;
        // legato de jeu de la piste : 'leg' (liaison) ou 'port' (portamento) ; les notes détachées ne glissent pas
        if (t.legato && (!art || art === 'leg' || art === 'vib')) opts.legato = t.legato;
        let vel = n.v ?? 0.75;
        if (expr) { opts.expr = true; const ph = shape.get(n); if (ph) { const v0 = vel; vel = Math.max(0.03, Math.min(1, vel * ph.k)); if (vel !== v0) opts.velK = vel / v0; if (ph.taper && end === b + n.d) opts.taper = true; } }
        // 3.26.14 : instrument importé dont une couche suit la molette (CC1, ex. « Wicked » de The Spellsinger) : la courbe
        // Modulation de la piste pilote ce bouton pendant la note, comme la molette dans Decent ; elle ne change alors
        // pas les nuances (dans Decent, CC1 ne fait que doser cette couche).
        const ccCtl = t.auto?.mod?.length && Array.isArray(I?.controls) ? I.controls.find(c => c.cc === 1) : null;
        if (ccCtl) opts.ctlCurve = Object.fromEntries(I.controls.filter(c=>c.cc===1).map(c=>[c.id,phraseForNote(t.auto.mod.map(p => ({ b: p.b, i: p.v })), Math.max(from, b), end - Math.max(from, b))]));
        if(t.liveCurves?.inst===t.inst){const valid=recordedControlIds(I,liveSampleMeta(I.sample));for(const id of valid){const pts=t.liveCurves.lanes?.[id];if(pts?.length){opts.ctlCurve=opts.ctlCurve||{};opts.ctlCurve[id]=phraseForNote(pts.map(p=>({b:p.b,i:p.v})),Math.max(from,b),end-Math.max(from,b));}}}
        // 3.29.25 : nuance continue : la courbe de modulation de la piste (mode « nuance ») dose aussi les deux couches
        // enregistrées des instruments intégrés (fondu douce ↔ forte, voir playSampleVoice)
        if(!ccCtl&&t.auto?.mod?.length&&(!t.modMode||t.modMode==='nuance'))opts.layerCurve=phraseForNote(t.auto.mod.map(p=>({b:p.b,i:p.v})),Math.max(from,b),end-Math.max(from,b));
        if(performanceOn()){
          opts.perfPhrase=phraseForNote(perfCurve,Math.max(from,b),end-Math.max(from,b));
          if(!ccCtl&&t.auto?.mod?.length&&(!t.modMode||t.modMode==='nuance'))opts.dynamicCurve=phraseForNote(t.auto.mod.map(p=>({b:p.b,i:p.v})),Math.max(from,b),end-Math.max(from,b));
          opts.perfSeed=t.id+':'+n.m+':'+b;opts.perfChord=(chordOnsets.get(Math.round(b*10000))||0)>1;
          opts.perfOnset=Math.abs(stableNoise(opts.perfSeed))*strength('humanize')*.009;
        }
        if (amb) {
          const seg = segmentAt(amb, b), x = seg.x;
          if (multi) opts.toneAt = seg.tone;
          const L = layersFor(x, I, n.m, n.d, art);
          if (L) opts.layer = L;
          if (lk && x.life > 0) opts.life = { kind: lk, k: x.life, start: !!(starts && starts.has(n)) };
          // souffle avant la note : l'échantillon à l'envers monte jusqu'à la première note de la phrase
          const gap = starts && x.pre > 0 && !isPercussive(I) && onset === b ? starts.get(n) : undefined;
          if (gap !== undefined && gap > 0.6) {
            // au début du morceau (ou de la zone écoutée), le souffle est raccourci à la place disponible
            const pre = Math.min(b - Math.max(from, 0), Math.max(0.75, Math.min(1.75, gap - 0.1)) * (0.6 + 0.4 * Math.min(1, x.pre))), rb = b - pre;
            if (pre >= 0.5) ev.push({ beat: rb, dur: pre, midi: n.m, inst: t.inst, vel: Math.min(1, vel * 0.95), opts: { bus: t.id, ...(t.variant ? { variant: t.variant } : {}), reverse: true, revK: 0.3 + 0.5 * Math.min(1.5, x.pre), ...(multi ? { toneAt: seg.tone } : {}) } });
          }
        }
        ev.push({ beat: onset, dur: end - onset, midi: n.m, inst: artInstrument(t, art), vel, opts });
      });
    });
  });
  return ev;
}

// Articulations jouées par le moteur (enveloppe, trille, glissé) : valables pour tous les instruments
export const EXPR_ARTS = ['rleg','detach','accent', 'cresc', 'swell', 'sfz', 'trill', 'fall', 'scoop', 'leg', 'spic', 'marc', 'fp', 'grace', 'vib', 'flutter', 'pont', 'tasto', 'mute', 'doit', 'bend'];

export function metronomeEvents(from, to) {
  const ev = [], p = METER.pulse;
  for (let b = Math.ceil(from / p - 1e-9) * p; b < to - 1e-9; b += p) {
    const inBar = ((b % BEATS_PER_BAR) + BEATS_PER_BAR) % BEATS_PER_BAR;
    ev.push({ beat: r6(b), click: true, accent: inBar < 1e-6 || BEATS_PER_BAR - inBar < 1e-6, dur: 0.05, midi: 0, inst: 'click', vel: 1 });
  }
  return ev;
}

export function chordAt(song, keyId, beat) {
  const bar = Math.floor(beat / BEATS_PER_BAR);
  const c = song.chords.filter(x => x.bar <= bar).sort((a, b) => b.bar - a.bar)[0];
  return c ? resolveChord(c, keyId) : null;
}

// Volume effectif d'une piste (mute et solo compris)
export function trackGain(song, t) {
  const anySolo = song.tracks.some(x => x.solo);
  if (t.mute || (anySolo && !t.solo)) return 0;
  return t.vol;
}

export const q = (v, g) => Math.round(v / g) * g;
export const r6 = v => Math.round(v * 48) / 48;

// ---------- Automation ----------
// track.auto = { vol: [{ b, v }], pan: [...], expr: [...] } ; b en temps absolus
export const AUTO_PARAMS = {
  vol: { nom: 'Volume', min: 0, max: 1.25, def: 1, fmt: v => (v <= 0.001 ? '−∞' : (20 * Math.log10(v)).toFixed(1).replace('-', '−') + ' dB'), cc: 7 },
  expr: { nom: 'Expression', min: 0, max: 1, def: 1, fmt: v => Math.round(v * 100) + ' %', cc: 11 },
  pan: { nom: 'Panoramique', min: -1, max: 1, def: 0, fmt: v => (Math.abs(v) < 0.04 ? 'C' : (v < 0 ? 'G ' : 'D ') + Math.round(Math.abs(v) * 100)), cc: 10 },
  pressure: { nom: 'Pression de canal', min: 0, max: 1, def: 1, fmt: v => Math.round(v * 100) + ' %', cc: null },
  mod: { nom: 'Modulation', min: 0, max: 1, def: 1, fmt: v => Math.round(v * 100) + ' %', cc: 1 },
};

export function autoPoints(t, param) { return (t.auto && t.auto[param]) || []; }
export function hasAuto(t, param) { return autoPoints(t, param).length > 0; }

export function autoValue(points, b, def) {
  if (!points.length) return def;
  if (b <= points[0].b) return points[0].v;
  const last = points[points.length - 1];
  if (b >= last.b) return last.v;
  for (let i = 1; i < points.length; i++) {
    const p = points[i - 1], n = points[i];
    if (b <= n.b) return n.b === p.b ? n.v : p.v + (n.v - p.v) * (b - p.b) / (n.b - p.b);
  }
  return last.v;
}

// Événements d'automation entre from et to, décalés de 'from' (pour le transport)
export function autoEvents(song, from, to) {
  const ev = [];
  song.tracks.forEach(t => {
    if(t.live?.inst===t.inst&&!t.freeze&&!hasAuto(t,'expr'))ev.push({beat:0,auto:true,set:true,bus:t.id,param:'expr',value:t.live.gain??1});
    Object.keys(AUTO_PARAMS).forEach(param => {
      const pts = autoPoints(t, param);
      if (!pts.length) return;
      const def = AUTO_PARAMS[param].def;
      ev.push({ beat: 0, auto: true, set: true, bus: t.id, param, value: autoValue(pts, from, def) });
      pts.forEach(p => { if (p.b > from && p.b < to) ev.push({ beat: p.b - from, auto: true, bus: t.id, param, value: p.v }); });
      ev.push({ beat: Math.max(0, to - from - 0.01), auto: true, bus: t.id, param, value: autoValue(pts, to, def) });
    });
    // 3.29.34 : suivi du mixage automatique par passage (gain à part, jamais mêlé à tes automations)
    if (t.mixRide?.length) {
      const pts = t.mixRide;
      ev.push({ beat: 0, auto: true, set: true, bus: t.id, param: 'mx', value: autoValue(pts, from, 1) });
      pts.forEach(p => { if (p.b > from && p.b < to) ev.push({ beat: p.b - from, auto: true, bus: t.id, param: 'mx', value: p.v }); });
      ev.push({ beat: Math.max(0, to - from - 0.01), auto: true, bus: t.id, param: 'mx', value: autoValue(pts, to, 1) });
    }
    // 3.19.0 : ambiance propre à certaines sections (changement en ~0,5 s au début de la section) et fins de phrase
    // qui s'envolent dans la salle (envois de la piste plus forts sur la dernière note, puis retour)
    if (t.type !== 'audio' && !t.freeze) {
      const plan = trackPlan(song, t, BEATS_PER_BAR);
      if (plan.shape && plan.segs.length > 1) {
        const val = g => ({ tone: g.tone, x: { space: g.x.space, reso: g.x.reso || 0, stageD: g.x.stageD, trim: g.x.trim || 0 }, fx: g.fx });
        ev.push({ beat: 0, auto: true, set: true, bus: t.id, param: 'amb', value: val(segmentAt(plan, from)) });
        plan.segs.forEach(g => { if (g.from > from && g.from < to) ev.push({ beat: g.from - from, auto: true, bus: t.id, param: 'amb', value: val(g) }); });
      }
      if (plan.shape && plan.shape.swell) {
        const pts = swellPoints(t, plan);
        if (pts.length) {
          ev.push({ beat: 0, auto: true, set: true, bus: t.id, param: 'xr', value: autoValue(pts, from, 1) });
          pts.forEach(p => { if (p.b > from && p.b < to) ev.push({ beat: p.b - from, auto: true, bus: t.id, param: 'xr', value: p.v }); });
          ev.push({ beat: Math.max(0, to - from - 0.01), auto: true, bus: t.id, param: 'xr', value: autoValue(pts, to, 1) });
        }
      }
    }
    // 3.18.1 : moteur d'expression (jeu expressif « Naturel ») ; réglages à part, jamais mêlés à tes automations
    if (t.type !== 'audio' && !t.freeze && expressive(t) && EXPR_FAMS_OR_LEG(t)) {
      const curve = expressionCurve(t), sc = expressionScale(t), wd = sc.v ? writtenDynamics(t) : [];
      if (curve.length || wd.length) {
        // intensité (courbe des phrases, 0,7 hors phrase) et nuance écrite, évaluées sur tous les points des deux
        const iPts = curve.map(x => ({ b: x.b, v: x.i })), wPts = wd.map(x => ({ b: x.b, v: x.w }));
        const bs = [...new Set(curve.map(x => x.b).concat(wd.map(x => x.b)))].sort((x, y) => x - y);
        const at = b => ({ i: curve.length ? autoValue(iPts, b, 0.7) : 0.7, w: wd.length ? autoValue(wPts, b, 0.75) : 0.75 });
        ev.push({ beat: 0, auto: true, set: true, bus: t.id, param: 'xf', value: sc.f });
        for (const [param, f, def] of [['xg', x => exprGain(x.i, sc), 1], ['xb', x => exprBright(x.i, x.w, sc), 0]]) {
          if (param === 'xg' && !curve.length) continue;
          const pts = (param === 'xg' ? curve.map(x => x.b) : bs).map(b => ({ b, v: f(at(b)) }));
          ev.push({ beat: 0, auto: true, set: true, bus: t.id, param, value: autoValue(pts, from, def) });
          pts.forEach(x => { if (x.b > from && x.b < to) ev.push({ beat: x.b - from, auto: true, bus: t.id, param, value: x.v }); });
          ev.push({ beat: Math.max(0, to - from - 0.01), auto: true, bus: t.id, param, value: autoValue(pts, to, def) });
        }
      }
    }
  });
  return ev;
}
// 3.19.0 : fins de phrase : l'envoi vers la salle (multiplicateur) monte de la dernière note à sa fin, reste un
// instant, puis revient avant la phrase suivante. Phrases d'au moins un temps.
export function swellPoints(t, plan) {
  const phr = phrasesOf(t), pts = [];
  phr.forEach((ph, i) => {
    const last = ph[ph.length - 1], e = Math.max(...ph.map(g => g.e)), sw = segmentAt(plan, last.b).x.swell || 0;
    if (sw <= 0.01 || e - ph[0].b < 1) return;
    const next = phr[i + 1] ? phr[i + 1][0].b : Infinity, m = 1 + 2.2 * sw;
    const a = Math.max(last.b, pts.length ? pts[pts.length - 1].b + 0.01 : -Infinity), top = Math.max(a + 0.25, e), back = Math.min(next - 0.05, top + 2.5);
    if (back <= top + 0.15) return;
    pts.push({ b: a, v: 1 }, { b: top, v: m }, { b: Math.min(back - 0.05, top + 0.3), v: m }, { b: back, v: 1 });
  });
  return pts.filter((p, i) => i === 0 || p.b > pts[i - 1].b + 1e-4);
}
// le moteur d'expression ne s'applique qu'aux sons tenus (pas au piano ni à la harpe, même joués liés)
function EXPR_FAMS_OR_LEG(t) { const I = inst(t.inst); return !!I && (EXPR_FAMS.has(I.fam) || ['monde', 'rares', 'synthe'].includes(I.fam) && !!t.legato); }

// ---------- Import d'un fichier MIDI (Cubase, Logic, MuseScore…) ----------
function gmToInst(program, notes) {
  const avg = notes.reduce((a, n) => a + n.midi, 0) / Math.max(1, notes.length);
  const byPitch = () => (avg >= 67 ? 'vln1' : avg >= 58 ? 'vln2' : avg >= 50 ? 'vla' : avg >= 41 ? 'vc' : 'cb');
  const P = program;
  // programmes General MIDI ayant désormais un instrument dédié
  const EXACT = { 6: 'clavecin', 9: 'glock', 10: 'boite', 13: 'xylo', 15: 'cymbalum', 20: 'harmonium', 21: 'accordeon', 22: 'harmonica', 23: 'bandoneon', 25: 'guitf', 32: 'cbjazz', 54: 'choeursyn', 55: 'hit', 64: 'saxs', 65: 'saxa', 66: 'saxt', 67: 'saxb', 74: 'flbec', 75: 'panflute', 76: 'bouteille', 77: 'shakuhachi', 78: 'siffleur', 79: 'ocarina', 92: 'verre', 93: 'metal', 95: 'sweep', 97: 'bo', 98: 'cristal', 99: 'atmos', 104: 'sitar', 106: 'shamisen', 107: 'koto', 108: 'kalimba', 109: 'cornemuse', 110: 'fiddle', 111: 'shehnai', 112: 'crotales', 113: 'agogo', 114: 'steel', 115: 'blocs', 117: 'toms' };
  if (EXACT[P]) return { id: EXACT[P] };
  if (P <= 7) return { id: 'piano' };
  if (P === 8) return { id: 'celesta' };
  if (P === 9 || P === 10 || P === 14) return { id: 'cloches' };
  if (P === 11 || P === 13) return { id: 'vibra' };
  if (P === 12) return { id: 'marimba' };
  if (P <= 23) return { id: 'orgue' };
  if (P <= 31) return { id: 'guit' };
  if (P <= 39) return { id: avg >= 45 ? 'vc' : 'cb' };
  if (P === 40) return { id: avg >= 62 ? 'vln1' : 'vln2' };
  if (P === 41) return { id: 'vla' };
  if (P === 42) return { id: 'vc' };
  if (P === 43) return { id: 'cb' };
  if (P === 44) return { id: byPitch(), art: 'trem' };
  if (P === 45) return { id: byPitch(), art: 'pizz' };
  if (P === 46) return { id: 'hp' };
  if (P === 47) return { id: 'timp' };
  if (P <= 51) return { id: byPitch() };
  if (P <= 54) return { id: 'choeur' };
  if (P === 55) return { id: 'impact' };
  if (P === 56 || P === 59) return { id: 'tp' };
  if (P === 57) return { id: 'tb' };
  if (P === 58) return { id: 'tu' };
  if (P <= 63) return { id: avg < 48 ? 'tb' : 'cor' };
  if (P <= 67) return { id: 'cl' };
  if (P === 68) return { id: 'hb' };
  if (P === 69) return { id: 'ca' };
  if (P === 70) return { id: avg < 40 ? 'cbn' : 'bn' };
  if (P === 71) return { id: avg < 50 ? 'clb' : 'cl' };
  if (P === 72) return { id: 'picc' };
  if (P <= 79) return { id: 'fl' };
  if (P <= 103) return { id: 'nappe' };
  if (P <= 111) return { id: 'hp' };
  if (P === 116 || P === 118) return { id: 'taiko' };
  if (P <= 119) return { id: 'timp' };
  return { id: 'nappe' };
}

// Batterie General MIDI → percussions d'orchestre (avec la touche du son voulu : Do coup, Ré 2e son…)
function drumTarget(m) {
  // banque Rock installée : la batterie General MIDI garde ses notes telles quelles
  const kit = inst('pk_batterie');
  if (kit && !kit.missing) return ['pk_batterie', m === 35 ? 36 : m];
  if ([35, 36].includes(m)) return ['grossecaisse', 60];
  if ([41, 43, 45, 47, 48, 50].includes(m)) return ['toms', m];
  if ([49, 55, 57].includes(m)) return ['cymb', 60];
  if ([51, 59, 53].includes(m)) return ['cymb', 62];
  if (m === 52) return ['tamtam', 60];
  if (m === 54) return ['tambourin', 60];
  if (m === 81) return ['triangle', 60];
  if (m === 80) return ['triangle', 62];
  if (m === 83) return ['grelots', 60];
  if (m === 84) return ['carillon', 60];
  if (m === 56) return ['agogo', 72];
  if ([76, 77].includes(m)) return ['blocs', m === 76 ? 72 : 67];
  return ['cc', 60];
}

// Tonalité la plus probable (profils de Krumhansl) parmi celles que l'appli connaît
export function detectKey(notes) {
  const MAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
  const MIN = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
  const hist = new Array(12).fill(0);
  notes.forEach(n => { hist[((n.midi % 12) + 12) % 12] += Math.min(n.dur, 4); });
  const total = hist.reduce((a, b) => a + b, 0);
  if (!total) return null;
  let best = null, bestScore = -Infinity;
  KEYS.forEach(k => {
    const t = tonicPc(k);
    const prof = k.mode === 'maj' ? MAJ : MIN;
    let sc = 0;
    for (let i = 0; i < 12; i++) sc += hist[(t + i) % 12] * prof[i];
    if (sc > bestScore) { bestScore = sc; best = k.id; }
  });
  return best;
}

// Un accord par mesure, choisi parmi les accords de la tonalité selon les notes entendues
export function detectChords(notes, keyId, bars) {
  const key = getKey(keyId);
  const list = chordsOf(key);
  const out = [];
  for (let b = 0; b < bars; b++) {
    const s0 = b * BEATS_PER_BAR, s1 = s0 + BEATS_PER_BAR;
    const inBar = notes.filter(n => n.beat < s1 && n.beat + n.dur > s0);
    if (!inBar.length) continue;
    const w = new Array(12).fill(0);
    let low = null;
    inBar.forEach(n => {
      const d = Math.min(s1, n.beat + n.dur) - Math.max(s0, n.beat);
      w[((n.midi % 12) + 12) % 12] += d * (n.beat <= s0 + 0.01 ? 1.4 : 1);
      if (!low || n.midi < low.midi) low = n;
    });
    const tot = w.reduce((a, x) => a + x, 0);
    let best = null, bs = -Infinity;
    list.forEach(c => {
      let sc = c.pcs.reduce((a, pc) => a + w[pc], 0) / tot;
      if (low && ((low.midi % 12) + 12) % 12 === c.rootPc) sc += 0.18;
      if (c.deg === 0) sc += 0.03;
      if (sc > bs) { bs = sc; best = c; }
    });
    if (best && bs > 0.45) out.push({ bar: b, id: best.id });
  }
  return out;
}

function splitClips(notes, name) {
  const sorted = notes.slice().sort((a, b) => a.beat - b.beat);
  const clips = [];
  let cur = null;
  sorted.forEach(n => {
    if (!cur || n.beat >= cur.end + 2 * BEATS_PER_BAR) {
      cur = { start: Math.floor(n.beat / BEATS_PER_BAR) * BEATS_PER_BAR, end: n.beat + n.dur, notes: [] };
      clips.push(cur);
    }
    cur.end = Math.max(cur.end, n.beat + n.dur);
    cur.notes.push(n);
  });
  return clips.map((c, i) => {
    const end = Math.ceil((c.end - 1e-6) / BEATS_PER_BAR) * BEATS_PER_BAR;
    return newClip(c.start, Math.max(BEATS_PER_BAR, end - c.start), c.notes.map(n => ({
      t: r6(n.beat - c.start), d: Math.max(1 / 12, r6(n.dur)), m: n.midi, v: Math.round(n.vel * 100) / 100, ...(n.art ? { art: n.art } : {}),
    })), clips.length > 1 ? `${name} ${i + 1}` : name);
  });
}

// 3.29.38 : pédale de résonance (CC64) d'un fichier MIDI : Pupitre n'a pas de pédale dans ses pistes, la note est
// donc prolongée comme la pédale la tenait : jusqu'au relâchement (valeur < 64), ou jusqu'à la note suivante de même
// hauteur (le marteau la rejoue). Avant, la pédale était lue puis ignorée : un piano importé sonnait sec et haché.
export function applySustainPedal(notes, cc, limit = 4094 * BEATS_PER_BAR) {
  const pedal = (cc || []).filter(x => x.cc === 64).sort((a, b) => a.beat - b.beat);
  if (!pedal.length) return notes;
  const downAt = b => { let on = false; for (const x of pedal) { if (x.beat > b + 1e-9) break; on = x.val >= 64; } return on; };
  const releaseAfter = b => { for (const x of pedal) if (x.beat > b + 1e-9 && x.val < 64) return x.beat; return limit; };
  const byPitch = new Map();
  notes.forEach(n => { if (!byPitch.has(n.midi)) byPitch.set(n.midi, []); byPitch.get(n.midi).push(n); });
  byPitch.forEach(list => list.sort((a, b) => a.beat - b.beat));
  return notes.map(n => {
    const end = n.beat + n.dur;
    if (!downAt(end)) return n;
    const same = byPitch.get(n.midi), next = same.find(x => x !== n && x.beat > n.beat + 1e-9);
    const until = Math.min(releaseAfter(end), next ? next.beat : limit, limit);
    return until > end ? { ...n, dur: until - n.beat } : n;
  });
}

function ccToAuto(t, list) {
  const conv = { 7: ['vol', v => Math.min(1.25, v / 100)], 10: ['pan', v => Math.max(-1, Math.min(1, (v - 64) / 63))], 11: ['expr', v => v / 127], 1: ['mod', v => v / 127],128:['pressure',v=>v/127] };
  Object.entries(conv).forEach(([cc, [param, f]]) => {
    const pts = list.filter(x => x.cc === +cc).map(x => ({ b: r6(x.beat), v: Math.round(f(x.val) * 100) / 100 }));
    if (!pts.length) return;
    const distinct = new Set(pts.map(p => p.v));
    if (distinct.size === 1 && param !== 'expr' && param !== 'mod' && param!=='pressure') {
      if (param === 'vol') t.vol = pts[0].v;
      else t.pan = pts[0].v;
      return;
    }
    if (distinct.size === 1 && pts[0].v >= 0.99) return;
    // on allège : un point quand la valeur change
    const slim = pts.filter((p, i) => i === 0 || p.v !== pts[i - 1].v);
    t.auto = t.auto || {};
    t.auto[param] = slim;
  });
}

export function songFromMidi(parsed) {
  const song = emptySong(null);
  song.tracks = [];
  song.chords = [];
  // mesure du fichier (si Pupitre la connaît), avant de découper en mesures
  const meter = parsed.meter && METERS.find(m => m.num === parsed.meter.num && m.den === parsed.meter.den);
  if (meter && meter.id !== '4/4') song.meter = meter.id;
  if (parsed.meter && !meter) (parsed.warnings || []).push(`Mesure ${parsed.meter.num}/${parsed.meter.den} non prise en charge : le morceau est affiché en 4/4.`);
  syncMeter(song);
  let colour = 0;
  let maxEnd = 0;
  const pitched = [];
  parsed.tracks.forEach(tr => {
    if (tr.channel === 9) {
      const groups = {};
      tr.notes.forEach(n => { const [g, key] = drumTarget(n.midi); (groups[g] = groups[g] || []).push({ ...n, midi: key }); });
      Object.entries(groups).forEach(([id, notes]) => {
        const t = newTrack(id, inst(id).nom, colour++);
        t.clips = splitClips(notes, inst(id).nom);
        notes.forEach(n => { maxEnd = Math.max(maxEnd, n.beat + n.dur); });
        song.tracks.push(t);
      });
      return;
    }
    const map = gmToInst(tr.program, tr.notes);
    const I = inst(map.id);
    const held = applySustainPedal(tr.notes, tr.cc);
    const notes = map.art ? held.map(n => ({ ...n, art: map.art })) : held;
    const name = (tr.name || I.nom).slice(0, 24);
    const t = newTrack(map.id, name, colour++);
    t.clips = splitClips(notes, name.slice(0, 12));
    ccToAuto(t, tr.cc);
    notes.forEach(n => { maxEnd = Math.max(maxEnd, n.beat + n.dur); pitched.push(n); });
    song.tracks.push(t);
  });
  if (maxEnd > 4094 * BEATS_PER_BAR) throw new Error('Le MIDI dépasse 4094 mesures');
  song.bars = Math.max(DEFAULT_BARS, Math.ceil(maxEnd / BEATS_PER_BAR) + 2);
  const keyId = detectKey(pitched);
  if (keyId) song.chords = detectChords(pitched, keyId, song.bars);
  // changements de tempo : tempo en vigueur au début de chaque mesure ; plusieurs changements dans une
  // même mesure = changement progressif (rit. ou accel. écrit en petits paliers)
  const tempos = (parsed.tempos || []).filter(t => t.bpm >= 20 && t.bpm <= 400);
  if (tempos.length > 1) {
    const at = b => { let v = tempos[0].bpm; for (const t of tempos) { if (t.beat <= b + 1e-6) v = t.bpm; else break; } return v; };
    const list = [];
    let prev = Math.round(at(0));
    for (let bar = 1; bar < song.bars; bar++) {
      const b = bar * BEATS_PER_BAR, v = Math.round(at(b));
      if (Math.abs(v - prev) >= 1) {
        const inside = tempos.filter(t => t.beat > b - BEATS_PER_BAR + 1e-6 && t.beat < b - 1e-6).length;
        list.push({ bar, bpm: Math.max(30, Math.min(240, v)), ramp: inside >= 2 });
        prev = v;
      }
      if (list.length >= 256) break;
    }
    if (list.length) song.tempo = list;
  }
  return { song, keyId, bpm: Math.max(40, Math.min(200, parsed.bpm)), name: parsed.name };
}


