import { yieldAudioWork } from './audio-yield.js';
// Prepared PCM belongs to the sample cache. All auxiliary references are weak.
const cache = new WeakMap(), live = new Map(), byContent = new Map(), pending = new Map();
const jobsByBuffer = new WeakMap();
let trimmed = 0, trimmedBytes = 0;
let sequence = 0, copies = 0, copiedBytes = 0, hits = 0, adjusted = 0, prepareMs = 0, yields = 0;
// 3.29.10 : une boucle continue ne rejoue jamais ce qui précède son départ (min(début, boucle)) ni ce qui suit sa
// fin, même pendant le relâchement. Seule cette partie est copiée, gardée et envoyée au moteur natif : Bowed Effigy
// passait de ~5 Mio à ~1 Mio par zone, pour un son identique. Le départ fait donc partie de la signature.
const trimmable = r => r.loopMode === 'loop_continuous';
const signature = r => [r.loopStart,r.loopEnd,r.loopCrossfade,r.loopCrossfadeMode || 'equal_power',trimmable(r) ? 'c'+(r.offset || 0) : r.loopMode || ''].join(':');
const PAD = 128;
export function playableRange(r, length, start) {
  const offset = r.offset || 0;
  if (!trimmable(r) || !(offset < r.loopEnd)) return {base:0,last:length};
  const base = Math.max(0, Math.min(offset, start)), last = Math.min(length, r.loopEnd + PAD);
  return last - base < length * .9 ? {base,last} : {base:0,last:length};
}
function contentKey(r) {
  if (!/^[a-f0-9]{64}$/i.test(r?.sha256 || '') || !Number.isInteger(r.frames) || !Number.isInteger(r.channels) || !Number.isFinite(r.sampleRate)) return null;
  return [r.sha256.toLowerCase(),r.frames,r.channels,r.sampleRate,signature(r)].join(':');
}
export function findPreparedMappedSample(r) {
  if (!r?.loopCrossfade || !r.loopMode?.startsWith('loop_')) return null;
  const key = contentKey(r), value = key && byContent.get(key)?.deref();
  if (!value) { if (key) byContent.delete(key); return null; }
  hits++;
  return { buf:value.buffer, region:r, stream:null, duration:value.buffer.length / value.buffer.sampleRate, mappedLoop:value };
}
export function prepareMappedSample(ctx, s) {
  if (!s?.buf || s.stream || !s.region?.loopCrossfade || s.mappedLoop) return s;
  const shared = findPreparedMappedSample(s.region);
  const value = shared?.mappedLoop || mappedLoop(ctx, s.buf, s.region);
  return { ...s, buf:value.buffer, mappedLoop:value };
}
export async function prepareMappedSampleAsync(ctx, s) {
  if (!s?.buf || s.stream || !s.region?.loopCrossfade || s.mappedLoop) return s;
  const shared = findPreparedMappedSample(s.region);
  if (shared) return { ...s, ...shared };
  const key = contentKey(s.region);
  let jobs = jobsByBuffer.get(s.buf);
  if (!jobs) { jobs = new Map(); jobsByBuffer.set(s.buf, jobs); }
  const loopKey = signature(s.region);
  let job = (key && pending.get(key)) || jobs.get(loopKey);
  if (!job) {
    job = (async () => {
      const blocks = prepareBlocks(ctx, s.buf, s.region);
      let step = blocks.next();
      while (!step.done) { yields++; await yieldAudioWork(); step = blocks.next(); }
      return step.value;
    })();
    jobs.set(loopKey, job);
    if (key) pending.set(key, job);
  }
  try { const value = await job; return { ...s, buf:value.buffer, mappedLoop:value }; }
  finally {
    if (jobs.get(loopKey) === job) jobs.delete(loopKey);
    if (key && pending.get(key) === job) pending.delete(key);
  }
}
export function mappedLoop(ctx, buffer, r) {
  const blocks = prepareBlocks(ctx, buffer, r);
  let step = blocks.next();
  while (!step.done) step = blocks.next();
  return step.value;
}
function* prepareBlocks(ctx, buffer, r) {
  const requested = r.loopCrossfade || 0;
  if (!requested || !r.loopMode?.startsWith('loop_')) return {buffer,start:r.loopStart,end:r.loopEnd};
  let variants = cache.get(buffer);
  if (!variants) { variants = new Map(); cache.set(buffer, variants); }
  const key = signature(r), old = variants.get(key)?.deref();
  if (old) { hits++; return old; }
  const started = performance.now(), a = r.loopStart, b = r.loopEnd;
  const n = Math.min(requested, Math.floor((b-a)/2));
  if (n < 2) throw Error('Fondu de boucle trop court');
  if (a < 0 || b > buffer.length || b <= a) throw Error('Bornes du fondu de boucle invalides');
  // 3.29.39 : fondu avec la matière qui précède le début de boucle (comme sfizz et les échantillonneurs courants) :
  // la boucle garde sa longueur écrite (b − a). Avant, la fin était mélangée avec [a, a+n) et la boucle repartait
  // de a+n, plus courte de n échantillons. Repli sur l'ancien calcul quand il n'y a pas n échantillons avant a.
  const pre = a >= n;
  const {base,last} = playableRange(r, buffer.length, pre ? a : a+n), length = last-base;
  const out = ctx.createBuffer(buffer.numberOfChannels,length,buffer.sampleRate);
  const linear = r.loopCrossfadeMode === 'linear', sources = [], outputs = [];
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const source = buffer.getChannelData(c), target = out.getChannelData(c);
    sources.push(source); outputs.push(target);
    for (let offset = 0; offset < length; offset += 131072) {
      target.set(source.subarray(base+offset,base+Math.min(length,offset+131072)),offset);
      if (length >= 262144) yield;
    }
  }
  for (let i = 0; i < n; i++) {
    const x = i/(n-1), fadeOut = linear ? 1-x : Math.cos(x*Math.PI/2), fadeIn = linear ? x : Math.sin(x*Math.PI/2);
    for (let c = 0; c < sources.length; c++) outputs[c][b-n+i-base] = sources[c][b-n+i]*fadeOut + sources[c][(pre ? a-n : a)+i]*fadeIn;
    if (i && i % 4096 === 0) yield;
  }
  if (base || last < buffer.length) { trimmed++; trimmedBytes += (buffer.length-length)*buffer.numberOfChannels*4; }
  const value = {buffer:out,start:(pre ? a : a+n)-base,end:b-base,base,requested,used:n,adjusted:n!==requested,preLoop:pre};
  const size = out.length*out.numberOfChannels*4;
  if (value.adjusted) adjusted++;
  copies++; copiedBytes+=size; prepareMs+=performance.now()-started;
  if (typeof WeakRef !== 'undefined') {
    variants.set(key,new WeakRef(value)); live.set(++sequence,{ref:new WeakRef(out),bytes:size});
    const identity = contentKey(r);
    if (identity && r.frames === buffer.length && r.channels === buffer.numberOfChannels && r.sampleRate === buffer.sampleRate) {
      byContent.set(identity,new WeakRef(value));
      while (byContent.size > 2048) byContent.delete(byContent.keys().next().value);
    }
    if (live.size > 256) for (const [id,e] of live) if (!e.ref.deref()) live.delete(id);
  }
  return value;
}
export function mappedLoopStats() {
  let bytes=0,cached=0;
  for (const [id,e] of live) { if (e.ref.deref()) {bytes+=e.bytes;cached++;} else live.delete(id); }
  return {bytes,cached,trimmed,trimmedBytes,copies,copiedBytes,hits,prepareMs,adjusted,yields,evictions:0,separateCacheBytes:0,managedBy:'sample-cache',weakReferences:typeof WeakRef!=='undefined'};
}


