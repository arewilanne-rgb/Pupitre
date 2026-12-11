// 3.29.40 : aigus perdus par l'interpolation linéaire des échantillons (Chromium, comme à l'export) et rendus par le plateau
// de interp-comp.js. Bruit blanc à 44,1 kHz lu à 48 kHz, puis transposé (+2 et −3 demi-tons, 48 kHz) : énergie par bande
// comparée à celle de la source (fréquences ramenées à la vitesse de lecture).
const fs = require('fs'), path = require('path'), http = require('http');
const { chromium } = require((process.env.NM || '/opt/node22/lib/node_modules') + '/playwright');
const www = path.resolve(__dirname, '../app/src/main/assets/www');
const T = { '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.html': 'text/html', '.wasm': 'application/wasm' };
const server = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html'; const f = path.join(www, u); if (!f.startsWith(www) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', T[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); });
const results = [];
const check = (ok, what, detail = '') => { results.push({ ok, what, detail }); console.log((ok ? 'PASS ' : 'FAIL ') + what + (detail ? ' — ' + detail : '')); };
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  const p = await b.newPage(); await p.goto('http://127.0.0.1:' + server.address().port + '/js/version.js');
  const r = await p.evaluate(async () => {
    const C = await import('/js/interp-comp.js');
    let s = 7; const N = 44100 * 4, noise = new Float32Array(N); for (let i = 0; i < N; i++) { s = (s * 16807) % 2147483647; noise[i] = s / 2147483647 - .5; }
    const bandsRaw = (x, fs, freqs) => { const W = 4096, out = freqs.map(() => 0); let n = 0; for (let o = 0; o + W <= x.length; o += W) { n++; freqs.forEach((f, j) => { let re = 0, im = 0; for (let k = 0; k < W; k++) { const w = .5 - .5 * Math.cos(2 * Math.PI * k / W), a = 2 * Math.PI * f * k / fs; re += x[o + k] * w * Math.cos(a); im -= x[o + k] * w * Math.sin(a); } out[j] += re * re + im * im; }); } return out.map(v => v / n); };
    // bande de ±600 Hz (9 fréquences) : l'estimation d'une seule fréquence varie de ±1 dB sur du bruit
    const bands = (x, fs, freqs) => { const sub = [-600, -450, -300, -150, 0, 150, 300, 450, 600]; const all = bandsRaw(x, fs, freqs.flatMap(f => sub.map(d => f + d * f / 14000))); return freqs.map((_, i) => all.slice(i * 9, i * 9 + 9).reduce((a, b) => a + b, 0)); };
    async function play(srcRate, outRate, rate, comp) {
      const c = new OfflineAudioContext(1, Math.floor(outRate * 2.5), outRate), buf = c.createBuffer(1, N, srcRate); buf.copyToChannel(noise, 0);
      const n = c.createBufferSource(); n.buffer = buf; n.playbackRate.value = rate; let head = n;
      const k = comp ? C.interpComp(srcRate, rate, outRate) : null; if (k) { const sh = C.compShelf(c, k); head.connect(sh); head = sh; }
      head.connect(c.destination); n.start(); return { data: (await c.startRendering()).getChannelData(0), k };
    }
    const out = [];
    for (const [srcRate, outRate, semis] of [[44100, 48000, 0], [44100, 48000, 2], [44100, 48000, -3], [48000, 48000, 1]]) {
      const rate = 2 ** (semis / 12), freqs = [2000, 8000, 12000, 14000, 16000, 18000].filter(f => f < .45 * srcRate * rate && f < .45 * outRate);
      const ref = bands(noise, srcRate, freqs.map(f => f / rate));
      const row = { srcRate, outRate, semis };
      for (const comp of [false, true]) { const { data, k } = await play(srcRate, outRate, rate, comp); const pw = bands(data.subarray(Math.floor(outRate * .1)), outRate, freqs); row[comp ? 'avec' : 'sans'] = freqs.map((f, i) => [f, +(10 * Math.log10(pw[i] * srcRate * rate / outRate / ref[i])).toFixed(2)]); if (k) row.k = k; }
      out.push(row);
    }
    const exact = C.interpComp(48000, 1, 48000), far = C.interpComp(96000, 1.2, 48000);
    return { out, exact, far };
  });
  console.log(JSON.stringify(r));
  for (const row of r.out) {
    const worstSans = Math.min(...row.sans.map(x => x[1])), worst = Math.max(...row.avec.map(x => Math.abs(x[1])));
    check(worst < 1, `${row.srcRate} → ${row.outRate} Hz, ${row.semis >= 0 ? '+' : ''}${row.semis} demi-tons : écart ≤ ${worst.toFixed(2)} dB jusqu'en haut (sans correction : ${worstSans.toFixed(2)} dB)`);
  }
  check(r.exact === null && r.far === null, 'lecture exacte et échantillon très au-dessus de la sortie : aucune correction');
  await b.close(); server.close();
  const bad = results.filter(x => !x.ok).length; console.log(bad ? `ÉCHEC (${bad})` : 'OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });


