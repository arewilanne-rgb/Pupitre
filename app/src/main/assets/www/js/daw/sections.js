// Sections du morceau (Intro, Couplet, Refrain…) : une piste au-dessus des accords, comme la piste
// d'arrangement de Cubase. Toutes les opérations travaillent en mesures et agissent sur toutes les pistes
// à la fois : clips, accords, automation et boucle suivent.
import { BEATS_PER_BAR, newClip, uid, r6 } from './song.js';
import { splitAudio } from './audioclip.js';

// 3.29.38 : toutes les courbes posées en temps d'une piste suivent les opérations sur les mesures : automation, mixage
// automatique (mixRide) et gestes enregistrés sur les boutons de l'instrument (liveCurves). Avant, seules les
// automations suivaient : après une insertion ou un déplacement, les deux autres jouaient au mauvais endroit.
function seriesOf(t) {
  const out = Object.entries(t.auto || {}).map(([k, pts]) => ['a:' + k, pts]);
  if (Array.isArray(t.mixRide)) out.push(['m', t.mixRide]);
  if (t.liveCurves?.inst === t.inst) Object.entries(t.liveCurves.lanes || {}).forEach(([k, pts]) => out.push(['l:' + k, pts]));
  return out;
}
function setSeries(t, key, pts) {
  if (key === 'm') { if (pts.length) t.mixRide = pts; else delete t.mixRide; return; }
  if (key.startsWith('l:')) { if (t.liveCurves?.inst !== t.inst) t.liveCurves = { inst: t.inst, lanes: {} }; t.liveCurves.lanes[key.slice(2)] = pts; return; }
  t.auto = t.auto || {}; t.auto[key.slice(2)] = pts;
}
const inRange = (b, from, to) => b >= from - 1e-6 && b < to - 1e-6;
// Changements de tempo (en mesures, song.tempo) : tempo en vigueur au début d'une mesure (paliers ; une rampe compte
// pour son point d'arrivée, approximation suffisante pour reporter le tempo d'une section déplacée).
function tempoAt(song, bar, base) { let v = base; for (const x of song.tempo || []) { if (x.bar <= bar + 1e-6) v = x.bpm; else break; } return v; }
function tidyTempo(song) {
  if (!song.tempo) return;
  song.tempo = song.tempo.filter(x => x.bar > 0).sort((a, b) => a.bar - b.bar).filter((x, i, arr) => !i || Math.abs(arr[i - 1].bar - x.bar) > 1e-6);
  if (!song.tempo.length) delete song.tempo;
}

export const SECTION_NAMES = ['Intro', 'Couplet', 'Refrain', 'Pont', 'Solo', 'Montée', 'Climax', 'Final'];
export const SECTION_COLORS = ['#7fb5e1', '#94c383', '#e3b25e', '#c9a1e2', '#e98fb0', '#6fd0d6', '#e9785d', '#b7e07a'];

export function sectionsOf(song) { return (song.sections || []).slice().sort((a, b) => a.start - b.start); }
export function sectionAt(song, bar) { return sectionsOf(song).find(s => bar >= s.start && bar < s.start + s.len) || null; }
// Place libre à partir d'une mesure (jusqu'à la section suivante ou la fin du morceau)
export function freeSpace(song, bar) {
  const next = sectionsOf(song).find(s => s.start > bar);
  return Math.max(1, (next ? next.start : song.bars) - bar);
}
export function colorFor(name, i = 0) {
  const k = SECTION_NAMES.indexOf(name);
  return SECTION_COLORS[(k >= 0 ? k : i) % SECTION_COLORS.length];
}

// Coupe tous les clips qui chevauchent une position (en temps)
export function splitAt(song, beat, bpm) {
  song.tracks.forEach(t => {
    const add = [];
    t.clips.forEach(c => {
      const at = beat - c.start;
      if (at <= 1e-6 || at >= c.len - 1e-6) return;
      if (c.audio) { add.push(splitAudio(c, at, bpm, uid('c'))); return; }
      add.push(newClip(c.start + at, c.len - at, c.notes.filter(n => n.t + n.d > at && n.t < c.len).map(n => ({ ...n, t: r6(Math.max(0, n.t - at)), d: r6(n.d - Math.max(0, at - n.t)) })), c.name));
      c.notes = c.notes.filter(n => n.t < at).map(n => ({ ...n, d: r6(Math.min(n.d, at - n.t)) }));
      c.len = r6(at);
    });
    t.clips.push(...add);
    t.clips.sort((a, b) => a.start - b.start);
  });
}

// Décale tout ce qui commence à partir de « at » (en temps) de « d » temps
function shiftFrom(song, at, d) {
  song.tracks.forEach(t => {
    t.clips.forEach(c => { if (c.start >= at - 1e-6) c.start = r6(c.start + d); });
    seriesOf(t).forEach(([, pts]) => pts.forEach(p => { if (p.b >= at - 1e-6) p.b = r6(p.b + d); }));
  });
  (song.tempo || []).forEach(x => { if (x.bar * BEATS_PER_BAR >= at - 1e-6) x.bar = r6(x.bar + d / BEATS_PER_BAR); });
  song.chords.forEach(c => { if (c.bar * BEATS_PER_BAR >= at - 1e-6) c.bar += Math.round(d / BEATS_PER_BAR); });
  (song.sections || []).forEach(s => { if (s.start * BEATS_PER_BAR >= at - 1e-6) s.start += Math.round(d / BEATS_PER_BAR); });
  if (song.loop) {
    if (song.loop.start >= at - 1e-6) song.loop.start = Math.max(0, song.loop.start + d);
    if (song.loop.end > at + 1e-6) song.loop.end = Math.max(song.loop.start + BEATS_PER_BAR, song.loop.end + d);
  }
}

// Contenu d'une plage (clips, accords, automation), en positions relatives au début de la plage
function extract(song, from, to, base = null) {
  const clips = {}, autos = {};
  song.tracks.forEach(t => {
    clips[t.id] = t.clips.filter(c => c.start >= from - 1e-6 && c.start < to - 1e-6).map(c => ({ ...JSON.parse(JSON.stringify(c)), start: r6(c.start - from) }));
    autos[t.id] = {};
    seriesOf(t).forEach(([k, pts]) => { autos[t.id][k] = pts.filter(p => inRange(p.b, from, to)).map(p => ({ ...p, b: r6(p.b - from) })); });
  });
  const chords = song.chords.filter(c => c.bar * BEATS_PER_BAR >= from && c.bar * BEATS_PER_BAR < to).map(c => ({ ...c, bar: c.bar - from / BEATS_PER_BAR }));
  // tempo : changements de la plage, et tempo en vigueur à son début (une section déplacée garde son tempo)
  const fb = from / BEATS_PER_BAR, tb = to / BEATS_PER_BAR;
  const tempo = song.tempo?.length ? (song.tempo.filter(x => x.bar >= fb - 1e-6 && x.bar < tb - 1e-6).map(x => ({ ...x, bar: r6(x.bar - fb) }))) : null;
  if (tempo && !tempo.some(x => x.bar < 1e-6)) tempo.unshift({ bar: 0, bpm: tempoAt(song, fb, base), start: true });
  return { clips, autos, chords, tempo };
}
function paste(song, data, at, base = null) {
  song.tracks.forEach(t => {
    (data.clips[t.id] || []).forEach(c => t.clips.push({ ...JSON.parse(JSON.stringify(c)), id: uid('c'), start: r6(c.start + at) }));
    t.clips.sort((a, b) => a.start - b.start);
    Object.entries(data.autos[t.id] || {}).forEach(([k, pts]) => {
      if (!pts.length) return;
      const cur = seriesOf(t).find(([key]) => key === k)?.[1] || [];
      setSeries(t, k, cur.concat(pts.map(p => ({ ...p, b: r6(p.b + at) }))).sort((a, b) => a.b - b.b));
    });
  });
  data.chords.forEach(c => { song.chords = song.chords.filter(x => x.bar !== c.bar + at / BEATS_PER_BAR); song.chords.push({ ...c, bar: c.bar + at / BEATS_PER_BAR }); });
  song.chords.sort((a, b) => a.bar - b.bar);
  if (data.tempo) {
    const ab = at / BEATS_PER_BAR;
    data.tempo.forEach(x => {
      const bar = r6(x.bar + ab);
      // tempo de départ reporté seulement s'il change quelque chose (et jamais à la mesure 0 : c'est le tempo du projet)
      if (x.start && (x.bpm == null || bar <= 0 || tempoAt(song, bar, base) === x.bpm)) return;
      song.tempo = (song.tempo || []).filter(y => Math.abs(y.bar - bar) > 1e-6);
      const { start, ...point } = x; song.tempo.push({ ...point, bar });
    });
    tidyTempo(song);
  }
}
function clearSeries(song, from, to) {
  song.tracks.forEach(t => seriesOf(t).forEach(([k, pts]) => setSeries(t, k, pts.filter(p => !inRange(p.b, from, to)))));
}
function removeRange(song, from, to) {
  song.tracks.forEach(t => {
    t.clips = t.clips.filter(c => !(c.start >= from - 1e-6 && c.start < to - 1e-6));
  });
  clearSeries(song, from, to);
  // tempo : les changements de la plage disparaissent ; le dernier d'entre eux est reporté au point de coupure, pour
  // que la suite du morceau garde son tempo
  if (song.tempo?.length) {
    const fb = from / BEATS_PER_BAR, tb = to / BEATS_PER_BAR, gone = song.tempo.filter(x => x.bar >= fb - 1e-6 && x.bar < tb - 1e-6);
    song.tempo = song.tempo.filter(x => !gone.includes(x));
    const last = gone.at(-1);
    if (last && fb > 0 && !song.tempo.some(x => Math.abs(x.bar - tb) < 1e-6)) song.tempo.push({ ...last, bar: tb, ramp: undefined });
    song.tempo.forEach(x => { if (x.ramp === undefined) delete x.ramp; });
    tidyTempo(song);
  }
  song.chords = song.chords.filter(c => !(c.bar * BEATS_PER_BAR >= from && c.bar * BEATS_PER_BAR < to));
  shiftFrom(song, to, -(to - from));
}

export function addSection(song, start, len, name) {
  song.sections = sectionsOf(song).filter(s => s.start + s.len <= start || s.start >= start + len);
  const sec = { id: uid('s'), name: name || 'Section', start, len, color: colorFor(name, song.sections.length) };
  song.sections.push(sec);
  song.sections.sort((a, b) => a.start - b.start);
  if (start + len > song.bars) song.bars = start + len;
  return sec;
}

// Copie de la section juste après elle ; tout ce qui suit est décalé
export function duplicateSection(song, id, bpm) {
  const sec = sectionsOf(song).find(s => s.id === id);
  if (!sec) return null;
  const from = sec.start * BEATS_PER_BAR, to = (sec.start + sec.len) * BEATS_PER_BAR, len = to - from;
  splitAt(song, from, bpm); splitAt(song, to, bpm);
  const data = extract(song, from, to, bpm);
  shiftFrom(song, to, len);
  paste(song, data, to, bpm);
  song.bars += sec.len;
  const copy = { ...JSON.parse(JSON.stringify(sec)), id: uid('s'), start: sec.start + sec.len };
  song.sections.push(copy);
  song.sections.sort((a, b) => a.start - b.start);
  return copy;
}

// Supprime la section et son contenu ; la suite du morceau recule
export function deleteSection(song, id, bpm, keepContent = false) {
  const sec = sectionsOf(song).find(s => s.id === id);
  if (!sec) return;
  song.sections = song.sections.filter(s => s.id !== id);
  if (keepContent) return;
  const from = sec.start * BEATS_PER_BAR, to = (sec.start + sec.len) * BEATS_PER_BAR;
  splitAt(song, from, bpm); splitAt(song, to, bpm);
  removeRange(song, from, to);
  song.bars = Math.max(4, song.bars - sec.len);
}

// Échange la section avec sa voisine (dir = -1 avant, +1 après)
export function moveSection(song, id, dir, bpm) {
  const list = sectionsOf(song);
  const i = list.findIndex(s => s.id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return false;
  const a = dir > 0 ? list[i] : list[j], b = dir > 0 ? list[j] : list[i]; // a avant b
  if (a.start + a.len !== b.start) return false; // seulement des sections qui se touchent
  const aFrom = a.start * BEATS_PER_BAR, aTo = b.start * BEATS_PER_BAR, bTo = (b.start + b.len) * BEATS_PER_BAR;
  [aFrom, aTo, bTo].forEach(x => splitAt(song, x, bpm));
  const dataA = extract(song, aFrom, aTo, bpm), dataB = extract(song, aTo, bTo, bpm);
  // vide les deux plages puis recolle dans l'autre ordre
  song.tracks.forEach(t => {
    t.clips = t.clips.filter(c => !(c.start >= aFrom - 1e-6 && c.start < bTo - 1e-6));
  });
  clearSeries(song, aFrom, bTo);
  song.chords = song.chords.filter(c => !(c.bar * BEATS_PER_BAR >= aFrom && c.bar * BEATS_PER_BAR < bTo));
  // tempo : celui qui suit les deux sections reste celui d'avant l'échange
  const afterBpm = song.tempo?.length ? tempoAt(song, bTo / BEATS_PER_BAR, bpm) : null;
  if (song.tempo) { song.tempo = song.tempo.filter(x => !(x.bar >= aFrom / BEATS_PER_BAR - 1e-6 && x.bar < bTo / BEATS_PER_BAR - 1e-6)); tidyTempo(song); }
  paste(song, dataB, aFrom, bpm);
  paste(song, dataA, aFrom + (bTo - aTo), bpm);
  if (afterBpm != null && tempoAt(song, bTo / BEATS_PER_BAR, bpm) !== afterBpm && !(song.tempo || []).some(x => Math.abs(x.bar - bTo / BEATS_PER_BAR) < 1e-6)) { song.tempo = song.tempo || []; song.tempo.push({ bar: bTo / BEATS_PER_BAR, bpm: afterBpm }); tidyTempo(song); }
  const sb = song.sections.find(s => s.id === b.id), sa = song.sections.find(s => s.id === a.id);
  sb.start = a.start; sa.start = a.start + b.len;
  song.sections.sort((x, y) => x.start - y.start);
  return true;
}

// Propose des sections à partir des noms de clips (morceau importé de l'École : Intro, A, BEATS_PER_BAR, Pont…)
export function sectionsFromClips(song) {
  const NAMES = { intro: 'Intro', a: 'Couplet', "a'": 'Couplet', b: 'Refrain', pont: 'Pont', c: 'Pont', coda: 'Final' };
  const ranges = new Map();
  song.tracks.forEach(t => t.clips.forEach(c => {
    if (!c.name || c.start % BEATS_PER_BAR || c.len % BEATS_PER_BAR) return;
    const k = c.start / BEATS_PER_BAR + ':' + c.len / BEATS_PER_BAR;
    if (!ranges.has(k)) ranges.set(k, { start: c.start / BEATS_PER_BAR, len: c.len / BEATS_PER_BAR, name: NAMES[c.name.toLowerCase()] || c.name });
  }));
  const out = [];
  [...ranges.values()].sort((a, b) => a.start - b.start || b.len - a.len).forEach(r => {
    if (out.some(s => r.start < s.start + s.len && s.start < r.start + r.len)) return;
    out.push(r);
  });
  return out;
}

// ---------- Plage de mesures (sélection sur la règle) : toutes les pistes, de la mesure « from » (incluse) à « to » (exclue) ----------
// Contenu de la plage, sans toucher au morceau : clips coupés aux bords, automation et accords en positions relatives
export function copyBars(song, fromBar, toBar) {
  const from = fromBar * BEATS_PER_BAR, to = toBar * BEATS_PER_BAR;
  const clips = {}, autos = {};
  song.tracks.forEach(t => {
    clips[t.id] = [];
    t.clips.forEach(c => {
      const s = Math.max(from, c.start), e = Math.min(to, c.start + c.len);
      if (e - s < 1e-6) return;
      if (c.audio) { if (c.start >= from - 1e-6 && c.start + c.len <= to + 1e-6) clips[t.id].push({ ...JSON.parse(JSON.stringify(c)), start: r6(c.start - from) }); return; }
      const off = s - c.start;
      const notes = c.notes.filter(n => n.t < c.len && n.t + n.d > off + 1e-6 && n.t < e - c.start - 1e-6)
        .map(n => ({ ...n, t: r6(Math.max(0, n.t - off)), d: r6(Math.min(n.t + n.d, e - c.start) - Math.max(n.t, off)) }));
      clips[t.id].push({ ...JSON.parse(JSON.stringify(c)), notes, start: r6(s - from), len: r6(e - s) });
    });
    autos[t.id] = {};
    seriesOf(t).forEach(([k, pts]) => { autos[t.id][k] = pts.filter(p => inRange(p.b, from, to)).map(p => ({ ...p, b: r6(p.b - from) })); });
  });
  const chords = song.chords.filter(c => c.bar >= fromBar && c.bar < toBar).map(c => ({ ...c, bar: c.bar - fromBar }));
  return { bars: toBar - fromBar, clips, autos, chords };
}
// Vide la plage (la place reste)
export function clearBars(song, fromBar, toBar, bpm) {
  const from = fromBar * BEATS_PER_BAR, to = toBar * BEATS_PER_BAR;
  splitAt(song, from, bpm); splitAt(song, to, bpm);
  song.tracks.forEach(t => {
    t.clips = t.clips.filter(c => !(c.start >= from - 1e-6 && c.start < to - 1e-6));
  });
  clearSeries(song, from, to);
  song.chords = song.chords.filter(c => !(c.bar >= fromBar && c.bar < toBar));
}
// Ajoute n mesures vides à la mesure « atBar » ; la suite du morceau avance
export function insertBars(song, atBar, n, bpm) {
  const at = atBar * BEATS_PER_BAR;
  splitAt(song, at, bpm);
  const grow = (song.sections || []).filter(x => x.start < atBar && x.start + x.len > atBar); // section coupée : elle s'allonge
  shiftFrom(song, at, n * BEATS_PER_BAR);
  grow.forEach(x => { x.len += n; });
  song.bars += n;
}
// Supprime la plage et son contenu ; la suite du morceau recule
export function deleteBars(song, fromBar, toBar, bpm) {
  const from = fromBar * BEATS_PER_BAR, to = toBar * BEATS_PER_BAR, n = toBar - fromBar;
  splitAt(song, from, bpm); splitAt(song, to, bpm);
  // sections : celles qui sont dedans disparaissent, celles qui débordent raccourcissent
  song.sections = (song.sections || []).filter(x => !(x.start >= fromBar && x.start + x.len <= toBar));
  song.sections.forEach(x => {
    const a = Math.max(x.start, fromBar), b = Math.min(x.start + x.len, toBar);
    if (b > a && x.start < fromBar) x.len -= b - a;
    else if (b > a) { x.len -= b - a; x.start = toBar; }
  });
  removeRange(song, from, to);
  song.bars = Math.max(4, song.bars - n);
}
// Colle une copie à la mesure « atBar » : en insérant (la suite avance) ou en remplaçant ce qui s'y trouve
export function pasteBars(song, data, atBar, mode, bpm) {
  if (mode === 'insert') insertBars(song, atBar, data.bars, bpm);
  else clearBars(song, atBar, atBar + data.bars, bpm);
  const at = atBar * BEATS_PER_BAR;
  song.tracks.forEach(t => {
    (data.clips[t.id] || []).forEach(c => t.clips.push({ ...JSON.parse(JSON.stringify(c)), id: uid('c'), start: r6(c.start + at) }));
    t.clips.sort((a, b) => a.start - b.start);
    Object.entries(data.autos[t.id] || {}).forEach(([k, pts]) => {
      if (!pts.length) return;
      // ancien presse-papiers (avant 3.29.38) : clés d'automation sans préfixe
      const key = /^(a:|m$|l:)/.test(k) ? k : 'a:' + k, cur = seriesOf(t).find(([x]) => x === key)?.[1] || [];
      setSeries(t, key, cur.concat(pts.map(p => ({ ...p, b: r6(p.b + at) }))).sort((a, b) => a.b - b.b));
    });
  });
  data.chords.forEach(c => { song.chords = song.chords.filter(x => x.bar !== c.bar + atBar); song.chords.push({ ...c, bar: c.bar + atBar }); });
  song.chords.sort((a, b) => a.bar - b.bar);
  if (atBar + data.bars > song.bars) song.bars = atBar + data.bars;
}
// Transpose les notes de la plage (demi-tons), sans les percussions
export function transposeBars(song, fromBar, toBar, semis, isDrum = () => false) {
  const from = fromBar * BEATS_PER_BAR, to = toBar * BEATS_PER_BAR;
  let n = 0;
  song.tracks.forEach(t => {
    if (t.type === 'audio' || isDrum(t)) return;
    t.clips.forEach(c => c.notes.forEach(x => { const b = c.start + x.t; if (b >= from - 1e-6 && b < to - 1e-6 && x.t < c.len) { x.m = Math.max(0, Math.min(127, x.m + semis)); n++; } }));
  });
  return n;
}


