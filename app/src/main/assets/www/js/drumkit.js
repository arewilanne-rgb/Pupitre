// Batterie synthétisée (3.17) : un kit complet sans échantillon, pour le rock, le trip-hop, le folk-rock et les
// musiques de jeu. Une touche blanche par son, comme les autres percussions à plusieurs sons de Pupitre :
// Do grosse caisse, Ré caisse claire, Mi charleston fermé, Fa charleston ouvert, Sol tom grave, La tom aigu,
// Si cymbale crash (dans toutes les octaves). Vélocité : volume et brillance.
export const KIT_HITS = ['Grosse caisse', 'Caisse claire', 'Charleston fermé', 'Charleston ouvert', 'Tom grave', 'Tom aigu', 'Crash'];
const WHITE_INDEX = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
const noiseBufs = new WeakMap();
function noise(ctx) {
  let b = noiseBufs.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = b.getChannelData(0); let s = 0x2545f491;
    for (let i = 0; i < d.length; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; d[i] = (s >>> 0) / 2147483648 - 1; }
    noiseBufs.set(ctx, b);
  }
  return b;
}
export function kitSynth(ctx, v, midi, t, dur, vel) {
  const hit = WHITE_INDEX[((midi % 12) + 12) % 12], sources = [], cleanup = [], lvl = 0.55 * Math.pow(vel, 1.25);
  const out = ctx.createGain(); out.connect(v.out); cleanup.push(out);
  const env = (g, peak, attack, decay, at = t) => { g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(peak, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay); return at + attack + decay; };
  const filt = (type, f, q = 0.7) => { const x = ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; cleanup.push(x); return x; };
  const nz = (dest, at = t) => { const s = ctx.createBufferSource(); s.buffer = noise(ctx); s.loop = true; s.connect(dest); s.start(at, Math.random()); sources.push(s); return s; };
  const osc = (type, f0, f1, time, dest) => { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + time); o.connect(dest); o.start(t); sources.push(o); return o; };
  let end = t + 0.5;
  if (hit === 0) { // grosse caisse : sinus qui tombe + clic
    const g = ctx.createGain(); cleanup.push(g); g.connect(out);
    osc('sine', 150, 46, 0.11, g); end = env(g, lvl * 1.6, 0.002, 0.42);
    const c = ctx.createGain(), hp = filt('highpass', 2500); cleanup.push(c); hp.connect(c); c.connect(out); nz(hp); env(c, lvl * 0.35 * vel, 0.001, 0.012);
  } else if (hit === 1) { // caisse claire : timbre + peau
    const g = ctx.createGain(), bp = filt('bandpass', 1900, 0.8), hp = filt('highpass', 700); cleanup.push(g); bp.connect(hp); hp.connect(g); g.connect(out); nz(bp);
    end = env(g, lvl * 1.1, 0.001, 0.16 + 0.08 * vel);
    const b = ctx.createGain(); cleanup.push(b); b.connect(out); osc('triangle', 210, 160, 0.06, b); env(b, lvl * 0.7, 0.001, 0.09);
  } else if (hit === 2 || hit === 3) { // charleston
    const g = ctx.createGain(), hp = filt('highpass', 7000), pk = filt('peaking', 10000, 1); pk.gain.value = 6; cleanup.push(g);
    hp.connect(pk); pk.connect(g); g.connect(out); nz(hp);
    end = env(g, lvl * (hit === 2 ? 0.55 : 0.5), 0.001, hit === 2 ? 0.045 + 0.02 * vel : Math.min(0.9, Math.max(0.3, dur)));
  } else if (hit === 4 || hit === 5) { // toms
    const f = hit === 4 ? 98 : 150, g = ctx.createGain(); cleanup.push(g); g.connect(out);
    osc('sine', f * 1.5, f, 0.08, g); end = env(g, lvl * 1.2, 0.002, hit === 4 ? 0.5 : 0.36);
    const n = ctx.createGain(), bp = filt('bandpass', f * 6, 1.2); cleanup.push(n); bp.connect(n); n.connect(out); nz(bp); env(n, lvl * 0.25, 0.001, 0.05);
  } else { // crash : souffle aigu + métal inharmonique
    const g = ctx.createGain(), hp = filt('highpass', 4200); cleanup.push(g); hp.connect(g); g.connect(out); nz(hp);
    end = env(g, lvl * 0.55, 0.002, 1.4 + 0.6 * vel);
    const m = ctx.createGain(), mh = filt('highpass', 6000); cleanup.push(m); mh.connect(m); m.connect(out);
    [263, 400, 421, 474, 587, 845].forEach(f => osc('square', f * 3.1, 0, 0, mh)); env(m, lvl * 0.06, 0.002, 0.9);
  }
  v.cleanup = cleanup;
  return { sources, end };
}


