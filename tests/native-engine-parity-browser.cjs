// 3.27.0 : parité du moteur natif avec Chromium. Chaque cas construit le même graphe deux fois : dans un
// OfflineAudioContext (référence) et dans un NativeAudioContext qui enregistre ses commandes ; le journal est rendu
// par tools/native-engine/pwa-render (même code C++ que sur la tablette), puis les deux sorties sont comparées.
// Usage : PWA_RENDER=<chemin de pwa-render> node tests/native-engine-parity-browser.cjs [filtre]
const fs = require('fs'), path = require('path'), http = require('http'), os = require('os'), cp = require('child_process');
const pw = process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES ? process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES + '/playwright' : 'playwright';
const { chromium } = require(pw);
const root = path.resolve(__dirname, '..'), www = path.join(root, 'app/src/main/assets/www');
const RENDER = process.env.PWA_RENDER || path.join(root, 'build/native-engine/pwa-render');
const SR = 48000;
const only = process.argv[2] || '';
const cases_adhoc = process.env.ADHOC && { name: 'ad hoc', seconds: +(process.env.SECONDS || 1), limit: -50, build: process.env.ADHOC };

// Chaque cas : { name, seconds, limit (dB d'écart toléré), build: source d'une fonction (ctx, out) }
// Les données doivent être déterministes (pas de Math.random).
const prelude = `
  const lcg = (seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2147483648 - 1; })(12345);
  const noise = (ctx, ch, len, sr = ctx.sampleRate) => { const b = ctx.createBuffer(ch, len, sr); for (let c = 0; c < ch; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = lcg() * 0.5; } return b; };
  const tone = (ctx, f, len, sr = ctx.sampleRate) => { const b = ctx.createBuffer(1, len, sr); const d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = 0.6 * Math.sin(2 * Math.PI * f * i / sr) + 0.2 * Math.sin(2 * Math.PI * 3.1 * f * i / sr); return b; };
`;
const cases0 = [
  { name: 'gain : setValue, rampes linéaire et exponentielle, cible, courbe', seconds: 1, build: `(ctx, out) => {
      const o = ctx.createOscillator(); o.frequency.value = 220; const g = ctx.createGain();
      g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(0.8, 0.1003); g.gain.exponentialRampToValueAtTime(0.05, 0.3);
      g.gain.setValueAtTime(0.5, 0.31); g.gain.setTargetAtTime(0, 0.4, 0.05);
      g.gain.setValueCurveAtTime(new Float32Array([0, 0.9, 0.2, 0.7]), 0.6, 0.2); g.gain.linearRampToValueAtTime(0.1, 0.95);
      o.connect(g); g.connect(out); o.start(0.0021); o.stop(0.97); } ` },
  { name: 'gain : cancelScheduledValues et cancelAndHoldAtTime', seconds: 1, build: `(ctx, out) => {
      const o = ctx.createOscillator(); o.frequency.value = 330; const g = ctx.createGain(), g2 = ctx.createGain();
      g.gain.setValueAtTime(1, 0); g.gain.linearRampToValueAtTime(0, 0.8); g.gain.cancelAndHoldAtTime(0.4);
      g2.gain.setValueAtTime(0.2, 0); g2.gain.setTargetAtTime(1, 0.1, 0.2); g2.gain.cancelAndHoldAtTime(0.5); g2.gain.linearRampToValueAtTime(0.3, 0.7);
      const g3 = ctx.createGain(); g3.gain.setValueAtTime(0.5, 0); g3.gain.exponentialRampToValueAtTime(1, 0.6); g3.gain.cancelScheduledValues(0.3);
      o.connect(g); g.connect(g2); g2.connect(g3); g3.connect(out); o.start(0); } ` },
  { name: 'tampon : vitesse, désaccord, départ entre deux trames, décalage, arrêt', seconds: 1, build: `(ctx, out) => {
      const s = ctx.createBufferSource(); s.buffer = noise(ctx, 2, 30000); s.playbackRate.value = 1.37; s.detune.value = -40;
      s.connect(out); s.start(0.01234, 0.05); s.stop(0.6);
      const s2 = ctx.createBufferSource(); s2.buffer = tone(ctx, 440, 20000); s2.connect(out); s2.start(0.5); } ` },
  { name: 'tampon : boucle (loopStart, loopEnd) et vitesse < 1', seconds: 1.2, build: `(ctx, out) => {
      const s = ctx.createBufferSource(); s.buffer = tone(ctx, 300, 24000); s.loop = true; s.loopStart = 0.1; s.loopEnd = 0.3;
      s.playbackRate.value = 0.83; s.connect(out); s.start(0, 0.05); s.stop(1.1); } ` },
  { name: 'tampon : fréquence du tampon différente (44,1 kHz)', seconds: 1, build: `(ctx, out) => {
      const s = ctx.createBufferSource(); s.buffer = tone(ctx, 500, 30000, 44100); s.connect(out); s.start(0.003); } ` },
  { name: 'biquad : les 8 types, réglages fixes', seconds: 0.5, build: `(ctx, out) => {
      const src = ctx.createBufferSource(); src.buffer = noise(ctx, 1, 24000); src.start(0);
      const types = ['lowpass','highpass','bandpass','lowshelf','highshelf','peaking','notch','allpass'];
      types.forEach((t, i) => { const f = ctx.createBiquadFilter(); f.type = t; f.frequency.value = 300 + i * 900; f.Q.value = 0.5 + i * 0.7; f.gain.value = -6 + i * 2.5;
        const g = ctx.createGain(); g.gain.value = 0.3; src.connect(f); f.connect(g); g.connect(out); }); } ` },
  { name: 'biquad : fréquence automatisée (a-rate) et en k-rate', seconds: 1, build: `(ctx, out) => {
      const src = ctx.createBufferSource(); src.buffer = noise(ctx, 2, 48000); src.start(0);
      const f = ctx.createBiquadFilter(); f.frequency.setValueAtTime(200, 0); f.frequency.exponentialRampToValueAtTime(8000, 0.9); f.Q.value = 4;
      const k = ctx.createBiquadFilter(); k.type = 'peaking'; k.gain.value = 9; k.frequency.automationRate = 'k-rate'; k.frequency.setValueAtTime(5000, 0); k.frequency.linearRampToValueAtTime(500, 0.9);
      src.connect(f); f.connect(k); k.connect(out); } ` },
  { name: 'panoramique : mono et stéréo, automation', seconds: 1, build: `(ctx, out) => {
      const m = ctx.createBufferSource(); m.buffer = tone(ctx, 440, 48000); const p = ctx.createStereoPanner(); p.pan.setValueAtTime(-1, 0); p.pan.linearRampToValueAtTime(1, 0.9);
      m.connect(p); p.connect(out); m.start(0);
      const s = ctx.createBufferSource(); s.buffer = noise(ctx, 2, 48000); const p2 = ctx.createStereoPanner(); p2.pan.value = 0.4; const g = ctx.createGain(); g.gain.value = 0.3;
      s.connect(p2); p2.connect(g); g.connect(out); s.start(0); } ` },
  { name: 'automation : rampe linéaire seule', seconds: 0.2, build: `(ctx, out) => { const c = ctx.createConstantSource(); c.offset.setValueAtTime(0, 0); c.offset.linearRampToValueAtTime(1, 0.1); c.connect(out); c.start(0); }` },
  { name: 'automation : rampe exponentielle seule', seconds: 0.2, build: `(ctx, out) => { const c = ctx.createConstantSource(); c.offset.setValueAtTime(0.01, 0); c.offset.exponentialRampToValueAtTime(1, 0.1); c.connect(out); c.start(0); }` },
  { name: 'automation : cible', seconds: 0.3, build: `(ctx, out) => { const c = ctx.createConstantSource(); c.offset.setValueAtTime(1, 0); c.offset.setTargetAtTime(0, 0.05, 0.03); c.connect(out); c.start(0); }` },
  { name: 'automation : courbe', seconds: 0.3, build: `(ctx, out) => { const c = ctx.createConstantSource(); c.offset.setValueCurveAtTime(new Float32Array([0, 1, 0.3]), 0.02, 0.1); c.connect(out); c.start(0); }` },
  { name: 'annulation : cancelAndHold pendant une rampe linéaire', seconds: 0.9, build: `(ctx, out) => { const c = ctx.createConstantSource(); c.offset.setValueAtTime(1, 0); c.offset.linearRampToValueAtTime(0, 0.8); c.offset.cancelAndHoldAtTime(0.4); c.connect(out); c.start(0); }` },
  { name: 'annulation : cancelAndHold pendant une cible puis rampe', seconds: 0.9, build: `(ctx, out) => { const c = ctx.createConstantSource(); c.offset.setValueAtTime(0.2, 0); c.offset.setTargetAtTime(1, 0.1, 0.2); c.offset.cancelAndHoldAtTime(0.5); c.offset.linearRampToValueAtTime(0.3, 0.7); c.connect(out); c.start(0); }` },
  { name: 'annulation : cancelScheduledValues d\'une rampe exponentielle', seconds: 0.9, build: `(ctx, out) => { const c = ctx.createConstantSource(); c.offset.setValueAtTime(0.5, 0); c.offset.exponentialRampToValueAtTime(1, 0.6); c.offset.cancelScheduledValues(0.3); c.connect(out); c.start(0); }` },
  { name: 'annulation : cancelAndHold pendant une cible puis rampe exponentielle', seconds: 0.9, build: `(ctx, out) => { const c = ctx.createConstantSource(); c.offset.setValueAtTime(0.2, 0); c.offset.setTargetAtTime(1, 0.1, 0.2); c.offset.cancelAndHoldAtTime(0.5); c.offset.exponentialRampToValueAtTime(0.3, 0.7); c.connect(out); c.start(0); }` },
  { name: 'annulation : cancelAndHold pendant une cible puis nouvelle cible', seconds: 0.9, build: `(ctx, out) => { const c = ctx.createConstantSource(); c.offset.setValueAtTime(0.2, 0); c.offset.setTargetAtTime(1, 0.1, 0.2); c.offset.cancelAndHoldAtTime(0.5); c.offset.setTargetAtTime(0, 0.6, 0.05); c.connect(out); c.start(0); }` },
  { name: 'annulation : cancelAndHold pendant une courbe puis rampe', seconds: 0.9, build: `(ctx, out) => { const c = ctx.createConstantSource(); c.offset.setValueCurveAtTime(new Float32Array([0, 1, 0.5]), 0.1, 0.6); c.offset.cancelAndHoldAtTime(0.5); c.offset.linearRampToValueAtTime(0.3, 0.7); c.connect(out); c.start(0); }` },
  { name: 'annulation : cancelAndHold après setValue puis rampe', seconds: 0.9, build: `(ctx, out) => { const c = ctx.createConstantSource(); c.offset.setValueAtTime(0.4, 0.1); c.offset.cancelAndHoldAtTime(0.3); c.offset.linearRampToValueAtTime(1, 0.6); c.connect(out); c.start(0); }` },
  { name: 'annulation : cancelAndHold avant le début d\'une cible', seconds: 0.9, build: `(ctx, out) => { const c = ctx.createConstantSource(); c.offset.setValueAtTime(0.2, 0); c.offset.setTargetAtTime(1, 0.6, 0.2); c.offset.cancelAndHoldAtTime(0.5); c.offset.linearRampToValueAtTime(0.3, 0.7); c.connect(out); c.start(0); }` },
  { name: 'source démarrée tard : automation figée avant le départ (rampes, cible)', seconds: 1, build: `(ctx, out) => {
      const a = ctx.createConstantSource(); a.offset.setValueAtTime(0, 0); a.offset.linearRampToValueAtTime(1, 0.9); a.connect(out); a.start(0.5);
      const b = ctx.createConstantSource(); b.offset.setValueAtTime(1, 0); b.offset.setTargetAtTime(0, 0.1, 0.2); b.connect(out); b.start(0.3);
      const o = ctx.createOscillator(); o.frequency.setValueAtTime(220, 0); o.frequency.exponentialRampToValueAtTime(2700, 0.9); o.connect(out); o.start(0.01); o.stop(0.95);
      const s = ctx.createBufferSource(); s.buffer = tone(ctx, 300, 48000); s.playbackRate.setValueAtTime(1, 0); s.playbackRate.linearRampToValueAtTime(2, 0.8); s.connect(out); s.start(0.4); } ` },
  { name: 'oscillateur : glissando exponentiel', seconds: 0.5, build: `(ctx, out) => { const o = ctx.createOscillator(); o.frequency.setValueAtTime(110, 0); o.frequency.exponentialRampToValueAtTime(2000, 0.45); o.connect(out); o.start(0); }` },
  { name: 'oscillateur : arrêt programmé', seconds: 0.3, build: `(ctx, out) => { const o = ctx.createOscillator(); o.connect(out); o.start(0.0021); o.stop(0.2); }` },
  { name: 'oscillateur : scie 330 Hz', seconds: 0.2, limit: -50, build: `(ctx, out) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 330; o.connect(out); o.start(0); }` },
  { name: 'oscillateur : triangle 330 Hz', seconds: 0.2, limit: -50, build: `(ctx, out) => { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = 330; o.connect(out); o.start(0); }` },
  { name: 'oscillateur : forme personnalisée', seconds: 0.2, limit: -50, build: `(ctx, out) => { const w = ctx.createPeriodicWave(new Float32Array([0, 0.2, 0.1, 0.05]), new Float32Array([0, 1, 0.5, 0.25])); const c = ctx.createOscillator(); c.setPeriodicWave(w); c.frequency.value = 330; c.detune.value = 15; c.connect(out); c.start(0); }` },
  { name: 'oscillateur : carré en glissando', seconds: 0.5, limit: -50, build: `(ctx, out) => { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.setValueAtTime(220, 0); o.frequency.exponentialRampToValueAtTime(4000, 0.45); o.connect(out); o.start(0); }` },
  { name: 'oscillateur : sinus 440 Hz', seconds: 0.2, build: `(ctx, out) => { const o = ctx.createOscillator(); o.connect(out); o.start(0); }` },
  { name: 'oscillateur : carré 220 Hz', seconds: 0.2, limit: -50, build: `(ctx, out) => { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 220; o.connect(out); o.start(0); }` },
  { name: 'oscillateur : départ entre deux trames', seconds: 0.2, build: `(ctx, out) => { const o = ctx.createOscillator(); o.connect(out); o.start(0.01001); o.stop(0.1); }` },
  { name: 'oscillateurs : sinus, carré, scie, triangle, forme personnalisée, glissando', seconds: 1, limit: -50, build: `(ctx, out) => {
      ['sine','square','sawtooth','triangle'].forEach((t, i) => { const o = ctx.createOscillator(); o.type = t; o.frequency.setValueAtTime(110 * (i + 1), 0); o.frequency.exponentialRampToValueAtTime(2000 + i * 700, 0.9);
        const g = ctx.createGain(); g.gain.value = 0.15; o.connect(g); g.connect(out); o.start(i * 0.01); o.stop(0.95); });
      const w = ctx.createPeriodicWave(new Float32Array([0, 0.2, 0.1, 0.05]), new Float32Array([0, 1, 0.5, 0.25]));
      const c = ctx.createOscillator(); c.setPeriodicWave(w); c.frequency.value = 330; c.detune.value = 15; const g = ctx.createGain(); g.gain.value = 0.2; c.connect(g); g.connect(out); c.start(0); } ` },
  { name: 'retard : fixe, modulé par un oscillateur, boucle de réinjection', seconds: 1.5, build: `(ctx, out) => {
      const s = ctx.createBufferSource(); s.buffer = noise(ctx, 1, 4800); s.start(0.01);
      const d = ctx.createDelay(1); d.delayTime.value = 0.0123; s.connect(d); d.connect(out);
      const d2 = ctx.createDelay(0.1); d2.delayTime.value = 0.019; const lfo = ctx.createOscillator(); lfo.frequency.value = 5; const depth = ctx.createGain(); depth.gain.value = 0.004;
      lfo.connect(depth); depth.connect(d2.delayTime); lfo.start(0); s.connect(d2); d2.connect(out);
      const d3 = ctx.createDelay(2); d3.delayTime.value = 0.25; const fb = ctx.createGain(); fb.gain.value = 0.6; s.connect(d3); d3.connect(fb); fb.connect(d3); d3.connect(out); } ` },
  { name: 'canaux : séparation, fusion, mélange haut-parleurs et discret', seconds: 0.5, build: `(ctx, out) => {
      const s = ctx.createBufferSource(); s.buffer = noise(ctx, 2, 24000); s.start(0);
      const sp = ctx.createChannelSplitter(2), mg = ctx.createChannelMerger(2); s.connect(sp); sp.connect(mg, 0, 1); sp.connect(mg, 1, 0);
      const mono = ctx.createGain(); mono.channelCount = 1; mono.channelCountMode = 'explicit'; mono.channelInterpretation = 'speakers';
      mg.connect(mono); const g = ctx.createGain(); g.gain.value = 0.7; mono.connect(g); g.connect(out); mg.connect(out); } ` },
  { name: 'saturation (WaveShaper) : sans, ×2, ×4', seconds: 0.5, limit: -50, build: `(ctx, out) => {
      const s = ctx.createBufferSource(); s.buffer = tone(ctx, 1900, 24000); s.start(0);
      const curve = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(3 * x); }
      ['none','2x','4x'].forEach((o, i) => { const w = ctx.createWaveShaper(); w.curve = curve; w.oversample = o; const g = ctx.createGain(); g.gain.value = 0.3; s.connect(w); w.connect(g); g.connect(out); }); } ` },
  { name: 'compresseur : garde-fou de Pupitre et compression douce', seconds: 1.5, limit: -50, build: `(ctx, out) => {
      const s = ctx.createBufferSource(); s.buffer = tone(ctx, 220, 72000); s.start(0);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.2, 0); g.gain.setValueAtTime(2.5, 0.4); g.gain.setValueAtTime(0.5, 0.9); s.connect(g);
      const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.003; lim.release.value = 0.2;
      const trim = ctx.createGain(); trim.gain.value = 0.82; g.connect(lim); lim.connect(trim); trim.connect(out);
      const c2 = ctx.createDynamicsCompressor(); c2.threshold.value = -26; c2.ratio.value = 2.5; c2.knee.value = 12; c2.attack.value = 0.015; c2.release.value = 0.3; g.connect(c2); c2.connect(out); } ` },
  { name: 'convolution : réponse stéréo de 2 s (normalisée), mono non normalisée', seconds: 3, limit: -60, build: `(ctx, out) => {
      const ir = ctx.createBuffer(2, 96000, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = lcg() * Math.exp(-i / 18000); }
      const s = ctx.createBufferSource(); s.buffer = noise(ctx, 1, 6000); s.start(0.02);
      const cv = ctx.createConvolver(); cv.buffer = ir; s.connect(cv); cv.connect(out);
      const ir2 = ctx.createBuffer(1, 3000, ctx.sampleRate); const d2 = ir2.getChannelData(0); for (let i = 0; i < 3000; i++) d2[i] = lcg() * 0.02 * Math.exp(-i / 600);
      const cv2 = ctx.createConvolver(); cv2.normalize = false; cv2.buffer = ir2; s.connect(cv2); cv2.connect(out); } ` },
  { name: 'filtre IIR', seconds: 0.5, build: `(ctx, out) => {
      const s = ctx.createBufferSource(); s.buffer = noise(ctx, 1, 24000); s.start(0);
      const f = ctx.createIIRFilter([0.1, 0.2, 0.1], [1, -0.9, 0.3]); s.connect(f); f.connect(out); } ` },
  { name: 'modulation de paramètres : LFO vers gain et vers fréquence de filtre', seconds: 1, build: `(ctx, out) => {
      const s = ctx.createBufferSource(); s.buffer = noise(ctx, 1, 48000); s.start(0);
      const f = ctx.createBiquadFilter(); f.frequency.value = 1200; f.Q.value = 6; const lfo = ctx.createOscillator(); lfo.frequency.value = 3; const d = ctx.createGain(); d.gain.value = 800;
      lfo.connect(d); d.connect(f.frequency); const g = ctx.createGain(); g.gain.value = 0.5; const lfo2 = ctx.createOscillator(); lfo2.frequency.value = 7; const d2 = ctx.createGain(); d2.gain.value = 0.4;
      lfo2.connect(d2); d2.connect(g.gain); lfo.start(0); lfo2.start(0); s.connect(f); f.connect(g); g.connect(out);
      const cs = ctx.createConstantSource(); cs.offset.setValueAtTime(0.1, 0); cs.offset.linearRampToValueAtTime(-0.1, 0.8); cs.connect(out); cs.start(0.1); cs.stop(0.9); } ` },
  { name: 'haut-parleur de Pupitre (makeSpeaker) sur une note échantillonnée', seconds: 1, limit: -55, build: `(ctx, out) => {
      const bq = (type, f, q, g = 0) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = g; return b; };
      const input = ctx.createGain(), output = ctx.createGain();
      const hp1 = bq('highpass', 150, 0.54), hp2 = bq('highpass', 150, 1.31);
      const body = bq('peaking', 420, 0.8, 2.5), pres = bq('peaking', 3000, 1, -1), air = bq('highshelf', 9000, 0.7, 2);
      const lp = bq('lowpass', 160, 0.707), rect = ctx.createWaveShaper(), bh = bq('highpass', 190, 0.707), bl = bq('lowpass', 700, 0.707), hg = ctx.createGain();
      const cv = new Float32Array(1024); for (let i = 0; i < 1024; i++) cv[i] = Math.abs((i / 1023) * 2 - 1);
      rect.curve = cv; hg.gain.value = 0.9;
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -26; comp.ratio.value = 2.5; comp.knee.value = 12; comp.attack.value = 0.015; comp.release.value = 0.3;
      input.connect(hp1); hp1.connect(hp2); hp2.connect(body); body.connect(pres); pres.connect(air); air.connect(comp);
      input.connect(lp); lp.connect(rect); rect.connect(bh); bh.connect(bl); bl.connect(hg); hg.connect(comp); comp.connect(output); output.connect(out);
      const s = ctx.createBufferSource(); s.buffer = tone(ctx, 98, 48000); s.playbackRate.value = 1.1225;
      const v = ctx.createGain(); v.gain.value = 0; v.gain.setValueAtTime(0, 0.01); v.gain.linearRampToValueAtTime(0.7, 0.05); v.gain.setValueAtTime(0.7, 0.6); v.gain.setTargetAtTime(0, 0.6, 0.1);
      s.connect(v); v.connect(input); s.start(0.01); s.stop(0.95); } ` },
];

for(const type of ['meq','glue','delay','chorus','echo','mlimit']) cases0.push({name:'effet réel Pupitre : '+type,seconds:2,limit:-50,
 build:`async(ctx,out)=>{const {createEffect}=await import('/js/fxrack.js');const fx=createEffect(ctx,'${type}',{},{bpm:()=>120});const s=ctx.createBufferSource();s.buffer=tone(ctx,220,24000);s.connect(fx.input);fx.output.connect(out);s.start(0.01);}`});
cases0.push({name:'saturation : courbe non nulle sur entrée muette',seconds:0.2,limit:-100,build:'(ctx,out)=>{const w=ctx.createWaveShaper();w.curve=new Float32Array([1,0.1,0.1,1]);w.connect(out);}'});
cases0.push({name:'graphe réel Pupitre : synthèse, bus, finition et garde-fou',seconds:2,limit:-55,
 build:`async(ctx,out)=>{Math.random=()=>0.5;const a=await import('/js/audio.js?parity='+!!ctx.__native);const saved=window.AudioContext;window.AudioContext=function(){return ctx;};try{a.setNativeDsp(true);a.setEngine('synth');a.setSpeakerMode('off');a.setFinish(true);a.ensureAudio();a.setTrackTone('test',{low:1,mid:0,high:1,rev:0,dly:0});a.playNote('fl',60,0.1,0.4,0.6,{bus:'test'});a.playNote('cl',67,0.6,0.4,0.5,{bus:'test'});}finally{window.AudioContext=saved;}}`});

cases0.push({name:'retard stéréo : cible pendant le silence',seconds:1,limit:-70,
 build:'(ctx,out)=>{const s=ctx.createBufferSource();s.buffer=tone(ctx,440,24000);const p=ctx.createStereoPanner(),d=ctx.createDelay(.3);s.loop=true;d.delayTime.setTargetAtTime(.02,0,.03);s.connect(p);p.connect(d);d.connect(out);s.start(.1);}'});

const cases = process.env.ADHOC ? [cases_adhoc] : cases0;
function wav(f) { return fs.readFileSync(f); }
const server = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/parity.html') { r.setHeader('Content-Type', 'text/html'); return r.end('<body>parité moteur natif</body>'); }
  const file = path.join(www, u);
  r.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript' : 'application/octet-stream');
  fs.createReadStream(file).on('error', () => { r.statusCode = 404; r.end(); }).pipe(r);
});

(async () => {
  if (!fs.existsSync(RENDER)) { console.error('pwa-render introuvable : ' + RENDER); process.exit(2); }
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ args: ['--no-sandbox'], ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}) }), page = await b.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:' + server.address().port + '/parity.html');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pwa-parity-'));
  const results = [];
  let fails = 0;
  for (const c of cases) {
    if (only && !c.name.includes(only)) continue;
    const frames = Math.round(c.seconds * SR);
    const data = await page.evaluate(async ({ build, prelude, frames, SR }) => {
      const NA = await import('/js/native-audio.js');
      const mk = new Function('ctx', 'out', prelude + '\nreturn (' + build + ')(ctx, out);');
      const off = new OfflineAudioContext(2, frames, SR);
      off.resume=()=>Promise.resolve();
      Object.defineProperty(off,"audioWorklet",{value:undefined});
      await mk(off, off.destination);
      const rec = new NA.RecordingTransport(SR), nctx = new NA.NativeAudioContext({}, rec);
      await mk(nctx, nctx.destination);
      await Promise.resolve(); nctx._flush();
      const ref = await off.startRendering();
      const enc = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
      const L = ref.getChannelData(0), R = ref.getChannelData(1), both = new Float32Array(L.length * 2); both.set(L); both.set(R, L.length);
      return { log: enc(rec.log()), ref: enc(new Uint8Array(both.buffer)) };
    }, { build: c.build, prelude, frames, SR });
    const logFile = path.join(tmp, 'case.bin'), outFile = path.join(tmp, 'case.f32');
    fs.writeFileSync(logFile, Buffer.from(data.log, 'base64'));
    cp.execFileSync(RENDER, [logFile, String(frames), outFile, String(SR)], { stdio: ['ignore', 'ignore', 'pipe'] });
    const refBuf = Buffer.from(data.ref, 'base64'), ref = new Float32Array(refBuf.buffer, refBuf.byteOffset, refBuf.length / 4);
    const outBuf = fs.readFileSync(outFile), got = new Float32Array(outBuf.buffer, outBuf.byteOffset, outBuf.length / 4);
    if (process.env.PWA_DUMP_PREFIX && c.name.includes(process.env.PWA_DUMP_CASE || '')) {
      fs.writeFileSync(process.env.PWA_DUMP_PREFIX+'-ref.f32',refBuf);
      fs.writeFileSync(process.env.PWA_DUMP_PREFIX+'-native.f32',outBuf);
      fs.writeFileSync(process.env.PWA_DUMP_PREFIX+'-log.bin',Buffer.from(data.log,'base64'));
    }
    let se = 0, sr = 0, peak = 0, at = 0;
    for (let i = 0; i < ref.length; i++) { const d = got[i] - ref[i]; se += d * d; sr += ref[i] * ref[i]; if (Math.abs(d) > peak) { peak = Math.abs(d); at = i; } }
    const db = 10 * Math.log10(Math.max(se, 1e-30) / Math.max(sr, 1e-30));
    const limit = c.limit ?? -70;
    const pass = db <= limit && Number.isFinite(db) && sr > 1e-6;
    if (sr <= 1e-6) console.log('  référence muette');
    if (process.env.DUMP) {
      const from = process.env.DUMP_AT ? +process.env.DUMP_AT : Math.max(0, at - 6);
      for (let i = from; i < from + 12; i++) console.log(`  ${i % frames}: réf ${ref[i].toFixed(6)}  natif ${got[i].toFixed(6)}`);
      let first = -1; for (let i = 0; i < frames; i++) if (ref[i] !== 0) { first = i; break; }
      let firstN = -1; for (let i = 0; i < frames; i++) if (got[i] !== 0) { firstN = i; break; }
      console.log('  premier non nul : réf', first, 'natif', firstN);
      let pr = 0, pn = 0; for (let i = 1; i < frames; i++) { if (Math.abs(ref[i]) > Math.abs(ref[pr])) pr = i; if (Math.abs(got[i]) > Math.abs(got[pn])) pn = i; }
      console.log('  crête : réf', pr, ref[pr].toFixed(5), 'natif', pn, got[pn].toFixed(5));
    }
    if (!pass) fails++;
    const ch = at >= frames ? 'D' : 'G', fr = at % frames;
    results.push({ name: c.name, db: Math.round(db * 10) / 10, limit, peak: +peak.toExponential(2), at: `${ch}${fr}`, pass });
    console.log(`${pass ? 'OK   ' : 'ÉCART'} ${db.toFixed(1).padStart(7)} dB (seuil ${limit}) crête ${peak.toExponential(2)} à ${ch} ${fr}  — ${c.name}`);
  }
  await b.close(); server.close();
  if (errors.length) console.log('Erreurs de page :', errors);
  fs.writeFileSync(process.env.PWA_RESULTS || path.join(tmp, 'results.json'), JSON.stringify({sampleRate:SR,chromium:b.version(),results}, null, 2));
  console.log(`${results.length - fails}/${results.length} cas dans le seuil`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });


