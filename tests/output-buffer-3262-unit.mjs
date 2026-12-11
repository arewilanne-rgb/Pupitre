// 3.26.2 : tampon de sortie demandé sur Android et mesure de la charge du moteur audio
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { chooseLatencyHint, ANDROID_BUFFER_S, isAndroidAgent, isStableHint, bufferLookAhead } from '../app/src/main/assets/www/js/output-buffer.js';

test('Android : durée en secondes au lieu des catégories (≤ 21 ms sur Android)', () => {
  assert.equal(chooseLatencyHint({ mode: 'auto', route: 'speaker', android: true, tablet: true }), ANDROID_BUFFER_S.auto);
  assert.equal(chooseLatencyHint({ mode: 'auto', route: 'wired', android: true }), ANDROID_BUFFER_S.auto);
  assert.equal(chooseLatencyHint({ mode: 'auto', route: 'bluetooth', android: true }), ANDROID_BUFFER_S.stable);
  assert.equal(chooseLatencyHint({ mode: 'stable', route: 'speaker', android: true }), ANDROID_BUFFER_S.stable);
  // le mode économie ou un mastering chargé ne réduisent plus le tampon (« balanced » ≈ 20 ms sur Android)
  assert.equal(chooseLatencyHint({ mode: 'auto', android: true, lowPower: true, heavy: true }), ANDROID_BUFFER_S.auto);
  assert.equal(chooseLatencyHint({ mode: 'rapide', android: true }), 'interactive');
  // Chromium plafonne une durée exacte à 8192 trames : 170 ms à 48 kHz
  assert.ok(ANDROID_BUFFER_S.stable * 48000 <= 8192);
  assert.ok(ANDROID_BUFFER_S.auto * 48000 >= 4 * 1024);
});

test('Ordinateur : comportement des versions précédentes conservé', () => {
  assert.equal(chooseLatencyHint({ mode: 'auto', route: 'speaker' }), 'interactive');
  assert.equal(chooseLatencyHint({ mode: 'auto', lowPower: true }), 'balanced');
  assert.equal(chooseLatencyHint({ mode: 'auto', heavy: true }), 'balanced');
  assert.equal(chooseLatencyHint({ mode: 'auto', tablet: true }), 'playback');
  assert.equal(chooseLatencyHint({ mode: 'auto', route: 'bluetooth' }), 'playback');
  assert.equal(chooseLatencyHint({ mode: 'stable' }), 'playback');
  assert.equal(chooseLatencyHint({ mode: 'rapide', route: 'bluetooth' }), 'interactive');
});

test('Détection Android, mode stable et avance de programmation', () => {
  assert.ok(isAndroidAgent('Mozilla/5.0 (Linux; Android 16; SM-X906B Build/BP2A; wv) AppleWebKit/537.36 Chrome/142.0 Safari/537.36'));
  assert.ok(!isAndroidAgent('Mozilla/5.0 (X11; Linux x86_64) Chrome/153.0'));
  assert.ok(isStableHint(0.1) && isStableHint('playback') && !isStableHint('interactive') && !isStableHint('balanced'));
  assert.equal(bufferLookAhead('interactive', 0.004), 0);
  assert.equal(bufferLookAhead(0.1, 0.1), 0.1);
  assert.equal(bufferLookAhead(0.1, 0), 0.1);        // baseLatency inconnue : la durée demandée
  assert.equal(bufferLookAhead(0.17, 0.171), 0.171);
  assert.equal(bufferLookAhead(0.17, 0.9), 0.25);    // borné
});

// Le limiteur de garde-fou est exécuté avec une horloge simulée : le moteur calcule des paquets de B blocs à une
// charge connue puis attend. La charge estimée (après correction du main thread) doit retrouver la vraie.
function loadLimiter() {
  const src = fs.readFileSync(new URL('../app/src/main/assets/www/worklets/pupitre-dsp.js', import.meta.url), 'utf8');
  const reg = {}, clock = { t: 0 };
  class AudioWorkletProcessor { constructor() { this.port = { postMessage: m => { this.port.last = m; }, onmessage: null }; } }
  const sandbox = { AudioWorkletProcessor, registerProcessor: (n, c) => { reg[n] = c; }, sampleRate: 48000, Date: { now: () => Math.floor(clock.t) }, Math, Float32Array, Float64Array, Array };
  vm.runInNewContext(src, sandbox);
  return { L: reg['pupitre-limiter'], clock };
}
function simulate(load, B, seconds = 4) {
  const { L, clock } = loadLimiter();
  const lim = new L();
  const q = 128000 / 48000, inp = [[new Float32Array(128), new Float32Array(128)]], out = [[new Float32Array(128), new Float32Array(128)]];
  const params = { ceiling: [0.9], release: [0.25], isp: [0] };
  // phase aléatoire déterministe de l'horloge à la milliseconde
  clock.t = 0.37;
  const bursts = Math.round(seconds * 1000 / (B * q));
  for (let k = 0; k < bursts; k++) {
    const start = k * B * q + 0.37;
    for (let i = 0; i < B; i++) { clock.t = start + (i + 1) * load * q; lim.process(inp, out, params); }
  }
  lim.port.onmessage({ data: 'load' });
  const d = lim.port.last;
  const est = d.busy / d.wall;
  return B >= 4 ? (est * B - 1) / (B - 1) : est;
}
test('Charge du moteur : estimation à ±6 points pour un tampon de 100 ms', () => {
  for (const load of [0.3, 0.6, 0.85]) {
    const v = simulate(load, 37);
    assert.ok(Math.abs(v - load) < 0.06, `charge ${load} estimée ${v}`);
  }
  // tampon de 21 ms (8 blocs) : estimation encore utilisable
  assert.ok(Math.abs(simulate(0.6, 8) - 0.6) < 0.08);
});
test('Charge du moteur : la sortie du limiteur est inchangée par la mesure', () => {
  const { L, clock } = loadLimiter();
  const a = new L(), b = new L();
  const mk = () => [[Float32Array.from({ length: 128 }, (_, i) => Math.sin(i / 5) * 1.4), Float32Array.from({ length: 128 }, (_, i) => Math.cos(i / 7) * 1.2)]];
  const oa = [[new Float32Array(128), new Float32Array(128)]], ob = [[new Float32Array(128), new Float32Array(128)]];
  const params = { ceiling: [0.89], release: [0.25], isp: [0] };
  for (let k = 0; k < 50; k++) { clock.t = k * 2.7; a.process(mk(), oa, params); clock.t = k * 0.4; b.process(mk(), ob, params); }
  assert.deepEqual([...oa[0][0]], [...ob[0][0]]);
  assert.deepEqual([...oa[0][1]], [...ob[0][1]]);
});


