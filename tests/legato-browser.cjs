// Contrôles navigateur du legato 3.17.5 : raccord en phase (modèle de lecture « k-rate »), creux aux raccords,
// niveaux et timbre homogènes, arrivée du portamento sur le temps, note répétée liée, coût de calcul ; jeu expressif
// (3.17.7 à 3.18.0) ; 3.18.1 : moteur d'expression (courbes de phrase, couleur selon la nuance), scène (réflexions).
// Lancer : CHROMIUM_PATH=… node tests/legato-browser.cjs (Playwright via CODEX_PRIMARY_RUNTIME_NODE_MODULES ou installé).
const fs = require('fs'), path = require('path'), http = require('http');
let pw; try { pw = require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES + '/playwright'); } catch (_) { pw = require('playwright'); }
const root = path.resolve(__dirname, '..'), www = path.join(root, 'app/src/main/assets/www');
const report = { date: new Date().toISOString(), tests: [], errors: [] };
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
  async function test(name, fn, arg) {
    try { const value = await p.evaluate(fn, arg); report.tests.push({ name, pass: true, value }); console.log('PASS', name, JSON.stringify(value)); }
    catch (e) { report.tests.push({ name, pass: false, error: e.message }); console.log('FAIL', name, e.message); }
  }
  const quiet = async () => p.evaluate(async () => { const a = await import('./js/audio.js'); a.setFinish(false); a.setSpeakerMode('off'); a.setStage(false); a.applyFx({ reverb: { on: false }, delay: { on: false }, chorus: { on: false }, eq: { on: false }, drive: { on: false }, filter: { on: false }, comp: { on: false } }); });
  await quiet();

  await test('the playback position model matches the real render (k-rate playbackRate)', async () => {
    const a = await import('./js/audio.js'); a.setVariation(false);
    const out = {};
    for (const [inst, variant, shift] of [['tp', 'solo', 0], ['fl', 'solo', 12], ['vc', 'solo', -24]]) {
      const ev = [[69, 1], [71, 1]].map(([m, d], i) => ({ inst, midi: m + shift, beat: i, dur: d, vel: .72, opts: { bus: 'lp', variant, legato: 'leg' } }));
      const ren = async mute => { a.legatoDebug(true, mute); const b = await a.renderOffline(ev, 60, 2.5, 44100, null, { mastering: [], raw: true }); const log = a.legatoDebug(false); return { d: b.getChannelData(0).slice(), log }; };
      const O = await ren('new'), N = await ren('old'), pred = O.log.pred, c0 = Math.round(pred.t0 * 44100), n = pred.pO.length;
      const lagOf = (sig, pr) => { let best = [0, -2]; for (let k = -20; k <= 20; k++) { let xy = 0, xx = 0, yy = 0; for (let j = 0; j < n; j++) { const x = sig[c0 + j + k], y = pr[j]; xy += x * y; xx += x * x; yy += y * y; } const c = xy / Math.sqrt(xx * yy); if (c > best[1]) best = [k, c]; } return best; };
      const lo = lagOf(O.d, pred.pO), ln = lagOf(N.d, pred.pN);
      if (Math.abs(lo[0] - ln[0]) > 2 || lo[1] < 0.95 || ln[1] < 0.95) throw Error(inst + ' : ancienne ' + lo + ' / nouvelle ' + ln);
      out[inst] = [lo[0], ln[0], +ln[1].toFixed(3)];
    }
    a.setVariation(true);
    return out;
  });

  await test('legato joins leave no hole (solo flute, solo trumpet, choir ooh)', async () => {
    const a = await import('./js/audio.js'), SR = 44100, B = 60 / 84;
    const steps = [[69, 1], [71, .5], [72, .5], [74, 1], [76, 1.5], [74, .5], [72, 1], [71, 1], [69, 2]], out = {};
    for (const [inst, variant, shift, maxMean, maxWorst] of [['fl', 'solo', 12, 2.2, 4], ['tp', 'solo', 0, 2.2, 3.5], ['choeur', 'ooh', -12, 2.8, 7]]) {
      let b = 0; const ev = steps.map(([m, d]) => { const e = { inst, midi: m + shift, beat: b, dur: d, vel: .72, opts: { bus: 'lh', variant, legato: 'leg' } }; b += d; return e; });
      const buf = await a.renderOffline(ev, 84, b + 1, SR, null, { mastering: [], raw: true }), d = buf.getChannelData(0);
      const rms = (c, w) => { let q = 0; const o = Math.round(c - w / 2); for (let j = 0; j < w; j++) { const x = d[o + j] || 0; q += x * x; } return Math.sqrt(q / w) + 1e-9; };
      const med = arr => [...arr].sort((x, y) => x - y)[Math.floor(arr.length / 2)];
      const holes = [];
      for (let i = 1; i < ev.length; i++) {
        const T = (0.05 + ev[i].beat * B) * SR, f = 440 * Math.pow(2, (Math.min(ev[i].midi, ev[i - 1].midi) - 69) / 12), W = Math.round(Math.max(0.012, 3 / f) * SR);
        const pd = Math.min(0.25, ev[i - 1].dur * B * 0.6), qd = Math.min(0.3, ev[i].dur * B * 0.7);
        const pre = med(Array.from({ length: 12 }, (_, k) => rms(T - (0.09 + (pd - 0.09) * k / 11) * SR, W))), post = med(Array.from({ length: 12 }, (_, k) => rms(T + (0.13 + (qd - 0.13) * k / 11) * SR, W)));
        let lo = 0; for (let x = -0.08; x <= 0.12; x += 0.005) { const ref = pre * Math.pow(post / pre, Math.max(0, Math.min(1, (x + 0.08) / 0.2))); lo = Math.min(lo, 20 * Math.log10(rms(T + x * SR, W) / ref)); }
        holes.push(lo);
      }
      const mean = -holes.reduce((s, x) => s + x, 0) / holes.length, worst = -Math.min(...holes);
      if (mean > maxMean || worst > maxWorst) throw Error(inst + ' creux moyen ' + mean.toFixed(1) + ' dB, pire ' + worst.toFixed(1) + ' dB');
      out[inst] = [+mean.toFixed(1), +worst.toFixed(1)];
    }
    return out;
  });

  await test('legato lines are level- and brightness-homogeneous (measured sample data)', async () => {
    const a = await import('./js/audio.js'), s = await import('./js/samples.js'); await s.loadManifest();
    const e = s.levelTable('vs_ob_solo'); if (!e || !Array.isArray(e.tg)) throw Error('niveaux absents du manifeste');
    const step = (name) => { const t = s.levelTable(name); let raw = 0, cor = 0; for (let i = 0; i + 1 < t.keys.length; i++) { raw = Math.max(raw, Math.abs(t.lv[i + 1] - t.lv[i])); cor = Math.max(cor, Math.abs(t.lv[i + 1] + 20 * Math.log10(a.legatoLevelGain(name, t.keys[i + 1])) - t.lv[i] - 20 * Math.log10(a.legatoLevelGain(name, t.keys[i])))); } return [+raw.toFixed(1), +cor.toFixed(1)]; };
    const out = { vs_ob_solo: step('vs_ob_solo'), vs_vln_solo: step('vs_vln_solo'), voice_oohs: step('voice_oohs') };
    for (const [k, [raw, cor]] of Object.entries(out)) if (!(cor < raw * 0.5)) throw Error(k + ' marche ' + raw + ' → ' + cor + ' dB');
    if (a.legatoLevelGain('pk_absent', 60) !== 1) throw Error('banque sans mesure : gain attendu 1');
    return out;
  });

  await test('portamento lands on the beat and in tune', async () => {
    const a = await import('./js/audio.js'), SR = 44100, B = 60 / 84;
    const ev = [[38, 1.5], [45, 1], [50, 1.5]].map(([m, d], i, arr) => ({ inst: 'vc', midi: m, beat: arr.slice(0, i).reduce((s, x) => s + x[1], 0), dur: d, vel: .72, opts: { bus: 'pt', variant: 'solo', legato: 'port' } }));
    const buf = await a.renderOffline(ev, 84, 5.5, SR, null, { mastering: [], raw: true }), d = buf.getChannelData(0);
    const yin = (c, f1, f2) => { const N = 2048, tmin = Math.floor(SR / (Math.max(f1, f2) * 1.3)), tmax = Math.ceil(SR / (Math.min(f1, f2) / 1.3)), o = Math.round(c - N / 2); let run = 0, best = -1, prev = 1, cms = []; for (let tau = 1; tau <= tmax + 1; tau++) { let s = 0; for (let j = 0; j < N; j++) { const x = d[o + j] - d[o + j + tau]; s += x * x; } run += s; cms[tau] = run > 0 ? s * tau / run : 1; } for (let tau = tmin; tau <= tmax; tau++) if (cms[tau] < 0.2 && cms[tau] < cms[tau - 1] && cms[tau] <= cms[tau + 1]) { best = tau; break; } if (best < 0) { let m = Infinity; for (let tau = tmin; tau <= tmax; tau++) if (cms[tau] < m) { m = cms[tau]; best = tau; } } return SR / best; };
    const out = [];
    for (let i = 1; i < ev.length; i++) {
      const T = (0.05 + ev[i].beat * B) * SR, f0 = 440 * Math.pow(2, (ev[i - 1].midi - 69) / 12), f1 = 440 * Math.pow(2, (ev[i].midi - 69) / 12);
      const at = ms => 1200 * Math.log2(yin(T + ms / 1000 * SR, f0, f1) / f1);
      const late = Math.abs(at(90)), early = at(-200);
      if (late > 20) throw Error('note ' + i + ' : ' + late.toFixed(0) + ' centièmes à côté 90 ms après le temps');
      if (Math.abs(early + (ev[i].midi - ev[i - 1].midi) * 100) > 40) throw Error('note ' + i + ' : le glissé commence trop tôt');
      out.push(+late.toFixed(1));
    }
    return out;
  });

  await test('a repeated note under a slur is re-articulated softly (linked, finite)', async () => {
    const a = await import('./js/audio.js'), w = await import('./js/wav.js');
    a.legatoDebug(true);
    const b = await a.renderOffline([67, 67, 69, 69].map((m, i) => ({ inst: 'vln1', midi: m, beat: i, dur: 1, vel: .7, opts: { bus: 'rp', legato: 'leg' } })), 120, 5, 44100, null, { mastering: [], raw: true });
    const log = a.legatoDebug(false), m = w.measure(b);
    if (log.length !== 3) throw Error(log.length + ' liaisons au lieu de 3');
    if (m.nonFinite || !(m.peak > 0) || m.peak >= 1) throw Error('rendu ' + JSON.stringify(m));
    return { links: log.length, repeats: log.filter(x => x.iv === 0).length };
  });

  await test('fast legato notes do not wobble like a forced vibrato (score and held keys)', async () => {
    const a = await import('./js/audio.js'), SR = 44100, out = {}; a.setVariation(false);
    const yin = (d, c, fmin, fmax) => { const N = 1024, tmin = Math.floor(SR / fmax), tmax = Math.ceil(SR / fmin), o = Math.round(c - N / 2); if (o < 0 || o + N + tmax >= d.length) return null; let run = 0; const cm = []; for (let tau = 1; tau <= tmax + 1; tau++) { let s = 0; for (let j = 0; j < N; j++) { const x = d[o + j] - d[o + j + tau]; s += x * x; } run += s; cm[tau] = run > 0 ? s * tau / run : 1; } let best = -1; for (let tau = tmin; tau <= tmax; tau++) if (cm[tau] < 0.2 && cm[tau] < cm[tau - 1] && cm[tau] <= cm[tau + 1]) { best = tau; break; } return best < 0 ? null : SR / best; };
    for (const [label, mode, held] of [['lie', 'leg', false], ['portamento', 'port', false], ['touches-tenues', 'port', true]]) {
      const notes = [72, 74, 76, 77, 79, 77, 76, 74, 72, 74, 76, 77], step = 0.125;
      const ev = notes.map((m, i) => ({ inst: 'vln1', midi: m, beat: i * step * 2, dur: held ? 60 : step * 2, vel: .7, opts: { bus: 'fa' + label, legato: mode } }));
      const b = await a.renderOffline(ev, 120, notes.length * step * 2 + 1, SR, null, { mastering: [], raw: true, tailSeconds: 0.3 }), d = b.getChannelData(0);
      let off = 0, n = 0;
      for (let i = 1; i < notes.length - 1; i++) { const f = 440 * Math.pow(2, (notes[i] - 69) / 12); for (let x = 0; x < step; x += 0.005) { const g = yin(d, (0.05 + i * step + x) * SR, f / 1.3, f * 1.3); if (!g) continue; n++; if (Math.abs(1200 * Math.log2(g / f)) > 20) off++; } }
      const pct = Math.round(100 * off / Math.max(1, n));
      if (pct > 22) throw Error(label + ' : ' + pct + ' % du temps à plus de 20 centièmes de la note');
      out[label] = pct + ' %';
    }
    a.setVariation(true);
    return out;
  });

  await test('expressive play: phrase-shaped dynamics, last note tapers, neutral mode untouched', async () => {
    const sg = await import('./js/daw/song.js');
    const mel = [[69, 1], [71, .5], [72, .5], [74, 1], [76, 1.5], [74, .5], [72, 1], [71, 1], [69, 2]];
    let b = 0; const notes = mel.map(([m, d]) => { const n = { t: b, d, m, v: .7 }; b += d; return n; });
    const tr = { id: 'x', inst: 'vln1', legato: 'leg', clips: [{ start: 0, len: 16, notes }] }, song = { tracks: [tr] }; sg.syncMeter(song);
    const ev = sg.songEvents(song), v = ev.map(e => e.vel), peak = v.indexOf(Math.max(...v));
    if (mel[peak][0] !== 76) throw Error('sommet de la phrase sur la note ' + mel[peak][0]);
    if (!(v[0] < v[peak] && v[v.length - 1] < v[peak])) throw Error('pas d\'arc : ' + v.map(x => x.toFixed(2)));
    if (Math.max(...v) / Math.min(...v) > 1.35) throw Error('écart de nuance trop fort');
    if (!ev[ev.length - 1].opts.taper || !ev[0].opts.expr) throw Error('fin de phrase / jeu expressif absents');
    const neutral = sg.songEvents({ tracks: [{ ...tr, expr: false }] });
    if (neutral.some(e => e.vel !== 0.7 || e.opts.expr || e.opts.taper)) throw Error('le mode neutre change les notes');
    if (sg.expressive({ inst: 'timp', legato: 'leg', clips: [] }) && sg.expressive({ inst: 'batterie', clips: [], expr: true })) throw Error('percussions expressives');
    return v.map(x => +x.toFixed(2));
  });

  await test('living vibrato: none on short notes, delayed then about ±10 cents on long notes', async () => {
    const a = await import('./js/audio.js'), SR = 44100; a.setVariation(false);
    const yin = (d, c, f) => { const N = 1024, tmin = Math.floor(SR / (f * 1.2)), tmax = Math.ceil(SR / (f / 1.2)), o = Math.round(c - N / 2); let run = 0; const cm = []; for (let tau = 1; tau <= tmax + 1; tau++) { let q = 0; for (let j = 0; j < N; j++) { const x = d[o + j] - d[o + j + tau]; q += x * x; } run += q; cm[tau] = run > 0 ? q * tau / run : 1; } let best = -1; for (let tau = tmin; tau <= tmax; tau++) if (cm[tau] < 0.25 && cm[tau] < cm[tau - 1] && cm[tau] <= cm[tau + 1]) { best = tau; break; } if (best < 0) return null; const a0 = cm[best - 1], a1 = cm[best], a2 = cm[best + 1], den = a0 - 2 * a1 + a2; return SR / (best + (den ? 0.5 * (a0 - a2) / den : 0)); };
    const spread = async (dur, expr) => { const b = await a.renderOffline([{ inst: 'vln1', midi: 76, beat: 0, dur, vel: .75, opts: { bus: 'vb', variant: 'solo', ...(expr ? { expr: true } : {}) } }], 60, dur + 1, SR, null, { mastering: [], raw: true }), d = b.getChannelData(0), f = 440 * Math.pow(2, 7 / 12); const c = []; for (let x = 0.08; x < Math.min(dur, 2) - 0.05; x += 0.01) { const g = yin(d, (0.05 + x) * SR, f); if (g) c.push([x, 1200 * Math.log2(g / f)]); } return c; };
    const long = await spread(2, true), early = long.filter(([x]) => x < 0.18).map(([, c]) => c), late = long.filter(([x]) => x > 0.8).map(([, c]) => c);
    const rng = arr => { const s = [...arr].sort((x, y) => x - y); return s[Math.floor(s.length * 0.9)] - s[Math.floor(s.length * 0.1)]; }, dryAll = await spread(2, false), dry = dryAll.filter(([x]) => x > 0.8).map(([, c]) => c), dryEarly = dryAll.filter(([x]) => x < 0.18).map(([, c]) => c), short = (await spread(0.3, true)).map(([, c]) => c), shortN = (await spread(0.3, false)).map(([, c]) => c);
    const R = { attaque: +rng(early).toFixed(1), attaqueNeutre: +rng(dryEarly).toFixed(1), tenue: +rng(late).toFixed(1), tenueNeutre: +rng(dry).toFixed(1), breve: +rng(short).toFixed(1), breveNeutre: +rng(shortN).toFixed(1) };
    if (R.attaque > R.attaqueNeutre + 3) throw Error('vibrato dès l\'attaque ' + JSON.stringify(R));
    if (!(R.tenue > R.tenueNeutre + 4 && R.tenue < 45)) throw Error('vibrato des notes tenues ' + JSON.stringify(R));
    if (R.breve > R.breveNeutre + 4) throw Error('vibrato sur une note brève ' + JSON.stringify(R));
    a.setVariation(true);
    return R;
  });

  await test('string sections get a section shimmer on their bus, not a common vibrato', async () => {
    const a = await import('./js/audio.js'), sg = await import('./js/daw/song.js'), SR = 44100;
    const sec = { id: 'sx', inst: 'vln1', variant: 'chambre', legato: 'leg', clips: [] }, solo = { ...sec, variant: 'solo' }, neutral = { ...sec, expr: false };
    if (!sg.stringSection(sec) || sg.stringSection(solo) || sg.stringSection(neutral) || sg.stringSection({ id: 'f', inst: 'fl', legato: 'leg', clips: [] })) throw Error('choix des pistes en pupitre');
    const render = async on => { a.setBusParams('sx', { gain: 1, pan: -0.4 }); a.setTrackSection('sx', on); const b = await a.renderOffline([{ inst: 'vln1', midi: 76, beat: 0, dur: 3, vel: .7, opts: { bus: 'sx', variant: 'chambre', legato: 'leg', expr: true } }], 60, 4, SR, null, { mastering: [], raw: true }); return b; };
    const before = a.audioStats().sections || 0, on = await render(true), made = (a.audioStats().sections || 0) - before, off = await render(false);
    const corr = b => { const L = b.getChannelData(0), R = b.getChannelData(1); let lr = 0, ll = 0, rr = 0; for (let i = SR; i < 2.5 * SR; i++) { lr += L[i] * R[i]; ll += L[i] * L[i]; rr += R[i] * R[i]; } return lr / Math.sqrt(ll * rr); };
    const cOn = corr(on), cOff = corr(off);
    if (!made) throw Error('traitement pupitre absent du rendu');
    if (!(cOn < cOff - 0.03)) throw Error('pas plus large : ' + cOn.toFixed(2) + ' / ' + cOff.toFixed(2));
    return { largeur: [+cOn.toFixed(2), +cOff.toFixed(2)] };
  });

  await test('3.18.0: tone corrections are baked into samples (no per-note filter), phrasing keeps the written layer', async () => {
    const a = await import('./js/audio.js'), s = await import('./js/samples.js'), sg = await import('./js/daw/song.js');
    const before = a.audioStats().tilted || 0;
    await a.renderOffline([67, 69, 71].map((m, i) => ({ inst: 'vln1', midi: m, beat: i, dur: 1, vel: .7, opts: { bus: 'tb', variant: 'solo', legato: 'leg', expr: true } })), 120, 4, 44100, null, { mastering: [], raw: true });
    if ((a.audioStats().tilted || 0) !== before) throw Error('filtre de timbre créé à chaque note');
    if (!(s.toneBakeCount() > 0)) throw Error('aucun échantillon corrigé au chargement');
    // vélocités écrites juste au-dessus et au-dessous du seuil des couches (0,5) : le phrasé ne doit pas les faire basculer
    const notes = [0.52, 0.48, 0.55, 0.47, 0.6, 0.45, 0.51, 0.49].map((v, i) => ({ t: i, d: 1, m: 60 + i, v }));
    const ev = sg.songEvents({ tracks: [{ id: 'ly', inst: 'vln1', variant: 'chambre', legato: 'leg', clips: [{ start: 0, len: 9, notes }] }] });
    const flips = ev.filter((e, i) => ((e.vel / (e.opts.velK || 1)) >= 0.5) !== (notes[i].v >= 0.5)).length, shaped = ev.filter(e => e.opts.velK).length;
    if (flips) throw Error(flips + ' note(s) changeraient de couche');
    if (!shaped) throw Error('phrasé absent');
    return { bakes: s.toneBakeCount(), phrased: shaped };
  });

  await test('3.18.1: expression engine follows the phrases and the written dynamics (volume, colour by family), neutral untouched', async () => {
    const sg = await import('./js/daw/song.js');
    const mel = [[62, 1], [64, 1], [65, 1], [67, 1], [69, 2], [67, 1], [65, 1], [64, 4]];
    const mk = (inst, v, extra = {}) => { let b = 0; const notes = mel.map(([m, d]) => { const n = { t: b, d, m, v }; b += d; return n; }); return { id: 'e' + inst + v, inst, clips: [{ start: 0, len: 16, notes }], ...extra }; };
    const curve = sg.expressionCurve(mk('vln1', 0.75)), iMax = Math.max(...curve.map(x => x.i)), iFirst = curve[0].i, iLast = curve[curve.length - 1].i;
    if (!(iMax > 0.85 && iFirst < 0.6 && iLast < 0.6)) throw Error('arc de phrase ' + JSON.stringify(curve));
    const evOf = t => sg.autoEvents({ tracks: [t] }, 0, 16).filter(e => e.bus === t.id), xb = t => evOf(t).filter(e => e.param === 'xb').map(e => e.value);
    const mean = arr => arr.reduce((s, x) => s + x, 0) / arr.length;
    // la couleur suit la nuance écrite, beaucoup plus pour les cuivres que pour les cordes (mesuré sur les couches VSCO)
    const dTp = mean(xb(mk('tp', 0.95))) - mean(xb(mk('tp', 0.4))), dVl = mean(xb(mk('vln1', 0.95))) - mean(xb(mk('vln1', 0.4)));
    if (!(dTp > 6 && dVl > 2.5 && dTp > 1.8 * dVl)) throw Error('couleur selon la nuance : cuivres ' + dTp.toFixed(1) + ' dB, cordes ' + dVl.toFixed(1) + ' dB');
    const f = t => (evOf(t).find(e => e.param === 'xf') || {}).value;
    if (f(mk('tp', 0.75)) !== 2000 || f(mk('vln1', 0.75)) !== 3000 || f(mk('vc', 0.75)) !== 1600 || f(mk('fl', 0.75)) !== 2400) throw Error('fréquence de l\'étagère par instrument');
    if (evOf(mk('vln1', 0.75, { expr: false })).length || evOf(mk('timp', 0.75)).length) throw Error('moteur actif sur une piste neutre ou des timbales');
    return { arc: [+iFirst.toFixed(2), +iMax.toFixed(2), +iLast.toFixed(2)], couleur: { cuivres: +dTp.toFixed(1), cordes: +dVl.toFixed(1) } };
  });

  await test('3.18.1: the expression curves are heard (level rises to the phrase peak), output finite', async () => {
    const a = await import('./js/audio.js'), sg = await import('./js/daw/song.js'), SR = 44100;
    const mel = [[62, 2], [64, 2], [65, 2], [67, 2], [69, 4], [67, 2], [65, 2], [62, 4]];
    let b = 0; const notes = mel.map(([m, d]) => { const n = { t: b, d, m: m + 12, v: 0.75 }; b += d; return n; });
    const res = {};
    for (const expr of [false, true]) {
      const song = { tracks: [{ id: 'xr', inst: 'vln1', expr, clips: [{ start: 0, len: 24, notes }] }] }; sg.syncMeter(song);
      a.setBusParams('xr', { gain: 1, pan: 0 });
      const buf = await a.renderOffline(sg.songEvents(song).concat(sg.autoEvents(song, 0, 22)), 90, 22, SR, null, { mastering: [], raw: true }), d = buf.getChannelData(0);
      if (d.some(x => !Number.isFinite(x))) throw Error('non fini');
      const lv = beat => { const o = Math.round((0.05 + beat * 60 / 90) * SR); let q = 0; for (let i = 0; i < 8192; i++) q += d[o + i] ** 2; return 10 * Math.log10(q / 8192 + 1e-12); };
      res[expr] = { start: lv(0.7), peak: lv(9.5) }; // milieu de la première note, puis de la note culminante (temps 8 à 12)
    }
    const rise = (res.true.peak - res.true.start) - (res.false.peak - res.false.start);
    if (!(rise > 2)) throw Error('montée vers le sommet ' + rise.toFixed(1) + ' dB');
    return { montee: +rise.toFixed(1) };
  });

  await test('3.18.1: stage: early reflections by position (earlier and stronger at the back), shared zones, toggle', async () => {
    const a = await import('./js/audio.js'), SR = 44100; a.setVariation(false);
    const resp = async (pos, on) => { a.setStage(on); a.setTrackStage('sz', pos); a.setBusParams('sz', { gain: 1, pan: 0 }); const b = await a.renderOffline([{ inst: 'fouet', midi: 60, beat: 0, dur: 0.3, vel: 0.9, opts: { bus: 'sz' } }], 60, 1.5, SR, null, { mastering: [], raw: true }); return [b.getChannelData(0).slice(), b.getChannelData(1).slice()]; };
    const out = {};
    for (const pos of ['vln1', 'timp']) {
      const z0 = a.audioStats().stageZones || 0, [L1, R1] = await resp(pos, true), made = (a.audioStats().stageZones || 0) - z0, [L0, R0] = await resp(pos, false);
      let mx = 0; for (let i = 0; i < L0.length; i++) mx = Math.max(mx, Math.abs(L0[i]) + Math.abs(R0[i]));
      let t0 = 0; while (Math.abs(L0[t0]) + Math.abs(R0[t0]) < 0.1 * mx) t0++;
      const E = (A, B, x0, x1, sub) => { let q = 0; for (let i = t0 + Math.round(x0 * SR); i < t0 + Math.round(x1 * SR); i++) { const l = A[i] - (sub ? sub[0][i] : 0), r = B[i] - (sub ? sub[1][i] : 0); q += l * l + r * r; } return q; };
      const direct = E(L0, R0, -0.005, 0.3);
      // première grande réflexion : la tranche de 5 ms la plus forte de ce que la scène ajoute, entre 10 et 70 ms
      let best = [0, -Infinity]; for (let x = 0.01; x < 0.07; x += 0.0025) { const e = E(L1, R1, x, x + 0.005, [L0, R0]); if (e > best[1]) best = [x, e]; }
      if ([...L1, ...R1].some(x => !Number.isFinite(x))) throw Error('non fini');
      out[pos] = { er: +(10 * Math.log10(E(L1, R1, 0.012, 0.08, [L0, R0]) / direct)).toFixed(1), first: Math.round(best[0] * 1000), zones: made };
    }
    if (!(out.timp.er > out.vln1.er + 3)) throw Error('le fond n\'a pas plus de salle ' + JSON.stringify(out));
    if (!(out.timp.first < out.vln1.first)) throw Error('réflexions pas plus tôt au fond ' + JSON.stringify(out));
    if (out.vln1.zones > 2 || out.timp.zones > 2) throw Error('zones créées en trop ' + JSON.stringify(out));
    a.setStage(false); a.setVariation(true);
    return out;
  });

  await test('3.18.1: the automatic finish keeps the dynamics on export (one gain to −14 LUFS), linked notes start without an impulse', async () => {
    const a = await import('./js/audio.js'), SR = 44100;
    const ev = [];
    for (let k = 0; k < 2; k++) [60, 64, 67].forEach(m => ev.push({ inst: 'vln1', midi: m, beat: k * 6, dur: 5.5, vel: k ? 0.95 : 0.35, opts: { bus: 'fz' } }));
    a.setBusParams('fz', { gain: 1, pan: 0 });
    const lv = (b, x0, x1) => { const d = b.getChannelData(0); let q = 0; const o = Math.round(x0 * SR), n = Math.round((x1 - x0) * SR); for (let i = 0; i < n; i++) q += d[o + i] ** 2; return 10 * Math.log10(q / n + 1e-12); };
    const raw = await a.renderOffline(ev, 60, 12, SR, null, { mastering: [], raw: true });
    a.setFinish(true); let fin; try { fin = await a.renderOffline(ev, 60, 12, SR, null, {}); } finally { a.setFinish(false); }
    const I = a.loudnessOf(fin), dRaw = lv(raw, 7, 11) - lv(raw, 1, 5), dFin = lv(fin, 7, 11) - lv(fin, 1, 5);
    if (!(Math.abs(I + 14) < 1)) throw Error('volume intégré ' + I.toFixed(1) + ' LUFS');
    if (!(dFin > dRaw - 1.5)) throw Error('nuances écrasées : p → f ' + dFin.toFixed(1) + ' dB au lieu de ' + dRaw.toFixed(1));
    if (fin.getChannelData(0).some(x => !Number.isFinite(x) || Math.abs(x) > 0.9)) throw Error('crête ou valeur non finie');
    // départ d'une note liée : pas d'impulsion d'un échantillon (gain de la voix à zéro avant son départ)
    const line = [70, 74, 72, 76, 71, 74].map((m, i) => ({ inst: 'vln1', midi: m, beat: i, dur: 1, vel: .9, opts: { bus: 'fy', legato: 'leg', expr: true } }));
    a.legatoDebug(true); const b = await a.renderOffline(line, 66, 7, SR, null, { mastering: [], raw: true }); const log = a.legatoDebug(false), x = b.getChannelData(0);
    const d2 = i => Math.abs(x[i] - (x[i - 1] + x[i + 1]) / 2);
    let worst = 0; for (const l of log) { const c = Math.round(l.tIn * SR); let m = 0, ref = 0; for (let i = c - 3; i <= c + 3; i++) m = Math.max(m, d2(i)); for (let i = c - 2400; i < c - 400; i++) ref = Math.max(ref, d2(i)); worst = Math.max(worst, m / Math.max(1e-6, ref)); }
    if (!(worst < 2)) throw Error('impulsion au départ d\'une note liée : ' + worst.toFixed(1) + ' × le bruit du son');
    return { lufs: +I.toFixed(1), nuance: [+dRaw.toFixed(1), +dFin.toFixed(1)], impulsion: +worst.toFixed(2) };
  });

  await test('3.18.1: cinema ambiance presets only process the sound, saturation keeps the level', async () => {
    const am = await import('./js/daw/ambiances.js'), a = await import('./js/audio.js'), sg = await import('./js/daw/song.js'), SR = 44100;
    // 3.18.3 : les presets cinéma ne touchent que le son (aucun mode de jeu imposé) ; une piste qui en avait reçu un est nettoyée
    const cin = am.presetsFor('vln1').filter(p => p.id.startsWith('cin_')), arts = cin.map(p => p.art).filter(Boolean);
    if (cin.length !== 10 || arts.length) throw Error('presets cinéma : ' + cin.length + ', modes de jeu ' + arts.join());
    const en = await import('./js/daw/engine.js'), song = { tracks: [{ id: 'ap', inst: 'vln1', preset: 'cin_dark', art: 'trem', vol: 0.8, pan: 0, clips: [] }] };
    en.syncBuses(song); if (song.tracks[0].art) throw Error('trémolo laissé par un preset cinéma');
    const lv = async tone => { a.setTrackTone('dz', tone); a.setBusParams('dz', { gain: 1, pan: 0 }); const b = await a.renderOffline([{ inst: 'vln1', midi: 69, beat: 0, dur: 2, vel: .6, opts: { bus: 'dz' } }], 60, 2.5, SR, null, { mastering: [], raw: true }), d = b.getChannelData(0); let q = 0; for (let i = SR / 2; i < 1.8 * SR; i++) q += d[i] * d[i]; return 10 * Math.log10(q); };
    const l0 = await lv(null), l1 = await lv({ drive: 0.3 }); a.setTrackTone('dz', null);
    if (Math.abs(l1 - l0) > 1.5) throw Error('la saturation change le volume de ' + (l1 - l0).toFixed(1) + ' dB');
    return { presets: cin.length, drive: +(l1 - l0).toFixed(1) };
  });

  await test('3.18.4: leaving the app and coming back rebuilds the audio engine, sound stays clean', async () => {
    const a = await import('./js/audio.js'), sleep = ms => new Promise(r => setTimeout(r, ms));
    a.ensureAudio(); await a.audioCtx().resume();
    const c0 = a.audioCtx(); window.pupitrePause(); await sleep(300);
    if (c0.state !== 'suspended') throw Error('contexte non mis en pause : ' + c0.state);
    if (!window.pupitreResume() || a.audioCtx() === c0) throw Error('moteur non recréé au retour');
    a.setBusParams('rz', { gain: 0.8, pan: 0 });
    const b = await a.renderOffline([{ inst: 'vln1', midi: 69, beat: 0, dur: 1, vel: .7, opts: { bus: 'rz' } }], 60, 1.5, 44100, null, { mastering: [], raw: true });
    if (b.getChannelData(0).some(x => !Number.isFinite(x))) throw Error('rendu non fini après le retour');
    if (window.pupitreResume()) throw Error('recréé sans être sorti');
    return { state: a.audioCtx().state };
  });

  await test('3.18.5: Chinese historical romance template installs its tracks, pentatonic scale and plays', async () => {
    const tp = await import('./js/daw/templates.js'), a = await import('./js/audio.js'), I = await import('./js/instruments.js');
    const S = tp.templateSong('guofeng');
    if (!S || S.song.tracks.length !== 14) throw Error('pistes : ' + (S && S.song.tracks.length));
    if (S.song.scale?.id !== 'pentamin' || S.song.scale.root !== 2) throw Error('gamme : ' + JSON.stringify(S.song.scale));
    const bad = S.song.tracks.filter(t => !I.inst(t.inst) || (t.variant && !I.variantsOf(I.inst(t.inst)).some(v => v.id === t.variant)));
    if (bad.length) throw Error('instrument ou variante inconnus : ' + bad.map(t => t.inst + '/' + t.variant).join());
    if (tp.templateSong('neoclassique').song.scale) throw Error('gamme posée sur un modèle qui n\'en déclare pas');
    const ev = [];
    [['dantranh', null], ['shakuhachi', 'aerienne'], ['vln1', 'solo']].forEach(([inst, variant], k) => [62, 65, 67, 69, 72].forEach((m, i) => ev.push({ inst, midi: m + (inst === 'shakuhachi' ? 12 : 0), beat: k * 3 + i * 0.5, dur: 0.6, vel: .7, opts: { bus: 'gf' + k, variant, legato: inst === 'dantranh' ? undefined : 'port' } })));
    for (let k = 0; k < 3; k++) a.setBusParams('gf' + k, { gain: 0.8, pan: 0 });
    const b = await a.renderOffline(ev, 72, 10, 44100, null, { mastering: [], raw: true }), d = b.getChannelData(0);
    let pk = 0; for (let i = 0; i < d.length; i++) { if (!Number.isFinite(d[i])) throw Error('rendu non fini'); pk = Math.max(pk, Math.abs(d[i])); }
    if (pk < 0.01 || pk > 1) throw Error('crête ' + pk.toFixed(3));
    return { tracks: S.song.tracks.length, peakDb: +(20 * Math.log10(pk)).toFixed(1) };
  });

  await test('a legato join costs a few milliseconds at most', async () => {
    const a = await import('./js/audio.js'), ev = [];
    for (let i = 0; i < 33; i++) ev.push({ inst: 'vln1', midi: 60 + [0, 2, 4, 5, 7, 5, 4, 2][i % 8], beat: i * 0.5, dur: 0.5, vel: .7, opts: { bus: 'cs', variant: 'chambre', legato: 'leg' } });
    a.legatoDebug(true); await a.renderOffline(ev, 120, 18, 44100, null, { mastering: [], raw: true }); const log = a.legatoDebug(false);
    const ms = log.map(x => x.ms).sort((x, y) => x - y), median = ms[Math.floor(ms.length / 2)];
    if (median > 6) throw Error('médiane ' + median + ' ms');
    const st = a.audioStats(); if (st.legatoCurveErrors) throw Error(st.legatoCurveErrors + ' erreurs de courbe');
    return { median, aligned: log.filter(x => x.r !== null).length + '/' + log.length };
  });

  await browser.close(); server.close();
  const failed = report.tests.filter(t => !t.pass).length;
  fs.mkdirSync(path.join(root, 'reports'), { recursive: true });
  fs.writeFileSync(path.join(root, 'reports/legato-3.17.5.json'), JSON.stringify(report, null, 1));
  console.log((report.tests.length - failed) + ' / ' + report.tests.length + ' réussis' + (report.errors.length ? ' ; erreurs de page : ' + report.errors.join(' | ') : ''));
  process.exit(failed || report.errors.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });


