// 3.29.25 : scène orchestrale « salle mesurée » (MAIR, St Paul's Hall). Rendu d'export réel (OfflineAudioContext à
// 44,1 kHz, salle décodée à cette fréquence) d'un violon devant et d'une trompette au fond, en écoute fidèle :
//  - salle mesurée : zones de scène à réponses mesurées, salle partagée mesurée, réflexions et queue présentes ;
//  - désactivée : son sec identique pendant les notes, aucune queue après ;
//  - le même violon sur la piste du fond reçoit plus de salle (relativement au son direct) que devant, comme dans la salle.
// Usage : CHROMIUM_PATH=… node tests/stage-32925-browser.cjs
const fs = require('fs'), path = require('path'), http = require('http'), assert = require('assert/strict');
const pwPath = process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES ? process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES + '/playwright' : 'playwright';
const { chromium } = require(pwPath);
const www = path.resolve(__dirname, '../app/src/main/assets/www');
const types = { '.js': 'text/javascript', '.json': 'application/json', '.ogg': 'audio/ogg', '.flac': 'audio/flac' };
const server = http.createServer((q, r) => {
  const n = decodeURIComponent(q.url.split('?')[0]);
  if (n === '/test.html') { r.setHeader('Content-Type', 'text/html'); return r.end('<body>stage 3.29.25</body>'); }
  r.setHeader('Content-Type', types[path.extname(n)] || 'application/octet-stream');
  fs.createReadStream(path.join(www, n)).on('error', () => { r.statusCode = 404; r.end(); }).pipe(r);
});
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  try {
    const page = await browser.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://127.0.0.1:' + server.address().port + '/test.html');
    const r = await page.evaluate(async () => {
      const a = await import('/js/audio.js'), s = await import('/js/samples.js');
      a.setEngine('hd'); a.setPlaybackFidelity(true); await s.loadManifest(); a.ensureAudio();
      a.setTrackStage('front', 'vln1'); a.setTrackStage('back', 'tp');
      const ev = (bus, inst, midi) => ({ beat: 0, dur: 2, midi, inst, vel: 0.7, opts: { bus } });
      const levels = b => { const sr = b.sampleRate, L = b.getChannelData(0), R = b.getChannelData(1), rms = (x, y) => { let q = 0; for (let i = Math.floor(x * sr); i < Math.min(L.length, Math.floor(y * sr)); i++) q += L[i] * L[i] + R[i] * R[i]; return Math.sqrt(q / Math.max(1, 2 * (Math.min(L.length, Math.floor(y * sr)) - Math.floor(x * sr)))); }; return { notes: rms(0.2, 0.9), tail: rms(1.7, 2.6), sr, seconds: b.duration }; };
      const render = async (mode, events) => { a.setStageMode(mode); const b = await a.renderOffline(events, 120, 2, 44100, null, { raw: true, tailSeconds: 2 }); return levels(b); };
      const both = [ev('front', 'vln1', 67), ev('back', 'tp', 60)];
      const measured = await render('measured', both), off = await render('off', both), computed = await render('computed', both);
      const frontOnly = await render('measured', [ev('front', 'vln1', 67)]), frontDry = await render('off', [ev('front', 'vln1', 67)]);
      const backOnly = await render('measured', [ev('back', 'vln1', 67)]), backDry = await render('off', [ev('back', 'vln1', 67)]); // même instrument, piste du fond
      const st = a.audioStats(false);
      return { measured, off, computed, frontOnly, frontDry, backOnly, backDry, hall: a.hallInfo(), measuredZones: st.measuredZones || 0, hallLoaded: st.hallLoaded || 0 };
    });
    assert.deepEqual(errors, []);
    const db = v => +(20 * Math.log10(Math.max(v, 1e-9))).toFixed(1);
    const result = {
      hallLoadedAtRates: r.hallLoaded, measuredZones: r.measuredZones, attribution: r.hall.meta && r.hall.meta.attribution,
      tailDb: { measured: db(r.measured.tail), off: db(r.off.tail), computedInFaithfulMode: db(r.computed.tail) },
      notesDb: { measured: db(r.measured.notes), off: db(r.off.notes) },
      // énergie ajoutée par la scène après la note, rapportée au son de la note
      raw: { front: [db(r.frontDry.notes), db(r.frontDry.tail), db(r.frontOnly.tail)], back: [db(r.backDry.notes), db(r.backDry.tail), db(r.backOnly.tail)] },
      addedHallDb: { front: db(Math.sqrt(Math.max(0, r.frontOnly.tail ** 2 - r.frontDry.tail ** 2)) / r.frontDry.notes), back: db(Math.sqrt(Math.max(0, r.backOnly.tail ** 2 - r.backDry.tail ** 2)) / r.backDry.notes) },
    };
    console.log(JSON.stringify(result, null, 2));
    if (process.env.RESULTS) fs.writeFileSync(process.env.RESULTS, JSON.stringify(result, null, 2));
    assert.ok(r.measuredZones > 0, 'measured zones built');
    assert.ok(r.measured.sr === 44100 && r.hallLoaded >= 1, 'hall decoded for the export rate');
    assert.ok(r.measured.tail > 1.2 * r.off.tail, 'measured hall tail audible after the notes');
    assert.ok(Math.abs(db(r.computed.tail) - db(r.off.tail)) < 3, 'computed stage stays bypassed in faithful mode');
    assert.ok(result.addedHallDb.back > result.addedHallDb.front + 2, 'the back of the stage sounds farther');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });


