// 3.16 : traitements AudioWorklet ajoutés (transitoires, transposeur de la réverbération scintillante)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const src = fs.readFileSync(path.resolve(import.meta.dirname, '../app/src/main/assets/www/worklets/pupitre-dsp.js'), 'utf8');
const reg = {};
const sandbox = { sampleRate: 48000, Math, Float32Array, Float64Array, registerProcessor: (n, c) => { reg[n] = c; } };
sandbox.AudioWorkletProcessor = class { constructor() { this.port = { onmessage: null, postMessage() {} }; } };
vm.createContext(sandbox);
vm.runInContext(src, sandbox);
const N = 48000;
function run(name, input, params) {
  const P = new reg[name](), out = new Float32Array(input.length);
  for (let o = 0; o < input.length; o += 128) {
    const a = input.subarray(o, o + 128), b = new Float32Array(a.length);
    P.process([[a, a]], [[b, new Float32Array(a.length)]], params);
    out.set(b, o);
  }
  return out;
}
const rms = (x, a = 0, b = x.length) => { let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / (b - a)); };
const peak = (x, a, b) => { let m = 0; for (let i = a; i < b; i++) m = Math.max(m, Math.abs(x[i])); return m; };
const bursts = new Float32Array(N); for (let k = 0; k < 4; k++) for (let i = 0; i < 9000; i++) bursts[k * 12000 + i] = Math.sin(i * 0.3) * Math.exp(-i / 2000);

test('All worklet processors register', () => {
  for (const n of ['pupitre-limiter', 'pupitre-leveler', 'pupitre-transient', 'pupitre-pitch', 'pupitre-resonator']) assert.ok(reg[n], n);
});
test('Transient shaper: attack and sustain act separately, finite output', () => {
  const p0 = { attack: [0], sustain: [0], output: [1] };
  const neutral = run('pupitre-transient', bursts, p0);
  const up = run('pupitre-transient', bursts, { ...p0, attack: [1] });
  const down = run('pupitre-transient', bursts, { ...p0, attack: [-1] });
  const tail = run('pupitre-transient', bursts, { ...p0, sustain: [-1] });
  const pk = x => peak(x, 12000, 12700), tl = x => rms(x, 16000, 21000);
  assert.ok(pk(up) > pk(neutral) * 2, 'attack +');
  assert.ok(pk(down) < pk(neutral) * 0.6, 'attack −');
  assert.ok(Math.abs(tl(up) / tl(neutral) - 1) < 0.5, 'attack leaves the tail mostly alone');
  assert.ok(tl(tail) < tl(neutral) * 0.75, 'sustain − shortens the tail');
  assert.ok([...up, ...down, ...tail].every(Number.isFinite));
});
test('Transient shaper keeps a steady tone within 1 dB', () => {
  const steady = new Float32Array(N).map((_, i) => 0.5 * Math.sin(i * 0.034));
  for (const a of [-1, 1]) {
    const out = run('pupitre-transient', steady, { attack: [a], sustain: [0], output: [1] });
    assert.ok(Math.abs(20 * Math.log10(rms(out, 8000) / rms(steady, 8000))) < 1, String(a));
  }
});
test('Pitch shifter raises a 440 Hz tone by an octave', () => {
  const sine = new Float32Array(N).map((_, i) => Math.sin(2 * Math.PI * 440 * i / 48000));
  const out = run('pupitre-pitch', sine, { ratio: [2] });
  let z = 0; for (let i = N / 2 + 1; i < N; i++) if (out[i - 1] < 0 && out[i] >= 0) z++;
  assert.ok(Math.abs(z * 2 - 880) < 20, 'frequency ' + z * 2);
  assert.ok(out.every(Number.isFinite));
});
test('3.18.1 leveler keeps musical dynamics: a p after an f stays p, a quiet piece is still brought up', () => {
  const fs = 48000, sec = s => Math.round(s * fs), tone = (a, n) => new Float32Array(n).map((_, i) => a * Math.sin(2 * Math.PI * 440 * i / fs));
  const loud = tone(0.5, sec(8)), quiet = tone(0.05, sec(8)), seq = new Float32Array(loud.length + quiet.length); seq.set(loud); seq.set(quiet, loud.length);
  const P = { target: [-14], maxBoost: [4], maxCut: [2] };
  const out = run('pupitre-leveler', seq, P), db = (x, a, b) => 20 * Math.log10(rms(x, a, b));
  const kept = db(out, sec(6), sec(8)) - db(out, sec(14), sec(16));
  assert.ok(kept > 17, 'f → p : ' + kept.toFixed(1) + ' dB gardés sur 20');
  const alone = run('pupitre-leveler', quiet, P), boost = db(alone, sec(6), sec(8)) - db(quiet, sec(6), sec(8));
  assert.ok(boost > 3 && boost < 4.5, 'morceau doux remonté de ' + boost.toFixed(1) + ' dB');
  assert.ok(out.every(Number.isFinite) && alone.every(Number.isFinite));
});
test('3.19.0 resonator rings on the notes of the scale only, decays, stays finite', () => {
  const fs = 48000, mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  const freqs = []; for (let m = 48; m <= 84; m++) if ([2, 5, 7, 9, 0].includes(m % 12)) freqs.push(mtof(m));
  const ring = f => {
    const P = new reg['pupitre-resonator']({ processorOptions: { freqs } }), n = fs * 2, out = new Float32Array(n);
    const x = new Float32Array(n).map((_, i) => i < fs * 0.5 ? 0.3 * Math.sin(2 * Math.PI * f * i / fs) : 0);
    for (let o = 0; o < n; o += 128) { const a = x.subarray(o, o + 128), L = new Float32Array(a.length), R = new Float32Array(a.length); P.process([[a, a]], [[L, R]], { decay: [1.8], damp: [0.35] }); out.set(L, o); }
    return out;
  };
  const on = ring(mtof(62)), off = ring(mtof(63)); // ré (dans la gamme) puis mi bémol (hors gamme)
  const at = t => Math.round(fs * t), after = x => rms(x, at(0.55), at(0.9));
  assert.ok(after(on) > 6 * after(off), 'résonance sur la gamme ' + (20 * Math.log10(after(on) / after(off))).toFixed(1) + ' dB au-dessus');
  assert.ok(rms(on, at(1.6), at(2)) < after(on) * 0.5, 'la résonance s\'éteint');
  assert.ok(on.every(Number.isFinite) && off.every(Number.isFinite));
});


