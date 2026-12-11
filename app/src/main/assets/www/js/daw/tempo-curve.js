// 3.26.30 : tempo dessiné et respiration. Deux sortes de points de tempo calculés, rangés dans song.tempo comme les
// changements écrits à la main mais marqués (drawn / breath) et placés au quart de temps près (mesures fractionnaires) :
// - courbe dessinée au doigt ou au stylet sur tout le morceau (points progressifs, simplifiés à ±0,6 bpm) ;
// - respiration : léger ralenti à l'approche de la fin de chaque phrase, puis « a tempo » sur la phrase suivante.
import { BEATS_PER_BAR } from './song.js';
import { tempoPoints, tempoAt, TEMPO_MIN, TEMPO_MAX } from './tempo.js';
import { guessRoles } from './automix.js';

const q = b => Math.round(b * 4) / 4;                         // quart de temps
const toBar = beat => Math.round(beat / BEATS_PER_BAR * 10000) / 10000;
const clampBpm = v => Math.max(TEMPO_MIN, Math.min(TEMPO_MAX, Math.round(v * 10) / 10));
export const manualTempo = song => (song.tempo || []).filter(x => !x.breath && !x.drawn);

// Douglas-Peucker sur (temps, bpm)
function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  let best = 0, at = 0; const a = pts[0], b = pts[pts.length - 1];
  for (let i = 1; i < pts.length - 1; i++) { const p = pts[i], x = (p.beat - a.beat) / ((b.beat - a.beat) || 1), d = Math.abs(p.bpm - (a.bpm + (b.bpm - a.bpm) * x)); if (d > best) { best = d; at = i; } }
  if (best <= tol) return [a, b];
  return simplify(pts.slice(0, at + 1), tol).slice(0, -1).concat(simplify(pts.slice(at), tol));
}
// échantillons dessinés [{ beat, bpm }] → tempo de départ + points progressifs (les changements écrits sont remplacés)
export function drawnTempo(samples, bars) {
  const endBeat = bars * BEATS_PER_BAR - .25;
  const s = samples.filter(p => Number.isFinite(p.beat) && Number.isFinite(p.bpm)).map(p => ({ beat: Math.min(endBeat, Math.max(0, q(p.beat))), bpm: clampBpm(p.bpm) })).sort((a, b) => a.beat - b.beat)
    .filter((p, i, arr) => !i || p.beat > arr[i - 1].beat);
  if (s.length < 2) return null;
  const pts = simplify(s, .6).slice(0, 250), start = pts[0].bpm;
  return { bpm: Math.round(start), tempo: pts.slice(1).filter(p => p.beat > 0 && toBar(p.beat) < bars).map(p => ({ bar: toBar(p.beat), bpm: p.bpm, ramp: true, drawn: true })) };
}

// fins de phrase : silence ≥ ¾ de temps dans la mélodie (ou note longue ≥ 2 temps puis reprise) ; sinon les sections ;
// sinon toutes les 4 mesures. Renvoie les temps où une nouvelle phrase commence.
export function phraseStarts(song) {
  const B = BEATS_PER_BAR, roles = guessRoles(song), lead = song.tracks.find(t => roles[t.id] === 'lead');
  const out = new Set();
  if (lead) {
    const ns = lead.clips.flatMap(c => c.audio ? [] : (c.notes || []).filter(n => n.t < c.len).map(n => ({ a: c.start + n.t, b: c.start + Math.min(c.len, n.t + n.d) }))).sort((x, y) => x.a - y.a);
    for (let i = 1; i < ns.length; i++) { const gap = ns[i].a - ns[i - 1].b, long = ns[i - 1].b - ns[i - 1].a; if ((gap >= .75 || (long >= 2 && gap >= -.05)) && ns[i].a >= B) out.add(q(ns[i].a)); }
  }
  if (out.size < 2) for (const s of song.sections || []) if (s.start > 0) out.add(s.start * B);
  if (out.size < 2) for (let b = 4; b < (song.bars || 0); b += 4) out.add(b * B);
  return [...out].sort((a, b) => a - b).filter((b, i, arr) => !i || b - arr[i - 1] >= 2 * B); // au moins 2 mesures par phrase
}
// respiration : profondeur (0,04 légère … 0,12 romantique), sur les ~2 derniers temps de chaque phrase
export function breathTempo(song, bpm, depth = .06) {
  const manual = manualTempo(song), base = tempoPoints({ ...song, tempo: (song.tempo || []).filter(x => !x.breath) }, bpm), out = [];
  for (const k of phraseStarts(song)) {
    const span = Math.min(2, BEATS_PER_BAR), from = k - span;
    if (from <= 0 || toBar(k) >= song.bars) continue;
    // pas de respiration au milieu d'un changement progressif écrit (on ne superpose pas deux intentions)
    const next = base.find(p => p.beat > from); if (next && next.ramp && next.beat - 1e-6 <= k + span) continue;
    if (manual.some(x => Math.abs(x.bar * BEATS_PER_BAR - k) < 1)) continue;
    const t0 = tempoAt(base, from), t1 = tempoAt(base, k);
    out.push({ bar: toBar(from), bpm: clampBpm(t0), ramp: false, breath: true }, { bar: toBar(k - .01), bpm: clampBpm(t1 * (1 - depth)), ramp: true, breath: true }, { bar: toBar(k), bpm: clampBpm(t1), ramp: false, breath: true });
  }
  return out;
}
export function withTempo(song, list) {
  return list.filter(x => x.bar > 0 && x.bar < song.bars).sort((a, b) => a.bar - b.bar).filter((x, i, arr) => !i || arr[i - 1].bar !== x.bar).slice(0, 256);
}


