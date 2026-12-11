function* commonSteps(rate, size, tone) {
  // 3.16 : la queue s'arrête vers −62 dB (au lieu de −73 dB) avec un fondu de 80 ms : inaudible, mais 15 à 20 %
  // de convolution en moins (la salle est le plus gros calcul du moteur : la moitié d'un export).
  // 3.18.0 : queue arrêtée vers −56 dB (fondu de 100 ms) : toujours inaudible (environ −70 dB sous le son direct), ~8 %
  // de convolution en moins. Une salle plus « réaliste » (réflexions en grappes, décroissance par bande) a été essayée
  // et mesurée : pas moins colorée, attaque plus pointue ; écartée.
  const len = Math.max(1, Math.floor(rate * Math.min(9, size * 0.9 + 0.08))), tailFade = Math.floor(rate * 0.1);
  const decay = 6.9 / Math.max(0.2, size); // RT60 = size
  const smooth0 = 0.05 + (1 - tone) * 0.55; // tone bas → queue plus sombre
  const taps = [0.011, 0.019, 0.027, 0.037, 0.049, 0.061, 0.077];
  const k = Math.exp(-decay / rate), fadeLen = 0.012 * rate, dSmooth = 0.35 / (size * rate);
  // bruit pseudo-aléatoire rapide (xorshift) : même rendu, bien moins coûteux que Math.random
  let seed = 0x9e3779b9;
  const out = [];
  for (let ch = 0; ch < 2; ch++) {
    const d = new Float32Array(len);
    let lp = 0, env = 1.4, smooth = smooth0;
    for (let i = 0; i < len; i++) {
      seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
      const noise = (seed >>> 0) / 2147483648 - 1;
      lp += (noise - lp) * (1 - smooth); // l'air absorbe les aigus avec le temps
      d[i] = lp * env * (i < fadeLen ? i / fadeLen : 1) * (i > len - tailFade ? (len - i) / tailFade : 1);
      env *= k;
      if (smooth < 0.97) smooth += dSmooth;
      if((i&4095)===4095)yield;
    }
    // premières réflexions, décalées entre gauche et droite
    taps.forEach((tt, j) => {
      const i = Math.floor((tt + (ch ? 0.0031 * (j % 3) : 0.0017 * (j % 2))) * rate);
      if (i < len) d[i] += (0.55 - j * 0.06) * (j % 2 ? -1 : 1);
    });
    out.push(d);
  }
  return out;
}
export const irSeconds = rt => Math.min(9, Math.max(0.3, rt) * 0.9 + 0.08);
const ROOM_TAPS = [0.0042, 0.0067, 0.0093, 0.0121, 0.0154, 0.0188, 0.0231, 0.0279];
const HALL_TAPS = [0.011, 0.019, 0.027, 0.037, 0.049, 0.061, 0.077];
function* spaceSteps(rate, S, id = '') {
  const rt = Math.max(0.3, S.rt || 2), tone = S.tone ?? 0.5, er = S.er || 'hall';
  const len = Math.max(1, Math.floor(rate * irSeconds(rt))), tailFade = Math.floor(rate * 0.1);
  const decay = 6.9 / rt, k = Math.exp(-decay / rate);
  const plate = er === 'none';
  const smooth0 = plate ? 0.02 + (1 - tone) * 0.42 : 0.05 + (1 - tone) * 0.55;
  const fadeLen = (plate ? 0.003 : er === 'room' ? 0.006 : 0.012) * rate, dSmooth = 0.35 / (rt * rate);
  let seed = 0x2545f491;
  for (const c of String(id)) seed = (Math.imul(seed ^ c.charCodeAt(0), 2654435761) | 0) || 0x2545f491;
  const out = [];
  for (let ch = 0; ch < 2; ch++) {
    const d = new Float32Array(len);
    let lp = 0, env = er === 'slap' ? 0.7 : 1.4, smooth = smooth0;
    for (let i = 0; i < len; i++) {
      seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
      const noise = (seed >>> 0) / 2147483648 - 1;
      lp += (noise - lp) * (1 - smooth);
      d[i] = lp * env * (i < fadeLen ? i / fadeLen : 1) * (i > len - tailFade ? (len - i) / tailFade : 1);
      env *= k;
      if (smooth < 0.97) smooth += dSmooth;
      if((i&4095)===4095)yield;
    }
    const tap = (t, g) => { const i = Math.floor(t * rate); if (i >= 0 && i < len - 4) { d[i] += g; d[i + 1] += g * 0.6; d[i + 2] += g * 0.25; } };
    if (er === 'hall') HALL_TAPS.forEach((t, j) => tap(t + (ch ? 0.0031 * (j % 3) : 0.0017 * (j % 2)), (0.55 - j * 0.06) * (j % 2 ? -1 : 1)));
    if (er === 'room') ROOM_TAPS.forEach((t, j) => tap(t + (ch ? 0.0009 * (j % 3) : 0.0006 * (j % 2)), (0.7 - j * 0.06) * (j % 2 ? -1 : 1)));
    if (er === 'flutter') {
      // écho flottant : deux murs parallèles renvoient le son régulièrement (tunnel, grotte)
      const T = S.flutter || 0.035;
      for (let t = 0.012, j = 0; t < Math.min(0.9, rt * 0.4); t += T, j++) tap(t + (ch ? T * 0.07 : 0), 0.5 * Math.exp(-t / 0.28) * (j % 2 ? -1 : 1) * (ch === j % 2 ? 1 : 0.55));
    }
    if (er === 'slap') [[0.112, 0.62], [0.241, 0.34], [0.388, 0.17]].forEach(([t, g], j) => tap(t + (ch ? 0.004 * (j + 1) : 0), g * (ch === j % 2 ? 1 : 0.7)));
    if (S.metal) {
      // plaque métallique : quelques résonances inharmoniques qui sonnent dans la queue (science-fiction)
      for(const [j,[f,a]]of [[1173, 0.07], [2711, 0.055], [4337, 0.04], [5903, 0.03]].entries()){
        const w = 2 * Math.PI * (f * (1 + ch * 0.003)) / rate, dk = Math.exp(-1 / (rate * rt * 0.35));
        let e = a;
        for (let i = 0; i < len; i++) { d[i] += e * Math.sin(w * i + j); e *= dk;if((i&4095)===4095)yield; }
      }
    }
    out.push(d);
  }
  const w = S.width ?? 1;
  if (w < 0.999) for (let i = 0; i < len; i++) { const m = (out[0][i] + out[1][i]) / 2; out[0][i] = m + (out[0][i] - m) * w; out[1][i] = m + (out[1][i] - m) * w;if((i&4095)===4095)yield; }
  return out;
}
function drain(g){for(;;){const r=g.next();if(r.done)return r.value;}}
export const computeIR=(...args)=>drain(commonSteps(...args));
export const computeSpaceIR=(...args)=>drain(spaceSteps(...args));
export async function cooperativeRoomIR(kind,rate,args){const g=kind==='common'?commonSteps(rate,...args):spaceSteps(rate,args[1],args[0]);for(;;){const r=g.next();if(r.done)return r.value;await new Promise(resolve=>setTimeout(resolve,0));}}


