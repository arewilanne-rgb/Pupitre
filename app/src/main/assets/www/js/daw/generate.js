// Générateurs d'accompagnement à partir de la piste d'accords du DAW.
import { getKey, chordById, voiceProgression } from '../theory.js';
import { inst, artsOf } from '../instruments.js';
import { resolveChord, chordVoicings } from './harmony.js';
import { newClip, BEATS_PER_BAR, currentMeter } from './song.js';

export const STYLES = [
  { id: 'tenu', nom: 'Accords tenus', aide: 'Une nappe d\'accords, une ronde par mesure' },
  { id: 'arpege', nom: 'Arpèges', aide: 'Les notes de l\'accord en croches, qui montent et descendent' },
  { id: 'basse', nom: 'Basse', aide: 'La fondamentale de chaque accord, dans le grave' },
  { id: 'ostinato', nom: 'Ostinato', aide: 'Accords répétés en croches, énergie de film' },
  { id: 'pulse', nom: 'Pulsation', aide: 'Accords sur chaque temps, comme un piano rythmique' },
];

function fit(instId, m) {
  const I = inst(instId);
  if (!I) return m;
  let x = m;
  while (x < I.comfort[0]) x += 12;
  while (x > I.comfort[1]) x -= 12;
  return x;
}

// Crée un clip par bloc d'accords consécutifs (entre deux mesures vides), dans le style demandé
export function generateFromChords(song, keyId, track, style) {
  const key = getKey(keyId);
  const bars = [];
  for (let b = 0; b < song.bars; b++) {
    const c = song.chords.find(x => x.bar === b);
    bars.push(c ? resolveChord(c, key) : null);
  }
  // remplit les mesures sans accord par l'accord précédent, jusqu'à la dernière mesure renseignée
  const lastBar = Math.max(-1, ...song.chords.map(c => c.bar));
  if (lastBar < 0) return 0;
  let prev = null;
  for (let b = 0; b <= lastBar; b++) { if (bars[b]) prev = bars[b]; else bars[b] = prev; }
  const chords = bars.slice(0, lastBar + 1);
  const firstBar = chords.findIndex(Boolean);
  if (firstBar < 0) return 0;
  const used = chords.slice(firstBar);
  const voicings = chordVoicings(used);
  const notes = [];
  // les motifs suivent la mesure : 3 temps en 3/4, battue en noire pointée en 6/8…
  const B = BEATS_PER_BAR, P = currentMeter().pulse, eighths = Math.round(B * 2), hold = B - 0.1;
  voicings.forEach((v, i) => {
    const t0 = i * B;
    const id = track.inst;
    if (style === 'tenu') v.slice(1).forEach(m => notes.push({ t: t0, d: hold, m: fit(id, m), v: 0.62 }));
    else if (style === 'basse') notes.push({ t: t0, d: hold, m: fit(id, v[0] - 12 >= 28 ? v[0] - 12 : v[0]), v: 0.72 });
    else if (style === 'arpege') {
      const upper = v.slice(1);
      [v[0] + 12, ...Array.from({length:eighths - 1},(_,i)=>upper[i % upper.length])].forEach((m, k) => notes.push({ t: t0 + k * 0.5, d: 0.5, m: fit(id, m), v: k === 0 ? 0.72 : 0.6 }));
    } else if (style === 'ostinato') {
      // ostinato : coups courts (staccato enregistré) quand l'instrument en dispose
      const stac = artsOf(id).includes('stac') ? { art: 'stac' } : {};
      for (let k = 0; k < eighths; k++) v.slice(1).forEach(m => notes.push({ t: t0 + k * 0.5, d: 0.42, m: fit(id, m), v: (k * 0.5) % P < 1e-6 ? 0.66 : 0.5, ...stac }));
    } else if (style === 'pulse') {
      const n = Math.round(B / P);
      for (let k = 0; k < n; k++) v.slice(1).forEach(m => notes.push({ t: t0 + k * P, d: P * 0.8, m: fit(id, m), v: k === 0 ? 0.7 : 0.55 }));
      notes.push({ t: t0, d: hold, m: fit(id, v[0] - 12 >= 28 ? v[0] - 12 : v[0]), v: 0.6 });
    }
  });
  const start = firstBar * BEATS_PER_BAR;
  const len = used.length * BEATS_PER_BAR;
  // remplace ce qui occupait cette zone sur la piste
  track.clips = track.clips.filter(c => c.start + c.len <= start || c.start >= start + len);
  const name = STYLES.find(s => s.id === style).nom;
  track.clips.push(newClip(start, len, notes, name));
  track.clips.sort((a, b) => a.start - b.start);
  return used.length;
}


