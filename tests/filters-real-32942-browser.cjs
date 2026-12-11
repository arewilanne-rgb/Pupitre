// 3.29.42 : mesures dans le VRAI moteur (région mappée → playMappedVoice → renderOffline), sans formule recopiée.
// Un bruit blanc traverse la région ; on mesure la densité spectrale (Welch) du rendu.
//  - SFZ lpf_4p, résonance 12 dB : la bosse mesurée doit valoir 12 dB (3.29.41 : ~6,9 dB, écrasée par le 1er étage) ;
//  - SFZ lpf_1p + fil_veltrack : pente 6 dB/oct (3.29.41 : filtre à 2 pôles, ~−24 dB à 4×fc au lieu de −12,3 dB) ;
//  - zone release sans offset : renderOffline ne produit pas de NaN (3.29.41 : OfflineAudioContext échoue).
// Usage : WWW=<ancien www> node tests/filters-real-32942-browser.cjs   (doit échouer sur 3.29.41, réussir sur 3.29.42)
const fs = require('fs'), path = require('path'), http = require('http');
const { chromium } = require((process.env.NM || '/opt/node22/lib/node_modules') + '/playwright');
const www = path.resolve(process.env.WWW || path.join(__dirname, '../app/src/main/assets/www'));
const T = { '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.html': 'text/html', '.wasm': 'application/wasm' };
const server = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html'; const f = path.join(www, u); if (!f.startsWith(www) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', T[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); });
const results = [];
const check = (ok, what, detail = '') => { results.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + what + (detail ? ' — ' + detail : '')); };
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  const p = await b.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('http://127.0.0.1:' + server.address().port + '/'); await p.waitForTimeout(2500);
  const r = await p.evaluate(async () => {
    const A = await import('/js/audio.js'), S = await import('/js/samples.js'), I = await import('/js/instruments.js'), W = await import('/js/wav.js');
    A.setStage?.(false); await S.loadManifest();
    const sr = 48000, c0 = new OfflineAudioContext(1, sr * 4, sr), nb = c0.createBuffer(1, sr * 4, sr); let s = 12345;
    for (let i = 0; i < nb.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; nb.getChannelData(0)[i] = (s / 4294967296 - .5) * .5; }
    const bytes = W.encodeWav(nb), f0 = window.fetch;
    window.fetch = (u, ...a) => /\/noise32942\.wav$/.test(String(u)) ? Promise.resolve(new Response(bytes)) : f0(u, ...a);
    const welch = (x, from, to) => { const N = 8192, win = new Float32Array(N).map((_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / N)), P = new Float64Array(N / 2); let n = 0;
      const fft = (re, im) => { const n2 = re.length; for (let i = 1, j = 0; i < n2; i++) { let bit = n2 >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } } for (let len = 2; len <= n2; len <<= 1) { const ang = -2 * Math.PI / len; for (let i = 0; i < n2; i += len) for (let k = 0; k < len / 2; k++) { const wr = Math.cos(ang * k), wi = Math.sin(ang * k), a = i + k, b2 = a + len / 2, tr = re[b2] * wr - im[b2] * wi, ti = re[b2] * wi + im[b2] * wr; re[b2] = re[a] - tr; im[b2] = im[a] - ti; re[a] += tr; im[a] += ti; } } };
      for (let o = from; o + N <= to; o += N / 2) { const re = new Float64Array(N), im = new Float64Array(N); for (let i = 0; i < N; i++) re[i] = x[o + i] * win[i]; fft(re, im); for (let k = 0; k < N / 2; k++) P[k] += re[k] * re[k] + im[k] * im[k]; n++; }
      return hz => { const k0 = Math.round(hz[0] * N / sr), k1 = Math.round(hz[1] * N / sr); let a = 0, m = 0; for (let k = k0; k <= k1; k++) { a += P[k]; m = Math.max(m, P[k]); } return { mean: 10 * Math.log10(a / (k1 - k0 + 1) / n + 1e-30), peak: 10 * Math.log10(m / n + 1e-30) }; }; };
    const play = async (id, region, extra = {}) => {
      const r = { id: 'r0', file: 'noise32942.wav', root: 60, lokey: 60, hikey: 60, lovel: 0, hivel: 127, art: 'sus', frames: sr * 4, sampleRate: sr, channels: 1, bitDepth: 16, offset: 0, end: null, loopMode: 'loop_continuous', loopStart: 0, loopEnd: sr * 4, attack: .001, hold: 0, decay: 0, sustain: 1, release: .1, ...region };
      S.addManifest({ [id]: { mapped: true, keys: [60], regions: [r], ...extra } });
      I.registerInstrument({ id, sample: id, nom: id, fam: 'rares', range: [60, 60], comfort: [60, 60] });
      const buf = await A.renderOffline([{ inst: id, midi: 60, beat: 0, dur: 5, vel: 1, opts: { bus: 'x' + id } }], 60, 5, sr, null, { mastering: [], raw: true, tailSeconds: .3 });
      return buf.getChannelData(0);
    };
    const out = {};
    const ref = welch(await play('f_ref', {}), sr, sr * 5)([100, 300]);
    const four = welch(await play('f_4p', { filterHz: 1000, filterQ: 12, filterPoles: 4 }), sr, sr * 5);
    out.bump4 = four([700, 1400]).peak - four([100, 300]).mean;
    const one = welch(await play('f_1p', { filterHz: 1000, filterPoles: 1, filterVelocity: { amount: 0, lo: 0, hi: 1 } }), sr, sr * 5);
    out.slope1 = one([3800, 4200]).mean - one([100, 300]).mean;
    out.pass = four([100, 300]).mean - ref.mean;
    try {
      const x = await play('f_rel', { loopMode: 'no_loop' }, { releaseTriggerVersion: 1 });
      out.relOk = x.length > 0;
    } catch (e) { out.relOk = false; out.relErr = String(e.message || e).slice(0, 80); }
    try {
      const rg = { id: 'rr', file: 'noise32942.wav', root: 60, lokey: 60, hikey: 60, lovel: 0, hivel: 127, art: 'sus', frames: sr * 4, sampleRate: sr, channels: 1, bitDepth: 16, end: null, loopMode: 'no_loop', trigger: 'release', attack: .001, hold: 0, decay: 0, sustain: 1, release: .1 };
      const base = { id: 'r0', file: 'noise32942.wav', root: 60, lokey: 60, hikey: 60, lovel: 0, hivel: 127, art: 'sus', frames: sr * 4, sampleRate: sr, channels: 1, bitDepth: 16, offset: 0, end: null, loopMode: 'loop_continuous', loopStart: 0, loopEnd: sr * 4, attack: .001, hold: 0, decay: 0, sustain: 1, release: .1 };
      S.addManifest({ f_rt: { mapped: true, keys: [60], releaseTriggerVersion: 1, regions: [base, rg] } });
      I.registerInstrument({ id: 'f_rt', sample: 'f_rt', nom: 'f_rt', fam: 'rares', range: [60, 60], comfort: [60, 60] });
      const buf = await A.renderOffline([{ inst: 'f_rt', midi: 60, beat: 0, dur: 1, vel: 1, opts: { bus: 'xrt' } }], 60, 2, sr, null, { mastering: [], raw: true });
      out.rtOk = Number.isFinite(buf.length) && buf.length > 0;
    } catch (e) { out.rtOk = false; out.rtErr = String(e.message || e).slice(0, 80); }
    window.fetch = f0; return out;
  });
  console.log(JSON.stringify(r));
  check(Math.abs(r.pass) < .5, 'région de référence : gain passe-bande inchangé par le filtre', r.pass.toFixed(2) + ' dB');
  check(Math.abs(r.bump4 - 12) < 1.5, 'SFZ lpf_4p, résonance 12 dB : bosse mesurée = 12 dB (±1,5)', r.bump4.toFixed(2) + ' dB');
  check(Math.abs(r.slope1 + 12.3) < 2, 'SFZ lpf_1p + fil_veltrack : −12,3 dB à 4×fc (6 dB/oct, ±2)', r.slope1.toFixed(2) + ' dB');
  check(r.rtOk, 'zone release sans offset : renderOffline fini et sans NaN', r.rtErr || '');
  await b.close(); server.close();
  const bad = results.filter(x => !x).length; console.log(bad ? `ÉCHEC (${bad})` : 'OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });


