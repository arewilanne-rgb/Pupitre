// 3.29.25 : coût à vide du moteur natif. Un studio réel (finition, mastering avec compresseurs, 8 pistes qui viennent de
// jouer une note) est enregistré depuis audio.js avec un pont simulé ; le journal est rendu par le moteur hôte de la
// 3.29.24 (PWA_RENDER_OLD) et par celui de la 3.29.25 (PWA_RENDER). On mesure le temps de calcul des 10 s de silence
// qui suivent les notes (rendu de 14 s moins rendu de 4 s, médiane de 3 ; deux notes de réveil à 8 s), et on vérifie que le
// son est identique, réveil compris.
// Usage : CHROMIUM_PATH=… PWA_RENDER=… PWA_RENDER_OLD=… node tests/idle-32925-browser.cjs
const fs = require('fs'), path = require('path'), http = require('http'), assert = require('assert/strict'), cp = require('child_process');
const pwPath = process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES ? process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES + '/playwright' : 'playwright';
const { chromium } = require(pwPath);
const root = path.resolve(__dirname, '..'), www = path.join(root, 'app/src/main/assets/www');
const NEW = process.env.PWA_RENDER || path.join(root, 'build/native-engine/pwa-render'), OLD = process.env.PWA_RENDER_OLD;
const out = path.join(root, 'build/idle-32925'); fs.mkdirSync(out, { recursive: true });
const server = http.createServer((q, r) => {
  const n = decodeURIComponent(q.url.split('?')[0]);
  if (n === '/test.html') { r.setHeader('Content-Type', 'text/html'); return r.end('<body>idle 3.29.25</body>'); }
  r.setHeader('Content-Type', n.endsWith('.js') ? 'text/javascript' : n.endsWith('.json') ? 'application/json' : 'application/octet-stream');
  fs.createReadStream(path.join(www, n)).on('error', () => { r.statusCode = 404; r.end(); }).pipe(r);
});
function render(bin, file, seconds) {
  const pcm = file.replace(/\.bin$/, '-' + path.basename(path.dirname(bin)) + '-' + seconds + '.f32'), frames = Math.ceil(seconds * 48000 / 128) * 128;
  const t = process.hrtime.bigint(); cp.execFileSync(bin, [file, String(frames), pcm], { stdio: ['ignore', 'ignore', 'pipe'] });
  const ms = Number(process.hrtime.bigint() - t) / 1e6, f = fs.readFileSync(pcm);
  return { ms, data: new Float32Array(f.buffer, f.byteOffset, f.length / 4), frames };
}
const median = a => a.slice().sort((x, y) => x - y)[1];
(async () => {
  assert.ok(OLD, 'PWA_RENDER_OLD (moteur hôte 3.29.24) requis');
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://127.0.0.1:' + server.address().port + '/test.html');
    const rec = await page.evaluate(async () => {
      const packets = [];
      window.PupitreEngine = {
        engineAvailable: () => true, engineStart: () => JSON.stringify({ ok: true, sampleRate: 48000, buffer: 768, frames: 0, caps: '' }),
        engineSubmit: b64 => { packets.push(b64); return ''; }, engineState: () => JSON.stringify({ ok: true, frames: 0, ended: [], xruns: 0 }),
        engineNow: () => 0, engineAnalyser: () => '', engineCapture: () => '', engineSuspend() {}, engineStop() {},
      };
      const a = await import('/js/audio.js'), fr = await import('/js/fxrack.js');
      a.setEngine('synth'); a.setNativeGraph(true); a.setFinish(true);
      const c = a.ensureAudio();
      const fx = ['meq', 'glue', 'mbcomp', 'mlimit'].map((type, i) => ({ id: 'm' + i, type, on: true, params: fr.defaultParams(type) }));
      a.setMastering({ on: true, preset: 'test', fx });
      for (let i = 0; i < 8; i++) { const id = 'trk' + i; a.setTrackFx(id, [{ id: 'c' + i, type: 'comp', on: true, params: fr.defaultParams('comp') }]); a.playNote(['fl', 'vln1', 'vc', 'tp', 'cor', 'hb', 'cl', 'bn'][i], 60 + i, 0.1 + 0.05 * i, 0.6, 0.7, { bus: id }); }
      // réveil : deux notes après 8 s de silence (compresseurs endormis depuis 3 s au moins)
      a.playNote('fl', 67, 8.0, 0.5, 0.8, { bus: 'trk0' }); a.playNote('tp', 62, 8.02, 0.5, 0.8, { bus: 'trk3' });
      await new Promise(r => setTimeout(r, 200)); c._flush();
      return { packets };
    });
    assert.deepEqual(errors, []);
    const bufs = rec.packets.map(b => Buffer.from(b, 'base64')), j = Buffer.alloc(bufs.reduce((s, b) => s + 4 + b.length, 0)); let p = 0;
    for (const b of bufs) { j.writeUInt32LE(b.length, p); b.copy(j, p + 4); p += 4 + b.length; }
    const file = path.join(out, 'studio.bin'); fs.writeFileSync(file, j);
    const res = {};
    for (const [name, bin] of [['3.29.24', OLD], ['3.29.25', NEW]]) {
      const short = [], long = []; let lastLong;
      for (let k = 0; k < 3; k++) { short.push(render(bin, file, 4).ms); const L = render(bin, file, 14); long.push(L.ms); lastLong = L; }
      res[name] = { silentTenSecondsMs: +(median(long) - median(short)).toFixed(1), render14sMs: +median(long).toFixed(1), out: lastLong };
    }
    // même son pendant les notes, silence ensuite
    const a = res['3.29.24'].out, b = res['3.29.25'].out; let maxDiff = 0, tailPeak = 0;
    for (const off of [0, a.frames]) for (let i = 0; i < a.frames; i++) { maxDiff = Math.max(maxDiff, Math.abs(a.data[off + i] - b.data[off + i])); if (i > 4 * 48000 && i < 7.9 * 48000) tailPeak = Math.max(tailPeak, Math.abs(b.data[off + i])); }
    const result = { silentTenSeconds: { before: res['3.29.24'].silentTenSecondsMs, after: res['3.29.25'].silentTenSecondsMs }, render14s: { before: res['3.29.24'].render14sMs, after: res['3.29.25'].render14sMs }, maxDiff, tailPeak, saving: +(1 - res['3.29.25'].silentTenSecondsMs / res['3.29.24'].silentTenSecondsMs).toFixed(3) };
    console.log(JSON.stringify(result, null, 2));
    if (process.env.RESULTS) fs.writeFileSync(process.env.RESULTS, JSON.stringify(result, null, 2));
    assert.ok(maxDiff < 1e-4, 'studio output changed: ' + maxDiff);
    assert.ok(tailPeak < 1e-4, 'silence expected between the notes');
    assert.ok(result.silentTenSeconds.after < result.silentTenSeconds.before, 'idle cost not reduced');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });


