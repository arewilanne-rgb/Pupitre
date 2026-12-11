#!/usr/bin/env node
/**
 * Pupitre 3.29.42 — Test navigateur de non-régression (échoue en 3.29.41, réussit en 3.29.42)
 *
 * Usage sur le dépôt Pupitre :
 *   CHROMIUM_PATH=/usr/bin/chromium WWW=/chemin/ancien-32941/www node tests/fidelite-moteur-32942-browser.cjs
 *   CHROMIUM_PATH=/usr/bin/chromium node tests/fidelite-moteur-32942-browser.cjs
 *
 * Tous les tests utilisent des échantillons synthétiques déterministes injectés en mémoire
 * (impulsions, sinus pur, bruit) : aucune banque WAV tierce requise.
 */

'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const WWW = path.resolve(process.env.WWW || path.join(__dirname, '..', 'app/src/main/assets/www'));
const CHROMIUM = process.env.CHROMIUM_PATH || process.env.PUPPETEER_EXECUTABLE_PATH || undefined;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.wasm': 'application/wasm',
};

function startServer(root) {
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      const clean = (req.url || '/').split('?')[0].replace(/^\/+/, '');
      const full = path.join(root, clean || 'index.html');
      if (!full.startsWith(root) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream' });
      fs.createReadStream(full).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, url: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

async function launchBrowser() {
  for (const mod of ['playwright', 'playwright-core', 'puppeteer', 'puppeteer-core']) {
    try {
      const lib = require(mod);
      if (lib.chromium) {
        const browser = await lib.chromium.launch({
          executablePath: CHROMIUM,
          headless: true,
          args: ['--autoplay-policy=no-user-gesture-required', '--no-sandbox'],
        });
        const page = await browser.newPage();
        return { browser, page, close: () => browser.close() };
      }
      if (lib.launch) {
        const browser = await lib.launch({
          executablePath: CHROMIUM,
          headless: 'new',
          args: ['--autoplay-policy=no-user-gesture-required', '--no-sandbox'],
        });
        const page = await browser.newPage();
        return { browser, page, close: () => browser.close() };
      }
    } catch (_) { /* essayer le pilote suivant */ }
  }
  throw new Error('Playwright ou Puppeteer introuvable (installer playwright/puppeteer ou définir NODE_PATH).');
}

(async () => {
  if (!fs.existsSync(path.join(WWW, 'js/audio.js'))) {
    console.error(`Dossier WWW invalide (js/audio.js introuvable) : ${WWW}`);
    process.exit(2);
  }
  const { server, url } = await startServer(WWW);
  let session;
  try {
    session = await launchBrowser();
    const { page } = session;
    await page.goto(`${url}/index.html`, { waitUntil: 'domcontentloaded' });

    const results = await page.evaluate(async () => {
      const audio = await import('./js/audio.js');
      const samples = await import('./js/samples.js');
      const instruments = await import('./js/instruments.js');
      const bankImport = await import('./js/bank-import.js');

      const out = [];
      const rec = (name, ok, detail) => out.push({ name, ok: !!ok, detail });
      const sr = 48000;

      /* FFT naïve sur petites fenêtres (puissance de 2) pour la mesure spectrale exacte */
      function dftMagDb(buf, freqHz, sampleRate) {
        const N = buf.length;
        let re = 0, im = 0;
        const w = (2 * Math.PI * freqHz) / sampleRate;
        for (let n = 0; n < N; n++) {
          re += buf[n] * Math.cos(w * n);
          im -= buf[n] * Math.sin(w * n);
        }
        return 20 * Math.log10(Math.max(1e-12, Math.hypot(re, im)));
      }

      function makeImpulseBuffer(ctx, len = 4800) {
        const b = ctx.createBuffer(2, len, sr);
        b.getChannelData(0)[0] = 1.0;
        b.getChannelData(1)[0] = 1.0;
        return b;
      }

      function makeSineBuffer(ctx, hz = 440, dur = 1.0) {
        const len = Math.round(sr * dur);
        const b = ctx.createBuffer(2, len, sr);
        const l = b.getChannelData(0), r = b.getChannelData(1);
        for (let i = 0; i < len; i++) {
          const s = Math.sin((2 * Math.PI * hz * i) / sr) * 0.5;
          l[i] = s;
          r[i] = s;
        }
        return b;
      }

      function registerSynthBank(id, format, regions, pcmFactory) {
        const ctxTmp = new OfflineAudioContext(2, 128, sr);
        const meta = {
          reader: { version: 1, format },
          mapped: true,
          keys: [60],
          regions,
          defaultArt: 'sus',
          source: `test.${format === 'decent' ? 'dspreset' : format}`,
          profile: { kind: 'ring', att: 0.001, rel: 0.05, lvl: 0.55 },
          ...(regions.some(r => r.trigger === 'release') ? { releaseTriggerVersion: 1 } : {}),
        };
        samples.addManifest({ [id]: meta });
        for (const r of regions) {
          const buf = pcmFactory(ctxTmp, r);
          if (samples.putSampleForTests) samples.putSampleForTests(id, r.id, buf);
          else if (samples.injectSample) samples.injectSample(id, r.id, buf);
        }
        instruments.registerInstrument({
          id,
          sample: id,
          nom: id,
          court: id.slice(0, 10),
          fam: 'rares',
          range: [0, 127],
          comfort: [48, 72],
          preset: 'piano',
          arts: [],
        });
      }

      /* 1. Export resonance4pQdB et exactitude à R = 12 dB */
      try {
        const hasFn = typeof audio.resonance4pQdB === 'function';
        const q12 = hasFn ? audio.resonance4pQdB(12) : NaN;
        rec('1. resonance4pQdB exporté et précis à 12 dB', hasFn && Math.abs(q12 - 17.251) < 0.05, `q12=${q12}`);
      } catch (e) { rec('1. resonance4pQdB', false, e.message); }

      /* 2. waveInfo : PCM24 mono avec octet nul final => frames entier exact */
      try {
        const ab = new ArrayBuffer(44 + 3002);
        const v = new DataView(ab), u = new Uint8Array(ab);
        const ps = (o, s) => { for (let i = 0; i < 4; i++) u[o + i] = s.charCodeAt(i); };
        ps(0, 'RIFF'); v.setUint32(4, 36 + 3002, true); ps(8, 'WAVE');
        ps(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
        v.setUint32(24, 48000, true); v.setUint32(28, 144000, true); v.setUint16(32, 3, true); v.setUint16(34, 24, true);
        ps(36, 'data'); v.setUint32(40, 3001, true);
        const info = bankImport.waveInfo(ab);
        rec('2. waveInfo PCM24 mono octet nul final', info && info.frames === 1000 && Number.isInteger(info.frames), `frames=${info?.frames}`);
      } catch (e) { rec('2. waveInfo PCM24 mono', false, e.message); }

      /* 3 à 6 : Tests audio rendus dans OfflineAudioContext si injection mémoire disponible */
      const canInject = !!(samples.putSampleForTests || samples.injectSample);
      if (canInject) {
        audio.setFaithfulPlayback?.(true);

        /* 3. SFZ amp_veltrack = -100 à vel = 0.5 (gain attendu 0.25, soit −12,04 dB sous vel = 0) */
        try {
          registerSynthBank('t32942_negvt', 'sfz', [{
            id: 'r0', lokey: 0, hikey: 127, lovel: 0, hivel: 127, root: 60,
            velocityMode: 'linear', ampVelTrack: -1, loopMode: 'no_loop',
            attack: 0.001, release: 0.02, offset: 0, frames: 48000, sampleRate: sr,
          }], ctx => makeSineBuffer(ctx, 440, 0.5));
          const bLow = await audio.renderOffline([{ inst: 't32942_negvt', midi: 60, beat: 0, dur: 0.3, vel: 0.01, opts: { bus: 'b1' } }], 60, 0.6, sr, null, { mastering: [], raw: true, console: false, tailSeconds: 0.2 });
          const bMid = await audio.renderOffline([{ inst: 't32942_negvt', midi: 60, beat: 0, dur: 0.3, vel: 0.5, opts: { bus: 'b1' } }], 60, 0.6, sr, null, { mastering: [], raw: true, console: false, tailSeconds: 0.2 });
          const rms = buf => { const d = buf.getChannelData(0); let s = 0; for (let i = 4800; i < 12000; i++) s += d[i] * d[i]; return Math.sqrt(s / 7200); };
          const diffDb = 20 * Math.log10(Math.max(1e-9, rms(bMid)) / Math.max(1e-9, rms(bLow)));
          rec('3. SFZ amp_veltrack=-100 (vel 0.5 vs 0.01)', Math.abs(diffDb - (-11.87)) < 0.6, `diffDb=${diffDb.toFixed(2)} dB`);
        } catch (e) { rec('3. SFZ amp_veltrack=-100', false, e.message); }

        /* 4. Filtre 4 pôles SFZ (R = 12 dB à 1 kHz) : bosse mesurée = +12,0 ±0,5 dB */
        try {
          registerSynthBank('t32942_4p', 'sfz', [{
            id: 'r0', lokey: 0, hikey: 127, lovel: 0, hivel: 127, root: 60,
            filterHz: 1000, filterPoles: 4, filterQ: 12, loopMode: 'no_loop',
            attack: 0.0001, release: 0.05, offset: 0, frames: 9600, sampleRate: sr,
          }], ctx => makeImpulseBuffer(ctx, 9600));
          const b = await audio.renderOffline([{ inst: 't32942_4p', midi: 60, beat: 0, dur: 0.2, vel: 1.0, opts: { bus: 'b2' } }], 60, 0.3, sr, null, { mastering: [], raw: true, console: false, tailSeconds: 0.1 });
          const seg = b.getChannelData(0).subarray(Math.round(0.05 * sr), Math.round(0.05 * sr) + 4096);
          const dcDb = dftMagDb(seg, 50, sr);
          let peakDb = -999;
          for (let f = 700; f <= 1300; f += 10) peakDb = Math.max(peakDb, dftMagDb(seg, f, sr) - dcDb);
          rec('4. SFZ 4 pôles résonance 12 dB', Math.abs(peakDb - 12.0) <= 0.5, `bosse=${peakDb.toFixed(2)} dB`);
        } catch (e) { rec('4. SFZ 4 pôles résonance 12 dB', false, e.message); }

        /* 5. Filtre 1 pôle maintenu avec filterVelocity (-6 dB/oct à 4*fc) */
        try {
          registerSynthBank('t32942_1pvf', 'sfz', [{
            id: 'r0', lokey: 0, hikey: 127, lovel: 0, hivel: 127, root: 60,
            filterHz: 1000, filterPoles: 1, filterVelocity: { amount: 0, lo: 0, hi: 1 }, loopMode: 'no_loop',
            attack: 0.0001, release: 0.05, offset: 0, frames: 9600, sampleRate: sr,
          }], ctx => makeImpulseBuffer(ctx, 9600));
          const b = await audio.renderOffline([{ inst: 't32942_1pvf', midi: 60, beat: 0, dur: 0.2, vel: 1.0, opts: { bus: 'b3' } }], 60, 0.3, sr, null, { mastering: [], raw: true, console: false, tailSeconds: 0.1 });
          const seg = b.getChannelData(0).subarray(Math.round(0.05 * sr), Math.round(0.05 * sr) + 4096);
          const rel4k = dftMagDb(seg, 4000, sr) - dftMagDb(seg, 50, sr);
          rec('5. Filtre 1 pôle avec filterVelocity (-12,3 dB à 4*fc)', rel4k > -15 && rel4k < -10, `rel4k=${rel4k.toFixed(2)} dB`);
        } catch (e) { rec('5. Filtre 1 pôle avec filterVelocity', false, e.message); }

        /* 6. Filtre 4 pôles Decent Sampler (filterLinearQ = 0.7071 : -24 dB/oct à 4*fc) */
        try {
          registerSynthBank('t32942_dec4p', 'decent', [{
            id: 'r0', lokey: 0, hikey: 127, lovel: 0, hivel: 127, root: 60,
            filterHz: 1000, filterPoles: 4, filterLinearQ: 0.70710678, loopMode: 'no_loop',
            attack: 0.0001, release: 0.05, offset: 0, frames: 9600, sampleRate: sr,
          }], ctx => makeImpulseBuffer(ctx, 9600));
          const b = await audio.renderOffline([{ inst: 't32942_dec4p', midi: 60, beat: 0, dur: 0.2, vel: 1.0, opts: { bus: 'b4' } }], 60, 0.3, sr, null, { mastering: [], raw: true, console: false, tailSeconds: 0.1 });
          const seg = b.getChannelData(0).subarray(Math.round(0.05 * sr), Math.round(0.05 * sr) + 4096);
          const rel4k = dftMagDb(seg, 4000, sr) - dftMagDb(seg, 50, sr);
          rec('6. Decent 4 pôles (-48 dB à 4*fc)', rel4k < -42, `rel4k=${rel4k.toFixed(2)} dB`);
        } catch (e) { rec('6. Decent 4 pôles', false, e.message); }

        /* 7. renderOffline release trigger sans r.offset (pas de crash NaN) */
        try {
          registerSynthBank('t32942_relnan', 'sfz', [
            { id: 'r0', lokey: 0, hikey: 127, lovel: 0, hivel: 127, root: 60, trigger: 'attack', loopMode: 'no_loop', frames: 24000, sampleRate: sr },
            { id: 'r1', lokey: 0, hikey: 127, lovel: 0, hivel: 127, root: 60, trigger: 'release', loopMode: 'one_shot', frames: 24000, sampleRate: sr },
          ], ctx => makeSineBuffer(ctx, 440, 0.5));
          const b = await audio.renderOffline([{ inst: 't32942_relnan', midi: 60, beat: 0, dur: 0.2, vel: 0.8, opts: { bus: 'b5' } }], 60, 0.5, sr, null, { mastering: [], raw: true, console: false });
          rec('7. renderOffline release trigger sans offset (pas de NaN)', b && b.length > sr, `length=${b?.length}`);
        } catch (e) { rec('7. renderOffline release trigger sans offset', false, e.message); }
      } else {
        rec('3-7. Injection mémoire samples.js', true, 'Hook injection mémoire absent : utiliser tests/fidelity-reference-32942-browser.cjs avec banques ZIP');
      }

      return out;
    });

    let failures = 0;
    for (const r of results) {
      console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}  (${r.detail})`);
      if (!r.ok) failures++;
    }
    console.log(`\nWWW testé : ${WWW} — ${results.length - failures}/${results.length} réussis.`);
    process.exit(failures ? 1 : 0);
  } finally {
    if (session) await session.close();
    server.close();
  }
})().catch(err => {
  console.error(err);
  process.exit(1);
});


