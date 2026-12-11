// Modèle de partition : les notes des clips deviennent des mesures, des voix, des figures de durée liées
// et des hauteurs orthographiées dans la tonalité. Sert à l'affichage (scoreview.js, via ABC) et à l'export
// MusicXML (musicxml.js). Partition en sons réels, arrondie à la double croche.
import { getKey, spellDegree } from '../theory.js';
import { inst } from '../instruments.js';
import { BEATS_PER_BAR, syncMeter, currentMeter } from './song.js';
import { tempoPoints } from './tempo.js';

export const UNITS = 4; // unités par noire (double croche)
const STEP_PC = [0, 2, 4, 5, 7, 9, 11];
export const KEY_FIFTHS = { C: 0, G: 1, D: 2, F: -1, Bb: -2, Eb: -3, Am: 0, Em: 1, Dm: -1, Gm: -2, Cm: -3, Bm: 2 };
const SHARP_ORDER = [3, 0, 4, 1, 5, 2, 6], FLAT_ORDER = [6, 2, 5, 1, 4, 0, 3];
export function keySigAlter(fifths, step) {
  if (fifths > 0) return SHARP_ORDER.slice(0, fifths).includes(step) ? 1 : 0;
  if (fifths < 0) return FLAT_ORDER.slice(0, -fifths).includes(step) ? -1 : 0;
  return 0;
}

// Orthographe d'une hauteur MIDI : { step (0 = Do … 6 = Si), alter (-1, 0, 1), octave } (Do4 = 60)
// Notes hors gamme : orthographe la plus courante selon le degré (♯1 vers le II, ♭3, ♯4, ♭6, ♭7 en majeur ;
// ♭2 napolitain, ♯3 picarde, ♯4, ♯6 et ♯7 mélodiques en mineur)
const CHROMA = { maj: { 1: [0, 1], 3: [2, -1], 6: [3, 1], 8: [5, -1], 10: [6, -1] }, min: { 1: [1, -1], 4: [2, 1], 6: [3, 1], 9: [5, 1], 11: [6, 1] } };
export function spell(midi, key, fifths) {
  const pc = ((midi % 12) + 12) % 12;
  let found = null;
  for (let d = 0; d < 7 && !found; d++) { const s = spellDegree(key, d); if (s.pc === pc) found = s; }
  if (!found) {
    const rel = (pc - spellDegree(key, 0).pc + 12) % 12;
    const c = CHROMA[key.mode === 'min' ? 'min' : 'maj'][rel];
    if (c) { const s = spellDegree(key, c[0], c[1]); if (s.pc === pc) found = s; }
  }
  let step, alter;
  if (found) { step = found.letterIdx; alter = found.acc; }
  else if (STEP_PC.includes(pc)) { step = STEP_PC.indexOf(pc); alter = 0; }
  else if (fifths >= 0) { step = STEP_PC.indexOf((pc + 11) % 12); alter = 1; }
  else { step = STEP_PC.indexOf((pc + 1) % 12); alter = -1; }
  const octave = Math.round((midi - alter - STEP_PC[step]) / 12) - 1;
  return { step, alter, octave, midi };
}

const OCT_UP = ['cb', 'cbn', 'guit', 'guitf', 'cbjazz'], OCT_DOWN = { picc: -12, celesta: -12, xylo: -12, glock: -24, crotales: -24 };
export function writtenShift(id) {
  if (OCT_UP.includes(id) || /^pk_(gt|power|basse|fretless|slap)/.test(id)) return 12;
  return OCT_DOWN[id] || 0;
}
const GRAND = ['piano', 'pianodroit', 'hp', 'harpeceltique', 'celesta', 'clavecin', 'orgue', 'harmonium'];
const BASS_IDS = ['vc', 'cb', 'bn', 'cbn', 'tb', 'tu', 'timp', 'clb', 'euph'];
function clefFor(I, notes) {
  if (!I) return 'treble';
  if (I.hits || I.drum || I.drumNames) return 'perc';
  if (I.id === 'vla') return 'alto';
  if (BASS_IDS.includes(I.id)) return 'bass';
  const avg = notes.length ? notes.reduce((a, n) => a + n.m, 0) / notes.length : (I.comfort ? (I.comfort[0] + I.comfort[1]) / 2 : 64);
  return avg < 57 ? 'bass' : 'treble';
}

// Figures autorisées (en doubles croches), de la plus longue à la plus courte
const FIGS = [24, 16, 12, 8, 6, 4, 3, 2, 1];
// Découpe une durée qui commence à « start » dans la mesure en figures lisibles :
// d'abord jusqu'au temps suivant si la note démarre entre deux temps, puis les plus grandes figures possibles.
function splitFigures(start, len, group, barLen) {
  const out = [];
  let s = start, left = len;
  while (left > 0) {
    let max = Math.min(left, barLen - s);
    if (s % group) max = Math.min(max, group - (s % group));
    const d = FIGS.find(f => f <= max && (f < group || s % group === 0)) || 1;
    out.push(d); s += d; left -= d;
  }
  return out;
}

// Notes d'une piste (temps absolus) entre deux temps
function trackNotes(t, from, to) {
  const out = [];
  t.clips.forEach(c => {
    if (c.audio) return;
    c.notes.forEach(n => {
      if (n.t >= c.len) return;
      const b = c.start + n.t, d = Math.min(n.d, c.len - n.t);
      if (b + d <= from || b >= to) return;
      out.push({ b, d, m: n.m, v: n.v ?? 0.75, art: n.art || t.art || '' });
    });
  });
  return out;
}

const dynOf = v => (v < 0.35 ? 'p' : v < 0.55 ? 'mp' : v < 0.72 ? 'mf' : v < 0.88 ? 'f' : 'ff');

// Voix d'une portée : accords (même début, même fin) répartis sur deux voix au maximum
function buildStaff(notes, fromU, barU, nBars, key, fifths, clef) {
  const toU = fromU + barU * nBars;
  const q = notes.map(n => {
    let s = Math.round(n.b * UNITS), e = Math.round((n.b + n.d) * UNITS);
    if (e <= s) e = s + 1;
    s = Math.max(fromU, s); e = Math.min(toU, e);
    return { s, e, m: n.m, v: n.v, art: n.art };
  }).filter(n => n.e > n.s).sort((a, b) => a.s - b.s || a.e - b.e || a.m - b.m);
  // accords
  const chords = [];
  q.forEach(n => {
    const last = chords[chords.length - 1];
    if (last && last.s === n.s && last.e === n.e) { if (!last.ms.includes(n.m)) last.ms.push(n.m); }
    else chords.push({ s: n.s, e: n.e, ms: [n.m], v: n.v, art: n.art });
  });
  // voix
  const voices = [[], []], ends = [fromU, fromU];
  chords.forEach(c => {
    let vi = ends.findIndex(e => e <= c.s);
    if (vi < 0) {
      // plus de place : même début que la voix 1 → on complète l'accord ; sinon on raccourcit la note qui gêne
      const v0 = voices[0][voices[0].length - 1];
      if (v0 && v0.s === c.s) { c.ms.forEach(m => { if (!v0.ms.includes(m)) v0.ms.push(m); }); v0.e = Math.max(v0.e, c.e); ends[0] = v0.e; return; }
      vi = ends[0] <= ends[1] ? 0 : 1;
      const prev = voices[vi][voices[vi].length - 1];
      if (prev) { prev.e = c.s; if (prev.e <= prev.s) voices[vi].pop(); }
    }
    voices[vi].push(c); ends[vi] = c.e;
  });
  const group = currentMeter().pulse === 1.5 ? 6 : 4;
  const measures = [];
  for (let k = 0; k < nBars; k++) measures.push({ voices: [[], []] });
  let lastDyn = null;
  voices.forEach((list, vi) => {
    if (vi === 1 && !list.length) return;
    // événements continus (notes et silences) sur toute la durée, puis découpe par mesure et en figures
    let pos = fromU;
    const seq = [];
    list.forEach(c => { if (c.s > pos) seq.push({ rest: true, s: pos, e: c.s }); seq.push(c); pos = c.e; });
    if (pos < toU) seq.push({ rest: true, s: pos, e: toU });
    seq.forEach(ev => {
      let s = ev.s, first = true;
      const pitches = ev.rest ? null : ev.ms.slice().sort((a, b) => a - b).map(m => spell(m, key, fifths));
      while (s < ev.e) {
        const bar = Math.floor((s - fromU) / barU), barStart = fromU + bar * barU;
        const segEnd = Math.min(ev.e, barStart + barU);
        const figs = splitFigures(s - barStart, segEnd - s, group, barU);
        figs.forEach((d, i) => {
          const isLastPiece = s + d >= ev.e;
          const item = { start: s - barStart, dur: d, rest: !!ev.rest };
          if (!ev.rest) {
            item.pitches = pitches;
            item.tieStop = !first;
            item.tieStart = !isLastPiece;
            if (first) {
              item.art = ev.art;
              if (vi === 0) { const dy = dynOf(ev.v); if (dy !== lastDyn) { item.dyn = dy; lastDyn = dy; } }
            }
          }
          measures[bar].voices[vi].push(item);
          first = false;
          s += d;
        });
      }
    });
  });
  // voix 2 vide : pas de silences affichés
  measures.forEach(m => { if (!m.voices[1].length) m.voices.length = 1; });
  return { clef, measures };
}

// Partition d'un morceau. opts : { trackIds, fromBar, toBar, bpm, title }
export function buildScoreModel(song, keyId, opts = {}) {
  const meter = syncMeter(song);
  const key = getKey(keyId), fifths = KEY_FIFTHS[key.id] ?? 0;
  const fromBar = Math.max(0, opts.fromBar || 0);
  const toBar = Math.min(song.bars, opts.toBar || song.bars);
  const nBars = Math.max(1, toBar - fromBar);
  const barU = BEATS_PER_BAR * UNITS, fromU = fromBar * barU;
  const tracks = song.tracks.filter(t => t.type !== 'audio' && (!opts.trackIds || opts.trackIds.includes(t.id)));
  const parts = tracks.map(t => {
    const I = inst(t.inst);
    // instruments octaviants : écrits une octave (ou deux) plus haut ou plus bas qu'ils ne sonnent
    const shift = writtenShift(t.inst);
    const notes = trackNotes(t, fromBar * BEATS_PER_BAR, toBar * BEATS_PER_BAR).map(n => (shift ? { ...n, m: n.m + shift } : n));
    const grand = I && GRAND.includes(I.id);
    const staves = grand
      ? [buildStaff(notes.filter(n => n.m >= 60), fromU, barU, nBars, key, fifths, 'treble'), buildStaff(notes.filter(n => n.m < 60), fromU, barU, nBars, key, fifths, 'bass')]
      : [buildStaff(clefFor(I, notes) === 'perc' ? notes.map(n => { let m = n.m; while (m < 64) m += 12; while (m > 77) m -= 12; return { ...n, m }; }) : notes, fromU, barU, nBars, key, fifths, clefFor(I, notes))];
    return { octaveChange: -shift / 12, id: t.id, name: t.name, short: (I && I.court) || t.name.slice(0, 6), gm: I ? (I.gm || 0) : 0, drum: !!(I && (I.drum || I.drumNames)), staves, empty: !notes.length };
  });
  // tempo : repères au début des mesures affichées
  const pts = tempoPoints(song, opts.bpm || 90);
  const tempos = [];
  pts.forEach((p, i) => {
    const bar = Math.round(p.beat / BEATS_PER_BAR);
    if (i === 0) { tempos.push({ bar: fromBar, bpm: Math.round(tempoAtBar(pts, fromBar)), text: null }); return; }
    if (bar < fromBar || bar >= toBar) return;
    const prev = pts[i - 1];
    if (p.ramp) {
      const startBar = Math.round(prev.beat / BEATS_PER_BAR);
      if (startBar >= fromBar && startBar < toBar) tempos.push({ bar: startBar, text: p.bpm < prev.bpm ? 'rit.' : 'accel.' });
      tempos.push({ bar, bpm: Math.round(p.bpm), text: null });
    } else tempos.push({ bar, bpm: Math.round(p.bpm), text: null });
  });
  return { title: opts.title || 'Pupitre', meter, key, fifths, fromBar, toBar, nBars, barU, parts, tempos };
}
function tempoAtBar(pts, bar) {
  const b = bar * BEATS_PER_BAR;
  let i = 0;
  while (i + 1 < pts.length && pts[i + 1].beat <= b) i++;
  const p = pts[i], n = pts[i + 1];
  if (n && n.ramp && n.beat > p.beat) return p.bpm + (n.bpm - p.bpm) * (b - p.beat) / (n.beat - p.beat);
  return p.bpm;
}

// Textes des modes de jeu sur la partition
export const ART_MARKS = {
  stac: { xml: 'staccato', abc: '.' }, spic: { xml: 'staccatissimo', abc: '!wedge!' }, accent: { xml: 'accent', abc: '!accent!' },
  marc: { xml: 'strong-accent', abc: '!marcato!' }, leg: { xml: 'tenuto', abc: '!tenuto!' },
  trill: { orn: 'trill-mark', abc: '!trill!' }, trem: { trem: 3, abc: '!///!' },
  sfz: { dyn: 'sfz', abc: '!sfz!' }, fp: { dyn: 'fp', abc: '"_fp"' },
  pizz: { words: 'pizz.' }, pont: { words: 'sul pont.' }, tasto: { words: 'sul tasto' }, flutter: { words: 'flatt.' },
  mute: { words: 'pal. mute' }, vib: { words: 'molto vib.' }, scoop: { words: 'scoop' }, fall: { words: 'fall' },
  doit: { words: 'doit' }, bend: { words: 'bend' }, grace: { words: 'appogg.' }, cresc: { words: 'cresc.' }, swell: { words: '< >' },
};
// mots à rappeler quand on revient au jeu normal (arco après pizz., ord. après sul pont.…)
export const ART_RETURN = { pizz: 'arco', pont: 'ord.', tasto: 'ord.', mute: 'ord.', flutter: 'ord.' };


