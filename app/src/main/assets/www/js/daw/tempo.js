// Carte du tempo : tempo de départ (project.bpm) et changements song.tempo = [{ bar, bpm, ramp }].
// Un changement « ramp » est atteint progressivement depuis le point précédent (rallentando, accelerando) ;
// sinon le tempo change d'un coup au début de la mesure. Le tempo varie linéairement en fonction du temps (noire).
import { BEATS_PER_BAR } from './song.js';

export const TEMPO_MIN = 30, TEMPO_MAX = 240;

export function hasTempoChanges(song) { return !!(song && Array.isArray(song.tempo) && song.tempo.length); }

// Points absolus en temps (noires), triés ; le premier est toujours au temps 0
export function tempoPoints(song, bpm) {
  const pts = [{ beat: 0, bpm, ramp: false }];
  (hasTempoChanges(song) ? song.tempo : []).slice().sort((a, b) => a.bar - b.bar).forEach(t => {
    if (!(t.bar > 0)) return;
    pts.push({ beat: t.bar * BEATS_PER_BAR, bpm: Math.max(TEMPO_MIN, Math.min(TEMPO_MAX, t.bpm)), ramp: !!t.ramp, bar: t.bar, auto: !!(t.drawn || t.breath) });
  });
  return pts;
}

// Tempo à un temps donné
export function tempoAt(points, beat) {
  let i = 0;
  while (i + 1 < points.length && points[i + 1].beat <= beat) i++;
  const p = points[i], n = points[i + 1];
  if (n && n.ramp && n.beat > p.beat) return p.bpm + (n.bpm - p.bpm) * (beat - p.beat) / (n.beat - p.beat);
  return p.bpm;
}

// Secondes écoulées dans un segment [b0, b) où le tempo va linéairement de t0 (en b0) avec la pente k (bpm par temps)
function segSeconds(t0, k, db) {
  if (Math.abs(k) < 1e-9) return db * 60 / t0;
  return 60 / k * Math.log((t0 + k * db) / t0);
}
function segBeats(t0, k, ds) {
  if (Math.abs(k) < 1e-9) return ds * t0 / 60;
  return t0 * (Math.exp(k * ds / 60) - 1) / k;
}

// Conversion temps ↔ secondes relative à offset (début de la lecture) : { bt(b), tb(s), bpmAt(b) }
export function timeMap(points, offset = 0) {
  // segments absolus : début, tempo au début, pente, secondes cumulées au début
  const segs = [];
  let secs = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i], n = points[i + 1];
    const k = n && n.ramp && n.beat > p.beat ? (n.bpm - p.bpm) / (n.beat - p.beat) : 0;
    segs.push({ b0: p.beat, t0: p.bpm, k, s0: secs, b1: n ? n.beat : Infinity });
    if (n) secs += segSeconds(p.bpm, k, n.beat - p.beat);
  }
  const segAtBeat = b => { let i = 0; while (i + 1 < segs.length && segs[i + 1].b0 <= b) i++; return segs[i]; };
  const secAt = b => { const g = segAtBeat(b); return g.s0 + segSeconds(g.t0, g.k, b - g.b0); };
  const beatAt = s => { let i = 0; while (i + 1 < segs.length && segs[i + 1].s0 <= s) i++; const g = segs[i]; return g.b0 + segBeats(g.t0, g.k, s - g.s0); };
  const base = secAt(offset);
  return {
    bt: b => secAt(offset + b) - base,
    tb: s => beatAt(base + s) - offset,
    bpmAt: b => tempoAt(points, offset + b),
  };
}


