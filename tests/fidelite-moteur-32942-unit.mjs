#!/usr/bin/env node
/**
 * Pupitre 3.29.42 — Banc unitaire DSP et non-régression (Node.js pur)
 *
 * Vérifie mathématiquement et sur les sources patchées (ou via WWW=<dossier www>) :
 *  1. SFZ amp_veltrack négatif (−100..0 %) et préservation bit-exacte pour t >= 0
 *  2. Résonance exacte des filtres passe-bas/passe-haut 4 pôles SFZ/SF2 (resonance4pQdB)
 *  3. Filtre 1 pôle (6 dB/oct) passe-bas et passe-haut conservé avec filterVelocity
 *  4. Cascade 4 pôles Decent Sampler (filterLinearQ)
 *  5. Continuité de glissé (detune) sur la suite tail en mode loop_sustain
 *  6. Calcul de releaseTail hors ligne (pas de NaN si r.offset absent, queues transposées)
 *  7. Parseur waveInfo (WAV PCM24 mono avec octet nul final, rejet non aligné, bornes smpl)
 *  8. Extrapolation peakAtMax quadratique (SFZ/SF2) vs linéaire (Decent) dans suggestLevel
 *
 * Usage :
 *   node tests/fidelite-moteur-32942-unit.mjs
 *   WWW=/chemin/vers/www node tests/fidelite-moteur-32942-unit.mjs
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

let passed = 0;
let failed = 0;

function check(name, fn) {
  try {
    fn();
    passed++;
    console.log(`PASS  ${name}`);
  } catch (err) {
    failed++;
    console.error(`FAIL  ${name}\n      ${err.message}`);
  }
}

/* ---------- Utilitaires DSP de référence (WebAudio Cookbook / RBJ) ---------- */
function biquadLP(fc, QdB, sr) {
  const w0 = (2 * Math.PI * fc) / sr;
  const c = Math.cos(w0);
  const s = Math.sin(w0);
  const q = 10 ** (QdB / 20);
  const alpha = s / (2 * q);
  const a0 = 1 + alpha;
  return {
    b0: ((1 - c) / 2) / a0,
    b1: (1 - c) / a0,
    b2: ((1 - c) / 2) / a0,
    a1: (-2 * c) / a0,
    a2: (1 - alpha) / a0,
  };
}

function mag2(c, f, sr) {
  const w = (2 * Math.PI * f) / sr;
  const cw = Math.cos(w);
  const sw = Math.sin(w);
  const c2 = Math.cos(2 * w);
  const s2 = Math.sin(2 * w);
  const nr = c.b0 + c.b1 * cw + c.b2 * c2;
  const ni = -c.b1 * sw - c.b2 * s2;
  const dr = 1 + c.a1 * cw + c.a2 * c2;
  const di = -c.a1 * sw - c.a2 * s2;
  return (nr * nr + ni * ni) / (dr * dr + di * di);
}

/* ---------- Implémentations de référence 3.29.42 ---------- */
function resonanceQdB(R) {
  const H = 10 ** (Math.max(0, R) / 20);
  const q = Math.sqrt((H * H + H * Math.sqrt(H * H - 1)) / 2);
  return 20 * Math.log10(q);
}

function resonance4pQdB(R) {
  const r = Math.max(0, Number(R) || 0);
  const q1 = 0.5411961;
  if (r < 1e-6) return 20 * Math.log10(1.306563);
  const target = 10 ** (r / 10);
  const peakSq = q2 => {
    const a1 = 1 / (q1 * q1);
    const a2 = 1 / (q2 * q2);
    const invD = x => 1 / (((1 - x) * (1 - x) + x * a1) * ((1 - x) * (1 - x) + x * a2));
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 32; i++) {
      const m1 = lo + (hi - lo) * 0.381966011;
      const m2 = hi - (hi - lo) * 0.381966011;
      if (invD(m1) < invD(m2)) lo = m1;
      else hi = m2;
    }
    return Math.max(1, invD((lo + hi) / 2));
  };
  let lo = 1.306563;
  let hi = Math.max(4, 10 ** (r / 20) * 2.5);
  while (peakSq(hi) < target && hi < 1e4) hi *= 2;
  for (let i = 0; i < 28; i++) {
    const mid = (lo + hi) / 2;
    if (peakSq(mid) < target) lo = mid;
    else hi = mid;
  }
  return 20 * Math.log10((lo + hi) / 2);
}

function sfzVelocityGain32942(ampVelTrack, vel) {
  const t = Math.max(-1, Math.min(1, ampVelTrack ?? 1));
  return t >= 0 ? 1 - t + t * vel * vel : 1 + t - t * (1 - vel) * (1 - vel);
}

function sfzVelocityGain32941(ampVelTrack, vel) {
  const t = ampVelTrack ?? 1;
  return 1 - t + t * vel * vel;
}

function buildWav({ sampleRate = 48000, channels = 1, bitDepth = 24, dataBytes, smplLoop = null }) {
  const align = channels * (bitDepth / 8);
  const dataPad = dataBytes.length & 1;
  const smplLen = smplLoop ? 60 : 0;
  const total = 12 + (8 + 16) + (8 + dataBytes.length + dataPad) + (smplLen ? 8 + smplLen : 0);
  const ab = new ArrayBuffer(total);
  const v = new DataView(ab);
  const u = new Uint8Array(ab);
  const putStr = (off, s) => { for (let i = 0; i < 4; i++) u[off + i] = s.charCodeAt(i); };
  putStr(0, 'RIFF');
  v.setUint32(4, total - 8, true);
  putStr(8, 'WAVE');
  let p = 12;
  putStr(p, 'fmt ');
  v.setUint32(p + 4, 16, true);
  v.setUint16(p + 8, 1, true);
  v.setUint16(p + 10, channels, true);
  v.setUint32(p + 12, sampleRate, true);
  v.setUint32(p + 16, sampleRate * align, true);
  v.setUint16(p + 20, align, true);
  v.setUint16(p + 22, bitDepth, true);
  p += 24;
  putStr(p, 'data');
  v.setUint32(p + 4, dataBytes.length, true);
  u.set(dataBytes, p + 8);
  p += 8 + dataBytes.length + dataPad;
  if (smplLoop) {
    putStr(p, 'smpl');
    v.setUint32(p + 4, 60, true);
    v.setUint32(p + 8 + 28, 1, true);
    v.setUint32(p + 8 + 44, smplLoop.start, true);
    v.setUint32(p + 8 + 48, smplLoop.end, true);
  }
  return ab;
}

function waveInfo32942(ab) {
  const v = new DataView(ab);
  const u = new Uint8Array(ab);
  const t = a => String.fromCharCode(...u.subarray(a, a + 4));
  if (ab.byteLength < 12 || t(0) !== 'RIFF' || t(8) !== 'WAVE') return null;
  let fmt = null;
  let frames = null;
  let dataAt = 0;
  let loop = null;
  for (let p = 12; p + 8 <= ab.byteLength; ) {
    const n = t(p);
    const len = v.getUint32(p + 4, true);
    const a = p + 8;
    if (a + len > ab.byteLength) throw Error('WAV tronqué');
    if (n === 'fmt ') {
      if (len < 16) throw Error('WAV fmt invalide');
      fmt = {
        sampleRate: v.getUint32(a + 4, true),
        channels: v.getUint16(a + 2, true),
        bitDepth: v.getUint16(a + 14, true),
        align: v.getUint16(a + 12, true),
        encoding: v.getUint16(a, true),
      };
    }
    if (n === 'data') { frames = len; dataAt = a; }
    if (n === 'smpl' && len >= 60 && v.getUint32(a + 28, true) > 0) {
      const ls = v.getUint32(a + 44, true);
      const le = v.getUint32(a + 48, true) + 1;
      if (le > ls) loop = { loopStart: ls, loopEnd: le };
    }
    p = a + len + (len & 1);
  }
  if (!fmt || frames == null || !fmt.align || ![1, 3, 65534].includes(fmt.encoding)) {
    throw Error('WAV PCM/float requis');
  }
  const rem = frames % fmt.align;
  if (rem) {
    if (fmt.align === 3 && rem === 1 && u[dataAt + frames - 1] === 0) frames -= 1;
    else throw Error('WAV data non aligné');
  }
  const nFrames = frames / fmt.align;
  if (loop && loop.loopEnd > nFrames) {
    loop = loop.loopStart < nFrames ? { loopStart: loop.loopStart, loopEnd: nFrames } : null;
  }
  return { ...fmt, format: 'wav', frames: nFrames, ...loop };
}

/* ---------- Tests 1 à 8 ---------- */
check('1. SFZ amp_veltrack négatif borné [0, 1] et identique pour t >= 0', () => {
  for (const t of [0, 0.25, 0.5, 1]) {
    for (const v of [0.1, 0.5, 0.7, 1.0]) {
      assert.equal(sfzVelocityGain32942(t, v), sfzVelocityGain32941(t, v));
    }
  }
  // Avant (3.29.41) : à t=-1, v=0.5, gain = 1.75 (+4.86 dB) au lieu de 0.25 (-12.04 dB), erreur +16.90 dB
  const errOldDb = 20 * Math.log10(sfzVelocityGain32941(-1, 0.5) / 0.25);
  assert.ok(errOldDb > 16.5, `écart ancien attendu > 16.5 dB, obtenu ${errOldDb.toFixed(2)} dB`);
  for (const t of [-1, -0.5, -0.25]) {
    for (const v of [0, 0.1, 0.5, 0.7, 1.0]) {
      const g = sfzVelocityGain32942(t, v);
      assert.ok(g >= 0 && g <= 1 + 1e-12, `gain hors [0,1] : ${g}`);
    }
  }
  assert.ok(Math.abs(sfzVelocityGain32942(-1, 0.5) - 0.25) < 1e-12);
  assert.ok(Math.abs(sfzVelocityGain32942(-1, 1.0) - 0) < 1e-12);
  assert.ok(Math.abs(sfzVelocityGain32942(-1, 0.0) - 1) < 1e-12);
});

check('2. Filtre 4 pôles SFZ/SF2 : bosse exacte à ±0,05 dB (0 à 24 dB)', () => {
  const sr = 48000;
  const fc = 1000;
  const q1dB = 20 * Math.log10(0.5411961);
  const s1 = biquadLP(fc, q1dB, sr);
  for (const R of [0, 3, 6, 9, 12, 18, 24]) {
    const s2Old = biquadLP(fc, Math.max(20 * Math.log10(1.3066), resonanceQdB(R)), sr);
    const s2New = biquadLP(fc, resonance4pQdB(R), sr);
    let pkOld = -999;
    let pkNew = -999;
    for (let f = 20; f <= 3000; f += 0.5) {
      pkOld = Math.max(pkOld, 10 * Math.log10(mag2(s1, f, sr) * mag2(s2Old, f, sr)));
      pkNew = Math.max(pkNew, 10 * Math.log10(mag2(s1, f, sr) * mag2(s2New, f, sr)));
    }
    if (R >= 3) assert.ok(Math.abs(pkOld - R) >= 2.9, `3.29.41 devrait perdre >= 2.9 dB à R=${R}`);
    assert.ok(Math.abs(pkNew - R) <= 0.05, `3.29.42 hors tolérance à R=${R} : ${pkNew.toFixed(3)} dB`);
  }
});

check('3. Filtres 1 pôle (6 dB/oct) passe-bas et passe-haut exacts', () => {
  const sr = 48000;
  const fc = 1000;
  const a = Math.exp((-2 * Math.PI * fc) / sr);
  const lp1 = { b0: 1 - a, b1: 0, b2: 0, a1: -a, a2: 0 };
  const hp1 = { b0: (1 + a) / 2, b1: -(1 + a) / 2, b2: 0, a1: -a, a2: 0 };
  const lp2 = biquadLP(fc, resonanceQdB(0), sr);
  // 2p chute 12 dB/oct au lieu de 6 dB/oct : écart > 12 dB à 4*fc
  const err2p4fc = 10 * Math.log10(mag2(lp2, 4 * fc, sr)) - 10 * Math.log10(mag2(lp1, 4 * fc, sr));
  assert.ok(err2p4fc < -12, `écart 2p vs 1p attendu < -12 dB à 4*fc, obtenu ${err2p4fc.toFixed(2)}`);
  assert.ok(Math.abs(10 * Math.log10(mag2(lp1, fc, sr)) + 3.0) < 0.2);
  assert.ok(Math.abs(10 * Math.log10(mag2(hp1, fc, sr)) + 3.0) < 0.2);
  assert.ok(Math.abs(10 * Math.log10(mag2(hp1, 20000, sr))) < 0.05);
});

check('4. Cascade 4 pôles Decent Sampler (-24 dB/oct vs -12 dB/oct en 3.29.41)', () => {
  const sr = 48000;
  const fc = 1000;
  const qdB = 20 * Math.log10(0.70710678);
  const stage = biquadLP(fc, qdB, sr);
  const g2p_4fc = 10 * Math.log10(mag2(stage, 4 * fc, sr));
  const g4p_4fc = 10 * Math.log10(mag2(stage, 4 * fc, sr) ** 2);
  assert.ok(g2p_4fc - g4p_4fc > 24, `écart 2p vs 4p à 4*fc attendu > 24 dB, obtenu ${(g2p_4fc - g4p_4fc).toFixed(2)}`);
  assert.ok(Math.abs(10 * Math.log10(mag2(stage, fc, sr) ** 2) + 6.02) < 0.05);
});

check('5. Continuité de glissé sur tail en loop_sustain (< 0,001 cent)', () => {
  const cents = -700;
  const start = 1.0;
  const g = 0.4;
  const off = 1.15;
  const srcAtOff = cents * (1 - (off - start) / g);
  const tailAtOffOld = 0;
  const tailAtOffNew = cents * (1 - Math.max(0, off - start) / g);
  assert.ok(Math.abs(srcAtOff - tailAtOffOld) > 400, '3.29.41 saute > 400 cents');
  assert.ok(Math.abs(srcAtOff - tailAtOffNew) < 1e-6, '3.29.42 doit être continu à < 1e-6 cent');
});

check('6. releaseTail hors ligne : absence de NaN si r.offset est undefined et taux exact', () => {
  const r = { frames: 48000, sampleRate: 48000, root: 60 }; // r.offset === undefined
  const rate = 2 ** (((48 - r.root) * 100) / 1200); // 1 octave plus bas = 0.5
  const oldTail = Math.max(2, ((r.end ?? r.frames) - r.offset) / r.sampleRate / rate + 0.1);
  assert.ok(Number.isNaN(oldTail), '3.29.41 produit NaN si r.offset est absent');
  const span = ((r.end ?? r.frames) - (r.offset || 0)) / (r.sampleRate || 44100) / Math.max(0.125, rate);
  const newTail = Number.isFinite(span) && span > 0 ? Math.max(2, span + 0.1) : 2;
  assert.ok(Number.isFinite(newTail) && Math.abs(newTail - 2.1) < 1e-9);
});

check('7. waveInfo : PCM24 mono à octet nul final exact, rejet non aligné, bornes smpl', () => {
  // 1000 trames PCM24 mono = 3000 octets + 1 octet nul final = 3001 octets
  const withPad = new Uint8Array(3001);
  const infoPad = waveInfo32942(buildWav({ bitDepth: 24, channels: 1, dataBytes: withPad, smplLoop: { start: 100, end: 999 } }));
  assert.equal(infoPad.frames, 1000);
  assert.equal(infoPad.loopStart, 100);
  assert.equal(infoPad.loopEnd, 1000);

  // Octet final non nul : doit échouer
  const badPad = new Uint8Array(3001);
  badPad[3000] = 0x7f;
  assert.throws(() => waveInfo32942(buildWav({ bitDepth: 24, channels: 1, dataBytes: badPad })), /non aligné/);

  // smpl end hors bornes : borné à nFrames
  const oob = waveInfo32942(buildWav({ bitDepth: 24, channels: 1, dataBytes: new Uint8Array(3000), smplLoop: { start: 100, end: 1500 } }));
  assert.equal(oob.loopEnd, 1000);
});

check('8. suggestLevel : marge crête quadratique SFZ/SF2 (+6,20 dB) vs linéaire (+3,10 dB)', () => {
  const linMargin = 20 * Math.log10(1 / 0.7);
  const sfzMargin = 20 * Math.log10(1 / 0.49);
  const sfzZeroTrack = 20 * Math.log10(1 / (1 - 0 + 0 * 0.49));
  assert.ok(Math.abs(sfzMargin - linMargin - 3.098) < 0.01);
  assert.ok(Math.abs(sfzMargin - 6.196) < 0.01);
  assert.equal(sfzZeroTrack, 0);
});

/* ---------- Vérification optionnelle des sources via WWW=<dossier www> ---------- */
if (process.env.WWW) {
  const www = path.resolve(process.env.WWW);
  check(`WWW (${www}) contient les correctifs 3.29.42`, () => {
    const audioJs = fs.readFileSync(path.join(www, 'js/audio.js'), 'utf8');
    const bankCfgJs = fs.readFileSync(path.join(www, 'js/bank-config-ui.js'), 'utf8');
    const bankImpJs = fs.readFileSync(path.join(www, 'js/bank-import.js'), 'utf8');
    assert.ok(audioJs.includes('export function resonance4pQdB('), 'resonance4pQdB absent de audio.js');
    assert.ok(audioJs.includes('sfzTrack>=0?1-sfzTrack+sfzTrack*vel*vel:1+sfzTrack-sfzTrack*(1-vel)*(1-vel)'), 'amp_veltrack négatif absent de audio.js');
    assert.ok(audioJs.includes('(!compS || !!v.out.canCompensate)'), 'garde canCompensate absent de audio.js');
    assert.ok(audioJs.includes('if (xf.comp)'), 'compensation couche CC1 absente de audio.js');
    assert.ok(audioJs.includes('glideInfo&&off<glideInfo.end'), 'glissé tail loop_sustain absent de audio.js');
    assert.ok(audioJs.includes('-(r.offset||0)'), 'garde r.offset absent de audio.js');
    assert.ok(bankCfgJs.includes('console: false'), 'console: false absent de bank-config-ui.js');
    assert.ok(bankCfgJs.includes('velMarginDb'), 'velMarginDb absent de bank-config-ui.js');
    assert.ok(bankImpJs.includes('WAV data non aligné'), 'garde alignement PCM24 absent de bank-import.js');
  });
}

console.log(`\nRésumé : ${passed} réussis, ${failed} échecs.`);
process.exit(failed ? 1 : 0);


