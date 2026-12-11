// 3.29.25 : voix fusionnées du moteur natif, nuance continue (fondu de couches) et doublures.
// Chaque scénario joue les mêmes notes d'échantillons intégrés dans l'appli réelle (audio.js) avec un pont natif simulé
// qui enregistre les commandes ; le journal est rendu par tools/native-engine/pwa-render (même C++ que la tablette).
//  - parité : voix fusionnées / ancienne chaîne (source → filtre → gain) : même son, moins de nœuds ;
//  - fondu : courbe de modulation 0 → 1 sur une note tenue d'altos : les deux couches jouent, la douce puis la forte ;
//  - doublure : deux pistes, même note, même instant : la seconde est décalée et désaccordée.
// Usage : CHROMIUM_PATH=… PWA_RENDER=build/native-engine/pwa-render node tests/voice-32925-browser.cjs
const fs = require('fs'), path = require('path'), http = require('http'), assert = require('assert/strict'), cp = require('child_process');
const pwPath = process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES ? process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES + '/playwright' : 'playwright';
const { chromium } = require(pwPath);
const root = path.resolve(__dirname, '..'), www = path.join(root, 'app/src/main/assets/www');
const RENDER = process.env.PWA_RENDER || path.join(root, 'build/native-engine/pwa-render');
const out = path.join(root, 'build/voice-32925'); fs.mkdirSync(out, { recursive: true });
const types = { '.js': 'text/javascript', '.json': 'application/json', '.ogg': 'audio/ogg', '.flac': 'audio/flac', '.wav': 'audio/wav' };
const server = http.createServer((q, r) => {
  const n = decodeURIComponent(q.url.split('?')[0]);
  if (n === '/test.html') { r.setHeader('Content-Type', 'text/html'); return r.end('<body>voice 3.29.25</body>'); }
  r.setHeader('Content-Type', types[path.extname(n)] || 'application/octet-stream');
  fs.createReadStream(path.join(www, n)).on('error', () => { r.statusCode = 404; r.end(); }).pipe(r);
});

async function record(page, scenario) {
  return page.evaluate(async scenario => {
    const packets = []; const start = performance.now();
    window.PupitreEngine = {
      engineAvailable: () => true,
      engineStart: () => JSON.stringify({ ok: true, sampleRate: 48000, buffer: 768, frames: 0, caps: scenario.caps }),
      engineSubmit: b64 => { packets.push(b64); return ''; },
      engineState: () => JSON.stringify({ ok: true, frames: Math.floor((performance.now() - start) * 48 / 128) * 128, ended: [], xruns: 0, caps: scenario.caps }),
      engineNow: () => performance.now() * 1e6, engineAnalyser: () => '', engineCapture: () => '', engineSuspend() {}, engineStop() {},
    };
    const a = await import('/js/audio.js'), s = await import('/js/samples.js');
    a.setEngine('hd'); a.setNativeGraph(true); a.setFusedVoices(scenario.fused);
    await s.loadManifest();
    const c = a.ensureAudio();
    if (!c.__native) throw Error('native context expected');
    const created = {};
    for (const m of ['createGain', 'createBufferSource', 'createBiquadFilter', 'createPupitreVoice', 'createStereoPanner']) { if (!c[m]) continue; const f = c[m].bind(c); c[m] = (...x) => { created[m] = (created[m] || 0) + 1; return f(...x); }; }
    const notes = scenario.notes;
    await a.preload(notes.map(n => ({ inst: n.inst, midi: n.midi, beat: 0, dur: n.dur, vel: n.vel, opts: n.opts || {} })), 20000);
    // laisser les morceaux de tampons partir avant de programmer
    for (let i = 0; i < 60 && c.healthStats().transfers.pending; i++) await new Promise(r => setTimeout(r, 20));
    for (const k of Object.keys(created)) delete created[k];
    const t0 = c.currentTime + 0.3, before = { ...a.audioStats(false) };
    for (const n of notes) a.playNote(n.inst, n.midi, t0 + n.at, n.dur, n.vel, n.opts || {});
    await new Promise(r => setTimeout(r, 300));
    c._flush();
    const st = a.audioStats(false), raw = packets.join('|');
    return { packets, t0, created, fused: st.fusedVoices || 0, layerFades: st.layerFades || 0, doublings: st.doublings || 0, caps: [...(c._caps || [])], bytes: raw.length };
  }, scenario);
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
  const results = [];
  const go = async sc => { const page = await browser.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message)); await page.goto('http://127.0.0.1:' + server.address().port + '/test.html'); const r = await record(page, sc); await page.close(); assert.deepEqual(errors, []); return r; };
  try {
    // 1. parité : accord de cordes, bois, cuivres et piano (filtre de nuance actif quand la lecture n'est pas fidèle)
    const chord = [['vla', 55], ['vla', 62], ['vc', 43], ['vln1', 74], ['fl', 79], ['cor', 60], ['hb', 72], ['tp', 67], ['harp', 60], ['piano', 48]]
      .map(([inst, midi], i) => ({ inst, midi, at: 0.05 * (i % 3), dur: 1.4, vel: 0.35 + 0.06 * i }));
    const A = await go({ caps: 'voice,meters,sleep,voicecomp', fused: true, notes: chord });
    const B = await go({ caps: 'voice,meters,sleep,voicecomp', fused: false, notes: chord });
    assert.ok(A.fused >= 4, 'fused voices used: ' + A.fused); // les instruments « présence » passent par le moteur de jeu (performance-voice), pas par une voix simple
    assert.equal(B.fused, 0);
    const ra = render(journal('parity-fused', A.packets), A.t0 + 4), rb = render(journal('parity-nodes', B.packets), B.t0 + 4);
    // les deux journaux commencent à des instants différents de l'horloge simulée : comparaison alignée sur t0
    const oa = Math.round(A.t0 * 48000), ob = Math.round(B.t0 * 48000), span = Math.floor(3.5 * 48000);
    let maxDiff = 0, sq = 0;
    for (const [da, db0] of [[0, 0], [ra.frames, rb.frames]]) for (let i = 0; i < span; i++) { const d = Math.abs(ra.data[da + oa + i] - rb.data[db0 + ob + i]); maxDiff = Math.max(maxDiff, d); sq += rb.data[db0 + ob + i] ** 2; }
    const level = Math.sqrt(sq / (2 * span));
    const ca = A.created, cbn = B.created;
    results.push({ scenario: 'parity', fusedVoices: A.fused, levelDb: +db(level).toFixed(1), maxDiff, diffDb: +(db(maxDiff) - db(level)).toFixed(1), createdNodes: { fused: ca, separate: cbn }, renderMs: { fused: ra.ms, separate: rb.ms } });
    assert.ok(level > 1e-4, 'audible render');
    assert.ok(maxDiff < 1e-5, 'fused voice differs from node chain: ' + maxDiff);

    // 2. nuance continue : altos, courbe de modulation 0,05 → 1 sur 3 s
    const curve = [[0, 0.05], [1, 1]];
    const X = await go({ caps: 'voice,meters,sleep,voicecomp', fused: true, notes: [{ inst: 'vla', midi: 60, at: 0, dur: 3, vel: 0.6, opts: { bus: 'xf', variant: 'chambre', layerCurve: curve } }] });
    const N = await go({ caps: 'voice,meters,sleep,voicecomp', fused: true, notes: [{ inst: 'vla', midi: 60, at: 0, dur: 3, vel: 0.6, opts: { bus: 'xf', variant: 'chambre' } }] });
    assert.ok(X.layerFades >= 1, 'layer crossfade used');
    const rx = render(journal('crossfade', X.packets), X.t0 + 4), rn = render(journal('single-layer', N.packets), N.t0 + 4);
    const seg = (r, a, b) => rms(r.data, Math.floor((X.t0 + a) * 48000), Math.floor((X.t0 + b) * 48000));
    results.push({ scenario: 'crossfade', layerFades: X.layerFades, startDb: +db(seg(rx, 0.2, 0.7)).toFixed(1), endDb: +db(seg(rx, 2.3, 2.9)).toFixed(1), singleStartDb: +db(seg(rn, 0.2, 0.7)).toFixed(1), singleEndDb: +db(seg(rn, 2.3, 2.9)).toFixed(1) });
    assert.ok(Math.abs(db(seg(rx, 2.3, 2.9)) - db(seg(rx, 0.2, 0.7))) > 0.5, 'layers change across the curve');

    // 3. doublure : deux pistes jouent la même note d'altos en même temps
    const D = await go({ caps: 'voice,meters,sleep,voicecomp', fused: true, notes: [{ inst: 'vla', midi: 62, at: 0, dur: 1.5, vel: 0.7, opts: { bus: 't1' } }, { inst: 'vla', midi: 62, at: 0, dur: 1.5, vel: 0.7, opts: { bus: 't2' } }] });
    const S = await go({ caps: 'voice,meters,sleep,voicecomp', fused: true, notes: [{ inst: 'vla', midi: 62, at: 0, dur: 1.5, vel: 0.7, opts: { bus: 't1' } }] });
    const rd = render(journal('doubling', D.packets), D.t0 + 2.5), rs = render(journal('single', S.packets), S.t0 + 2.5);
    const gain = db(rms(rd.data)) - db(rms(rs.data));
    results.push({ scenario: 'doubling', doublings: D.doublings, gainOverSingleDb: +gain.toFixed(2) });
    assert.equal(D.doublings, 1);
    assert.ok(gain < 5.5, 'a decorrelated doubling adds less than a coherent +6 dB: ' + gain);

    // 5. charge : 48 notes tenues d'échantillons intégrés pendant 5 s, rendu hôte (médiane de 3)
    const many = []; const insts = ['vla', 'vc', 'cb', 'hb', 'tp', 'tb', 'cl', 'bn'];
    for (let i = 0; i < 48; i++) many.push({ inst: insts[i % insts.length], midi: 48 + (i * 5) % 30, at: 0.01 * i, dur: 5, vel: 0.5 + 0.01 * (i % 40) });
    const F = await go({ caps: 'voice,meters,sleep,voicecomp', fused: true, notes: many }), G = await go({ caps: 'voice,meters,sleep,voicecomp', fused: false, notes: many });
    const jf = journal('bench-fused', F.packets), jg = journal('bench-nodes', G.packets);
    const med = f => { const t = [render(f, 6).ms, render(f, 6).ms, render(f, 6).ms].sort((x, y) => x - y); return t[1]; };
    const mf = med(jf), mg = med(jg);
    results.push({ scenario: 'load-48-voices', fusedVoices: F.fused, created: { fused: F.created, separate: G.created }, renderMs: { fused: +mf.toFixed(1), separate: +mg.toFixed(1) }, saving: +(1 - mf / mg).toFixed(3) });

    // 6. vu-mètres : plusieurs analyseurs lus en un seul appel au pont (commande 17 + lecture groupée)
    {
      const page = await browser.newPage(); await page.goto('http://127.0.0.1:' + server.address().port + '/test.html');
      const m = await page.evaluate(async () => {
        const { NativeAudioContext, RecordingTransport } = await import('/js/native-audio.js');
        const t = new RecordingTransport(48000, 'voice,meters,sleep'); let reads = 0; t.meters = () => { reads++; return new Float32Array([0.5, 0.01, 0.25, 0.04]); };
        const c = new NativeAudioContext({}, t), a1 = c.createAnalyser(), a2 = c.createAnalyser(); a1.fftSize = 512; a2.fftSize = 1024;
        const l1 = a1.levels(512), l2 = a2.levels(1024), again = a1.levels(512);
        const list = t.messages.some(u => u.includes(17));
        await c.close(); return { l1, l2, again, reads, list };
      });
      await page.close();
      assert.equal(m.l1.peak, 0.5); assert.ok(Math.abs(m.l2.meanSquare - 0.04) < 1e-6); assert.ok(m.reads <= 2, 'meters read once per frame, not per analyser: ' + m.reads);
      results.push({ scenario: 'grouped-meters', bridgeReads: m.reads, levels: [m.l1, m.l2] });
    }

    // 4. ancien moteur natif (sans capacité « voice ») : chaîne habituelle, aucune voix fusionnée demandée
    const O = await go({ caps: '', fused: true, notes: chord.slice(0, 3) });
    assert.equal(O.fused, 0); assert.ok(!O.created.createPupitreVoice, 'no voice node sent to an old engine');
    results.push({ scenario: 'old-engine-compatible', fusedVoices: O.fused });
    console.log(JSON.stringify(results, null, 2));
    if (process.env.RESULTS) fs.writeFileSync(process.env.RESULTS, JSON.stringify(results, null, 2));
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });


