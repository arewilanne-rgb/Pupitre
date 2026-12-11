// 3.29.41 : plus aucune note muette dans les instruments Présence, et pupitre de violons Présence au niveau des autres.
// Avant (mesuré sur 3.29.40, même rendu par pistes réelles) :
//  - cor natif do♯4–la4 (65–69) muets en tenu (trou entre les prises 60 et 74), 66–69 muets en staccato ;
//  - piano Kawai 29–31, 41–43, 89–91, 101–103 muets (prises tous les 12 demi-tons aux extrêmes, maxTranspose 4) ;
//  - flûte native staccato 58–64 muette (détaché enregistré à partir de 69 seulement) ;
//  - violons natifs 6 dB sous les violons intégrés (cor, flûte, violoncelles Présence : 0,5 à 1,6 dB).
const fs = require('fs'), path = require('path'), http = require('http');
const { chromium } = require((process.env.NM || '/opt/node22/lib/node_modules') + '/playwright');
const www = process.env.WWW || path.resolve(__dirname, '../app/src/main/assets/www');
const T = { '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.html': 'text/html', '.wasm': 'application/wasm' };
const server = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html'; const f = path.join(www, u); if (!f.startsWith(www) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', T[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); });
const results = [];
const check = (ok, what, detail = '') => { results.push({ ok, what, detail }); console.log((ok ? 'PASS ' : 'FAIL ') + what + (detail ? ' — ' + detail : '')); };
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  const p = await b.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('http://127.0.0.1:' + server.address().port + '/'); await p.waitForTimeout(2500);
  const r = await p.evaluate(async () => {
    const A = await import('/js/audio.js'), S = await import('/js/daw/song.js'), E = await import('/js/daw/engine.js'), st = await import('/js/state.js');
    const P = await import('/js/performance.js'), M = await import('/js/samples.js'), C = await import('/js/performance-catalog.js');
    A.setStage(false);
    // 1. sélection : chaque note de la tessiture déclarée trouve une prise (tenu, et détaché quand il est proposé)
    const holes = {};
    for (const I of C.PERFORMANCE_INSTRUMENTS) {
      const e = M.sampleMeta(I.sample); if (!e || !P.performancePlayable(e) || e.recordedLegato || e.fixed) continue;
      for (const opts of [{}, ...((I.arts||[]).includes('stac') ? [{ stac: true }] : [])]) for (let m = I.range[0]; m <= I.range[1]; m++) if (!P.performancePool(e, m, opts).length) (holes[I.id] ??= []).push((opts.stac ? 'stac ' : '') + m);
    }
    // 2. rendu par pistes réelles : énergie sur 0,25 s après chaque attaque, niveau tenu 0,3–1,4 s
    const render = async (id, lo, hi, art) => {
      const notes = []; let k = 0; for (let m = lo; m <= hi; m++, k++) notes.push({ t: k * 2, d: 1.5, m, v: .7, ...(art ? { art } : {}) });
      const pr = st.newProject(); pr.song = S.emptySong(pr); const t = S.newTrack(id, id); t.clips = [S.newClip(0, k * 2 + 4, notes)]; pr.song.bars = Math.ceil((k * 2 + 4) / 4); pr.song.tracks = [t];
      await E.syncBuses(pr.song); const ev = S.songEvents(pr.song);
      const buf = await A.renderOffline(ev, 60, k * 2 + 2, 24000, null, { mastering: [] }), L = buf.getChannelData(0), R = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L;
      const silent = [], lv = [];
      for (const e of ev) { const a = Math.round(e.beat * 24000); let x = 0, y = 0; for (let i = a; i < a + 6000; i++) x += L[i] * L[i] + R[i] * R[i]; for (let i = a + 7200; i < a + 33600 && i < L.length; i++) y += L[i] * L[i] + R[i] * R[i]; if (x / 6000 < 1e-9) silent.push(e.midi); lv.push(10 * Math.log10(y / 26400 + 1e-20)); }
      lv.sort((u, v) => u - v); return { silent, level: lv[lv.length >> 1] };
    };
    const cases = [['pr_horn', 63, 71, null], ['pr_horn', 63, 71, 'stac'], ['pr_piano', 27, 45, null], ['pr_piano', 87, 105, null], ['pr_flute', 58, 66, 'stac']];
    const rendered = []; for (const [id, lo, hi, art] of cases) rendered.push({ id, lo, hi, art, ...(await render(id, lo, hi, art)) });
    const lv = {}; for (const [id, lo, hi] of [['vln1', 55, 86], ['pr_violins', 55, 86], ['cor', 41, 72], ['pr_horn', 41, 72], ['vc', 36, 67], ['pr_cellos', 36, 67]]) lv[id] = (await render(id, lo, hi, null)).level; /* médiane sur la tessiture commune */
    return { holes, rendered, lv };
  });
  console.log(JSON.stringify(r));
  check(!Object.keys(r.holes).length, 'sélection Présence : une prise pour chaque note de chaque tessiture', JSON.stringify(r.holes));
  for (const x of r.rendered) check(!x.silent.length, `${x.id} ${x.art || 'tenu'} ${x.lo}–${x.hi} : aucune note muette au rendu`, x.silent.join(' '));
  const d = (a, b) => r.lv[b] - r.lv[a];
  check(Math.abs(d('vln1', 'pr_violins')) < 3, `violons natifs au niveau des violons intégrés (${d('vln1', 'pr_violins').toFixed(1)} dB ; cor ${d('cor', 'pr_horn').toFixed(1)}, violoncelles ${d('vc', 'pr_cellos').toFixed(1)})`);
  await b.close(); server.close();
  const bad = results.filter(x => !x.ok).length; console.log(bad ? `ÉCHEC (${bad})` : 'OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });


