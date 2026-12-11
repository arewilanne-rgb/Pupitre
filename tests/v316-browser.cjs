// Contrôles navigateur des nouveautés 3.16 : legato de jeu, variations naturelles, boucles en fondu, scène
// orchestrale, effets (scintillante, transitoires, gate), doublure, tempo tapé, piano roll ajusté.
// Lancer : CHROMIUM_PATH=… node tests/v316-browser.cjs (Playwright via CODEX_PRIMARY_RUNTIME_NODE_MODULES ou installé).
const fs = require('fs'), path = require('path'), http = require('http');
let pw; try { pw = require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES + '/playwright'); } catch (_) { pw = require('playwright'); }
const root = path.resolve(__dirname, '..'), www = path.join(root, 'app/src/main/assets/www');
const report = { date: new Date().toISOString(), androidDevice: false, tests: [], errors: [] };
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
    try { const value = await p.evaluate(fn, arg); report.tests.push({ name, pass: true, value }); console.log('PASS', name); }
    catch (e) { report.tests.push({ name, pass: false, error: e.message }); console.log('FAIL', name, e.message); }
  }
  async function ui(name, fn) { try { const value = await fn(); report.tests.push({ name, pass: true, value }); console.log('PASS', name); } catch (e) { report.tests.push({ name, pass: false, error: e.message }); console.log('FAIL', name, e.message); } }

  await test('legato links melodic notes only, renders finite audio', async () => {
    const a = await import('./js/audio.js'), w = await import('./js/wav.js');
    a.setFinish(false); a.setSpeakerMode('off');
    const before = a.audioStats().legato || 0;
    const line = [67, 69, 71, 74, 72].map((m, i) => ({ inst: 'vln1', midi: m, beat: i, dur: 1, vel: 0.7, opts: { bus: 'lg', legato: 'leg' } }));
    const chord = [60, 64, 67].map(m => ({ inst: 'vln1', midi: m, beat: 0, dur: 2, vel: 0.7, opts: { bus: 'ch', legato: 'leg' } }));
    const b = await a.renderOffline(line.concat(chord), 120, 6, 44100, null, { mastering: [], raw: true });
    const m = w.measure(b), linked = (a.audioStats().legato || 0) - before;
    if (m.nonFinite || !m.peak || m.peak >= 1) throw Error('render ' + JSON.stringify(m));
    if (linked !== 4) throw Error('expected 4 linked transitions, got ' + linked);
    const port = await a.renderOffline(line.map(e => ({ ...e, opts: { ...e.opts, legato: 'port' } })), 120, 6, 44100, null, { mastering: [], raw: true });
    if (w.measure(port).nonFinite) throw Error('portamento render');
    return { linked, peak: m.peak };
  });
  await test('detached notes and separated notes do not glide', async () => {
    const a = await import('./js/audio.js');
    const before = a.audioStats().legato || 0;
    const sep = [67, 69, 71].map((m, i) => ({ inst: 'fl', midi: m, beat: i, dur: 0.6, vel: 0.7, opts: { bus: 'sp', legato: 'leg' } }));
    const det = [67, 69, 71].map((m, i) => ({ inst: 'fl', midi: m, beat: i, dur: 1, vel: 0.7, opts: { bus: 'dt' } }));
    await a.renderOffline(sep.concat(det), 120, 4, 44100, null, { mastering: [], raw: true });
    const n = (a.audioStats().legato || 0) - before;
    if (n) throw Error(n + ' unexpected transitions');
    return true;
  });
  await test('natural variation is deterministic, and can be switched off', async () => {
    const a = await import('./js/audio.js');
    const ev = []; for (let i = 0; i < 8; i++) ev.push({ inst: 'vln1', midi: 67, beat: i * 0.5, dur: 0.4, vel: 0.8, opts: { bus: 'v' } }, { inst: 'timp', midi: 43, beat: i * 0.5, dur: 0.4, vel: 0.8, opts: { bus: 'v2' } });
    await a.preload(ev, 0);
    const r = async () => (await a.renderOffline(ev, 120, 5, 44100, null, { mastering: [], raw: true })).getChannelData(0);
    const x = await r(), y = await r(); a.setVariation(false); const z = await r(); a.setVariation(true);
    let same = 0, diff = 0; for (let i = 0; i < x.length; i++) { same = Math.max(same, Math.abs(x[i] - y[i])); diff = Math.max(diff, Math.abs(x[i] - z[i])); }
    if (same > 1e-5) throw Error('not deterministic ' + same);
    if (diff < 1e-3) throw Error('variation has no effect');
    return { same, diff };
  });
  await test('sustain loops are crossfaded, decaying instruments untouched', async () => {
    const a = await import('./js/audio.js'), s = await import('./js/samples.js'); const ctx = a.ensureAudio(); await s.loadManifest();
    const get = async (inst, m) => { const n = s.layerName(s.sampleName(inst, null, {}), 0.7, m); return s.loadSample(ctx, n, s.nearestKey(n, m)); };
    const str = await get('vln1', 67), harp = await get('hp', 60);
    if (!str.loopBaked) throw Error('strings loop not baked');
    if (harp.loopBaked) throw Error('harp should not be baked');
    const d = str.buf.getChannelData(0), sr = str.buf.sampleRate, a0 = Math.floor(str.loopStart * sr), b0 = Math.floor(str.loopEnd * sr);
    if (Math.abs(d[b0 - 1] - d[a0 - 1]) > 1e-6) throw Error('seam not continuous');
    return true;
  });
  await test('orchestral stage depth by family, toggle keeps output finite', async () => {
    const a = await import('./js/audio.js'), w = await import('./js/wav.js');
    const d = ['vln1', 'fl', 'cor', 'tp', 'timp', 'cin_pad'].map(i => a.stageDepthOf(i));
    if (!(d[0] < d[1] && d[1] < d[2] && d[2] < d[3] && d[3] < d[4] && d[5] === 0)) throw Error(JSON.stringify(d));
    a.setTrackStage('st', 'tp');
    const ev = [{ inst: 'tp', midi: 67, beat: 0, dur: 2, vel: 0.8, opts: { bus: 'st' } }];
    const on = w.measure(await a.renderOffline(ev, 120, 3, 44100, null, { mastering: [], raw: true }));
    a.setStage(false); const off = w.measure(await a.renderOffline(ev, 120, 3, 44100, null, { mastering: [], raw: true })); a.setStage(true);
    if (on.nonFinite || off.nonFinite || Math.abs(on.rms - off.rms) < 1e-6) throw Error('stage');
    return { on: on.rms, off: off.rms };
  });
  await test('shimmer, transient and gate effects render finite audio; gate follows the bar', async () => {
    const a = await import('./js/audio.js'), w = await import('./js/wav.js'), fx = await import('./js/fxrack.js');
    const ev = [{ inst: 'cin_pad', midi: 60, beat: 0, dur: 8, vel: 0.8, opts: { bus: 'fx' } }, { inst: 'timp', midi: 43, beat: 0, dur: 1, vel: 0.9, opts: { bus: 'fx' } }];
    const out = {};
    for (const type of ['shimmer', 'transient', 'gate']) {
      a.setTrackFx('fx', [{ id: 'x', type, on: true, params: fx.defaultParams(type) }]);
      const b = await a.renderOffline(ev, 120, 8, 44100, null, { mastering: [], raw: true }), m = w.measure(b);
      if (m.nonFinite || !m.peak || m.peak >= 1) throw Error(type + ' ' + JSON.stringify(m));
      out[type] = m;
      if (type === 'gate') {
        // croches à 120 bpm : ouvert 0,05–0,14 s après chaque croche, fermé ensuite
        const d = b.getChannelData(0), r = (t0, t1) => { let s = 0; const i0 = Math.round(t0 * 44100), i1 = Math.round(t1 * 44100); for (let i = i0; i < i1; i++) s += d[i] * d[i]; return Math.sqrt(s / (i1 - i0)); };
        const open = r(2.07, 2.12), closed = r(2.2, 2.27);
        if (!(open > closed * 3)) throw Error('gate phase ' + open + ' / ' + closed);
      }
    }
    a.setTrackFx('fx', []);
    return out;
  });
  // 3.16.1 : un nouveau projet est vierge ; les contrôles d'interface utilisent le morceau de démonstration
  await p.evaluate(async () => { const st = await import('./js/state.js'), sg = await import('./js/daw/song.js'); st.update(pr => { pr.song = sg.songFromProject(pr); }); });
  await p.waitForTimeout(800);
  await ui('track sheet offers legato modes and stores them', async () => {
    await p.getByText('Réglages de la piste', { exact: true }).click(); await p.waitForTimeout(600);
    await p.getByText('Portamento', { exact: true }).click(); await p.waitForTimeout(200);
    const nulls = await p.evaluate(() => [...document.querySelectorAll('.sheet')].some(s => s.innerText.split('\n').some(l => l.trim() === 'null')));
    await p.keyboard.press('Escape'); await p.locator('.sheet-close, [aria-label="Fermer"]').first().click({ timeout: 800 }).catch(() => {}); await p.waitForTimeout(400);
    const v = await p.evaluate(async () => (await import('./js/state.js')).state.project.song.tracks[0].legato);
    if (v !== 'port') throw Error('legato ' + v);
    if (nulls) throw Error('"null" printed in the sheet');
    const ev = await p.evaluate(async () => { const s = await import('./js/state.js'), sg = await import('./js/daw/song.js'); return sg.songEvents(s.state.project.song).filter(e => e.opts.bus === s.state.project.song.tracks[0].id).map(e => e.opts.legato); });
    if (!ev.length || ev.some(x => x !== 'port')) throw Error('events ' + JSON.stringify(ev.slice(0, 4)));
    return v;
  });
  await ui('tap tempo and Italian tempo terms', async () => {
    await p.evaluate(async () => { const s = await import('./js/state.js'); s.update(pr => { pr.bpm = 80; }); });
    await p.locator('button', { hasText: '80' }).first().click(); await p.waitForTimeout(500);
    if (!await p.locator('.tap-tempo').count()) throw Error('tempo sheet');
    for (let i = 0; i < 5; i++) { await p.locator('.tap-tempo').click(); await p.waitForTimeout(600); }
    const tapped = await p.evaluate(async () => (await import('./js/state.js')).state.project.bpm);
    await p.locator('.tempo-terms .chip', { hasText: 'Adagio' }).click(); await p.waitForTimeout(300);
    const adagio = await p.evaluate(async () => (await import('./js/state.js')).state.project.bpm);
    await p.keyboard.press('Escape'); await p.locator('.sheet-close, [aria-label="Fermer"]').first().click({ timeout: 800 }).catch(() => {}); await p.waitForTimeout(400);
    if (tapped < 70 || tapped > 120) throw Error('tapped ' + tapped);
    if (adagio !== 66) throw Error('adagio ' + adagio);
    return { tapped, adagio };
  });
  await ui('double a clip on another instrument, an octave higher', async () => {
    await p.locator('.clip').first().click(); await p.waitForTimeout(300);
    const before = await p.evaluate(async () => { const s = (await import('./js/state.js')).state.project.song; const t = s.tracks.find(t => t.inst === 'fl'); return t.clips.length; });
    await p.getByText('Doubler sur…', { exact: true }).click(); await p.waitForTimeout(400);
    await p.locator('.sheet .chip', { hasText: 'Flûte' }).first().click(); await p.waitForTimeout(300);
    await p.locator('.sheet button', { hasText: /^Doubler$/ }).click(); await p.waitForTimeout(500);
    const r = await p.evaluate(async () => { const s = (await import('./js/state.js')).state.project.song, i = (await import('./js/instruments.js')).inst('fl'); const t = s.tracks.find(t => t.inst === 'fl'); const c = t.clips.find(c => /doublure/.test(c.name)); return { n: t.clips.length, inRange: c && c.notes.every(n => n.m >= i.range[0] && n.m <= i.range[1]), count: c && c.notes.length }; });
    if (r.n !== before + 1 || !r.inRange || !r.count) throw Error(JSON.stringify(r));
    return r;
  });
  await ui('piano roll fills the screen for a short clip', async () => {
    await p.locator('.clip').first().dblclick(); await p.waitForTimeout(1200);
    const r = await p.evaluate(() => { const g = document.querySelector('.pr-grid'); return { grid: g ? g.getBoundingClientRect().right : 0, view: innerWidth }; });
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    if (r.grid < r.view * 0.85) throw Error(JSON.stringify(r));
    return r;
  });
  report.pass = report.tests.filter(t => t.pass).length; report.fail = report.tests.length - report.pass;
  fs.mkdirSync(path.join(root, 'reports'), { recursive: true });
  fs.writeFileSync(path.join(root, 'reports/v316-browser.json'), JSON.stringify(report, null, 2));
  console.log(report.pass + ' / ' + report.tests.length + ' réussis' + (report.errors.length ? ' · erreurs de page : ' + report.errors.join(' | ') : ''));
  await browser.close(); server.close();
  process.exit(report.fail || report.errors.length ? 1 : 0);
})().catch(e => { console.error(e); server.close(); process.exit(1); });


