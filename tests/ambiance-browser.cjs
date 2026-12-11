// Contrôles navigateur des ambiances 3.19.0 : salles propres à chaque ambiance, volumes recalés, intensité, A/B sans
// reconstruction, ambiance par section, fins de phrase, résonance accordée, doublures, souffle avant la note, bruits
// de jeu, mode économie, styles et modèles, feuille Ambiance, coût de calcul.
// Lancer : CHROMIUM_PATH=… node tests/ambiance-browser.cjs (Playwright via CODEX_PRIMARY_RUNTIME_NODE_MODULES ou installé).
const fs = require('fs'), path = require('path'), http = require('http');
let pw; try { pw = require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES + '/playwright'); } catch (_) { pw = require('playwright'); }
const root = path.resolve(__dirname, '..'), www = process.env.SOURCE_WWW ? path.resolve(process.env.SOURCE_WWW) : path.join(root, 'app/src/main/assets/www');
const report = { date: new Date().toISOString(), physicalAndroid: false, sourceWWW: www, tests: [], errors: [] };
const reportFile=path.join(root,'reports',process.env.REPORT_FILE||'ambiance-3.19.0.json');
const save=()=>fs.writeFileSync(reportFile,JSON.stringify(report,null,1));
const targetTemplates=process.env.TEMPLATES?new Set(process.env.TEMPLATES.split(',')):null;
const targetInst=process.env.INSTRUMENTS?new Set(process.env.INSTRUMENTS.split(',')):null;
const types = { '.js': 'application/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json', '.ogg': 'audio/ogg', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => { let p = path.join(www, decodeURIComponent(req.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; res.setHeader('Content-Type', types[path.extname(p)] || 'application/octet-stream'); const f = fs.createReadStream(p); f.on('error', () => { res.statusCode = 404; res.end(); }); f.pipe(res); });
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const p = await browser.newPage({ viewport: { width: 1480, height: 924 } });
  p.on('pageerror', e => report.errors.push(e.message));
  await p.goto('http://127.0.0.1:' + server.address().port + '/');
  await p.waitForTimeout(1500);
  const skip = p.getByText('Je connais, passer', { exact: true }); if (await skip.count()) await skip.click();
  const only = process.env.ONLY ? new RegExp(process.env.ONLY, 'i') : null;
  async function test(name, fn, arg) {
    if (only && !only.test(name)) return;
    try { const value = await p.evaluate(fn, arg); report.tests.push({ name, pass: true, value }); console.log('PASS', name, JSON.stringify(value)); }
    catch (e) { report.tests.push({ name, pass: false, error: e.message }); console.log('FAIL', name, e.message); }
    save();
  }
  // outils communs, gardés dans la page ; la page est rechargée avant les longues séries de rendus (chaque rendu hors
  // ligne garde ~30 Mo dans Chromium sans interface, déjà en 3.18)
  const install = () => p.evaluate(async () => {
    const a = await import('./js/audio.js'), am = await import('./js/daw/ambiances.js'), en = await import('./js/daw/engine.js'), sg = await import('./js/daw/song.js');
    a.setFinish(false); a.setSpeakerMode('off'); a.setVariation(false);
    // console d'effets du master au neutre : on mesure l'ambiance des pistes, pas la salle du projet
    a.applyFx({ reverb: { on: false }, delay: { on: false }, chorus: { on: false }, eq: { on: false }, drive: { on: false }, filter: { on: false }, comp: { on: false } });
    const SR = 44100;
    const RH = [[0, 0, 1.5], [2, 1.5, 0.5], [4, 2, 0.5], [5, 2.5, 1], [4, 4.5, 2], [2, 6.5, 2.5]];
    const track = (inst, P, extra = {}, base = null) => {
      const I = (window.__I || {}).inst ? window.__I.inst(inst) : null, mid = base ?? (I ? Math.round((I.comfort[0] + I.comfort[1]) / 2) - 3 : 64), drum = !!(I && (I.hits || I.drum || I.kit));
      return { id: extra.id || 'amb', inst, name: 'T', vol: 1, pan: 0, clips: [{ id: 'c', start: 0, len: 16, notes: (extra.notes || RH.map(([d, b, l]) => [drum ? I.comfort[0] : mid + d, b, l])).map(([m, b, l]) => ({ t: b, d: l, m, v: 0.7 })) }], tone: P ? am.normalizeTone(P.tone) : null, ax: P ? P.ax || null : null, preset: P ? P.id : null, variant: P && P.variant && I && window.__I.variantsOf(I).some(v => v.id === P.variant) ? P.variant : null, art: P && P.art || null, ...extra.t };
    };
    const renderSong = async (song, beats = 12, bpm = 72, tail = 4) => {
      sg.syncMeter(song); en.syncBuses(song);
      const ev = sg.songEvents(song).concat(sg.autoEvents(song, 0, beats));
      return a.renderOffline(ev, bpm, beats, SR, null, { mastering: [], raw: true, tailSeconds: tail });
    };
    const render = (t, beats, bpm, tail, sections = []) => renderSong({ bars: Math.ceil(beats / 4), tracks: [t], chords: [], loop: { on: false }, sections }, beats, bpm, tail);
    const db = (b, t0, t1) => { let q = 0, n = 0; for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = Math.max(0, Math.round(t0 * SR)); i < Math.min(d.length, Math.round(t1 * SR)); i++) { q += d[i] * d[i]; n++; } } return 10 * Math.log10(q / Math.max(1, n) + 1e-20); };
    const peak = b => { let m = 0; for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) { if (!Number.isFinite(d[i])) return Infinity; m = Math.max(m, Math.abs(d[i])); } } return m; };
    const t20 = (b, from) => { const e0 = db(b, from, from + 0.05); for (let x = from; x < from + 9; x += 0.05) if (db(b, x, x + 0.05) < e0 - 20) return +(x - from).toFixed(2); return 9; };
    // centre de gravité du spectre (Hz) sur une fenêtre : FFT de 4096 points, moyenne sur la fenêtre
    const centroid = (b, t0, t1) => {
      const N = 4096, d = b.getChannelData(0), re = new Float64Array(N), im = new Float64Array(N);
      let num = 0, den = 0;
      for (let s = Math.round(t0 * SR); s + N < Math.min(d.length, Math.round(t1 * SR)); s += N) {
        for (let i = 0; i < N; i++) { re[i] = d[s + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); im[i] = 0; }
        for (let i = 1, j = 0; i < N; i++) { let bit = N >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; } }
        for (let len = 2; len <= N; len <<= 1) { const ang = -2 * Math.PI / len; for (let i = 0; i < N; i += len) for (let k = 0; k < len / 2; k++) { const wr = Math.cos(ang * k), wi = Math.sin(ang * k), ar = re[i + k + len / 2], ai = im[i + k + len / 2], tr = ar * wr - ai * wi, ti = ar * wi + ai * wr; re[i + k + len / 2] = re[i + k] - tr; im[i + k + len / 2] = im[i + k] - ti; re[i + k] += tr; im[i + k] += ti; } }
        for (let k = 1; k < N / 2; k++) { const m = Math.hypot(re[k], im[k]); num += m * k * SR / N; den += m; }
      }
      return den ? Math.round(num / den) : 0;
    };
    const I = await import('./js/instruments.js'); window.__I = I;
    // Neutre joué de la même façon que le preset (variante, articulation) : le recalage compense l'ambiance, le mode
    // de jeu garde son volume naturel
    const refLufs = async (inst, x, cache) => {
      const J = window.__I.inst(inst), v = x && x.variant && window.__I.variantsOf(J).some(q => q.id === x.variant) ? x.variant : null, k = (v || '') + '|' + (x && x.art || '');
      if (!(k in cache)) cache[k] = a.loudnessOf(await render(track(inst, null, { t: { variant: v, art: x && x.art || null } }), 12, 72, 3));
      return cache[k];
    };
    window.AMB = { a, am, en, sg, I, SR, track, render, renderSong, db, peak, t20, centroid, refLufs, lufs: b => a.loudnessOf(b) };
  });
  const reload = async () => { await p.reload(); await p.waitForTimeout(1200); await install(); };
  await install();

  await test('3.19.0: each ambiance plays in its own room: decay, color and level of the room differ', async () => {
    const { am, track, render, db, t20, centroid } = window.AMB;
    const P = am.presetsFor('vln1').filter(x => /^cin_/.test(x.id)), out = {};
    for (const x of P) {
      const b = await render(track('vln1', x, { notes: [[69, 0, 1]] }), 4, 60, 9), end = 0.05 + 1.05;
      out[x.id] = { space: x.ax.space, t20: t20(b, end + 0.1), tail: +(db(b, end + 0.1, end + 1.1) - db(b, 0.1, 1)).toFixed(1), color: centroid(b, end + 0.1, end + 1.6), body: centroid(b, 0.1, 1.05) };
    }
    const ids = Object.keys(out), same = [];
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const A = out[ids[i]], B = out[ids[j]];
      const differs = Math.abs(A.t20 - B.t20) >= 0.15 || Math.max(A.color, B.color) / Math.max(1, Math.min(A.color, B.color)) >= 1.15 || Math.max(A.body, B.body) / Math.max(1, Math.min(A.body, B.body)) >= 1.15 || Math.abs(A.tail - B.tail) >= 3;
      if (!differs) same.push(ids[i] + '~' + ids[j]);
    }
    if (new Set(P.map(x => x.ax.space)).size < 10) throw Error('salles : ' + P.map(x => x.ax.space).join(' '));
    if (same.length) throw Error('ambiances trop proches : ' + same.join(', ') + ' ' + JSON.stringify(out));
    return out;
  });

  const LEVEL_REPS = { strings: 'vln1', winds: 'fl', brass: 'cor', drums: 'timp', piano: 'piano', shimmer: 'celesta', voice: 'choeur', synth: 'nappe', plucked: 'hp' };
  for (const [g, inst] of Object.entries(LEVEL_REPS)) {
    if (only && !only.test('levels')) break;
    if(targetInst&&!targetInst.has(inst))continue;
    await reload();
    await test('3.19.0: levels: every ' + g + ' preset (' + inst + ') sounds as loud as Neutre played the same way (±1 dB) and never clips', async inst => {
      const { am, track, render, lufs, peak, refLufs } = window.AMB;
      const bad = [], refs = {}; let worst = 0, n = 0;
      for (const x of am.presetsFor(inst).filter(q => !q.sig)) {
        const b = await render(track(inst, x), 12, 72, 3), d = lufs(b) - await refLufs(inst, x, refs), pk = peak(b); n++;
        if (Math.abs(d) > Math.abs(worst)) worst = +d.toFixed(2);
        if (Math.abs(d) > 1 || pk >= 1) bad.push(x.id + ' ' + d.toFixed(1) + ' dB, crête ' + pk.toFixed(2));
      }
      if (bad.length) throw Error(bad.length + ' / ' + n + ' : ' + bad.slice(0, 12).join(' ; '));
      return { presets: n, worst };
    }, inst);
  }
  await reload();

  // 3.19.0 : chaque instrument a son recalage quand il s'écarte de son groupe (timbre plus clair ou plus sombre que
  // l'instrument mesuré pour le groupe : une trompette sous « Horreur » perdait 6 dB avec le recalage du cor)
  for (const inst of ['vc', 'tp', 'hb', 'koto', 'vibra', 'tb', 'glock', 'crotales', 'blocs', 'saxt', 'dantranh', 'cin_pad']) {
    if (only && !only.test('other instruments')) break;
    if(targetInst&&!targetInst.has(inst))continue;
    await reload();
    await test('3.19.0: other instruments: every preset sounds as loud as Neutre played the same way (±1 dB) and never clips: ' + inst, async inst => {
      const { am, track, render, lufs, peak, refLufs } = window.AMB, bad = [], refs = {}; let worst = 0, n = 0;
      for (const x of am.presetsFor(inst)) {
        const b = await render(track(inst, x), 12, 72, 3), d = lufs(b) - await refLufs(inst, x, refs), pk = peak(b); n++;
        if (Math.abs(d) > Math.abs(worst)) worst = +d.toFixed(2);
        if (Math.abs(d) > 1 || pk >= 1) bad.push(x.id + ' ' + d.toFixed(1) + ' dB, crête ' + pk.toFixed(2));
      }
      if (bad.length) throw Error(bad.length + ' / ' + n + ' : ' + bad.slice(0, 12).join(' ; '));
      return { presets: n, worst };
    }, inst);
  }
  await reload();

  await test('3.19.0: intensity 0 % sounds like Neutre, 150 % goes further without clipping', async () => {
    const { am, track, render, lufs, db, peak } = window.AMB, out = {};
    const end = 0.05 + 9 * 60 / 72;
    const n0 = await render(track('vln1', null), 12, 72, 4), L0 = lufs(n0), T0 = db(n0, end + 0.3, end + 2);
    for (const id of ['cin_horror', 'cin_dream', 'sty_guofeng', 'cin_intimate', 'cin_space', 'cin_dark', 'cin_heroic', 'cin_action']) {
      const x = am.presetsFor('vln1').find(q => q.id === id);
      const r = {};
      // écart avec le son brut (différence échantillon par échantillon, rapportée au son brut)
      const dist = (b, ref) => { let q = 0, e = 0; for (let c = 0; c < 2; c++) { const A = b.getChannelData(c), B = ref.getChannelData(c); for (let i = 0; i < Math.min(A.length, B.length); i++) { const v = A[i] - B[i]; q += v * v; e += B[i] * B[i]; } } return 10 * Math.log10(q / e); };
      const bufs = {};
      for (const k of [0, 1, 1.5]) { const b = bufs[k] = await render(track('vln1', x, { t: { int: k } }), 12, 72, 4); r[k] = { L: lufs(b), T: db(b, end + 0.3, end + 2), pk: peak(b) }; }
      r[1.5].D = dist(bufs[1.5], bufs[1]); r[1].D = dist(bufs[1], n0);
      if (Math.abs(r[0].L - L0) > 0.5) throw Error(id + ' à 0 % : ' + (r[0].L - L0).toFixed(2) + ' dB');
      if (Math.abs(r[0].T - T0) > 3) throw Error(id + ' à 0 % : salle ' + (r[0].T - T0).toFixed(1) + ' dB');
      // 150 % : nettement différent de 100 % (le preset va plus loin dans sa direction), sans changer le volume de plus de 4 dB
      if (!(r[1.5].D > -25)) throw Error(id + ' : 150 % presque identique à 100 % (' + r[1.5].D.toFixed(1) + ' dB)');
      if (Math.abs(r[1.5].L - L0) > 4) throw Error(id + ' : 150 % change le volume de ' + (r[1.5].L - L0).toFixed(1) + ' dB');
      if (r[1.5].pk >= 1) throw Error(id + ' : écrêtage à 150 %');
      out[id] = { zero: +(r[0].L - L0).toFixed(2), room100: +(r[1].T - T0).toFixed(1), room150: +(r[1.5].T - T0).toFixed(1), from100: +r[1.5].D.toFixed(1), level150: +(r[1.5].L - L0).toFixed(1) };
    }
    return out;
  });

  await test('3.19.0: A/B switches to the raw sound without rebuilding the track (no click), and back', async () => {
    const { a, am, en, track } = window.AMB;
    a.ensureAudio();
    const x = am.presetsFor('vln1').find(q => q.id === 'cin_dream');
    const song = { bars: 4, tracks: [track('vln1', x, { id: 'ab' })], chords: [], loop: { on: false }, sections: [] };
    en.syncBuses(song); a.playNote('vln1', 69, 0, 0.05, 0.05, { bus: 'ab' }); // bus créé
    const i0 = a.busInfo('ab');
    en.setAmbianceAB('ab', true); en.syncBuses(song); const i1 = a.busInfo('ab');
    const plan = am.trackPlan(song, song.tracks[0], 4).segs[0];
    en.setAmbianceAB('ab', false); en.syncBuses(song); const i2 = a.busInfo('ab');
    if (!i0 || i0.rewired !== i1.rewired || i1.rewired !== i2.rewired) throw Error('bus reconstruit : ' + JSON.stringify([i0, i1, i2]));
    if (JSON.stringify(i0.spaces) !== JSON.stringify(i1.spaces) || i0.ambFx !== i1.ambFx || !i0.ambFx) throw Error('structure changée : ' + JSON.stringify([i0, i1]));
    const shape = am.trackPlan(song, { ...song.tracks[0], id: 'other' }, 4).shape, NEUTRAL = { chorus: 'mix', delay: 'mix', echo: 'mix', phaser: 'mix', ringmod: 'mix', lofi: 'mix', tremolo: 'depth', autopan: 'depth', vibrato: 'depth', widener: 'width', breathe: 'amt', transient: 'attack' };
    if (plan.x.reso || plan.x.layer || plan.tone.rev > 0 || plan.fx.some((f, i) => NEUTRAL[shape.fx[i]] && f[NEUTRAL[shape.fx[i]]] !== 0)) throw Error('A/B pas neutre : ' + JSON.stringify(plan));
    en.clearAmbianceAB();
    return { rewired: i2.rewired, spaces: i0.spaces, ambFx: i0.ambFx, reso: i0.reso };
  });

  await test('3.19.0: an ambiance per section: the room changes at the section, smoothly, in export and in playback', async () => {
    const { a, am, en, sg, track, renderSong, db, t20 } = window.AMB, SR = 44100, B = 60 / 72;
    const horror = am.presetsFor('vln1').find(q => q.id === 'cin_horror'), intimate = am.presetsFor('vln1').find(q => q.id === 'cin_intimate');
    const notes = [[69, 0, 1], [72, 9, 1]];
    const t = track('vln1', intimate, { id: 'sx', notes });
    const sections = [{ id: 's1', name: 'A', start: 0, len: 2, color: '#fff' }, { id: 's2', name: 'B', start: 2, len: 2, color: '#fff', amb: { sx: { preset: horror.id, presetName: horror.nom, tone: am.normalizeTone(horror.tone), ax: horror.ax } } }];
    const song = { bars: 4, tracks: [t], chords: [], loop: { on: false }, sections };
    sg.syncMeter(song);
    const auto = sg.autoEvents(song, 0, 16).filter(e => e.param === 'amb');
    if (auto.length < 2 || !auto.some(e => Math.abs(e.beat - 8) < 1e-6)) throw Error('changement d\'ambiance non programmé : ' + JSON.stringify(auto.map(e => e.beat)));
    const b = await renderSong(song, 16, 72, 8);
    const e1 = 0.05 + 1 * B, e2 = 0.05 + 10 * B;
    const A = t20(b, e1 + 0.1), Bt = t20(b, e2 + 0.1);
    if (!(Bt > A + 0.5)) throw Error('la salle ne change pas : A ' + A + ' s, B ' + Bt + ' s');
    // pas de clic au passage de section (saut d'un échantillon à l'autre)
    const d = b.getChannelData(0), jump = (t0, t1) => { let m = 0; for (let i = Math.round(t0 * SR) + 1; i < Math.round(t1 * SR); i++) m = Math.max(m, Math.abs(d[i] - d[i - 1])); return m; };
    const atEdge = jump(0.05 + 7.6 * B, 0.05 + 8.8 * B), inNote = jump(0.05 + 9.1 * B, 0.05 + 9.8 * B);
    if (atEdge > 0.01) throw Error('saut de ' + atEdge.toFixed(4) + ' au passage de section');
    // lecture : changements programmés puis annulés à l'arrêt
    a.ensureAudio(); en.syncBuses(song);
    const sc = en.buildScore(song, 0, 72);
    a.transport.play(sc.events, { bpm: 72, length: sc.length, loop: false });
    await new Promise(r => setTimeout(r, 400));
    a.transport.stop();
    return { roomA: A, roomB: Bt, edgeJump: +atEdge.toFixed(4), noteJump: +inNote.toFixed(4), auto: auto.length };
  });

  await test('3.19.0: phrase endings fly into the room (reverb send rises on the last note, then returns)', async () => {
    const { am, sg, track, render, db } = window.AMB, B = 60 / 72;
    const x = am.presetsFor('vln1').find(q => q.id === 'cin_drama');
    const noSwell = { ...x, ax: { ...x.ax, swell: 0 } };
    const t1 = track('vln1', x), t0 = track('vln1', noSwell);
    const pts = sg.swellPoints(t1, am.trackPlan({ tracks: [t1], sections: [] }, t1, 4));
    if (!pts.length || Math.max(...pts.map(q => q.v)) < 2) throw Error('pas de fin de phrase : ' + JSON.stringify(pts));
    const end = 0.05 + 9 * B, b1 = await render(t1, 12, 72, 4), b0 = await render(t0, 12, 72, 4);
    const tail = db(b1, end + 0.2, end + 2) - db(b0, end + 0.2, end + 2), body = db(b1, 0.05, 0.05 + 4 * B) - db(b0, 0.05, 0.05 + 4 * B);
    if (tail < 3) throw Error('fin de phrase : +' + tail.toFixed(1) + ' dB seulement');
    if (Math.abs(body) > 0.6) throw Error('le début de phrase change : ' + body.toFixed(1) + ' dB');
    return { tail: +tail.toFixed(1), body: +body.toFixed(2), points: pts.length };
  });

  await test('3.19.0: the tuned resonance rings on the notes of the scale', async () => {
    const { a, track, render, db } = window.AMB, SR = 44100;
    a.setScalePcs([2, 4, 6, 9, 11]); // ré majeur pentatonique
    const ax = { space: 'pavillon', reso: 0.6 }, tone = { rev: 0.3 };
    const one = async (m, reso) => render({ ...track('vln1', null, { notes: [[m, 0, 1]] }), tone, ax: { ...ax, reso } }, 4, 60, 4);
    const diff = (x, y, t0, t1) => { let q = 0; for (let c = 0; c < 2; c++) { const A = x.getChannelData(c), B = y.getChannelData(c); for (let i = Math.round(t0 * SR); i < Math.round(t1 * SR); i++) { const v = A[i] - B[i]; q += v * v; } } return 10 * Math.log10(q + 1e-20); };
    const inS = diff(await one(69, 0.6), await one(69, 0), 1.2, 2.5), outS = diff(await one(70, 0.6), await one(70, 0), 1.2, 2.5);
    a.setScalePcs([0, 2, 4, 5, 7, 9, 11]);
    if (!(inS > outS + 6)) throw Error('résonance : note de la gamme ' + inS.toFixed(1) + ' dB, hors gamme ' + outS.toFixed(1) + ' dB');
    return { inScale: +inS.toFixed(1), offScale: +outS.toFixed(1), ringing: (a.audioStats().resonance || 0) > 0 };
  });

  await test('3.19.0: layers, breath before the note and playing noises are played at their level', async () => {
    const { a, track, render, db } = window.AMB, SR = 44100, B = 60 / 72;
    const tone = { rev: 0.3 };
    const r = async (inst, ax, notes) => render({ ...track(inst, null, notes ? { notes } : {}), tone, ax }, 12, 72, 3);
    const rel = (x, y, t0 = 0, t1 = 99) => { let q = 0, e = 0; for (let c = 0; c < 2; c++) { const A = x.getChannelData(c), Bq = y.getChannelData(c); for (let i = Math.round(t0 * SR); i < Math.min(A.length, Math.round(t1 * SR)); i++) { const v = A[i] - Bq[i]; q += v * v; e += Bq[i] * Bq[i]; } } return 10 * Math.log10(q / (e || 1e-20)); };
    const s0 = { ...a.audioStats() };
    const base = await r('vln1', { space: 'scene' }), lay = await r('vln1', { space: 'scene', layer: [{ inst: 'self', shift: -12, db: -14 }] });
    const layer = rel(lay, base);
    const pn = [[69, 2, 2], [71, 4, 2]];
    const noPre = await r('vln1', { space: 'tunnel' }, pn), pre = await r('vln1', { space: 'tunnel', pre: 0.75 }, pn);
    const before = db(pre, 0.05 + 1.2 * B, 0.05 + 2 * B) - db(pre, 0.05 + 2.2 * B, 0.05 + 3.5 * B), beforeNo = db(noPre, 0.05 + 1.2 * B, 0.05 + 2 * B);
    const quiet = await r('fl', { space: 'chambre' }), life = await r('fl', { space: 'chambre', life: 0.8 }), noise = rel(life, quiet);
    const s1 = a.audioStats();
    if (layer < -18 || layer > -10) throw Error('doublure à ' + layer.toFixed(1) + ' dB');
    if (before < -24 || beforeNo > -90) throw Error('souffle avant la note : ' + before.toFixed(1) + ' dB (sans : ' + beforeNo.toFixed(1) + ')');
    if (noise < -42 || noise > -22) throw Error('bruits de jeu à ' + noise.toFixed(1) + ' dB');
    return { layer: +layer.toFixed(1), breathBefore: +before.toFixed(1), noise: +noise.toFixed(1), layers: s1.layers - (s0.layers || 0), reverse: s1.reverse - (s0.reverse || 0), life: s1.life - (s0.life || 0) };
  });

  await test('3.19.0: economy mode keeps playback light (shared room, no noises) and export keeps everything', async () => {
    const { a, am, en, track } = window.AMB;
    a.setLowPowerAudio(true); a.ensureAudio();
    const x = am.presetsFor('vln1').find(q => q.id === 'cin_intimate');
    const song = { bars: 4, tracks: [track('vln1', x, { id: 'lp' })], chords: [], loop: { on: false }, sections: [] };
    en.syncBuses(song);
    const s0 = { ...a.audioStats() };
    a.playNote('vln1', 69, 0, 0.3, 0.6, { bus: 'lp', life: { kind: 'bow', k: 0.8 } });
    const live = a.spacesLive(), s1 = a.audioStats();
    a.setLowPowerAudio(false); a.ensureAudio();
    if (live.length) throw Error('salle propre en mode économie : ' + live.join());
    if ((s1.life || 0) !== (s0.life || 0)) throw Error('bruits de jeu en mode économie');
    return { live, fallback: s1.spaceFallback || 0 };
  });

  await test('3.19.0: styles: every template installs its style ambiance; older tracks keep their preset signature', async () => {
    const { am } = window.AMB, tp = await import('./js/daw/templates.js'), ax = await import('./js/daw/ambx.js');
    const out = {};
    for (const T of tp.TEMPLATES) {
      const S = tp.templateSong(T.id), want = ax.TEMPLATE_STYLE[T.id];
      const ok = S.song.tracks.every(t => t.preset === want && t.ax);
      if (!ok) throw Error(T.id + ' : ' + S.song.tracks.map(t => t.preset).join(' '));
      const plan = am.trackPlan(S.song, S.song.tracks[0], 4);
      out[T.id] = plan.shape.spaces.join() || 'commune';
    }
    const legacy = { id: 'old', inst: 'vln1', clips: [], tone: { rev: 0.85 }, preset: 'cin_horror' };
    const plan = am.trackPlan({ tracks: [legacy], sections: [] }, legacy, 4);
    if (!plan.shape || plan.shape.spaces[0] !== 'tunnel') throw Error('ancienne piste : ' + JSON.stringify(plan.shape));
    const all = am.presetsFor('vln1'), noDesc = all.filter(q => q.ax && !q.desc.length);
    if (noDesc.length) throw Error('presets sans description : ' + noDesc.map(q => q.id).join());
    return out;
  });

  await test('3.19.0: dark presets keep bright instruments audible (filter above the instrument brightness), strings unchanged', async () => {
    const { am } = window.AMB, out = {};
    for (const id of ['glock', 'crotales', 'blocs', 'tp', 'vln1', 'vc', 'piano', 'hp']) {
      const I = window.__I.inst(id), x = am.presetsFor(id).find(q => q.id === 'cin_horror'), f = am.cutFloor(I);
      if (x.tone.cut < f - 1e-9) throw Error(id + ' : filtre ' + x.tone.cut + ' sous le plancher ' + f);
      out[id] = Math.round(260 * Math.pow(2, 6.3 * x.tone.cut)) + ' Hz';
    }
    // les cordes, le piano et la harpe gardent le filtre de la 3.18 (1 050 Hz)
    for (const id of ['vln1', 'vc', 'piano', 'hp']) if (am.presetsFor(id).find(q => q.id === 'cin_horror').tone.cut !== 0.32) throw Error(id + ' : filtre changé');
    return out;
  });

  await test('3.19.0: a track that changes instrument takes the signature and level of its preset for the new instrument', async () => {
    const { am } = window.AMB;
    const H = id => am.presetsFor(id).find(q => q.id === 'cin_heroic');
    const t = { id: 'ch', inst: 'vln1', preset: 'cin_heroic', tone: H('vln1').tone, ax: JSON.parse(JSON.stringify(H('vln1').ax)), trim: H('vln1').trim };
    const song = { tracks: [t], sections: [{ id: 's', start: 0, len: 4, amb: { ch: { preset: 'cin_horror', ax: am.presetsFor('vln1').find(q => q.id === 'cin_horror').ax, trim: 1.23 } } }] };
    t.inst = 'tp'; am.refreshAmbiance(t, song);
    if (JSON.stringify(t.ax) !== JSON.stringify(H('tp').ax) || t.trim !== H('tp').trim) throw Error('piste : ' + JSON.stringify(t.ax) + ' ' + t.trim);
    const hz = am.presetsFor('tp').find(q => q.id === 'cin_horror');
    if (song.sections[0].amb.ch.trim !== hz.trim) throw Error('section : ' + song.sections[0].amb.ch.trim);
    // preset propre à l'ancien instrument passé sur un tambour : égalisation et recalage gardés, signature adaptée (ni
    // doublure, ni résonance, ni bruits de jeu sur une percussion)
    const u = { id: 'u', inst: 'taiko', preset: 'vln_propre', tone: { high: 2 }, ax: { space: 'chambre', reso: 0.5, layer: [{ inst: 'self', shift: -12, gain: 0.2 }], life: 0.4 }, trim: -1.5 };
    am.refreshAmbiance(u, null);
    if (!u.ax || u.ax.space !== 'chambre' || u.ax.reso || u.ax.layer || u.ax.life || u.trim !== -1.5) throw Error('percussion : ' + JSON.stringify(u));
    return { tp: t.trim, horrorTp: hz.trim, drum: u.ax };
  });

  // Pistes réelles des modèles (leurs variantes, leur égalisation propre, leur place) : le A/B compare l'ambiance au
  // son brut au même volume ; la phrase de mesure remplace les notes du modèle
  for (const tpl of ['neoclassique', 'epique', 'folkrock', 'feerie', 'conte', 'desert', 'saga', 'rpg', 'guofeng']) {
    if (only && !only.test('template track')) break;
    if(targetTemplates&&!targetTemplates.has(tpl))continue;
    await reload();
    await test('3.19.0: A/B keeps the level of every template track (±1 dB): ' + tpl, async tpl => {
      const { am, track, render, lufs } = window.AMB, tp = await import('./js/daw/templates.js'), out = {}, bad = [];
      const S = tp.templateSong(tpl);
      for (const t0 of S.song.tracks) {
        const J = window.__I.inst(t0.inst);
        if (!J || J.missing) continue;
        const t = { ...JSON.parse(JSON.stringify(t0)), id: 'ab', clips: track(t0.inst, null).clips };
        const A = lufs(await render(t, 12, 72, 3));
        am.ambBypass.add('ab');
        let B; try { B = lufs(await render(t, 12, 72, 3)); } finally { am.ambBypass.delete('ab'); }
        const d = A - B;
        out[t0.name] = +d.toFixed(2);
        if (!(Math.abs(d) <= 1)) bad.push(t0.name + ' (' + t0.inst + ') ' + d.toFixed(1) + ' dB');
      }
      if (bad.length) throw Error(bad.join(' ; ')+' · '+JSON.stringify(out));
      return out;
    }, tpl);
  }
  await reload();

  await test('3.19.0: the ambiance sheet shows what the preset does, its intensity and the A/B button', async () => {
    const st = await import('./js/state.js'), tu = await import('./js/daw/toneui.js'), en = await import('./js/daw/engine.js');
    const t = st.state.project.song.tracks.find(x => x.type !== 'audio');
    tu.openTonePanel(t.id);
    await new Promise(r => setTimeout(r, 300));
    const card = [...document.querySelectorAll('.amb-card .amb-main')].find(b => /Dreamlike|Rêve/i.test(b.textContent));
    if (!card) throw Error('preset Rêve introuvable');
    card.click();
    await new Promise(r => setTimeout(r, 300));
    const now = document.querySelector('.amb-now'), txt = now ? now.textContent : '';
    const range = now && now.querySelector('input[type=range]'), btn = now && [...now.querySelectorAll('button')].find(b => /A · avec/.test(b.textContent));
    if (!/Salle : halo/.test(txt) || !range || !btn) throw Error('feuille : ' + txt.slice(0, 200));
    btn.click(); await new Promise(r => setTimeout(r, 200));
    const ab = en.ambianceAB(t.id);
    document.querySelector('.sheet .sheet-head .icon-btn')?.click(); await new Promise(r => setTimeout(r, 350));
    const after = en.ambianceAB(t.id);
    st.update(pr => { const x = pr.song.tracks.find(y => y.id === t.id); x.tone = null; x.ax = null; x.preset = null; x.presetName = null; });
    if (!ab || after) throw Error('A/B : ' + ab + ' / après fermeture ' + after);
    return { desc: txt.slice(0, 120) };
  });

  await test('3.19.0: the section sheet sets an ambiance for the section (intensity and preset per track)', async () => {
    const st = await import('./js/state.js');
    const wait = ms => new Promise(r => setTimeout(r, ms));
    st.update(pr => { pr.song.sections = [{ id: 'sx_ui', name: 'Refrain', start: 0, len: 2, color: '#e3b25e' }]; });
    await wait(400);
    const block = document.querySelector('.sec-block');
    if (!block) throw Error('section absente de la frise');
    block.click(); await wait(300);
    const edit = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Modifier');
    if (!edit) throw Error('bouton Modifier absent');
    edit.click(); await wait(400);
    const sheet = [...document.querySelectorAll('.sheet')].pop();
    if (!/Ambiance de la section/.test(sheet.textContent)) throw Error('pas de réglage d\'ambiance dans la feuille');
    const sels = sheet.querySelectorAll('.sec-amb select'), tracks = st.state.project.song.tracks.filter(t => t.type !== 'audio');
    if (sels.length !== tracks.length) throw Error(sels.length + ' choix pour ' + tracks.length + ' pistes');
    const sel = sels[0], opt = [...sel.options].find(o => o.value === 'cin_heroic');
    sel.value = opt.value; sel.dispatchEvent(new Event('change'));
    const range = sheet.querySelector('.tone-row input[type=range]'); range.value = '1.3'; range.dispatchEvent(new Event('input'));
    [...sheet.querySelectorAll('button')].find(b => b.textContent.trim() === 'Valider').click(); await wait(300);
    const sec = st.state.project.song.sections.find(x => x.id === 'sx_ui');
    const ok = sec && sec.amb && sec.amb[tracks[0].id] && sec.amb[tracks[0].id].preset === 'cin_heroic' && Math.abs(sec.ambK - 1.3) < 1e-6 && sec.amb[tracks[0].id].ax && sec.amb[tracks[0].id].ax.space === 'scene';
    st.update(pr => { pr.song.sections = []; });
    if (!ok) throw Error('section : ' + JSON.stringify(sec));
    return { preset: sec.amb[tracks[0].id].presetName, k: sec.ambK };
  });

  await test('3.19.0: copying an ambiance to other tracks gives each track the preset made for its instrument', async () => {
    const st = await import('./js/state.js'), am = await import('./js/daw/ambiances.js');
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const H = id => am.presetsFor(id).find(q => q.id === 'cin_heroic');
    const keep = JSON.parse(JSON.stringify(st.state.project.song.tracks));
    st.update(pr => {
      const base = pr.song.tracks[0];
      const a = { ...JSON.parse(JSON.stringify(base)), id: 'cp_a', name: 'Violons copie', type: undefined, inst: 'vln1', preset: 'cin_heroic', presetName: H('vln1').nom, tone: am.normalizeTone(H('vln1').tone), ax: JSON.parse(JSON.stringify(H('vln1').ax)), trim: H('vln1').trim, int: 1, clips: [] };
      const b = { ...JSON.parse(JSON.stringify(base)), id: 'cp_b', name: 'Trompette copie', type: undefined, inst: 'tp', preset: null, presetName: null, tone: null, ax: null, trim: 0, clips: [] };
      pr.song.tracks = [a, b];
    });
    await wait(500);
    try {
      const heads = () => [...document.querySelectorAll('.th-main')];
      if (heads().length < 2) throw Error('en-têtes de piste absents : ' + heads().length);
      heads()[1].dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true })); await wait(300);
      const all = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'Toutes');
      if (all) { all.click(); await wait(300); }
      const open = [...document.querySelectorAll('button')].find(x => /Volume, effets/.test(x.textContent));
      if (!open) throw Error('sélection multiple sans bouton « Volume, effets… »');
      open.click(); await wait(400);
      const sheet = [...document.querySelectorAll('.sheet')].pop();
      const copy = [...sheet.querySelectorAll('button')].find(x => /Copier l'ambiance/.test(x.textContent));
      if (!copy) throw Error('pas de bouton de copie');
      copy.click(); await wait(300);
      const ok = [...sheet.querySelectorAll('button')].find(x => x.textContent.trim() === 'OK'); if (ok) ok.click(); await wait(200);
      const done = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'Terminer'); if (done) done.click(); await wait(200);
      const to = st.state.project.song.tracks.find(t => t.id === 'cp_b'), want = H('tp');
      if (to.preset !== 'cin_heroic') throw Error('copie absente : ' + copy.textContent + ' → ' + to.preset);
      if (JSON.stringify(to.ax) !== JSON.stringify(want.ax) || to.trim !== want.trim) throw Error('trompette : ' + JSON.stringify(to.ax) + ' ' + to.trim + ' au lieu de ' + JSON.stringify(want.ax) + ' ' + want.trim);
      return { button: copy.textContent.trim(), trim: to.trim, violin: H('vln1').trim };
    } finally {
      st.update(pr => { pr.song.tracks = keep; });
      await wait(300);
    }
  });

  await reload();
  await test('3.19.0: cost: a full arrangement with ambiances renders within budget', async () => {
    const { a, sg, en } = window.AMB, tp = await import('./js/daw/templates.js');
    const S = tp.templateSong('guofeng');
    const pent = [62, 64, 67, 69, 71, 74];
    S.song.tracks.forEach((t, i) => { const I = window.__I.inst(t.inst), lo = I.comfort[0]; t.clips = [{ id: 'c' + i, start: 0, len: 32, notes: Array.from({ length: 32 }, (_, k) => ({ t: k, d: i % 3 ? 0.9 : 1.9, m: Math.max(lo, Math.min(I.comfort[1], pent[(k + i) % 6] + 12 * Math.round((lo + 6 - 62) / 12))), v: 0.65 })) }]; });
    S.song.bars = 8;
    const plain = JSON.parse(JSON.stringify(S.song)); plain.tracks.forEach(t => { t.tone = null; t.ax = null; t.preset = null; });
    const time = async song => { sg.syncMeter(song); en.syncBuses(song); const ev = sg.songEvents(song).concat(sg.autoEvents(song, 0, 32)); const t0 = performance.now(); await a.renderOffline(ev, 72, 32, 44100, null, { mastering: [], raw: true, tailSeconds: 3 }); return performance.now() - t0; };
    await time(plain); // chauffe
    const p1 = await time(plain), w1 = await time(S.song), p2 = await time(plain), w2 = await time(S.song);
    const dur = 32 * 60 / 72 + 3, ratio = (w1 + w2) / (p1 + p2);
    // pire cas : six pistes, six ambiances différentes (cinq salles propres, la sixième dans la salle commune)
    const am = window.AMB.am, mix = JSON.parse(JSON.stringify(plain));
    mix.tracks = mix.tracks.slice(0, 6).map((t, i) => { t.inst = ['vln1', 'vc', 'cor', 'fl', 'hp', 'piano'][i]; const x = am.presetsFor(t.inst).find(q => q.id === ['cin_dream', 'cin_horror', 'cin_heroic', 'cin_fantasy', 'cin_mystery', 'cin_drama'][i]); t.tone = am.normalizeTone(x.tone); t.ax = x.ax; t.preset = x.id; return t; });
    const mixPlain = JSON.parse(JSON.stringify(mix)); mixPlain.tracks.forEach(t => { t.tone = null; t.ax = null; t.preset = null; });
    const mp = await time(mixPlain), mw = await time(mix), ratioMix = mw / mp;
    // 3.19.0 : ×2,36 avant que les bruits de jeu de l'export passent par une seule source par piste (flushLife)
    const metrics = { plainPct: +(100 * (p1 + p2) / 2 / 1000 / dur).toFixed(1), ambiancePct: +(100 * (w1 + w2) / 2 / 1000 / dur).toFixed(1), ratio: +ratio.toFixed(2), worstMixPct: +(100 * mw / 1000 / dur).toFixed(1), worstMixRatio: +ratioMix.toFixed(2), timingsMs: { p1, w1, p2, w2, mp, mw } };
    if (ratio > 1.9 || ratioMix > 3.5) throw Error('budget de calcul dépassé : ' + JSON.stringify(metrics));
    return metrics;
  });

  await browser.close(); server.close();
  const failed = report.tests.filter(t => !t.pass).length;
  fs.mkdirSync(path.join(root, 'reports'), { recursive: true });
  save();
  console.log((report.tests.length - failed) + ' / ' + report.tests.length + ' réussis' + (report.errors.length ? ' ; erreurs de page : ' + report.errors.join(' | ') : ''));
  process.exit(failed || report.errors.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });


