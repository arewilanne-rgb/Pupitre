// 3.29.38 : corrections retenues des feuilles de route, vérifiées dans le navigateur.
//  1. export MIDI : une piste gelée exporte ses notes d'origine (avant : absente du fichier) ;
//  2. rendu « Banque seule » (console:false) : la console d'effets du morceau n'est plus appliquée ;
//  3. banque Decent : étouffement « normal » d'une zone jouée en entier (one_shot) ;
//  4. clip audio programmé en retard : il démarre plus loin d'autant (reste calé sur le morceau).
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
  const p = await b.newPage(); const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto('http://127.0.0.1:' + server.address().port + '/'); await p.waitForTimeout(2500);

  // 1. MIDI d'une piste gelée
  const midi = await p.evaluate(async () => {
    const st = await import('/js/state.js'), S = await import('/js/daw/song.js'), daw = await import('/js/daw/daw.js'), F = await import('/js/daw/freeze.js'), M = await import('/js/midi.js');
    const pr = st.newProject(); pr.song = S.emptySong(pr); pr.bpm = 90;
    const live = S.newTrack('vln1', 'Violons'); live.clips = [S.newClip(0, 8, [{ t: 0, d: 1, m: 67, v: .7 }])];
    const original = S.newTrack('vc', 'Violoncelles', 1); original.clips = [S.newClip(0, 8, [{ t: 0, d: 2, m: 48, v: .7 }, { t: 2, d: 2, m: 50, v: .7 }])];
    original.auto = { mod: [{ b: 0, v: .3 }, { b: 4, v: .9 }] };
    const frozen = { ...original, type: 'audio', clips: [{ id: 'cf', start: 0, len: 8, notes: [], audio: { assetId: 'absent', sourceDuration: 5, offset: 0, duration: 5, gain: 1, fadeIn: 0, fadeOut: 0 } }], freeze: { version: 1, stamp: F.freezeStamp(pr.song, 90), original } };
    pr.song.tracks = [live, frozen];
    st.update(x => { Object.keys(x).forEach(k => delete x[k]); Object.assign(x, pr); });
    const mount = document.createElement('div'); document.body.append(mount); daw.renderDaw(mount, { go: () => {} }); await new Promise(r => setTimeout(r, 400));
    const blobs = []; const orig = URL.createObjectURL; URL.createObjectURL = blob => { blobs.push(blob); return orig.call(URL, blob); };
    window.pupitreWriteMidi('none', 24); await new Promise(r => setTimeout(r, 800));
    URL.createObjectURL = orig;
    const mid = blobs.find(x => /midi/.test(x.type)); if (!mid) return { error: 'aucun fichier MIDI' };
    const parsed = M.parseMidi(new Uint8Array(await mid.arrayBuffer()));
    return { tracks: parsed.tracks.map(t => ({ name: t.name, notes: t.notes.map(n => n.midi), cc1: (t.cc || []).filter(c => c.cc === 1).length })) };
  });
  const cello = midi.tracks?.find(t => /Violoncelles/.test(t.name));
  check(!!cello && cello.notes.join(',') === '48,50', 'export MIDI : la piste gelée exporte ses notes d’origine', JSON.stringify(midi));
  check(!!cello && cello.cc1 > 0, 'export MIDI : son automation (CC1) aussi');

  // 2. console:false
  const cons = await p.evaluate(async () => {
    const A = await import('/js/audio.js'), fx = await import('/js/fx.js');
    A.ensureAudio();
    const ev = [0, 1, 2, 3].map(i => ({ inst: 'vln1', midi: 76 + i, beat: i, dur: 1, vel: .8, opts: { bus: 'rt' } }));
    const hf = buf => { const d = buf.getChannelData(0); let e = 0, prev = 0; for (let i = 0; i < d.length; i++) { const x = d[i] - prev; prev = d[i]; e += x * x; } return 10 * Math.log10(e + 1e-20); }; // énergie de la dérivée : surtout les aigus
    const render = async (opts) => hf(await A.renderOffline(ev, 120, 4, 44100, null, { mastering: [], raw: true, tailSeconds: .5, ...opts }));
    A.applyFx(fx.BYPASS, { immediate: true });
    const neutral = await render({});
    A.applyFx({ ...fx.BYPASS, filter: { on: true, cutoff: 400 } }, { immediate: true });
    const filtered = await render({}), bankAlone = await render({ console: false });
    A.applyFx(fx.BYPASS, { immediate: true });
    return { neutral, filtered, bankAlone };
  });
  check(cons.neutral - cons.filtered > 15, 'console filtrée à 400 Hz : aigus nettement retirés (contrôle du test)', JSON.stringify(cons));
  check(Math.abs(cons.bankAlone - cons.neutral) < 1, '« Banque seule » (console:false) : la console du morceau n’est plus appliquée');

  // 3. one_shot étouffé en mode « normal »
  const choke = await p.evaluate(async () => {
    const A = await import('/js/audio.js'), D = await import('/js/decent-staged.js'), { inst } = await import('/js/instruments.js');
    const st = await import('/js/state.js'); st.updateSettings(s => { s.bankAutoLevel = false; });
    const sr = 48000, n = sr * 2, wav = new DataView(new ArrayBuffer(44 + n * 2));
    const w = (o, s) => [...s].forEach((c, k) => wav.setUint8(o + k, c.charCodeAt(0)));
    w(0, 'RIFF'); wav.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); wav.setUint32(16, 16, true); wav.setUint16(20, 1, true); wav.setUint16(22, 1, true); wav.setUint32(24, sr, true); wav.setUint32(28, sr * 2, true); wav.setUint16(32, 2, true); wav.setUint16(34, 16, true); w(36, 'data'); wav.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) wav.setInt16(44 + i * 2, Math.round(12000 * Math.sin(2 * Math.PI * 220 * i / sr)), true);
    const xml = '<?xml version="1.0"?><DecentSampler><groups><group tags="hh" silencedByTags="hh" silencingMode="normal" ampEnvEnabled="false" release="0.05">'
      + '<sample path="Samples/tone.wav" rootNote="60" loNote="60" hiNote="60" loopEnabled="false" playbackMode="one_shot" trigger="attack"/>'
      + '<sample path="Samples/tone.wav" rootNote="62" loNote="62" hiNote="62" loopEnabled="false" playbackMode="one_shot" trigger="attack"/>'
      + '</group></groups></DecentSampler>';
    // archive ZIP minimale (stockée)
    const enc = new TextEncoder(), files = [['Choke/Choke.dspreset', enc.encode(xml)], ['Choke/Samples/tone.wav', new Uint8Array(wav.buffer)]];
    const crcT = Array.from({ length: 256 }, (_, k) => { let c = k; for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
    const crc = u => { let c = 0xffffffff; for (const x of u) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
    const parts = [], cd = []; let off = 0;
    for (const [name, data] of files) { const nb = enc.encode(name), h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint32(14, crc(data), true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nb.length, true); parts.push(new Uint8Array(h.buffer), nb, data);
      const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint32(16, crc(data), true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nb.length, true); c.setUint32(42, off, true); cd.push(new Uint8Array(c.buffer), nb); off += 30 + nb.length + data.length; }
    const cdSize = cd.reduce((n, x) => n + x.length, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cdSize, true); e.setUint32(16, off, true);
    const res = await D.installDecentStaged(new File([...parts, ...cd, new Uint8Array(e.buffer)], 'Choke.zip'));
    const I = inst(res.meta.instruments[0].id);
    const ev = [{ inst: I.id, midi: 60, beat: 0, dur: .2, vel: .8, opts: { bus: 'ck' } }, { inst: I.id, midi: 62, beat: 1, dur: .2, vel: .8, opts: { bus: 'ck' } }];
    const buf = await A.renderOffline(ev, 60, 3, 48000, null, { mastering: [], raw: true, tailSeconds: .2 });
    const d = buf.getChannelData(0), rms = (a, z) => { let s = 0; for (let i = Math.round(a * 48000); i < Math.round(z * 48000); i++) s += d[i] * d[i]; return Math.sqrt(s / ((z - a) * 48000)); };
    // la première note (0 → 2 s) est étouffée par la seconde (départ 1 s) : dans 1,3–1,9 s ne reste que la seconde
    const both = rms(0.6, 0.95), after = rms(1.3, 1.9);
    return { both, after, ratioDb: 20 * Math.log10(after / both) };
  });
  check(Math.abs(choke.ratioDb) < 1.5, 'one_shot étouffé (silencingMode="normal") : la première note s’arrête, une seule note ensuite', JSON.stringify(choke));

  // 4. clip audio en retard
  const late = await p.evaluate(async () => {
    const src = await (await fetch('/js/audio.js')).text();
    return /lag=Math\.max\(0,at-when\)/.test(src) && /source\.start\(at,startOffset,duration\)/.test(src);
  });
  check(late, 'clip audio programmé en retard : départ avancé d’autant (code présent)');

  check(!errors.length, 'aucune erreur de page', errors.join(' | '));
  fs.mkdirSync(path.resolve(__dirname, '../reports/3.29.38'), { recursive: true });
  fs.writeFileSync(path.resolve(__dirname, '../reports/3.29.38/roadmap-32938-browser.json'), JSON.stringify({ results, midi, cons, choke }, null, 1));
  await b.close(); server.close(); process.exit(results.every(r => r.ok) ? 0 : 1);
})().catch(e => { console.log('FAIL', e.stack); process.exit(1); });


