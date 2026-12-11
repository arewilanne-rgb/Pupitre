import {computeIR,computeSpaceIR,irSeconds} from './room-ir-data.js';
import {requestRoomIR,roomWorkerStats} from './room-ir-client.js';
import {markDuration} from './runtime-metrics.js';
export {computeSpaceIR,irSeconds};
// Console d'effets : égaliseur, filtre, chaleur (saturation), ensemble (chorus),
// delay ping-pong calé sur le tempo, réverbération à réponse impulsionnelle générée, compresseur.
// Chaîne : entrée → EQ → filtre → chaleur → [sec + ensemble + delay + réverb] → compresseur → sortie.

export const DELAY_SYNC = {
  '1/16': { nom: 'Double croche', beats: 0.25 },
  '1/8': { nom: 'Croche', beats: 0.5 },
  '1/8.': { nom: 'Croche pointée', beats: 0.75 },
  '1/4': { nom: 'Noire', beats: 1 },
  '1/2': { nom: 'Blanche', beats: 2 },
};

const BASE = {
  reverb: { on: true, size: 2.6, mix: 0.28, predelay: 20, tone: 0.55 },
  delay: { on: false, sync: '1/4', feedback: 0.3, mix: 0.15, tone: 0.45 },
  chorus: { on: false, mix: 0.25, depth: 0.4 },
  eq: { on: false, low: 0, mid: 0, high: 0 },
  drive: { on: false, amount: 0.2 },
  filter: { on: false, cutoff: 6000 },
  comp: { on: true, amount: 0.3 },
};

function preset(over) {
  const out = JSON.parse(JSON.stringify(BASE));
  for (const [k, v] of Object.entries(over)) out[k] = { ...out[k], ...v };
  return out;
}

export const FX_PRESETS = [
  { id: 'concert', nom: 'Salle de concert', aide: 'Naturel, comme au premier rang', fx: preset({}) },
  { id: 'film', nom: 'Film épique', aide: 'Grand, large, brillant', fx: preset({
    reverb: { size: 3.8, mix: 0.36, predelay: 35, tone: 0.62 },
    delay: { on: true, sync: '1/4', feedback: 0.22, mix: 0.1, tone: 0.4 },
    chorus: { on: true, mix: 0.22, depth: 0.35 },
    eq: { on: true, low: 3, mid: 0, high: 2.5 },
    drive: { on: true, amount: 0.12 },
    comp: { on: true, amount: 0.6 },
  }) },
  { id: 'dark', nom: 'Dark', aide: 'Sombre, profond, menaçant', fx: preset({
    reverb: { size: 5.5, mix: 0.46, predelay: 60, tone: 0.18 },
    delay: { on: true, sync: '1/8.', feedback: 0.45, mix: 0.18, tone: 0.22 },
    chorus: { on: true, mix: 0.2, depth: 0.6 },
    eq: { on: true, low: 4, mid: -3, high: -6 },
    drive: { on: true, amount: 0.25 },
    filter: { on: true, cutoff: 2600 },
    comp: { on: true, amount: 0.5 },
  }) },
  { id: 'thriller', nom: 'Thriller', aide: 'Échos nerveux, tension', fx: preset({
    reverb: { size: 3, mix: 0.3, predelay: 15, tone: 0.35 },
    delay: { on: true, sync: '1/8', feedback: 0.58, mix: 0.24, tone: 0.32 },
    eq: { on: true, low: 2, mid: -2, high: -1 },
    drive: { on: true, amount: 0.3 },
    filter: { on: true, cutoff: 4200 },
    comp: { on: true, amount: 0.55 },
  }) },
  { id: 'reve', nom: 'Rêve', aide: 'Flottant, nappes infinies', fx: preset({
    reverb: { size: 7.5, mix: 0.55, predelay: 80, tone: 0.48 },
    delay: { on: true, sync: '1/2', feedback: 0.55, mix: 0.26, tone: 0.5 },
    chorus: { on: true, mix: 0.45, depth: 0.7 },
    eq: { on: true, low: 0, mid: -1, high: 2 },
    comp: { on: true, amount: 0.4 },
  }) },
  { id: 'cathedrale', nom: 'Cathédrale', aide: 'Pierre, voûtes, solennité', fx: preset({
    reverb: { size: 6.5, mix: 0.5, predelay: 45, tone: 0.4 },
    comp: { on: true, amount: 0.3 },
  }) },
  { id: 'neoclassique', nom: 'Néo-classique', aide: 'Piano feutré et cordes proches dans une grande salle douce', fx: preset({
    reverb: { size: 4.4, mix: 0.36, predelay: 28, tone: 0.42 },
    eq: { on: true, low: 1.5, mid: -1, high: -2.5 },
    comp: { on: true, amount: 0.22 },
  }) },
  { id: 'folk', nom: 'Folk-rock', aide: 'Pièce boisée, un peu de grain et d\'écho, comme une salle de concert intime', fx: preset({
    reverb: { size: 1.7, mix: 0.2, predelay: 12, tone: 0.5 },
    delay: { on: true, sync: '1/8.', feedback: 0.25, mix: 0.08, tone: 0.4 },
    eq: { on: true, low: 2, mid: 1, high: 0.5 },
    drive: { on: true, amount: 0.12 },
    comp: { on: true, amount: 0.45 },
  }) },
  { id: 'feerie', nom: 'Féerie', aide: 'Grande salle lumineuse, aigus scintillants, ensemble doux', fx: preset({
    reverb: { size: 4.8, mix: 0.4, predelay: 35, tone: 0.68 },
    chorus: { on: true, mix: 0.15, depth: 0.35 },
    eq: { on: true, low: 0.5, mid: -1, high: 2 },
    comp: { on: true, amount: 0.25 },
  }) },
  { id: 'intime', nom: 'Intime', aide: 'Petit salon, très proche', fx: preset({
    reverb: { size: 1.2, mix: 0.14, predelay: 6, tone: 0.6 },
    eq: { on: true, low: 1, mid: 1, high: 0 },
    comp: { on: true, amount: 0.2 },
  }) },
  { id: 'studio', nom: 'Studio sec', aide: 'Presque sans effet, pour juger l\'écriture', fx: preset({
    reverb: { size: 0.8, mix: 0.07, predelay: 0, tone: 0.6 },
    comp: { on: false },
  }) },
];

export function presetFx(id) {
  const p = FX_PRESETS.find(x => x.id === id) || FX_PRESETS[0];
  return { preset: p.id, ...JSON.parse(JSON.stringify(p.fx)) };
}

// Complète un réglage incomplet (ancien projet, preset utilisateur)
export function normalizeFx(fx) {
  const out = JSON.parse(JSON.stringify(BASE));
  if (fx) for (const k of Object.keys(BASE)) if (fx[k]) out[k] = { ...out[k], ...fx[k] };
  out.preset = (fx && fx.preset) || 'perso';
  return out;
}

export const BYPASS = (() => {
  const b = JSON.parse(JSON.stringify(BASE));
  Object.values(b).forEach(e => { e.on = false; });
  return b;
})();

// ---------- Réponse impulsionnelle ----------
// Calculée une fois par réglage (taille, clarté, fréquence) puis gardée : le moteur est reconstruit à chaque
// export ou changement de sortie audio, et ce calcul était le plus long du démarrage sur téléphone.
const irCache = new Map(),irBufferCaches=new WeakMap();
export function makeIR(ctx, size, tone) {
  const rate = ctx.sampleRate;
  const key = rate + ':' + size.toFixed(2) + ':' + tone.toFixed(2);
  let buffers=irBufferCaches.get(ctx);if(!buffers){buffers=new Map();irBufferCaches.set(ctx,buffers);}if(buffers.has(key)){const hit=buffers.get(key);buffers.delete(key);buffers.set(key,hit);return hit;}
  let data = irCache.get(key);
  if (!data) {
    const t=performance.now();data = computeIR(rate, size, tone);markDuration('roomIR.syncCommon',t);
    irCache.set(key, data);
    if (irCache.size > 6) irCache.delete(irCache.keys().next().value);
  }
  const buf = ctx.createBuffer(2, data[0].length, rate);
  if (buf.copyToChannel) { buf.copyToChannel(data[0], 0); buf.copyToChannel(data[1], 1); }
  else { buf.getChannelData(0).set(data[0]); buf.getChannelData(1).set(data[1]); }
  buffers.set(key,buf);if(buffers.size>6)buffers.delete(buffers.keys().next().value);
  return buf;
}


// ---------- 3.19.0 : salles des ambiances (spaces.js) ----------
// Même principe que la salle commune (bruit qui s'éteint en s'assombrissant), avec des premières réflexions propres à
// chaque lieu, une montée plus ou moins rapide (plaque : immédiate), une largeur et, pour la plaque métallique,
// quelques résonances inharmoniques. Le convolueur normalise la réponse (puissance moyenne) comme pour la salle
// commune ; audio.js égalise ensuite l'énergie d'après la longueur : à dosage égal, chaque salle rend le même volume
// de réverbération, seul le caractère change.
const spaceCache = new Map(),spaceBufferCaches=new WeakMap(),preparations=new WeakMap();
export function makeSpaceIR(ctx, id, spec) {
  const rate = ctx.sampleRate, key = rate + ':' + id;
  const buffers=contextMap(spaceBufferCaches,ctx);if(buffers.has(key))return buffers.get(key);
  let data = spaceCache.get(key);
  if (!data) {
    const t=performance.now();data = computeSpaceIR(rate, spec, id);markDuration('roomIR.syncSpace',t);
    spaceCache.set(key, data);
    if (spaceCache.size > 8) spaceCache.delete(spaceCache.keys().next().value);
  }
  const buf = ctx.createBuffer(2, data[0].length, rate);
  if (buf.copyToChannel) { buf.copyToChannel(data[0], 0); buf.copyToChannel(data[1], 1); }
  else { buf.getChannelData(0).set(data[0]); buf.getChannelData(1).set(data[1]); }
  buffers.set(key,buf);trim(buffers,8);return buf;
}
// longueur d'une réponse (s) : la même règle que la salle commune



function contextMap(weak,ctx){let map=weak.get(ctx);if(!map){map=new Map();weak.set(ctx,map);}return map;}
function trim(map,max){while(map.size>max)map.delete(map.keys().next().value);}
function rawBytes(map){let n=0;for(const data of map.values())n+=data.reduce((n,d)=>n+d.byteLength,0);return n;}
function bufferBytes(map){let n=0;for(const b of map?.values()||[])n+=b.length*b.numberOfChannels*4;return n;}
export function preparedSpaceIR(ctx,id){return spaceBufferCaches.get(ctx)?.get(ctx.sampleRate+':'+id)||null;}
export function prepareRoomIR(ctx,size,tone){const key=ctx.sampleRate+':'+size.toFixed(2)+':'+tone.toFixed(2),buffers=contextMap(irBufferCaches,ctx);if(buffers.has(key))return Promise.resolve(buffers.get(key));return prepare(ctx,'common',key,[size,tone],irCache,6,()=>makeIR(ctx,size,tone));}
export function prepareSpaceIR(ctx,id,spec){const key=ctx.sampleRate+':'+id,cached=preparedSpaceIR(ctx,id);if(cached)return Promise.resolve(cached);return prepare(ctx,'space',key,[id,spec],spaceCache,8,()=>makeSpaceIR(ctx,id,spec));}
function prepare(ctx,kind,key,args,cache,max,finish){if(cache.has(key))return Promise.resolve(finish());const map=contextMap(preparations,ctx),id=kind+':'+key;if(map.has(id))return map.get(id);const promise=requestRoomIR(kind,ctx.sampleRate,args).then(data=>{cache.set(key,data);trim(cache,max);return finish();}).finally(()=>map.delete(id));map.set(id,promise);return promise;}
export function roomIRStats(ctx){return{rawCacheBytes:rawBytes(irCache)+rawBytes(spaceCache),contextCachedBufferBytes:ctx?bufferBytes(irBufferCaches.get(ctx))+bufferBytes(spaceBufferCaches.get(ctx)):0,pending:ctx?preparations.get(ctx)?.size||0:0,...roomWorkerStats()};}

function driveCurve(amount) {
  const k = 1 + amount * 14;
  const n = 2048;
  const c = new Float32Array(n);
  const norm = Math.tanh(k);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    c[i] = Math.tanh(k * x) / norm;
  }
  return c;
}

// ---------- Chaîne d'effets ----------
export function createChain(ctx) {
  const node = {
    input: ctx.createGain(),
    eqLow: ctx.createBiquadFilter(),
    eqMid: ctx.createBiquadFilter(),
    eqHigh: ctx.createBiquadFilter(),
    filter: ctx.createBiquadFilter(),
    driveDry: ctx.createGain(),
    driveWet: ctx.createGain(),
    shaper: ctx.createWaveShaper(),
    post: ctx.createGain(),
    dry: ctx.createGain(),
    chDelay: ctx.createDelay(0.06),
    chLfo: ctx.createOscillator(),
    chDepth: ctx.createGain(),
    chWet: ctx.createGain(),
    dSend: ctx.createGain(),
    dL: ctx.createDelay(3),
    dR: ctx.createDelay(3),
    dFbL: ctx.createGain(),
    dFbR: ctx.createGain(),
    dTone: ctx.createBiquadFilter(),
    dMerge: ctx.createChannelMerger(2),
    dWet: ctx.createGain(),
    rSend: ctx.createGain(),
    rPre: ctx.createDelay(0.3),
    rConv: ctx.createConvolver(),
    rWet: ctx.createGain(),
    mix: ctx.createGain(),
    comp: ctx.createDynamicsCompressor(),
    makeup: ctx.createGain(),
    output: ctx.createGain(),
  };
  const n = node;
  n.eqLow.type = 'lowshelf'; n.eqLow.frequency.value = 220;
  n.eqMid.type = 'peaking'; n.eqMid.frequency.value = 2200; n.eqMid.Q.value = 0.8;
  n.eqHigh.type = 'highshelf'; n.eqHigh.frequency.value = 7000;
  n.filter.type = 'lowpass'; n.filter.Q.value = 0.6; n.filter.frequency.value = 20000;
  n.shaper.oversample = '2x';
  n.dTone.type = 'lowpass';
  n.chDelay.delayTime.value = 0.014;
  n.chLfo.frequency.value = 0.55;
  n.comp.knee.value = 10; n.comp.attack.value = 0.01; n.comp.release.value = 0.25;

  // liaisons internes de chaque étage (fixes)
  n.eqLow.connect(n.eqMid); n.eqMid.connect(n.eqHigh);
  n.shaper.connect(n.driveWet);
  n.chLfo.connect(n.chDepth); n.chDepth.connect(n.chDelay.delayTime); n.chDelay.connect(n.chWet);
  n.chLfo.start();
  // delay ping-pong : gauche → droite → gauche, filtré à chaque passage
  n.dSend.connect(n.dTone); n.dTone.connect(n.dL);
  n.dL.connect(n.dMerge, 0, 0); n.dR.connect(n.dMerge, 0, 1);
  n.dL.connect(n.dFbL); n.dFbL.connect(n.dR);
  n.dR.connect(n.dFbR); n.dFbR.connect(n.dTone);
  n.dMerge.connect(n.dWet);
  n.rSend.connect(n.rPre); n.rPre.connect(n.rConv); n.rConv.connect(n.rWet);

  // 3.9 : seuls les étages actifs sont branchés. Un nœud débranché n'est plus calculé par le fil audio :
  // avant, l'égaliseur, le filtre, la saturation suréchantillonnée, le chorus (délai modulé), l'écho en boucle
  // et le compresseur tournaient même éteints.
  let wired = '', wireTimer = null;
  function wire(st) {
    [n.input, n.eqHigh, n.filter, n.driveDry, n.driveWet, n.post, n.dry, n.chWet, n.dWet, n.rWet, n.mix, n.comp, n.makeup]
      .forEach(x => { try { x.disconnect(); } catch (_) { /* rien */ } });
    let last = n.input;
    if (st.eq) { last.connect(n.eqLow); last = n.eqHigh; }
    if (st.filter) { last.connect(n.filter); last = n.filter; }
    if (st.drive) { last.connect(n.driveDry); last.connect(n.shaper); n.driveDry.connect(n.post); n.driveWet.connect(n.post); } else last.connect(n.post);
    n.post.connect(n.dry); n.dry.connect(n.mix);
    if (st.chorus) { n.post.connect(n.chDelay); n.chWet.connect(n.mix); }
    if (st.delay) { n.post.connect(n.dSend); n.dWet.connect(n.mix); if (st.reverb) n.dWet.connect(n.rSend); }
    if (st.reverb) { n.post.connect(n.rSend); n.rWet.connect(n.mix); }
    if (st.comp) { n.mix.connect(n.comp); n.comp.connect(n.makeup); } else n.mix.connect(n.makeup);
    n.makeup.connect(n.output);
  }
  function rewire(f, immediate) {
    const st = {
      eq: !!(f.eq.on && (f.eq.low || f.eq.mid || f.eq.high)), filter: !!(f.filter.on && f.filter.cutoff < 19500),
      drive: !!(f.drive.on && f.drive.amount > 0.01), chorus: !!(f.chorus.on && f.chorus.mix > 0), delay: !!(f.delay.on && f.delay.mix > 0),
      reverb: !!(f.reverb.on && f.reverb.mix > 0), comp: !!(f.comp.on && f.comp.amount > 0),
    };
    const sig = JSON.stringify(st);
    if (sig === wired) return;
    const prev = wired ? JSON.parse(wired) : null;
    clearTimeout(wireTimer);
    // un départ qui s'éteint : on laisse son volume descendre (et la queue de réverbération mourir) avant de le débrancher
    const removing = prev && ['chorus', 'delay', 'reverb'].some(k => prev[k] && !st[k]);
    if (removing && !immediate) wireTimer = setTimeout(() => { wired = sig; wire(st); }, 180);
    else { wired = sig; wire(st); }
  }

  let irKey = '', irGeneration=0,irTimer = null, bpm = 84, fx = normalizeFx(null), lastDrive = -1;

  const set = (param, v) => {
    const t = ctx.currentTime;
    try { param.cancelScheduledValues(t); param.setTargetAtTime(v, t, 0.03); } catch (e) { param.value = v; }
  };

  function setIR(immediate) {
    const r = fx.reverb;
    const key = r.size.toFixed(2) + ':' + r.tone.toFixed(2);
    const generation=++irGeneration;clearTimeout(irTimer);if(key===irKey)return;
    clearTimeout(irTimer);
    const run=()=>{if(immediate){irKey=key;n.rConv.buffer=makeIR(ctx,r.size,r.tone);}else prepareRoomIR(ctx,r.size,r.tone).then(buf=>{if(generation===irGeneration){irKey=key;n.rConv.buffer=buf;}},()=>{});};
    if (immediate) run(); else irTimer = setTimeout(run, 160);
  }

  function setTempo(b) {
    bpm = b || bpm;
    const s = DELAY_SYNC[fx.delay.sync] || DELAY_SYNC['1/4'];
    const time = Math.min(2.8, s.beats * 60 / bpm);
    set(n.dL.delayTime, time);
    set(n.dR.delayTime, time);
  }

  function apply(next, { immediate = false } = {}) {
    fx = normalizeFx(next);
    const e = fx.eq.on ? fx.eq : { low: 0, mid: 0, high: 0 };
    set(n.eqLow.gain, e.low); set(n.eqMid.gain, e.mid); set(n.eqHigh.gain, e.high);
    set(n.filter.frequency, fx.filter.on ? fx.filter.cutoff : 20000);
    const dr = fx.drive.on ? fx.drive.amount : 0;
    if (Math.abs(dr - lastDrive) > 0.01) { n.shaper.curve = driveCurve(Math.max(0.01, dr)); lastDrive = dr; }
    set(n.driveWet.gain, dr * 0.85);
    set(n.driveDry.gain, 1 - dr * 0.7);
    const ch = fx.chorus;
    set(n.chWet.gain, ch.on ? ch.mix * 0.8 : 0);
    set(n.chDepth.gain, 0.0005 + ch.depth * 0.006);
    const d = fx.delay;
    set(n.dSend.gain, d.on ? 1 : 0);
    set(n.dWet.gain, d.on ? d.mix : 0);
    set(n.dFbL.gain, d.on ? d.feedback : 0);
    set(n.dFbR.gain, d.on ? d.feedback : 0);
    set(n.dTone.frequency, 900 + d.tone * d.tone * 9000);
    setTempo(bpm);
    const r = fx.reverb;
    set(n.rSend.gain, r.on ? 1 : 0);
    set(n.rWet.gain, r.on ? r.mix * 0.9 : 0);
    set(n.dry.gain, r.on ? 1 - r.mix * 0.35 : 1);
    set(n.rPre.delayTime, r.on ? r.predelay / 1000 : 0);
    if (r.on) setIR(immediate);
    const c = fx.comp.on ? fx.comp.amount : 0;
    set(n.comp.threshold, fx.comp.on ? -6 - 24 * c : 0);
    set(n.comp.ratio, fx.comp.on ? 1.5 + 4.5 * c : 1);
    set(n.makeup.gain, fx.comp.on ? 1 + 0.55 * c : 1);
    rewire(fx, immediate);
  }

  apply(fx, { immediate: true });
  return { input: n.input, output: n.output, apply, setTempo };
}


