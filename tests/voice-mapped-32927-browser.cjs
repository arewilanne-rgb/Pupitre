// 3.29.27 : voix fusionnées du moteur natif pour les banques importées (Decent Sampler). Une couche sans filtre ni effet ni
// vibrato prend la source de la voix native (un nœud par note au lieu de deux) ; le son doit rester identique.
// Banque : preset Decent simple (trois zones, bouton d'attaque), WAV de synthèse (SIMPLE_ZIP). Les couches à volume piloté
// (DK Solo Cello) gardent la chaîne séparée : le gain de couche se place entre la source et l'enveloppe. Rendu par tools/native-engine/pwa-render.
// Usage : CHROMIUM_PATH=… node tests/voice-mapped-32927-browser.cjs
const fs = require('fs'), path = require('path'), http = require('http'), assert = require('assert/strict'), cp = require('child_process');
const { chromium } = require((process.env.NM || '/opt/node22/lib/node_modules') + '/playwright');
const root = path.resolve(__dirname, '..'), www = path.join(root, 'app/src/main/assets/www');
const RENDER = process.env.PWA_RENDER || path.join(root, 'build/native-engine/pwa-render'), ZIP = process.env.SIMPLE_ZIP || '/home/claude/work/simplebank/Simple.zip';
const out = path.join(root, 'build/voice-mapped-32927'); fs.mkdirSync(out, { recursive: true });
const types = { '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.css': 'text/css', '.html': 'text/html' };
const server = http.createServer((q, r) => {
  const n = decodeURIComponent(q.url.split('?')[0]);
  if (n === '/archive') { r.setHeader('Content-Type', 'application/zip'); return fs.createReadStream(ZIP).pipe(r); }
  if (n === '/test.html') { r.setHeader('Content-Type', 'text/html'); return r.end('<body>voice mapped 3.29.27</body>'); }
  r.setHeader('Content-Type', types[path.extname(n)] || 'application/octet-stream');
  fs.createReadStream(path.join(www, n)).on('error', () => { r.statusCode = 404; r.end(); }).pipe(r);
});
async function record(page, fused) {
  return page.evaluate(async fused => {
    const packets = [], start = performance.now(), caps = 'voice,meters,sleep,voicecomp';
    window.PupitreEngine = {
      engineAvailable: () => true,
      engineStart: () => JSON.stringify({ ok: true, sampleRate: 48000, buffer: 768, frames: 0, caps }),
      engineSubmit: b64 => { packets.push(b64); return ''; },
      engineState: () => JSON.stringify({ ok: true, frames: Math.floor((performance.now() - start) * 48 / 128) * 128, ended: [], xruns: 0, caps }),
      engineNow: () => performance.now() * 1e6, engineAnalyser: () => '', engineCapture: () => '', engineSuspend() {}, engineStop() {},
    };
    const a = await import('/js/audio.js'), D = await import('/js/decent-staged.js'), P = await import('/js/packs.js');
    const blob = await (await fetch('/archive')).blob(), res = await D.installDecentStaged(new File([blob], 'Simple.zip'));
    if (P.registerPack) P.registerPack(res.meta);
    const I = res.meta.instruments[0];
    a.setEngine('hd'); a.setNativeGraph(true); a.setFusedVoices(fused);
    const c = a.ensureAudio();
    if (!c.__native) throw Error('native context expected');
    const notes = [[48, 0, 1.6, .5], [55, .1, 1.5, .6], [62, .2, 1.4, .7], [43, .9, 1.2, .8]].map(([midi, at, dur, vel]) => ({ inst: I.id, midi, at, dur, vel, opts: { bus: 'sk' } }));
    await a.preload(notes.map(n => ({ inst: n.inst, midi: n.midi, beat: 0, dur: n.dur, vel: n.vel, opts: n.opts })), 20000);
    for (let i = 0; i < 60 && c.healthStats().transfers.pending; i++) await new Promise(r => setTimeout(r, 20));
    const created = {};
    for (const m of ['createGain', 'createBufferSource', 'createBiquadFilter', 'createPupitreVoice']) { const f = c[m].bind(c); c[m] = (...x) => { created[m] = (created[m] || 0) + 1; return f(...x); }; }
    const s0 = a.audioStats(false).fusedMapped || 0, t0 = c.currentTime + 0.3;
    for (const n of notes) a.playNote(n.inst, n.midi, t0 + n.at, n.dur, n.vel, n.opts);
    await new Promise(r => setTimeout(r, 300)); c._flush();
    return { packets, t0, created, fusedMapped: (a.audioStats(false).fusedMapped || 0) - s0 };
  }, fused);
}
function journal(name, packets) {
  const bufs = packets.map(b => Buffer.from(b, 'base64'));
  const total = bufs.reduce((s, b) => s + 4 + b.length, 0), j = Buffer.alloc(total); let p = 0;
  for (const b of bufs) { j.writeUInt32LE(b.length, p); b.copy(j, p + 4); p += 4 + b.length; }
  const file = path.join(out, name + '.bin'); fs.writeFileSync(file, j); return file;
}
function render(file, seconds) {
  const pcm = file.replace(/\.bin$/, '.f32'), frames = Math.ceil(seconds * 48000 / 128) * 128;
  const started = process.hrtime.bigint();
  cp.execFileSync(RENDER, [file, String(frames), pcm], { stdio: ['ignore', 'ignore', 'pipe'] });
  const ms = Number(process.hrtime.bigint() - started) / 1e6;
  const f = fs.readFileSync(pcm); return { data: new Float32Array(f.buffer, f.byteOffset, f.length / 4), frames, ms };
}
const rms = (x, a = 0, b = x.length) => { let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, b - a)); };
const db = v => 20 * Math.log10(Math.max(v, 1e-12));
function nodeCreates(packets) {
  // nombre de commandes CREATE par type (u8 1 = CREATE, u32 id, u8 type)
  const count = {};
  for (const b64 of packets) {
    const b = Buffer.from(b64, 'base64'); let p = 0;
    while (p + 4 <= b.length) { const len = b.readUInt32LE(p); const kind = b[p + 4]; if (kind === 1) { const t = b[p + 9]; count[t] = (count[t] || 0) + 1; } p += 4 + len; }
  }
  return count;
}

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const go = async fused => { const page = await browser.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message)); await page.goto('http://127.0.0.1:' + server.address().port + '/test.html'); const r = await record(page, fused); await page.close(); assert.deepEqual(errors, []); return r; };
  try {
    const A = await go(true), B = await go(false);
    const ra = render(journal('mapped-fused', A.packets), A.t0 + 4), rb = render(journal('mapped-nodes', B.packets), B.t0 + 4);
    const oa = Math.round(A.t0 * 48000), ob = Math.round(B.t0 * 48000), span = Math.floor(3.2 * 48000);
    let maxDiff = 0, sq = 0;
    for (const [da, db0] of [[0, 0], [ra.frames, rb.frames]]) for (let i = 0; i < span; i++) { const d = Math.abs(ra.data[da + oa + i] - rb.data[db0 + ob + i]); maxDiff = Math.max(maxDiff, d); sq += rb.data[db0 + ob + i] ** 2; }
    const level = Math.sqrt(sq / (2 * span));
    const result = { fusedMapped: A.fusedMapped, separate: B.fusedMapped, created: { fused: A.created, separate: B.created }, levelDb: +db(level).toFixed(1), maxDiff, diffDb: +(db(maxDiff) - db(level)).toFixed(1) };
    console.log(JSON.stringify(result, null, 1));
    fs.mkdirSync(path.join(root, 'reports/3.29.27'), { recursive: true }); fs.writeFileSync(path.join(root, 'reports/3.29.27/voice-mapped-32927-browser.json'), JSON.stringify(result, null, 1));
    assert.ok(A.fusedMapped >= 4, 'fused mapped voices: ' + A.fusedMapped);
    assert.equal(B.fusedMapped, 0);
    assert.ok(level > 1e-4, 'audible render');
    assert.ok((A.created.createBufferSource || 0) < (B.created.createBufferSource || 0), 'fewer source nodes');
    assert.ok(maxDiff < 1e-4 || db(maxDiff) - db(level) < -60, 'fused mapped voice differs: ' + maxDiff);
    console.log('PASS voix fusionnées des banques importées');
  } catch (e) { console.log('FAIL', e.stack); process.exitCode = 1; }
  await browser.close(); server.close();
})();


