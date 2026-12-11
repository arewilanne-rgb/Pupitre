// 3.29.27 : séquenceur à longue avance du moteur natif (pont natif simulé, sons intégrés de l'appli).
//  - au premier plan : avance courte (≤ 1 s) comme en 3.29.25 ;
//  - appli masquée : les notes sont confiées au moteur 6 s à l'avance (aucun trou si l'interface dort) ;
//  - modification de la partition pendant ce temps : les notes confiées au-delà de 0,5 s sont reprises avec la nouvelle ;
//  - changement de tempo : idem ; arrêt : plus aucune note ni clic en attente.
const fs = require('fs'), path = require('path'), http = require('http');
const { chromium } = require((process.env.NM || '/opt/node22/lib/node_modules') + '/playwright');
const root = path.resolve(__dirname, '..'), www = path.join(root, 'app/src/main/assets/www');
const types = { '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm' };
const server = http.createServer((q, r) => {
  const n = decodeURIComponent(q.url.split('?')[0]);
  if (n === '/test.html') { r.setHeader('Content-Type', 'text/html'); return r.end('<body>sequencer 3.29.27</body>'); }
  r.setHeader('Content-Type', types[path.extname(n)] || 'application/octet-stream');
  fs.createReadStream(path.join(www, n)).on('error', () => { r.statusCode = 404; r.end(); }).pipe(r);
});
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage(); const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto('http://127.0.0.1:' + server.address().port + '/test.html');
  const r = await p.evaluate(async () => {
    const start = performance.now(), caps = 'voice,meters,sleep';
    window.PupitreEngine = {
      engineAvailable: () => true,
      engineStart: () => JSON.stringify({ ok: true, sampleRate: 48000, buffer: 768, frames: 0, caps }),
      engineSubmit: () => '',
      engineState: () => JSON.stringify({ ok: true, frames: Math.floor((performance.now() - start) * 48 / 128) * 128, ended: [], xruns: 0, caps }),
      engineNow: () => performance.now() * 1e6, engineAnalyser: () => '', engineCapture: () => '', engineSuspend() {}, engineStop() {},
    };
    const a = await import('/js/audio.js'), s = await import('/js/samples.js');
    a.setEngine('hd'); a.setNativeGraph(true); await s.loadManifest();
    const c = a.ensureAudio(); if (!c.__native) throw Error('native context expected');
    const make = shift => Array.from({ length: 64 }, (_, i) => ({ inst: 'piano', midi: 60 + (i % 8) + shift, beat: i * 0.25, dur: 0.2, vel: 0.6, opts: { bus: 'seq' } })).concat(Array.from({ length: 16 }, (_, i) => ({ click: true, accent: i % 4 === 0, beat: i })));
    await a.preload(make(0).filter(e => !e.click).concat(make(12).filter(e => !e.click)), 20000);
    for (let i = 0; i < 80 && c.healthStats().transfers.pending; i++) await new Promise(r => setTimeout(r, 25));
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const far = () => { const now = c.currentTime; return a.transportVoicesForTest().filter(v => v.at > now + 1.2); };
    a.transport.play(make(0), { bpm: 120, length: 16, loop: false });
    await wait(400);
    const visible = { far: far().length, ahead: a.sequencerInfo().aheadS };
    a.setPageHiddenForTest(true); a.transport.tick(); await wait(50);
    const hidden = { far: far().length, ahead: a.sequencerInfo().aheadS, maxAhead: a.sequencerInfo().maxAheadS };
    const before = a.sequencerInfo().cancelled;
    a.transport.swap(make(12), 16); a.transport.tick();
    const now = c.currentTime, after = a.transportVoicesForTest().filter(v => v.at > now + 0.55);
    const swap = { cancelled: a.sequencerInfo().cancelled - before, oldLeft: after.filter(v => v.midi < 72).length, newScheduled: after.filter(v => v.midi >= 72).length };
    const r0 = a.sequencerInfo().rewinds;
    a.transport.setBpm(90); a.transport.tick();
    const tempo = { rewinds: a.sequencerInfo().rewinds - r0, far: far().length };
    a.transport.stop(false);
    const stopped = { pending: a.transportVoicesForTest().filter(v => v.at > c.currentTime).length };
    a.setPageHiddenForTest(false);
    return { visible, hidden, swap, tempo, stopped, info: a.sequencerInfo() };
  });
  console.log(JSON.stringify(r, null, 1));
  const ok = r.visible.far === 0 && r.visible.ahead < 1.3 && r.hidden.ahead >= 6 && r.hidden.far >= 20 && r.swap.cancelled >= 20 && r.swap.oldLeft === 0 && r.swap.newScheduled >= 20 && r.tempo.rewinds === 1 && r.tempo.far >= 10 && r.stopped.pending === 0 && !errors.length;
  fs.mkdirSync(path.join(root, 'reports/3.29.27'), { recursive: true }); fs.writeFileSync(path.join(root, 'reports/3.29.27/sequencer-32927-browser.json'), JSON.stringify({ ...r, errors }, null, 1));
  console.log(errors.length ? 'errors ' + JSON.stringify(errors) : '', ok ? 'PASS séquenceur à longue avance' : 'FAIL séquenceur à longue avance');
  await b.close(); server.close(); process.exit(ok ? 0 : 1);
})().catch(e => { console.log('FAIL', e.stack); process.exit(1); });


