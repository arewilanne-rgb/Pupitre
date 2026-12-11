// Mastering : mesures (volume intégré LUFS, crête vraie, équilibre grave / aigu) sur un rendu du morceau,
// presets de chaîne et mastering automatique (analyse → chaîne proposée → vérification → ajustement du limiteur).
import { defaultParams } from '../fxrack.js';
import { uid } from './song.js';

// Cibles de volume (LUFS intégrés). La crête vraie reste sous −1 dBTP dans tous les cas.
export const TARGETS = [
  { value: -14, label: 'Streaming', aide: 'Spotify, YouTube, Deezer : le volume de référence (−14 LUFS)' },
  { value: -18, label: 'Nuancé', aide: 'Orchestre et musique de film : garde les pianissimos et les grands tutti (−18 LUFS)' },
  { value: -10, label: 'Puissant', aide: 'Très fort, pour l\'épique, le rock ou l\'électro (−10 LUFS) : moins de nuances' },
];

const fx = (type, p = {}) => ({ id: uid('fx'), type, on: true, params: { ...defaultParams(type), ...p } });

// Presets : une chaîne complète, dans l'ordre conseillé
export const MASTER_PRESETS = [
  { id: 'orchestre', nom: 'Orchestre naturel', aide: 'Transparent : un peu de colle, de l\'air, du volume sans toucher aux nuances',
    chain: () => [fx('meq', { cut: 25, mud: -0.5, air: 1 }), fx('glue', { threshold: -14, ratio: '1,5:1', attack: '30 ms', release: '0,6 s', makeup: 0.5 }), fx('imager', { width: 1.05, mono: 100 }), fx('mlimit', { gain: 3, ceiling: -1, release: 'lent' })] },
  { id: 'film', nom: 'Film épique', aide: 'Grave profond, cuivres présents, grand espace : bandes-annonces, batailles',
    chain: () => [fx('meq', { cut: 28, low: 1.5, mud: -1.5, presence: 0.5, air: 1.5 }), fx('mbcomp', { threshold: -22, ratio: 2, xlow: 180, xhigh: 4500 }), fx('glue', { threshold: -12, ratio: '2:1', attack: '30 ms', release: '0,3 s', makeup: 1 }), fx('exciter', { freq: 6000, drive: 0.4, mix: 0.2 }), fx('imager', { width: 1.15, mono: 130 }), fx('mlimit', { gain: 6, ceiling: -1, release: 'auto' })] },
  { id: 'piano', nom: 'Piano et musique douce', aide: 'Le plus léger possible : clarté et volume, aucune couleur ajoutée',
    chain: () => [fx('meq', { cut: 22, mud: -1, air: 1 }), fx('glue', { threshold: -10, ratio: '1,5:1', attack: '30 ms', release: '1,2 s', makeup: 0 }), fx('mlimit', { gain: 2, ceiling: -1, release: 'lent' })] },
  { id: 'chaleur', nom: 'Chaleur analogique', aide: 'Passage sur bande et compresseur de console : son rond, vintage',
    chain: () => [fx('meq', { cut: 25, tilt: -0.5 }), fx('tape', { drive: 0.35, warmth: 0.6 }), fx('glue', { threshold: -14, ratio: '2:1', attack: '10 ms', release: '0,3 s', makeup: 1.5 }), fx('imager', { width: 1, mono: 120 }), fx('mlimit', { gain: 4, ceiling: -1 })] },
  { id: 'fort', nom: 'Fort et moderne', aide: 'Pop, rock, électro : compact, brillant et très présent',
    chain: () => [fx('meq', { cut: 30, low: 1, mud: -2, presence: 1, air: 2 }), fx('mbcomp', { threshold: -24, ratio: 3, xlow: 150, xhigh: 3500 }), fx('glue', { threshold: -16, ratio: '4:1', attack: '10 ms', release: '0,1 s', makeup: 2 }), fx('exciter', { freq: 5000, drive: 0.5, mix: 0.25 }), fx('imager', { width: 1.2, mono: 150 }), fx('mlimit', { gain: 8, ceiling: -1, release: 'rapide' })] },
  { id: 'lofi', nom: 'Lo-fi', aide: 'Son feutré et étroit, aigus adoucis : ambiances, chill',
    chain: () => [fx('meq', { cut: 40, air: -3, tilt: -1.5 }), fx('tape', { drive: 0.55, warmth: 0.9 }), fx('glue', { threshold: -16, ratio: '4:1', attack: '30 ms', release: '0,6 s', makeup: 2 }), fx('imager', { width: 0.85, mono: 150 }), fx('mlimit', { gain: 4, ceiling: -1 })] },
];

// ---------- Analyse ----------
// Biquad (formules RBJ) appliqué à un tableau, pour l'analyse hors ligne
function biquad(type, f0, fs, q = Math.SQRT1_2, gainDb = 0) {
  const A = Math.pow(10, gainDb / 40), w = 2 * Math.PI * f0 / fs, cs = Math.cos(w), sn = Math.sin(w), al = sn / (2 * q);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'lowpass') { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
  else if (type === 'highpass') { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
  else { // highshelf
    const sq = 2 * Math.sqrt(A) * al;
    b0 = A * ((A + 1) + (A - 1) * cs + sq); b1 = -2 * A * ((A - 1) + (A + 1) * cs); b2 = A * ((A + 1) + (A - 1) * cs - sq);
    a0 = (A + 1) - (A - 1) * cs + sq; a1 = 2 * ((A - 1) - (A + 1) * cs); a2 = (A + 1) - (A - 1) * cs - sq;
  }
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}
function filt(x, c) {
  const [b0, b1, b2, a1, a2] = c, y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = x[i], o = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = o; y[i] = o; }
  return y;
}
// Pondération K de la norme BS.1770 (coefficients recalculés pour la fréquence d'échantillonnage)
function kWeight(x, fs) {
  // étage 1 : plateau aigu +4 dB vers 1,68 kHz ; étage 2 : passe-haut RLB vers 38 Hz
  let Vh = Math.pow(10, 3.99984385397 / 20), Vb = Math.pow(Vh, 0.4996667741545416), f0 = 1681.974450955533, Q = 0.7071752369554196;
  let K = Math.tan(Math.PI * f0 / fs), a0 = 1 + K / Q + K * K;
  const s1 = [(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0];
  f0 = 38.13547087602444; Q = 0.5003270373238773; K = Math.tan(Math.PI * f0 / fs); a0 = 1 + K / Q + K * K;
  const s2 = [1, -2, 1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0];
  return filt(filt(x, s1), s2);
}
// Volume intégré : blocs de 400 ms (recouvrement 75 %), seuil absolu −70 LUFS puis relatif −10 LU
function integrated(chans, fs) {
  const hop = Math.round(0.1 * fs), n = chans[0].length, hops = Math.floor(n / hop);
  // énergie de chaque tranche de 100 ms, puis blocs de 400 ms = 4 tranches consécutives
  const he = new Float64Array(hops);
  chans.forEach(c => { for (let h = 0; h < hops; h++) { let a = 0; for (let i = h * hop, e = i + hop; i < e; i++) a += c[i] * c[i]; he[h] += a; } });
  const z = [];
  for (let h = 0; h + 4 <= hops; h++) z.push((he[h] + he[h + 1] + he[h + 2] + he[h + 3]) / (4 * hop));
  const L = e => -0.691 + 10 * Math.log10(e);
  const abs = z.filter(e => e > 0 && L(e) > -70);
  if (!abs.length) return { lufs: -Infinity, blocks: z };
  const rel = L(abs.reduce((a, b) => a + b, 0) / abs.length) - 10;
  const kept = abs.filter(e => L(e) > rel);
  return { lufs: L(kept.reduce((a, b) => a + b, 0) / kept.length), blocks: z };
}
// Crête vraie : suréchantillonnage ×4 (interpolation en sinus cardinal fenêtré, 32 coefficients)
function truePeak(chans) {
  const taps = 8, os = 4, kern = [];
  for (let p = 0; p < os; p++) {
    const k = [];
    for (let j = -taps + 1; j <= taps; j++) {
      const t = j - p / os, sinc = t === 0 ? 1 : Math.sin(Math.PI * t) / (Math.PI * t), w = 0.5 + 0.5 * Math.cos(Math.PI * t / taps);
      k.push(sinc * w);
    }
    kern.push(k);
  }
  let peak = 0;
  chans.forEach(c => { for (let i = 0; i < c.length; i++) { const a = Math.abs(c[i]); if (a > peak) peak = a; } });
  const near = peak * 0.5; // entre deux échantillons, la crête ne dépasse guère de 3 dB : on n'interpole que près du maximum
  chans.forEach(c => {
    for (let i = taps; i < c.length - taps; i++) {
      const a = Math.abs(c[i]);
      if (a < near) continue;
      for (let p = 1; p < os; p++) {
        const k = kern[p]; let v = 0;
        for (let j = 0; j < k.length; j++) v += k[j] * c[i - taps + 1 + j];
        const av = Math.abs(v); if (av > peak) peak = av;
      }
    }
  });
  return 20 * Math.log10(Math.max(peak, 1e-9));
}
// Équilibre du spectre : énergie par zone, en dB par rapport au médium (500 Hz – 4 kHz)
function balance(mono, fs) {
  const e = x => { let a = 0; for (let i = 0; i < x.length; i++) a += x[i] * x[i]; return a / x.length + 1e-20; };
  const lp = (x, f) => filt(filt(x, biquad('lowpass', f, fs)), biquad('lowpass', f, fs));
  const hp = (x, f) => filt(filt(x, biquad('highpass', f, fs)), biquad('highpass', f, fs));
  const mid = e(lp(hp(mono, 500), 4000));
  const db = v => 10 * Math.log10(v / mid);
  return { low: db(e(lp(mono, 120))), lowmid: db(e(lp(hp(mono, 120), 500))), high: db(e(lp(hp(mono, 4000), 10000))), air: db(e(hp(mono, 10000))) };
}

export function analyzeBuffer(buf) {
  const fs = buf.sampleRate, chans = [];
  for (let c = 0; c < Math.min(2, buf.numberOfChannels); c++) chans.push(buf.getChannelData(c));
  const { lufs } = integrated(chans.map(c => kWeight(c, fs)), fs);
  const tp = truePeak(chans);
  // spectre : au plus 48 s, en 12 extraits de 4 s répartis sur le morceau (assez pour l'équilibre, bien plus rapide)
  const n = chans[0].length, piece = Math.round(4 * fs), count = Math.min(12, Math.max(1, Math.floor(n / piece)));
  const step = count > 1 ? Math.floor((n - piece) / (count - 1)) : 0, len = Math.min(n, piece * count);
  const mono = new Float32Array(len);
  for (let k = 0, o = 0; k < count && o < len; k++) {
    const s0 = k * step;
    for (let i = 0; i < piece && o < len && s0 + i < n; i++, o++) mono[o] = chans.length > 1 ? (chans[0][s0 + i] + chans[1][s0 + i]) / 2 : chans[0][s0 + i];
  }
  const bal = balance(mono, fs);
  return { lufs, truePeak: tp, plr: tp - lufs, balance: bal, seconds: buf.length / fs };
}

// ---------- Mastering automatique ----------
// Repères d'équilibre (dB par rapport au médium) d'un mélange orchestral équilibré ; on ne corrige
// qu'une partie de l'écart, et jamais plus de ±2,5 dB : l'outil assiste, il ne remixe pas.
const BAL_REF = { low: -3, lowmid: -1, high: -9, air: -17 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// écart minimal entre la crête vraie et le volume intégré, selon la cible (au-delà, le son s'écrase)
const PLR_FLOOR = { '-18': 12, '-14': 9.5, '-10': 7.5 };
const half = v => Math.round(v * 2) / 2;

export function proposeChain(a, target) {
  const d = k => a.balance[k] - BAL_REF[k];
  const eq = {
    cut: 25,
    low: half(clamp(-d('low') * 0.4, -2.5, 2.5)),
    mud: half(clamp(-d('lowmid') * 0.4, -2.5, 1)),
    presence: half(clamp(-(d('high')) * 0.25, -1.5, 1.5)),
    air: half(clamp(-d('air') * 0.4, -2, 2.5)),
    tilt: 0,
  };
  const need = target - a.lufs; // dB à gagner
  const strong = target >= -11;
  const chain = [fx('meq', eq)];
  if (strong || d('low') > 3) chain.push(fx('mbcomp', { threshold: clamp(Math.round(a.lufs + 2), -36, -10), ratio: strong ? 2.5 : 1.8, xlow: 180, xhigh: 4000 }));
  // colle : seuil un peu au-dessus du niveau moyen → 1 à 3 dB de compression sur les passages forts
  const glueThr = clamp(Math.round(a.lufs + (strong ? 2 : 5)), -30, -4);
  chain.push(fx('glue', { threshold: glueThr, ratio: strong ? '2:1' : '1,5:1', attack: '30 ms', release: strong ? '0,3 s' : '0,6 s', makeup: 0 }));
  if (strong) chain.push(fx('exciter', { freq: 5500, drive: 0.4, mix: 0.18 }));
  chain.push(fx('imager', { width: 1.08, mono: 120 }));
  chain.push(fx('mlimit', { gain: half(clamp(need, -12, 18)), ceiling: -1, release: strong ? 'auto' : 'lent' }));
  return chain;
}

// renderRaw() → AudioBuffer du morceau juste avant le mastering ; process(buffer, chain) → le même passé dans la chaîne.
// onStep(texte) : progression. Renvoie { chain, before, after }.
export async function autoMaster(renderRaw, process, target, onStep = () => {}) {
  onStep('Rendu de l\'orchestre…');
  const raw = await renderRaw();
  onStep('Analyse du morceau…');
  await new Promise(r => setTimeout(r, 30));
  const before = analyzeBuffer(raw);
  // vérifications sur un échantillon (8 extraits de 4 s répartis sur le morceau) : l'écart mesuré avant / après
  // sur l'échantillon est reporté sur le morceau entier. Bien plus rapide sur téléphone qu'une passe complète.
  const sample = excerpt(raw), sampleBefore = sample === raw ? before : analyzeBuffer(sample);
  const render = async chain => {
    const a = analyzeBuffer(await process(sample, chain));
    return sample === raw ? a : { ...a, lufs: before.lufs + (a.lufs - sampleBefore.lufs), truePeak: Math.min(a.truePeak, before.truePeak + (a.truePeak - sampleBefore.truePeak) + 0.3) };
  };
  if (!Number.isFinite(before.lufs)) throw new Error('Morceau silencieux : rien à masteriser');
  const chain = proposeChain(before, target);
  const lim = chain[chain.length - 1];
  let after = null;
  for (let pass = 1; pass <= 2; pass++) {
    onStep(`Vérification ${pass}/2…`);
    after = await render(chain);
    const err = target - after.lufs;
    if (Math.abs(err) < 0.5) break;
    // le limiteur rend un peu moins que le gain demandé quand il travaille beaucoup : on corrige l'écart
    lim.params.gain = half(clamp(lim.params.gain + err * (pass === 1 ? 1.1 : 1), -12, 18));
    if (pass === 2) { onStep('Dernière vérification…'); after = await render(chain); }
  }
  // 3.8 : garde-fou de propreté. Un écart crête / volume trop faible veut dire que le limiteur écrase le son
  // (attaques aplaties, grésillement sur haut-parleur) : on rend un peu de volume plutôt que de la qualité.
  const floor = PLR_FLOOR[target] ?? (target >= -11 ? 7.5 : target >= -15 ? 9.5 : 12);
  let capped = false;
  for (let k = 0; k < 2 && after && Number.isFinite(after.plr) && after.plr < floor - 0.3 && lim.params.gain > -12; k++) {
    onStep('Vérification de la propreté…');
    lim.params.gain = half(clamp(lim.params.gain - (floor - after.plr) * 1.1, -12, 18));
    after = await render(chain);
    capped = true;
  }
  return { chain, before, after, capped };
}

// Échantillon du morceau : 8 extraits de 4 s, du début à la fin (le morceau entier s'il dure moins de 40 s)
function excerpt(buf) {
  const fs = buf.sampleRate, piece = Math.round(4 * fs), count = 8;
  if (buf.length < piece * count * 1.25 || typeof AudioBuffer === 'undefined') return buf;
  const out = new AudioBuffer({ length: piece * count, numberOfChannels: buf.numberOfChannels, sampleRate: fs });
  const step = Math.floor((buf.length - piece) / (count - 1));
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const src = buf.getChannelData(c), dst = out.getChannelData(c);
    for (let k = 0; k < count; k++) dst.set(src.subarray(k * step, k * step + piece), k * piece);
  }
  return out;
}

export const fmtLufs = v => Number.isFinite(v) ? v.toFixed(1).replace('.', ',') : '–∞';


