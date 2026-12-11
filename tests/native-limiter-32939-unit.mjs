// 3.29.39 : le garde-fou natif (NodeType::Limiter, pwa_dynamics.cpp) donne la même sortie que le worklet
// PupitreLimiter qui sert à l'export. Signal musical synthétique avec crêtes à +6 dBFS, transitoires, passage muet,
// bascule de la vraie crête en cours de lecture ; mono et stéréo ; 44,1 et 48 kHz.
// Nécessite build/native-engine/pwa-limtest (cmake --build build/native-engine) ; sinon le test est ignoré.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
const bin = new URL('../build/native-engine/pwa-limtest', import.meta.url).pathname;
const dsp = fs.readFileSync(new URL('../app/src/main/assets/www/worklets/pupitre-dsp.js', import.meta.url), 'utf8');

function workletRun(sr, input, frames, { ceiling, release, isp, flip = -1 }) {
  const classes = {};
  const ctx = { sampleRate: sr, registerProcessor: (n, c) => { classes[n] = c; }, Date, Math, Float32Array, Float64Array, Array, Number, console,
    AudioWorkletProcessor: class { constructor() { this.port = { postMessage() {}, onmessage: null }; } } };
  vm.runInNewContext(dsp, ctx);
  const lim = new classes['pupitre-limiter']();
  const out = new Float32Array(frames * 2);
  let ispNow = isp;
  for (let q = 0; q * 128 < frames; q++) {
    if (q === flip) ispNow = ispNow ? 0 : 1;
    const L = new Float32Array(128), R = new Float32Array(128);
    for (let k = 0; k < 128; k++) { L[k] = input[2 * (q * 128 + k)]; R[k] = input[2 * (q * 128 + k) + 1]; }
    const o = [new Float32Array(128), new Float32Array(128)];
    lim.process([[L, R]], [o], { ceiling: [ceiling], release: [release], isp: [ispNow] });
    for (let k = 0; k < 128; k++) { out[2 * (q * 128 + k)] = o[0][k]; out[2 * (q * 128 + k) + 1] = o[1][k]; }
  }
  return out;
}
function signal(sr, seconds, mono) {
  const n = Math.floor(sr * seconds / 128) * 128, x = new Float32Array(n * 2);
  let seed = 12345; const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296) * 2 - 1;
  for (let i = 0; i < n; i++) {
    const t = i / sr, quiet = t > seconds * .55 && t < seconds * .7;
    const swell = 0.4 + 1.6 * Math.abs(Math.sin(t * 1.7));
    const hit = (i % Math.floor(sr * .37)) < sr * .004 ? 1.4 * rnd() : 0;
    const l = quiet ? 0 : swell * (0.6 * Math.sin(2 * Math.PI * 220 * t) + 0.3 * Math.sin(2 * Math.PI * 7350 * t + 1)) + hit;
    const r = mono ? l : (quiet ? 0 : swell * (0.5 * Math.sin(2 * Math.PI * 330 * t + .3) + 0.35 * Math.sin(2 * Math.PI * 9100 * t)) - hit * .7);
    x[2 * i] = l; x[2 * i + 1] = r;
  }
  return { x, n };
}
const cases = [
  { sr: 48000, ceiling: 10 ** (-1 / 20), release: .25, isp: 0, mono: false },
  { sr: 48000, ceiling: 10 ** (-.1 / 20), release: .1, isp: 1, mono: false },
  { sr: 44100, ceiling: 10 ** (-1 / 20), release: .25, isp: 1, mono: true },
  { sr: 48000, ceiling: .891, release: .25, isp: 0, mono: false, flip: 300 },
];
test('3.29.39 : garde-fou natif identique au worklet d’export', { skip: !fs.existsSync(bin) && 'pwa-limtest absent' }, () => {
  for (const c of cases) {
    const { x, n } = signal(c.sr, 4, c.mono);
    const ref = workletRun(c.sr, x, n, c);
    const raw = execFileSync(bin, [String(c.sr), String(c.ceiling), String(c.release), String(c.isp), String(c.flip ?? -1)], { input: Buffer.from(x.buffer), maxBuffer: 1 << 28, stdio: ['pipe', 'pipe', 'ignore'] });
    const nat = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
    assert.equal(nat.length, ref.length);
    let diff = 0, peakIn = 0, peakOut = 0;
    for (let i = 0; i < ref.length; i++) { diff = Math.max(diff, Math.abs(nat[i] - ref[i])); peakIn = Math.max(peakIn, Math.abs(x[i])); peakOut = Math.max(peakOut, Math.abs(nat[i])); }
    assert.ok(peakIn > 1.9, 'crêtes de test au-dessus de +5 dBFS');
    assert.ok(peakOut <= c.ceiling * 1.0000001, `plafond tenu (${peakOut} ≤ ${c.ceiling})`);
    assert.ok(diff < 1e-6, `écart natif/worklet ${diff} (${JSON.stringify(c)})`);
  }
});


