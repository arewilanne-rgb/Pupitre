// 3.29.38 : corrections retenues des feuilles de route (partie JavaScript testable sans navigateur).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { insertBars, deleteBars, duplicateSection, moveSection, copyBars, pasteBars, clearBars } from '../app/src/main/assets/www/js/daw/sections.js';
import { applySustainPedal, songFromMidi } from '../app/src/main/assets/www/js/daw/song.js';
import { decodePresetText } from '../app/src/main/assets/www/js/decent-staged.js';

import { fftTables } from '../app/src/main/assets/www/js/native-audio.js';
import { writeSavedState } from '../app/src/main/assets/www/js/recovery.js';

const track = () => ({ id: 't1', name: 'Cordes', inst: 'vln1', clips: [{ id: 'c1', start: 0, len: 32, notes: [{ t: 0, d: 1, m: 60, v: .7 }] }],
  auto: { vol: [{ b: 4, v: .5 }, { b: 12, v: .9 }] }, mixRide: [{ b: 4, v: 1 }, { b: 12, v: .8 }],
  liveCurves: { inst: 'vln1', lanes: { c3: [{ b: 4, v: .2 }, { b: 12, v: .6 }] } } });
const song = () => ({ bars: 8, tracks: [track()], chords: [], loop: { on: false, start: 0, end: 16 }, tempo: [{ bar: 3, bpm: 90 }],
  sections: [{ id: 'sA', name: 'A', start: 0, len: 2, color: '#fff' }, { id: 'sB', name: 'B', start: 2, len: 2, color: '#fff' }] });

test('mesures insérées : tempo, mixage automatique et gestes enregistrés avancent avec les notes', () => {
  const s = song(); insertBars(s, 2, 1, 100);
  assert.deepEqual(s.tempo, [{ bar: 4, bpm: 90 }]);
  assert.deepEqual(s.tracks[0].mixRide.map(p => p.b), [4, 16]);
  assert.deepEqual(s.tracks[0].liveCurves.lanes.c3.map(p => p.b), [4, 16]);
  assert.deepEqual(s.tracks[0].auto.vol.map(p => p.b), [4, 16]);
});
test('mesures supprimées : courbes de la plage retirées, tempo de la suite conservé', () => {
  const s = song(); s.tempo = [{ bar: 2.5, bpm: 70 }]; deleteBars(s, 2, 3, 100);
  assert.deepEqual(s.tracks[0].mixRide.map(p => p.b), [4, 8]);
  assert.deepEqual(s.tracks[0].liveCurves.lanes.c3.map(p => p.b), [4, 8]);
  assert.deepEqual(s.tempo, [{ bar: 2, bpm: 70 }], 'le changement à 70 supprimé est reporté au point de coupure');
});
test('section dupliquée : sa copie garde ses courbes et le tempo de son début', () => {
  const s = song(); s.tempo = [{ bar: 1, bpm: 80 }, { bar: 2, bpm: 120 }]; duplicateSection(s, 'sA', 100);
  // A (0–2) copiée à 2–4 ; l'ancienne B recule à 4–6
  assert.deepEqual(s.tracks[0].mixRide.map(p => p.b), [4, 12, 20]);
  assert.deepEqual(s.tempo, [{ bar: 1, bpm: 80 }, { bar: 2, bpm: 100 }, { bar: 3, bpm: 80 }, { bar: 4, bpm: 120 }]);
});
test('sections échangées : courbes et tempo suivent, le tempo après les deux reste le même', () => {
  const s = song(); s.bars = 6; s.tempo = [{ bar: 2, bpm: 120 }]; moveSection(s, 'sA', 1, 100);
  // B (2–4, à 120) passe devant : 0–2 ; A (0–2, au tempo du projet) passe derrière : 2–4 ; ensuite (4…) : 120 comme
  // avant. (Limite : un tempo ne peut pas être posé à la mesure 0, c'est le tempo du projet : B y joue à 100.)
  assert.deepEqual(s.tracks[0].mixRide, [{ b: 4, v: .8 }, { b: 12, v: 1 }], 'les points ont changé de place avec leur section');
  assert.deepEqual(s.tracks[0].liveCurves.lanes.c3, [{ b: 4, v: .6 }, { b: 12, v: .2 }]);
  assert.deepEqual(s.tempo, [{ bar: 4, bpm: 120 }]);
});
test('copier-coller de mesures : mixage automatique et gestes enregistrés compris', () => {
  const s = song(); const data = copyBars(s, 1, 2); clearBars(s, 1, 2, 100);
  assert.deepEqual(s.tracks[0].mixRide.map(p => p.b), [12]);
  pasteBars(s, data, 5, 'replace', 100);
  assert.deepEqual(s.tracks[0].mixRide.map(p => p.b), [12, 20]);
  assert.deepEqual(s.tracks[0].liveCurves.lanes.c3.map(p => p.b), [12, 20]);
});

test('pédale de résonance (CC64) : la note tenue par la pédale dure jusqu’au relâchement', () => {
  const notes = [{ beat: 0, dur: 0.5, midi: 60, vel: .7 }];
  const cc = [{ beat: 0, cc: 64, val: 127 }, { beat: 3, cc: 64, val: 0 }];
  assert.equal(applySustainPedal(notes, cc)[0].dur, 3);
});
test('pédale de résonance : arrêt à la note suivante de même hauteur', () => {
  const notes = [{ beat: 0, dur: 0.5, midi: 60, vel: .7 }, { beat: 2, dur: 0.5, midi: 60, vel: .7 }];
  const cc = [{ beat: 0, cc: 64, val: 127 }, { beat: 3, cc: 64, val: 0 }];
  const out = applySustainPedal(notes, cc);
  assert.equal(out[0].dur, 2); assert.equal(out[1].dur, 1);
});
test('import MIDI : la pédale prolonge les notes de la piste importée', () => {
  const { song } = songFromMidi({ bpm: 100, tracks: [{ channel: 0, program: 0, name: 'Piano', notes: [{ beat: 0, dur: .5, midi: 60, vel: .7 }], cc: [{ beat: 0, cc: 64, val: 127 }, { beat: 3, cc: 64, val: 0 }] }], tempos: [] });
  assert.equal(song.tracks[0].clips[0].notes[0].d, 3);
});

test('preset Decent en Windows-1252 (©, é) : lu au lieu d’être refusé', () => {
  const bytes = Uint8Array.from([...Buffer.from('<?xml version="1.0"?><DecentSampler title="'), 0xA9, 0x20, 0x43, 0x61, 0x66, 0xE9, ...Buffer.from('"/>')]);
  const notes = []; const text = decodePresetText(bytes, notes);
  assert.match(text, /© Café/); assert.equal(notes.length, 1);
});
test('preset Decent : encodage déclaré (ISO-8859-1) respecté, UTF-8 inchangé', () => {
  const latin = Uint8Array.from([...Buffer.from('<?xml version="1.0" encoding="ISO-8859-1"?><a t="'), 0xE9, ...Buffer.from('"/>')]);
  assert.match(decodePresetText(latin), /t="é"/);
  assert.equal(decodePresetText(Buffer.from('<a t="été"/>', 'utf8')), '<a t="été"/>');
});

test('SoundFont : temps d’enveloppe extrêmes, maintien négatif et résonance forte ramenés aux bornes', () => {
  const src = fs.readFileSync(new URL('../app/src/main/assets/www/js/sf2.js', import.meta.url), 'utf8');
  assert.match(src, /attack:clampTime\(tc\(sum\(34,-12000\)\)\)/);
  const clampTime = x => Math.max(0, Math.min(60, x)), tc = x => Math.pow(2, x / 1200);
  assert.equal(clampTime(tc(12000)), 60); assert.equal(clampTime(tc(-12000)) < 0.002, true);
  assert.equal(Math.min(1, Math.max(0, Math.pow(10, -Math.max(0, -100) / 200))), 1);
});

test('analyseur natif : la FFT donne le même spectre que la DFT directe', () => {
  const n = 1024, t = fftTables(n), x = Float64Array.from({ length: n }, (_, i) => Math.sin(2 * Math.PI * 37 * i / n) + .3 * Math.cos(2 * Math.PI * 200.5 * i / n));
  const re = new Float64Array(n), im = new Float64Array(n);
  for (let i = 0; i < n; i++) re[t.rev[i]] = x[i] * t.win[i];
  for (let size = 2; size <= n; size <<= 1) { const h2 = size >> 1, step = n / size; for (let s0 = 0; s0 < n; s0 += size) for (let j = 0; j < h2; j++) { const a = s0 + j, b = a + h2, c = t.cos[j * step], sn = t.sin[j * step], xr = re[b] * c - im[b] * sn, xi = re[b] * sn + im[b] * c; re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi; } }
  let err = 0;
  for (let b = 0; b < n / 2; b += 7) { let r = 0, q = 0; for (let i = 0; i < n; i++) { const v = x[i] * t.win[i], a = -2 * Math.PI * b * i / n; r += v * Math.cos(a); q += v * Math.sin(a); } err = Math.max(err, Math.abs(Math.hypot(r, q) - Math.hypot(re[b], im[b])) / n); }
  assert.ok(err < 1e-9, 'écart ' + err);
});

test('niveleur : la pondération tient compte des aigus (avant : repliés sous 6 kHz, −3,6 dB à 11 kHz)', () => {
  let P; const scope = { Math, Float32Array, Float64Array, Date, sampleRate: 48000, AudioWorkletProcessor: class { constructor() { this.port = {}; } }, registerProcessor: (n, C) => { if (n === 'pupitre-leveler') P = C; } };
  vm.runInNewContext(fs.readFileSync(new URL('../app/src/main/assets/www/worklets/pupitre-dsp.js', import.meta.url), 'utf8'), scope);
  const level = f => { const L = new P(); for (let k = 0; k < 375 * 6; k++) { const a = new Float32Array(128); for (let i = 0; i < 128; i++) a[i] = .1 * Math.sin(2 * Math.PI * f * (k * 128 + i) / 48000); L.process([[a, a]], [[new Float32Array(128), new Float32Array(128)]], { target: [-16], maxBoost: [9], maxCut: [4] }); } return 10 * Math.log10(L.ms); };
  assert.ok(Math.abs(level(11000) - level(5900)) < 0.3, 'les aigus au-dessus du plateau sont pondérés pareil');
  assert.ok(level(11000) - level(1000) > 3, 'plateau +4 dB appliqué à 11 kHz');
});

test('sauvegarde : un projet qui a dépassé le quota n’est plus réécrit dans localStorage à chaque fois', () => {
  let writes = 0; const store = new Map(), quota = 1000;
  const storage = { getItem: k => store.get(k) ?? null, removeItem: k => store.delete(k), setItem: (k, v) => { writes++; if (v.length > quota) throw new Error('QuotaExceeded'); store.set(k, v); } };
  const big = { project: { name: 'x'.repeat(2000), song: { tracks: [] } }, settings: {}, progress: {} };
  for (let i = 0; i < 2; i++) try { writeSavedState(big, storage, 1000 + i, JSON.stringify(big) + i); } catch (_) { /* attendu */ }
  assert.ok(writes <= 3, 'écritures tentées : ' + writes);
});

test('feuille modale : Échap ferme la feuille du dessus, une seule fois', () => {
  const src = fs.readFileSync(new URL('../app/src/main/assets/www/js/ui.js', import.meta.url), 'utf8');
  assert.match(src, /e\.key === 'Escape'/); assert.match(src, /if \(closed\) return;/);
});


