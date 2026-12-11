// Traitements audio de Pupitre exécutés dans le fil audio (AudioWorklet).
// Fichier copié tel quel dans l'APK (hors du regroupement esbuild) : JavaScript simple, sans import.

// Limiteur à anticipation : le gain baisse en douceur AVANT la crête (5 ms d'avance), ne dépasse jamais
// le plafond et remonte lentement. Pas de modulation du gain à l'intérieur des périodes graves :
// pas de grésillement, contrairement à un compresseur rapide suivi d'un écrêteur.
class PupitreLimiter extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'ceiling', defaultValue: 0.891, minValue: 0.05, maxValue: 1, automationRate: 'k-rate' },
      { name: 'release', defaultValue: 0.25, minValue: 0.01, maxValue: 3, automationRate: 'k-rate' },
      { name: 'isp', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
    ];
  }
  constructor() {
    super();
    const L = Math.max(32, Math.round(sampleRate * 0.005));
    this.L = L;
    // 3.29.38 : vraie crête (isp) : l'interpolation ×4 repère un pic entre deux échantillons ~31 échantillons après lui
    // (filtre de 64 coefficients centré). Le signal est donc retardé de ISP_D échantillons de plus et la réduction tenue
    // d'autant, pour que le gain soit au plus bas quand ce pic sort. Avant, ce décalage était compensé en baissant le
    // plafond de 1,1 dB (× 0,88) : la vraie crête sortait vers −1,2 dB pour un plafond de −0,1 dB.
    this.D = 32;
    // retard du signal (L + D échantillons au plus) par canal
    this.dl = [new Float32Array(L + this.D), new Float32Array(L + this.D)]; this.di = 0;
    // minimum glissant du gain demandé sur L + 1 (+ D) échantillons (file monotone)
    this.qv = new Float64Array(L + this.D + 2); this.qt = new Float64Array(L + this.D + 2); this.qh = 0; this.qn = 0; this.t = 0;
    // moyenne glissante (lissage de l'attaque) sur L échantillons
    this.box = new Float64Array(L).fill(1); this.bi = 0; this.sum = L;
    this.env = 1; this.gr = 1; this.grMin = 1; // grMin : plus forte réduction depuis la dernière mesure (réserve automatique)
    this.hist=[new Float64Array(128),new Float64Array(128)];this.hi=0;
    this.poly=Array.from({length:4},(_,phase)=>{const h=new Float64Array(64);let sum=0;for(let j=0;j<64;j++){const x=j-31+phase/4,sinc=Math.abs(x)<1e-9?1:Math.sin(Math.PI*x)/(Math.PI*x),w=.5+.5*Math.cos(Math.PI*x/32);h[j]=Math.abs(x)<=32?sinc*w:0;sum+=h[j];}for(let j=0;j<64;j++)h[j]/=sum;return h;});
    // Upper bound for every interpolated sample, with margin for rounding.
    this.ispGainBound = Math.max(...this.poly.slice(1).map(row =>
      row.reduce((sum, coefficient) => sum + Math.abs(coefficient), 0))) * (1 + 1e-12);
    // 3.26.2 : charge du moteur audio. Le moteur calcule le son par paquets (tampon de sortie) aussi vite qu'il
    // peut, puis attend. Ce nœud étant le dernier du graphe, l'écart entre deux appels successifs mesure le temps
    // de calcul d'un bloc de 128 trames pour tout l'orchestre ; un écart plus long qu'un bloc contient de l'attente.
    // Charge ≈ Σ min(écart, durée d'un bloc) / Σ écarts (Date.now : 1 ms, moyenné sur ~375 blocs par seconde).
    this.mT = 0; this.mB = 0; this.mW = 0; this.mQ = 128000 / sampleRate; this.sB = 0; this.sW = 0; this.mPeak = 0;
    this.port.onmessage = e => {
      if(e.data==='dispose'){this.disposed=true;return;}
      if (e.data === 'gr') this.port.postMessage(this.gr);
      else if (e.data === 'load') { this.port.postMessage({ type: 'load', busy: this.mB, wall: this.mW, peak: this.mPeak, gr: this.grMin }); this.mB = 0; this.mW = 0; this.mPeak = 0; this.grMin = 1; }
    };
  }
  meter() {
    const now = Date.now();
    if (this.mT) {
      const g = now - this.mT;
      if (g >= 0 && g < 500) {
        const b = g < this.mQ ? g : this.mQ;
        this.mW += g; this.mB += b; this.sW += g; this.sB += b;
        if (this.sW >= 1000) { const l = this.sB / this.sW; if (l > this.mPeak) this.mPeak = l; this.sW = 0; this.sB = 0; }
      }
    }
    this.mT = now;
  }
  process(inputs, outputs, params) {
    if(this.disposed)return false;
    this.meter();
    const inp = inputs[0], out = outputs[0];
    const n = out[0].length, ch = out.length;
    // marge de 0,05 dB : l'interpolation (sinus cardinal fenêtré) n'est pas la reconstruction idéale
    const isp=params.isp?.[0]>0,c = params.ceiling[0]*(isp ? .994 : 1), rel = params.release[0];
    const relK = 1 - Math.exp(-1 / (Math.max(0.01, rel) * sampleRate));
    const L = this.L, qv = this.qv, qt = this.qt, cap = L + this.D + 2, hold = L + 1 + (isp ? this.D : 0), len = L + (isp ? this.D : 0);
    if (this.len !== undefined && this.len !== len) { this.xf = 64; this.xfLen = this.len; }
    this.len = len;
    const i0 = inp && inp[0] ? inp[0] : null, i1 = inp && inp[1] ? inp[1] : i0;
    let needsInterpolation = isp;
    if (isp) {
      let maximum = 0;
      for (let j = 0; j < 64; j++) {
        maximum = Math.max(maximum, Math.abs(this.hist[0][j]), Math.abs(this.hist[1][j]));
      }
      for (let j = 0; j < n; j++) {
        maximum = Math.max(maximum, Math.abs(i0 ? i0[j] : 0), Math.abs(i1 ? i1[j] : 0));
      }
      needsInterpolation = !(maximum * this.ispGainBound < c);
    }
    let minG = 1;
    for (let k = 0; k < n; k++) {
      const a = i0 ? i0[k] : 0, b = i1 ? i1[k] : 0;
      let pk = Math.max(Math.abs(a), Math.abs(b));
      if(isp){const h0=this.hist[0],h1=this.hist[1],pos=this.hi+64;h0[this.hi]=h0[pos]=a;h1[this.hi]=h1[pos]=b;
       if(needsInterpolation)for(let ph=1;ph<4;ph++){let u=0,v=0;const h=this.poly[ph];if(i0===i1){for(let j=0;j<64;j++)u+=h0[pos-j]*h[j];v=u;}else for(let j=0;j<64;j++){u+=h0[pos-j]*h[j];v+=h1[pos-j]*h[j];}pk=Math.max(pk,Math.abs(u),Math.abs(v));}this.hi=(this.hi+1)&63;}
      const r = pk > c ? c / pk : 1;
      // file monotone : on retire les valeurs plus grandes que r à l'arrière, les trop anciennes à l'avant
      while (this.qn > 0) { const last = (this.qh + this.qn - 1) % cap; if (qv[last] >= r) this.qn--; else break; }
      const pos = (this.qh + this.qn) % cap; qv[pos] = r; qt[pos] = this.t; this.qn++;
      while (qt[this.qh] <= this.t - hold) { this.qh = (this.qh + 1) % cap; this.qn--; }
      const h = qv[this.qh];
      // attaque immédiate vers h, relâchement exponentiel
      this.env = h < this.env ? h : this.env + (h - this.env) * relK;
      // lissage de l'attaque sur L échantillons : la courbe de gain reste sous le gain demandé à la crête
      this.sum += this.env - this.box[this.bi]; this.box[this.bi] = this.env; this.bi = (this.bi + 1) % L;
      let g = this.sum / L; if (g > 1) g = 1;
      if (g < minG) minG = g;
      // signal retardé de L (+ D) échantillons : lu len écritures plus tôt dans un tampon circulaire de L + D
      const size = L + this.D, ri = (this.di + size - len) % size;
      let d0 = this.dl[0][ri], d1 = this.dl[1][ri];
      // passage 1× ↔ 4× : fondu de 64 échantillons entre l'ancien et le nouveau retard (pas de saut)
      if (this.xf > 0) { const ro = (this.di + size - this.xfLen) % size, w = this.xf / 64; d0 = d0 * (1 - w) + this.dl[0][ro] * w; d1 = d1 * (1 - w) + this.dl[1][ro] * w; this.xf--; }
      this.dl[0][this.di] = a; this.dl[1][this.di] = b; this.di = (this.di + 1) % size;
      let y0 = d0 * g, y1 = d1 * g;
      if (y0 > c) y0 = c; else if (y0 < -c) y0 = -c;
      if (y1 > c) y1 = c; else if (y1 < -c) y1 = -c;
      out[0][k] = y0; if (ch > 1) out[1][k] = y1;
      this.t++;
    }
    if (this.t > 1e15) this.t = 0;
    this.gr = minG; if (minG < this.grMin) this.grMin = minG;
    return true;
  }
}
registerProcessor('pupitre-limiter', PupitreLimiter);

// Niveleur de volume (finition automatique) : mesure le volume perçu (pondération proche de la norme
// BS.1770 : passe-haut 60 Hz + plateau aigu +4 dB) sur ~3 s et rapproche lentement le gain de la cible.
// Lent et borné (+9 / −4 dB) : il ne gomme pas un crescendo, il évite surtout un morceau trop faible.
class PupitreLeveler extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'target', defaultValue: -16, minValue: -30, maxValue: -6, automationRate: 'k-rate' },
      { name: 'maxBoost', defaultValue: 9, minValue: 0, maxValue: 18, automationRate: 'k-rate' },
      { name: 'maxCut', defaultValue: 4, minValue: 0, maxValue: 12, automationRate: 'k-rate' },
    ];
  }
  constructor() {
    super();
    this.port.onmessage=e=>{if(e.data==='dispose')this.disposed=true;};
    // 3.29.38 : pondération calculée à pleine fréquence. Avant, un échantillon sur 4 sans filtre anti-repliement : tout
    // ce qui dépasse 6 kHz (cymbales, souffle, cordes brillantes) se repliait sous 6 kHz et pouvait perdre jusqu'à 4 dB
    // de pondération. Les constantes de temps restent celles d'avant (fs ci-dessous ne sert plus qu'à elles).
    const fs = sampleRate / 4;
    const rbj = (type, f0, q, gainDb) => {
      const A = Math.pow(10, gainDb / 40), w = 2 * Math.PI * f0 / sampleRate, cs = Math.cos(w), sn = Math.sin(w), al = sn / (2 * q);
      let b0, b1, b2, a0, a1, a2;
      if (type === 'hp') { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
      else { const sq = 2 * Math.sqrt(A) * al; b0 = A * ((A + 1) + (A - 1) * cs + sq); b1 = -2 * A * ((A - 1) + (A + 1) * cs); b2 = A * ((A + 1) + (A - 1) * cs - sq); a0 = (A + 1) - (A - 1) * cs + sq; a1 = 2 * ((A - 1) - (A + 1) * cs); a2 = (A + 1) - (A - 1) * cs - sq; }
      return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
    };
    this.c1 = rbj('hs', 1680, 0.707, 4); this.c2 = rbj('hp', 60, 0.5, 0);
    this.z = [new Float64Array(8), new Float64Array(8)];
    this.ms = 1e-6; this.msK = 1 - Math.exp(-1 / (1.5 * fs));
    this.gDb = 0; this.g = 1; this.n = 0; this.warm = 0; this.hold = null;
  }
  filt(c, z, o, x) { const y = c[0] * x + c[1] * z[o] + c[2] * z[o + 1] - c[3] * z[o + 2] - c[4] * z[o + 3]; z[o + 1] = z[o]; z[o] = x; z[o + 3] = z[o + 2]; z[o + 2] = y; return y; }
  process(inputs, outputs, params) {
    if(this.disposed)return false;
    const inp = inputs[0], out = outputs[0], n = out[0].length;
    const target = params.target[0], up = params.maxBoost[0], down = params.maxCut[0];
    const i0 = inp && inp[0] ? inp[0] : null, i1 = inp && inp[1] ? inp[1] : i0;
    let e = 0;
    for (let k = 0; k < n; k++) {
      const a = i0 ? i0[k] : 0, b = i1 ? i1[k] : 0;
      const ka = this.filt(this.c2, this.z[0], 4, this.filt(this.c1, this.z[0], 0, a));
      const kb = this.filt(this.c2, this.z[1], 4, this.filt(this.c1, this.z[1], 0, b));
      e += ka * ka + kb * kb;
    }
    // énergie moyenne lissée (≈ 3 s) puis volume en LUFS approximatif
    const blk = e / n;
    // au tout début, moyenne rapide (0,3 s) pour trouver vite le bon niveau, puis lente (1,5 s)
    const kk = this.warm < 1.5 ? 1 - Math.exp(-n / (0.3 * sampleRate)) : 1 - Math.pow(1 - this.msK, n);
    this.ms += (blk - this.ms) * kk;
    const L = -0.691 + 10 * Math.log10(this.ms + 1e-12);
    this.warm += n / sampleRate;
    // silence ou tout début : le gain ne monte pas (pas de bruit de fond poussé, pas de pompage au démarrage)
    // 3.18.1 : le gain suit le niveau des passages les plus forts entendus récemment (maintenu, relâché de 6 dB par
    // minute) et non le volume du moment : un passage p reste p après un f, les crescendos gardent leur ampleur
    const dt = n / sampleRate;
    let want = this.gDb;
    if (L > -45 && this.warm > 0.4) {
      if (this.hold === null || L > this.hold) this.hold = this.hold === null ? L : this.hold + (L - this.hold) * Math.min(1, dt / 0.5);
      else this.hold = Math.max(L, this.hold - 0.1 * dt);
      want = Math.max(-down, Math.min(up, target - this.hold));
    } else if (L <= -45) want = Math.min(this.gDb, Math.max(0, this.gDb));
    // montée lente (≈ 0,4 dB/s au plus, plus vite pendant les 3 premières secondes), descente plus rapide (≈ 6 dB/s)
    const rate = want > this.gDb ? (this.warm < 3 ? 8 : 0.4) : 6;
    const step = Math.max(-rate * dt, Math.min(rate * dt, want - this.gDb));
    const g0 = this.g;
    this.gDb += step;
    const g1 = Math.pow(10, this.gDb / 20);
    for (let k = 0; k < n; k++) {
      const g = g0 + (g1 - g0) * (k + 1) / n;
      const a = i0 ? i0[k] : 0, b = i1 ? i1[k] : 0;
      out[0][k] = a * g; if (out.length > 1) out[1][k] = b * g;
    }
    this.g = g1;
    return true;
  }
}
registerProcessor('pupitre-leveler', PupitreLeveler);

// ---------- 3.16 ----------
// Façonneur de transitoires : deux suiveurs d'enveloppe (rapide et lent) sur le niveau stéréo. Leur écart en dB
// vaut quelques dB au début d'un coup (attaque) et devient négatif quand le son s'éteint (résonance). Le gain
// ajoute attack × écart positif et sustain × écart négatif : plus (ou moins) de claquant, plus (ou moins) de queue,
// sans toucher au volume moyen. Lissage de 1 ms : aucun clic.
class PupitreTransient extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'attack', defaultValue: 0, minValue: -1, maxValue: 1, automationRate: 'k-rate' },
      { name: 'sustain', defaultValue: 0, minValue: -1, maxValue: 1, automationRate: 'k-rate' },
      { name: 'output', defaultValue: 1, minValue: 0, maxValue: 4, automationRate: 'k-rate' },
    ];
  }
  constructor() {
    super();
    this.port.onmessage=e=>{if(e.data==='dispose')this.disposed=true;};
    const k = s => 1 - Math.exp(-1 / (s * sampleRate));
    // attaque : deux suiveurs de même relâchement, l'un rapide, l'autre lent à monter (écart > 0 au début d'un coup) ;
    // résonance : deux suiveurs de même attaque, l'un long à redescendre (écart > 0 pendant l'extinction).
    // Sur un son stable, chaque paire se rejoint : le volume moyen ne change pas.
    this.k1 = k(0.0005); this.k25 = k(0.025); this.r60 = k(0.06); this.r400 = k(0.4); this.gk = k(0.0008);
    this.fa = 0; this.sa = 0; this.fs = 0; this.g = 1; this.lv = 0; this.k3 = k(0.003);
    // 2 ms d'anticipation : le gain est déjà en place quand l'attaque arrive
    this.L = Math.max(16, Math.round(sampleRate * 0.002)); this.d = [new Float32Array(this.L), new Float32Array(this.L)]; this.di = 0;
  }
  process(inputs, outputs, params) {
    if(this.disposed)return false;
    const inp = inputs[0], out = outputs[0], n = out[0].length, ch = out.length;
    const i0 = inp && inp[0] ? inp[0] : null, i1 = inp && inp[1] ? inp[1] : i0;
    const A = params.attack[0] * 0.75, S = params.sustain[0] * 0.75, O = params.output[0];
    let fa = this.fa, sa = this.sa, fs = this.fs, g = this.g;
    const d0 = this.d[0], d1 = this.d[1], L = this.L, k1 = this.k1, k25 = this.k25, r60 = this.r60, r400 = this.r400;
    for (let i = 0; i < n; i++) {
      const a = i0 ? i0[i] : 0, b = i1 ? i1[i] : 0;
      // niveau redressé lissé sur 3 ms : plus d'ondulation à la fréquence de la note (un son stable reste stable)
      this.lv += (Math.max(Math.abs(a), Math.abs(b)) - this.lv) * this.k3;
      const x = this.lv;
      fa += (x - fa) * (x > fa ? k1 : r60);
      sa += (x - sa) * (x > sa ? k25 : r60);
      fs += (x - fs) * (x > fs ? k1 : r400);
      let want = 1;
      // rien sous −60 dBFS : le silence et le souffle ne sont jamais remontés
      if (fs > 0.001) {
        const at = sa > 1e-6 ? 20 * Math.log10((fa + 1e-9) / sa) : 12, su = fa > 1e-6 ? 20 * Math.log10(fs / fa) : 12;
        const db = A * Math.min(Math.max(at, 0), 12) + S * Math.min(Math.max(su, 0), 12);
        want = Math.pow(10, db / 20);
      }
      g += (want - g) * this.gk;
      const ya = d0[this.di], yb = d1[this.di]; d0[this.di] = a; d1[this.di] = b; this.di = (this.di + 1) % L;
      out[0][i] = ya * g * O; if (ch > 1) out[1][i] = yb * g * O;
    }
    this.fa = fa; this.sa = sa; this.fs = fs; this.g = g;
    return true;
  }
}
registerProcessor('pupitre-transient', PupitreTransient);

// Transposeur à deux têtes de lecture (fenêtres de 60 ms en fondu de puissance constante) : sert à la
// réverbération scintillante (octave aiguë réinjectée dans la salle). Interpolation linéaire.
class PupitrePitch extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [{ name: 'ratio', defaultValue: 2, minValue: 0.25, maxValue: 4, automationRate: 'k-rate' }];
  }
  constructor() {
    super();
    this.port.onmessage=e=>{if(e.data==='dispose')this.disposed=true;};
    this.N = 16384; this.buf = [new Float32Array(this.N), new Float32Array(this.N)]; this.w = 0; this.ph = 0;
    this.W = Math.round(sampleRate * 0.06);
  }
  process(inputs, outputs, params) {
    if(this.disposed)return false;
    const inp = inputs[0], out = outputs[0], n = out[0].length, ch = out.length, N = this.N, W = this.W;
    const ratio = params.ratio[0], step = (1 - ratio) / W;
    const read = (b, d) => { let p = this.w - 1 - d; while (p < 0) p += N; const i = Math.floor(p), f = p - i; return b[i % N] * (1 - f) + b[(i + 1) % N] * f; };
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < 2; c++) { const src = inp && inp[c] ? inp[c] : inp && inp[0] ? inp[0] : null; this.buf[c][this.w] = src ? src[i] : 0; }
      this.w = (this.w + 1) % N;
      let p1 = this.ph % 1; if (p1 < 0) p1 += 1; let p2 = p1 + 0.5; if (p2 >= 1) p2 -= 1;
      const g1 = Math.sin(Math.PI * p1), g2 = Math.sin(Math.PI * p2);
      for (let c = 0; c < ch; c++) { const b = this.buf[c < 2 ? c : 0]; out[c][i] = read(b, p1 * W) * g1 + read(b, p2 * W) * g2; }
      this.ph += step; if (this.ph > 1e6 || this.ph < -1e6) this.ph %= 1;
    }
    return true;
  }
}
registerProcessor('pupitre-pitch', PupitrePitch);

// 3.19.0 : résonance accordée (cordes sympathiques). Une corde par note de la gamme du morceau, sur trois octaves :
// chaque corde est un peigne à réinjection (retard fractionnaire + amortissement d'un pôle) excité par le son des
// pistes qui lui sont envoyées. Elle ne vibre que si le son contient sa note ou ses harmoniques, comme les cordes
// libres d'une harpe ou d'un piano dont on lève les étouffoirs : un halo accordé sur la gamme. Notes reçues par
// message { freqs: [Hz…] } (une corde gardée si sa note ne change pas : aucun clic au changement de gamme).
class PupitreResonator extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'decay', defaultValue: 1.8, minValue: 0.2, maxValue: 8, automationRate: 'k-rate' },
      { name: 'damp', defaultValue: 0.35, minValue: 0, maxValue: 0.95, automationRate: 'k-rate' },
    ];
  }
  constructor(options) {
    super();
    this.strings = [];
    const f = options && options.processorOptions && options.processorOptions.freqs;
    if (f) this.tune(f);
    this.port.onmessage = e => { if(e.data==='dispose'){this.disposed=true;return;}if (e.data && Array.isArray(e.data.freqs)) this.tune(e.data.freqs); };
  }
  tune(freqs) {
    const old = this.strings;
    this.strings = freqs.filter(f => f > 30 && f < sampleRate / 4).slice(0, 36).map((f, i) => {
      const prev = old.find(s => Math.abs(s.f - f) < 0.01);
      if (prev) return prev;
      const L = sampleRate / f;
      return { f, L, buf: new Float32Array(Math.ceil(L) + 4), w: 0, lp: 0, side: i % 2 };
    });
  }
  process(inputs, outputs, params) {
    if(this.disposed)return false;
    const input = inputs[0], out = outputs[0], n = out[0].length, S = this.strings;
    const L = out[0], R = out[1] || out[0];
    L.fill(0); if (R !== L) R.fill(0);
    if (!S.length) return true;
    const decay = params.decay[0], damp = params.damp[0];
    const a = input && input[0], b = input && (input[1] || input[0]);
    const gIn = 0.12 / Math.sqrt(S.length);
    for (const s of S) {
      // −60 dB après « decay » secondes (3.29.38 : recalculé seulement quand decay ou la corde changent ; même valeur)
      if (s.fbDecay !== decay || s.fbL !== s.L) { s.fb = Math.pow(0.001, s.L / (sampleRate * decay)); s.fbDecay = decay; s.fbL = s.L; }
      const fb = s.fb;
      const buf = s.buf, size = buf.length, li = Math.floor(s.L), fr = s.L - li;
      const near = s.side ? R : L, far = s.side ? L : R;
      let w = s.w, lp = s.lp;
      for (let i = 0; i < n; i++) {
        const x = a ? (a[i] + b[i]) * 0.5 : 0;
        let r = w - li; if (r < 0) r += size;
        let r2 = r - 1; if (r2 < 0) r2 += size;
        const y = buf[r] * (1 - fr) + buf[r2] * fr;
        lp += (y - lp) * (1 - damp);
        let v = x * gIn + fb * lp;
        if (v < 1e-20 && v > -1e-20) v = 0; // pas de nombres dénormalisés (lents) quand la corde s'éteint
        buf[w] = v; w = w + 1 === size ? 0 : w + 1;
        near[i] += y * 0.8; far[i] += y * 0.35;
      }
      s.w = w; s.lp = lp;
    }
    return true;
  }
}
registerProcessor('pupitre-resonator', PupitreResonator);

// Sidechain control only: output is a gain multiplier (or negative dB for a dynamic EQ).
class PupitreControl extends AudioWorkletProcessor {
 static get parameterDescriptors(){return [
  {name:'threshold',defaultValue:-24,minValue:-80,maxValue:0,automationRate:'k-rate'},
  {name:'ratio',defaultValue:3,minValue:1,maxValue:30,automationRate:'k-rate'},
  {name:'range',defaultValue:6,minValue:0,maxValue:30,automationRate:'k-rate'},
  {name:'attack',defaultValue:.01,minValue:.0005,maxValue:.5,automationRate:'k-rate'},
  {name:'release',defaultValue:.25,minValue:.02,maxValue:3,automationRate:'k-rate'},
  {name:'knee',defaultValue:6,minValue:0,maxValue:24,automationRate:'k-rate'},
  {name:'peak',defaultValue:0,minValue:0,maxValue:1,automationRate:'k-rate'}];}
 constructor(o){super();this.mode=o?.processorOptions?.mode||'duck';this.energy=0;this.gr=0;this.count=0;this.meterRequested=false;this.port.onmessage=e=>{if(e.data==='dispose')this.disposed=true;else if(e.data==='meter')this.meterRequested=true;};}
 process(inputs,outputs,p){
  if(this.disposed)return false;
  const src=inputs[0]||[],out=outputs[0][0],attack=1-Math.exp(-1/(p.attack[0]*sampleRate)),release=1-Math.exp(-1/(p.release[0]*sampleRate)),smooth=1-Math.exp(-1/(.008*sampleRate));
  if(this.mode!=='compress'&&p.range[0]<=0){out.fill(this.mode==='eq'?0:1);this.gr=0;if(this.meterRequested){this.meterRequested=false;this.port.postMessage({reduction:0});}return true;}
  const mode=this.mode,threshold=p.threshold[0],k=p.knee[0],range=p.range[0],ratio=p.ratio[0],peak=p.peak?.[0]>0;
  // Below this conservative boundary the original curve asks for exactly zero
  // reduction. Keep detector/release state evolving, without per-sample logs.
  const quiet=Math.pow(10,(threshold-(mode==='compress'||mode==='eq'?k/2:6)-1e-9)/20);
  for(let i=0;i<out.length;i++){
   const a=src[0]?.[i]||0,b=src[1]?.[i]??a;let level;
   if(!peak){this.energy+=((a*a+b*b)*.5-this.energy)*smooth;level=Math.sqrt(Math.max(0,this.energy));}else level=Math.max(Math.abs(a),Math.abs(b));
   let want=0;
   if(level>quiet){const over=20*Math.log10(Math.max(1e-9,level))-threshold,soft=k>0&&over>-k/2&&over<k/2?(over+k/2)**2/(2*k):Math.max(0,over);
    want=mode==='compress'?soft*(1-1/ratio):mode==='eq'?Math.min(range,soft*.75):range*Math.min(1,Math.max(0,(over+6)/18));}
   want=Math.max(0,Math.min(48,want));this.gr+=(want-this.gr)*(want>this.gr?attack:release);
   out[i]=mode==='eq'?-this.gr:this.gr===0?1:Math.pow(10,-this.gr/20);
  }
  if(this.meterRequested){this.meterRequested=false;this.port.postMessage({reduction:this.gr});}return true;
 }
}
registerProcessor('pupitre-control',PupitreControl);
