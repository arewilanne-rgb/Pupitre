// 3.29.39 : corrections retenues des feuilles de route code_7 et code_8, vérifiées dans le navigateur.
//  1. changement de tonalité : kit de banque épargné, piste gelée mélodique redevenue MIDI et transposée, accord libre suivi ;
//  2. projet : vélocité absente acceptée (0,75), couleur de piste nettoyée ;
//  3. SFZ : résonance 0 = passe-bas sans bosse (Butterworth) ; amp_veltrack=100 quadratique comme sans l'opcode ;
//  4. délai Decent : stereoOffset décale gauche et droite (au lieu d'un écho mono déplacé) ;
//  5. pages sans erreur JavaScript.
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

  // 1. tonalité
  const key = await p.evaluate(async () => {
    const st = await import('/js/state.js'), S = await import('/js/daw/song.js'), app = await import('/js/app.js'), I = await import('/js/instruments.js'), F = await import('/js/daw/freeze.js');
    const kit = I.INSTRUMENTS.find(x => x.drumNames) || I.INSTRUMENTS.find(x => x.drum || x.hits);
    const pr = st.newProject(); pr.song = S.emptySong(pr); pr.keyId = 'C';
    const mel = S.newTrack('vln1', 'Violons'); mel.clips = [S.newClip(0, 4, [{ t: 0, d: 1, m: 60, v: .7 }])];
    const drum = S.newTrack(kit.id, 'Kit'); drum.clips = [S.newClip(0, 4, [{ t: 0, d: 1, m: 36, v: .7 }])];
    const orig = S.newTrack('vc', 'Violoncelles'); orig.clips = [S.newClip(0, 4, [{ t: 0, d: 1, m: 48, v: .7 }])];
    const frozen = { ...orig, type: 'audio', clips: [{ id: 'cf', start: 0, len: 4, notes: [], audio: { assetId: 'absent', sourceDuration: 2, offset: 0, duration: 2, gain: 1, fadeIn: 0, fadeOut: 0 } }], freeze: { version: 1, stamp: F.freezeStamp(pr.song, pr.bpm), original: orig } };
    pr.song.tracks = [mel, drum, frozen]; pr.song.chords = [{ id: 'x:2:sus4', bar: 0 }].map((c, i) => ({ ...pr.song.chords?.[0], ...c }));
    st.update(x => { Object.keys(x).forEach(k => delete x[k]); Object.assign(x, pr); });
    app.openKeySheet(); await new Promise(r => setTimeout(r, 300));
    const btn = [...document.querySelectorAll('.key-btn')].find(b => b.querySelector('b')?.textContent.trim() === 'Sol'); btn.click(); await new Promise(r => setTimeout(r, 300));
    const s = st.state.project.song, T = id => s.tracks.find(t => t.id === id);
    return { kit: kit.id, mel: T(mel.id).clips[0].notes[0].m, drum: T(drum.id).clips[0].notes[0].m, frozenType: T(frozen.id).type || 'midi', frozenNote: T(frozen.id).clips[0].notes[0]?.m, chord: s.chords[0].id, key: st.state.project.keyId };
  });
  check(key.key === 'G' && key.mel === 55, 'tonalité : piste mélodique transposée (Do → Sol, au plus près : −5)', JSON.stringify(key));
  check(key.drum === 36, 'tonalité : kit épargné (' + key.kit + ')');
  check(key.frozenType === 'midi' && key.frozenNote === 43, 'tonalité : piste gelée mélodique redevenue MIDI, transposée');
  check(key.chord === 'x:9:sus4', 'tonalité : accord libre suivi (x:2 → x:9)');

  // 2. projet
  const proj = await p.evaluate(async () => {
    const PF = await import('/js/daw/projectfile.js'), st = await import('/js/state.js'), S = await import('/js/daw/song.js');
    const pr = st.newProject(); pr.song = S.emptySong(pr); const t = S.newTrack('vln1', 'Violons'); t.clips = [S.newClip(0, 4, [{ t: 0, d: 1, m: 60 }])]; t.tone = { low: 40, mid: 'x', high: -3 }; pr.song.tracks = [t];
    try { const out = PF.parseProject(JSON.stringify({ format: 'pupitre-project', version: 1, project: pr })); const tt = out.song.tracks[0]; return { v: tt.clips[0].notes[0].v ?? 'absente', tone: tt.tone }; } catch (e) { return { error: e.message }; }
  });
  check(proj.v === 'absente', 'projet : note sans vélocité acceptée, laissée telle quelle (lue 0,75)', JSON.stringify(proj));
  check(proj.tone && proj.tone.low === 12 && !('mid' in proj.tone) && proj.tone.high === -3, 'projet : couleur de piste bornée, valeur invalide retirée');

  // 3. SFZ : Q et vélocité
  const sfz = await p.evaluate(async () => {
    const A = await import('/js/audio.js');
    const sr = 48000, off = new OfflineAudioContext(1, sr, sr), f = off.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2000; f.Q.value = A.resonanceQdB(0);
    const fr = new Float32Array([500, 1500, 1800, 2000, 2200]), mag = new Float32Array(5), ph = new Float32Array(5); f.getFrequencyResponse(fr, mag, ph);
    const g = off.createBiquadFilter(); g.type = 'lowpass'; g.frequency.value = 2000; g.Q.value = 0; const mag0 = new Float32Array(5); g.getFrequencyResponse(fr, mag0, ph);
    return { peak: Math.max(...mag), old: Math.max(...mag0), at2k: mag[3] };
  });
  check(sfz.peak <= 1.0005 && sfz.old > 1.1, 'SFZ résonance 0 : plus de bosse (avant +' + (20 * Math.log10(sfz.old)).toFixed(2) + ' dB)', JSON.stringify(sfz));
  check(Math.abs(20 * Math.log10(sfz.at2k) + 3.01) < .1, 'SFZ résonance 0 : −3 dB à la coupure (Butterworth)');

  // 4. délai Decent stéréo
  const dly = await p.evaluate(async () => {
    const D = await import('/js/dfx-runtime.js');
    const sr = 48000, off = new OfflineAudioContext(2, sr, sr), src = off.createBufferSource(), b = off.createBuffer(1, 64, sr); b.getChannelData(0)[0] = 1; src.buffer = b;
    const out = off.createGain(); out.connect(off.destination);
    const fx = D.createDecentFx ? D.createDecentFx(off, out, [{ type: 'delay', time: .1, fb: 0, wet: 1, offset: .02 }], {}, [], {}, {}) : null;
    if (!fx) return { error: 'createDecentFx absent' };
    src.connect(fx.input || fx); src.start(0);
    const r = await off.startRendering(), find = d => { let best = 0, at = -1; for (let i = 100; i < d.length; i++) if (Math.abs(d[i]) > best) { best = Math.abs(d[i]); at = i; } return at / sr; };
    return { L: find(r.getChannelData(0)), R: find(r.getChannelData(1)) };
  });
  check(Math.abs(dly.L - .09) < .002 && Math.abs(dly.R - .11) < .002, 'délai Decent : stereoOffset 0,02 s → gauche 0,09 s, droite 0,11 s', JSON.stringify(dly));

  check(!errors.length, 'aucune erreur JavaScript', errors.join(' | '));
  await b.close(); server.close();
  const bad = results.filter(r => !r.ok).length; console.log(bad ? `ÉCHEC (${bad})` : 'OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });


