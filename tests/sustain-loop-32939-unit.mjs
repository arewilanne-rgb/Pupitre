// 3.29.39 : boucle de tenue des instruments « présence » : fin alignée en phase, sans saut de niveau au bouclage.
import test from 'node:test';
import assert from 'node:assert';
import { analyseSustain, makeSustainLoop } from '../app/src/main/assets/www/js/performance-buffer-data.js';
const sr = 48000;
function tone(f, seconds, decayDbPerS) {
  const n = Math.round(sr * seconds), L = new Float32Array(n), R = new Float32Array(n);
  for (let i = 0; i < n; i++) { const t = i / sr, att = Math.min(1, t / .03), g = att * 10 ** (-decayDbPerS * t / 20) * .5;
    L[i] = g * (Math.sin(2 * Math.PI * f * t) + .3 * Math.sin(2 * Math.PI * 2 * f * t + .4)); R[i] = g * Math.sin(2 * Math.PI * f * t + .2); }
  return [L, R];
}
const rms = (d, a, b) => { let s = 0; for (let i = a; i < b; i++) s += d[i] * d[i]; return Math.sqrt(s / (b - a)); };
test('boucle alignée en phase (corrélation > 0,98) et sans pompage de niveau au bouclage', () => {
  // ancien code (3.29.38), mêmes signaux : corrélation 0,86 à 0,99 ; pompage de 4,3 à 4,9 dB à 3 dB/s, 6,4 à 8,2 dB à 6 dB/s
  for (const [decay, maxPump] of [[0, .3], [3, .6], [6, 2.5]]) for (const f of [440, 261.63, 97.99]) {
    const planes = tone(f, 3, decay), info = analyseSustain(sr, planes);
    assert.ok(info.loopEnd > info.loopStart, 'boucle trouvée');
    assert.ok(info.loopQuality.correlation > .98, `corrélation ${info.loopQuality.correlation} à ${f} Hz`);
    const loop = makeSustainLoop(sr, planes, info), a = Math.floor(info.loopStart * sr), b = Math.floor(info.loopEnd * sr), d = loop.planes[0];
    const w = Math.round(sr * .02), F = Math.floor(sr * .18);
    const pump = Math.abs(20 * Math.log10(rms(d, b - F - w, b - F) / rms(d, a, a + w)));
    assert.ok(pump < maxPump, `pompage ${pump.toFixed(2)} dB à ${f} Hz, ${decay} dB/s`);
    const jump = Math.abs(20 * Math.log10(rms(d, b - w, b) / rms(d, a, a + w)));
    assert.ok(jump < .35, `saut au raccord ${jump.toFixed(2)} dB`);
  }
});
test('le PCM d’origine n’est pas modifié', () => {
  const planes = tone(330, 3, 4), copy = planes.map(p => p.slice()), info = analyseSustain(sr, planes);
  makeSustainLoop(sr, planes, info);
  assert.ok(planes.every((p, c) => p.every((v, i) => v === copy[c][i])));
});


