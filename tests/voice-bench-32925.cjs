// 3.29.25 : coût des voix seules dans le moteur natif (hôte). Même graphe que l'appli pour une note d'échantillon :
// source (tampon stéréo transposé, boucle) → filtre de nuance → gain d'enveloppe → bus de piste, contre une voix
// fusionnée → bus de piste. N voix tenues pendant 8 s, rendu par pwa-render, médiane de 5. Le coût fixe du
// graphe (rendu sans voix) est soustrait pour ne garder que celui des voix.
// Usage : CHROMIUM_PATH=… PWA_RENDER=… node tests/voice-bench-32925.cjs
const fs = require('fs'), path = require('path'), http = require('http'), cp = require('child_process');
const pwPath = process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES ? process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES + '/playwright' : 'playwright';
const { chromium } = require(pwPath);
const root = path.resolve(__dirname, '..'), www = path.join(root, 'app/src/main/assets/www'), out = path.join(root, 'build/voice-bench');
const RENDER = process.env.PWA_RENDER || path.join(root, 'build/native-engine/pwa-render');
fs.mkdirSync(out, { recursive: true });
const server = http.createServer((q, r) => { const n = decodeURIComponent(q.url.split('?')[0]); if (n === '/t.html') return r.end('<body>bench</body>'); r.setHeader('Content-Type', 'text/javascript'); fs.createReadStream(path.join(www, n)).on('error', () => { r.statusCode = 404; r.end(); }).pipe(r); });
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  const page = await b.newPage(); await page.goto('http://127.0.0.1:' + server.address().port + '/t.html');
  const results = [];
  for (const voices of [0, 32, 64]) for (const filter of [false, true]) for (const fused of [false, true]) {
    if (!voices && (filter || fused)) continue;
    const log = await page.evaluate(async ({ voices, filter, fused }) => {
      const { NativeAudioContext, RecordingTransport } = await import('/js/native-audio.js');
      const t = new RecordingTransport(48000, 'voice'), c = new NativeAudioContext({}, t);
      const len = 48000 * 3, buf = c.createBuffer(2, len, 44100);
      for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = 0.3 * Math.sin(i * (0.031 + 0.002 * ch)) + 0.05 * Math.sin(i * 0.17); }
      const bus = c.createGain(); bus.connect(c.destination);
      for (let v = 0; v < voices; v++) {
        const pan = bus; // pistes du studio : panoramique porté par le bus, pas par la note
        let g, src, f = null;
        if (fused) { g = c.createPupitreVoice(); src = g.source; if (filter) f = g.lowpass(2000 + 50 * v); }
        else { g = c.createGain(); src = c.createBufferSource(); if (filter) { f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.5; f.frequency.value = 2000 + 50 * v; } }
        src.buffer = buf; src.loop = true; src.loopStart = 0.5; src.loopEnd = 2.5; src.playbackRate.value = Math.pow(2, (v % 7 - 3) / 12);
        if (!fused) { if (f) { src.connect(f); f.connect(g); } else src.connect(g); }
        g.connect(pan);
        const t0 = 0.01 * v; g.gain.value = 0; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.05, t0 + 0.05); g.gain.setValueAtTime(0.05, 7.5); g.gain.setTargetAtTime(0, 7.5, 0.1);
        src.start(t0); src.stop(8.4);
      }
      c._flush(); const l = t.log(); let s = ''; for (let i = 0; i < l.length; i += 16384) s += String.fromCharCode(...l.subarray(i, i + 16384)); await c.close(); return btoa(s);
    }, { voices, filter, fused });
    const file = path.join(out, `v${voices}-${filter ? 'f' : 'n'}-${fused ? 'fused' : 'nodes'}.bin`); fs.writeFileSync(file, Buffer.from(log, 'base64'));
    const times = [];
    for (let k = 0; k < 5; k++) { const t = process.hrtime.bigint(); cp.execFileSync(RENDER, [file, String(48000 * 9), file + '.f32'], { stdio: 'ignore' }); times.push(Number(process.hrtime.bigint() - t) / 1e6); }
    times.sort((x, y) => x - y); results.push({ voices, filter, fused, ms: +times[2].toFixed(1) });
  }
  await b.close(); server.close();
  const base = results.find(r => !r.voices).ms, rows = [];
  for (const v of [32, 64]) for (const f of [false, true]) {
    const a = results.find(r => r.voices === v && r.filter === f && !r.fused).ms - base, z = results.find(r => r.voices === v && r.filter === f && r.fused).ms - base;
    rows.push({ voices: v, nuanceFilter: f, voicesMs: { separate: +a.toFixed(1), fused: +z.toFixed(1) }, saving: +(1 - z / a).toFixed(3), realtimePercentPerVoice: { separate: +(a / 9000 / v * 100).toFixed(3), fused: +(z / 9000 / v * 100).toFixed(3) } });
  }
  const res = { emptyGraphMs: base, renderedSeconds: 9, rows };
  console.log(JSON.stringify(res, null, 2)); if (process.env.RESULTS) fs.writeFileSync(process.env.RESULTS, JSON.stringify(res, null, 2));
})().catch(e => { console.error(e); process.exit(1); });


