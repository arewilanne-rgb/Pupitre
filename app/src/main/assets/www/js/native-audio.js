// 3.27.0 : moteur audio natif (expérimental). NativeAudioContext remplace AudioContext pour la lecture en direct :
// les nœuds, connexions, automations et tampons sont transmis au moteur C++ de l'appli (app/src/main/cpp/pwa),
// qui calcule le même graphe que Chrome hors de la WebView, dans un flux Oboe à faible latence. Le code audio de
// Pupitre ne change pas : il crée ses nœuds comme d'habitude. L'export et Préparer gardent OfflineAudioContext.
//
// Protocole : voir pwa_protocol.h. Les commandes partent à la fin de la tâche (microtâche),
// ou avant si le lot dépasserait 4 Mio. Chaque commande reste entière et l'ordre est conservé.
// Le moteur applique les lots disponibles au début d'un quantum de 128 trames.

import {RepeatedNativeFaults} from './native-output-health.js';
const BIQUAD = ['lowpass', 'highpass', 'bandpass', 'lowshelf', 'highshelf', 'peaking', 'notch', 'allpass'];
const OSC = ['sine', 'square', 'sawtooth', 'triangle'];
const OVERSAMPLE = ['none', '2x', '4x'];
const MODES = ['max', 'clamped-max', 'explicit'];
const INTERP = ['speakers', 'discrete'];
const T = { gain: 1, buffer: 2, biquad: 3, panner: 4, osc: 5, delay: 6, splitter: 7, merger: 8, shaper: 9, comp: 10, conv: 11, analyser: 12, iir: 13, constant: 14, capture: 15, voice: 16, limiter: 17 };
const FLT_MAX = 3.4028234663852886e38;
const PART = 1 << 18; // floats par morceau de tampon envoyé
// Le JNI refuse tout message > 16 Mio. Réserver chaque commande entière avant de
// l'écrire : les petits tampons et courbes ne doivent pas former un lot géant.
const BATCH_BYTES = 4 * 1024 * 1024;
const BRIDGE_BYTES = 16 * 1024 * 1024;
const PREPARE_PART = 1 << 14; // preparation: bounded 64 KiB payload, then yield to the UI

const domError = (name, msg) => { try { return new DOMException(msg, name); } catch (_) { const e = new Error(msg); e.name = name; return e; } };

// Rend la main à l'interface sans le plancher de 4 ms des minuteries imbriquées
let yieldPort=null;const yieldQueue=[];
function yieldToUi(){
  if(globalThis.scheduler?.yield)return globalThis.scheduler.yield();
  if(typeof MessageChannel==='undefined')return new Promise(r=>setTimeout(r,0));
  if(!yieldPort){const c=new MessageChannel();c.port1.onmessage=()=>{const r=yieldQueue.shift();if(r)r();};yieldPort=c.port2;}
  return new Promise(r=>{yieldQueue.push(r);yieldPort.postMessage(0);});
}
// ---------------------------------------------------------------------------------------------------------------
// Encodeur

class Encoder {
  constructor(flush) { this.flush = flush; this.buf = new ArrayBuffer(1 << 16); this.dv = new DataView(this.buf); this.u8 = new Uint8Array(this.buf); this.n = 0; }
  command(bytes) {
    if (!Number.isSafeInteger(bytes) || bytes < 1 || bytes > BRIDGE_BYTES)
      throw new RangeError('Commande audio individuelle supérieure à 16 Mio');
    if (this.n && this.n + bytes > BATCH_BYTES) this.flush();
    this.need(bytes);
  }
  need(k) {
    if (this.n + k <= this.buf.byteLength) return;
    let size = this.buf.byteLength * 2; while (size < this.n + k) size *= 2;
    const nb = new ArrayBuffer(size); new Uint8Array(nb).set(this.u8.subarray(0, this.n));
    this.buf = nb; this.dv = new DataView(nb); this.u8 = new Uint8Array(nb);
  }
  u8v(v) { this.need(1); this.dv.setUint8(this.n, v); this.n += 1; }
  u16(v) { this.need(2); this.dv.setUint16(this.n, v, true); this.n += 2; }
  i16(v) { this.need(2); this.dv.setInt16(this.n, v, true); this.n += 2; }
  u32(v) { this.need(4); this.dv.setUint32(this.n, v, true); this.n += 4; }
  f32(v) { this.need(4); this.dv.setFloat32(this.n, v, true); this.n += 4; }
  f64(v) { this.need(8); this.dv.setFloat64(this.n, v, true); this.n += 8; }
  floats(a) {
    this.need(a.length * 4);
    if (this.n % 4 === 0) new Float32Array(this.buf, this.n, a.length).set(a);
    else for (let i = 0; i < a.length; i++) this.dv.setFloat32(this.n + i * 4, a[i], true);
    this.n += a.length * 4;
  }
  take() { const out = this.u8.slice(0, this.n); this.n = 0; return out; }
}

// ---------------------------------------------------------------------------------------------------------------
// Transports : pont Android (window.PupitreEngine) ou enregistreur (tests).

function toBase64(u8) {
  if(typeof u8.toBase64==='function')return u8.toBase64();
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}
function floatsFromBase64(b64) {
  if (!b64) return new Float32Array(0);
  if(typeof Uint8Array.fromBase64==='function'){const u8=Uint8Array.fromBase64(b64);return new Float32Array(u8.buffer,u8.byteOffset,u8.byteLength>>2);}
  const s = atob(b64), u8 = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
  return new Float32Array(u8.buffer, 0, u8.length >> 2);
}

export class BridgeTransport {
  constructor(bridge) { this.b = bridge; }
  start(opts) { return JSON.parse(this.b.engineStart(JSON.stringify(opts || {})) || '{}'); }
  submit(u8) { const err = this.b.engineSubmit(toBase64(u8)); if (err) throw new Error(err); }
  poll() { return JSON.parse(this.b.engineState() || '{}'); }
  now() { return Number(this.b.engineNow()); }
  analyser(id, n) { return floatsFromBase64(this.b.engineAnalyser(id, n)); }
  // 3.29.25 : tous les vu-mètres déclarés (commande 17) en un appel : [crête, carré moyen] par analyseur
  meters() { return floatsFromBase64(this.b.engineAnalyser(-1, 0)); }
  capture(id) { return floatsFromBase64(this.b.engineCapture(id)); }
  suspend(on) { this.b.engineSuspend(!!on); }
  close() { this.b.engineStop(); }
}

export class RecordingTransport {
  constructor(sampleRate = 48000, caps = '') { this.sampleRate = sampleRate; this.messages = []; this.offline = true; this.caps = caps; }
  start() { return { ok: true, sampleRate: this.sampleRate, burst: 128, buffer: 256, caps: this.caps }; }
  meters() { return new Float32Array(0); }
  submit(u8) { this.messages.push(u8); }
  poll() { return { frames: 0, ended: [] }; }
  now() { return performance.now() * 1e6; }
  analyser(_, n) { return new Float32Array(n); }
  capture() { return new Float32Array(0); }
  suspend() {}
  close() {}
  // Journal : [u32 taille][octets]… (lu par tools/native-engine/pwa-render)
  log() {
    const total = this.messages.reduce((s, m) => s + 4 + m.length, 0), out = new Uint8Array(total), dv = new DataView(out.buffer);
    let p = 0;
    for (const m of this.messages) { dv.setUint32(p, m.length, true); out.set(m, p + 4); p += 4 + m.length; }
    return out;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// AudioParam

class NativeAudioParam {
  constructor(node, index, def, min, max, rate = 'a-rate', fixed = false) {
    this._node = node; this._i = index; this._v = def; this._rate = rate; this._fixed = fixed;
    this.defaultValue = def; this.minValue = min; this.maxValue = max;
    this._curves = []; // [début, fin] des courbes, pour les erreurs NotSupportedError
    this._times = [];
  }
  get value() { return this._v; }
  set value(v) {
    v = Math.fround(+v);
    if (!Number.isFinite(v)) throw new TypeError('Valeur non finie');
    this._check(this._node.context.currentTime, false);
    this._v = v; this._ev(0, v, this._node.context.currentTime);
  }
  get automationRate() { return this._rate; }
  set automationRate(r) {
    if (r !== 'a-rate' && r !== 'k-rate') return;
    if (this._fixed && r !== this._rate) throw domError('InvalidStateError', 'Vitesse d\'automation imposée');
    this._rate = r; this._node._attr(20 + this._i, r === 'k-rate' ? 1 : 0);
  }
  _check(t, curve, d = 0) {
    const ct = this._node.context.currentTime;
    if (this._curves.length > 8) this._curves = this._curves.filter(c => c[1] > ct - 1);
    for (const [a, b] of this._curves) {
      if (curve ? (t < b && t + d > a) || (t <= a && t + d >= b) : (t > a && t < b)) throw domError('NotSupportedError', 'Automation superposée à une courbe');
    }
    if (curve) {
      if (this._times.length > 64) this._times = this._times.filter(x => x > ct - 1);
      for (const x of this._times) if (x > t && x < t + d) throw domError('NotSupportedError', 'Automation superposée à une courbe');
    }
  }
  _time(t) {
    t = +t;
    if (!Number.isFinite(t)) throw new TypeError('Date non finie');
    if (t < 0) throw new RangeError('Date négative');
    return Math.max(t, 0);
  }
  _ev(kind, v, t, tau) {
    const e = this._node.context._enc; this._node.context._touch();
    e.command(kind === 3 ? 27 : 19); e.u8v(6); e.u32(this._node._id); e.u8v(this._i); e.u8v(kind); e.f32(v); e.f64(t);
    if (kind === 3) e.f64(tau);
  }
  _note(v, t) { this._times.push(t); if (t <= this._node.context.currentTime) this._v = Math.fround(v); }
  setValueAtTime(v, t) {
    t = this._time(t); v = Math.fround(+v); if (!Number.isFinite(v)) throw new TypeError('Valeur non finie');
    this._check(t, false); this._ev(0, v, t); this._note(v, t); return this;
  }
  linearRampToValueAtTime(v, t) {
    t = this._time(t); v = Math.fround(+v); if (!Number.isFinite(v)) throw new TypeError('Valeur non finie');
    this._check(t, false); this._ev(1, v, t); this._note(v, t); return this;
  }
  exponentialRampToValueAtTime(v, t) {
    t = this._time(t); v = Math.fround(+v); if (!Number.isFinite(v)) throw new TypeError('Valeur non finie');
    if (v === 0) throw new RangeError('La cible d\'une rampe exponentielle ne peut pas valoir 0');
    this._check(t, false); this._ev(2, v, t); this._note(v, t); return this;
  }
  setTargetAtTime(v, t, tau) {
    t = this._time(t); v = Math.fround(+v); tau = +tau;
    if (!Number.isFinite(v) || !Number.isFinite(tau)) throw new TypeError('Valeur non finie');
    if (tau < 0) throw new RangeError('Constante de temps négative');
    this._check(t, false); this._ev(3, v, t, tau); this._times.push(t); return this;
  }
  setValueCurveAtTime(curve, t, d) {
    t = this._time(t); d = +d;
    if (!(d > 0) || !Number.isFinite(d)) throw new RangeError('Durée invalide');
    const c = curve instanceof Float32Array ? curve : Float32Array.from(curve);
    if (c.length < 2) throw domError('InvalidStateError', 'Courbe trop courte');
    for (let i = 0; i < c.length; i++) if (!Number.isFinite(c[i])) throw new TypeError('Courbe non finie');
    this._check(t, true, d);
    const e = this._node.context._enc; this._node.context._touch();
    e.command(27 + c.length * 4); e.u8v(6); e.u32(this._node._id); e.u8v(this._i); e.u8v(4); e.f64(t); e.f64(d); e.u32(c.length); e.floats(c);
    this._curves.push([t, t + d]);
    if (t <= this._node.context.currentTime) this._v = c[0];
    return this;
  }
  cancelScheduledValues(t) {
    t = this._time(t);
    const e = this._node.context._enc; this._node.context._touch();
    e.command(15); e.u8v(6); e.u32(this._node._id); e.u8v(this._i); e.u8v(5); e.f64(t);
    this._curves = this._curves.filter(c => c[0] < t); this._times = this._times.filter(x => x < t);
    return this;
  }
  cancelAndHoldAtTime(t) {
    t = this._time(t);
    const e = this._node.context._enc; this._node.context._touch();
    e.command(15); e.u8v(6); e.u32(this._node._id); e.u8v(this._i); e.u8v(6); e.f64(t);
    this._curves = this._curves.filter(c => c[0] < t).map(c => [c[0], Math.min(c[1], t)]); this._times = this._times.filter(x => x <= t);
    return this;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// AudioNode

class NativeAudioNode extends EventTarget {
  constructor(ctx, type, opts, nIn, nOut, cc = 2, mode = 'max', interp = 'speakers') {
    super();
    this._ctx = ctx; this._id = type === 0 ? 1 : ctx._nextId++; this._nIn = nIn; this._nOut = nOut;
    this._cc = cc; this._mode = mode; this._interp = interp; this._links = new Set();
    if (type !== 0) {
      const e = ctx._enc; ctx._touch();
      e.command(8 + opts.length * 8); e.u8v(1); e.u32(this._id); e.u8v(type); e.u16(opts.length); for (const o of opts) e.f64(o);
      ctx._registry?.register(this, this._id);
    }
  }
  get context() { return this._ctx; }
  get numberOfInputs() { return this._nIn; }
  get numberOfOutputs() { return this._nOut; }
  get channelCount() { return this._cc; }
  set channelCount(v) { v = v | 0; if (v < 1 || v > 32) throw domError('NotSupportedError', 'Nombre de canaux invalide'); this._cc = v; this._attr(9, v); }
  get channelCountMode() { return this._mode; }
  set channelCountMode(v) { const i = MODES.indexOf(v); if (i < 0) return; this._mode = v; this._attr(10, i); }
  get channelInterpretation() { return this._interp; }
  set channelInterpretation(v) { const i = INTERP.indexOf(v); if (i < 0) return; this._interp = v; this._attr(11, i); }
  _attr(a, v) { const e = this._ctx._enc; this._ctx._touch(); e.command(14); e.u8v(7); e.u32(this._id); e.u8v(a); e.f64(v); }
  _param(i, def, min, max, rate, fixed) { return new NativeAudioParam(this, i, def, min, max, rate, fixed); }
  connect(dest, output = 0, input = 0) {
    if (output < 0 || output >= this._nOut) throw domError('IndexSizeError', 'Sortie inexistante');
    if (dest instanceof NativeAudioParam) {
      if (dest._node._ctx !== this._ctx) throw domError('InvalidAccessError', 'Autre contexte');
      const e = this._ctx._enc; this._ctx._touch();
      e.command(12); e.u8v(3); e.u32(this._id); e.u16(output); e.u32(dest._node._id); e.u8v(dest._i);
      this._links.add(`${output}:p${dest._node._id}:${dest._i}`);
      dest._node._keep(this);
      return undefined;
    }
    if (!(dest instanceof NativeAudioNode)) throw new TypeError('Destination invalide (AudioNode ou AudioParam attendu)');
    if (dest._ctx !== this._ctx) throw domError('InvalidAccessError', 'Autre contexte');
    if (input < 0 || input >= dest._nIn) throw domError('IndexSizeError', 'Entrée inexistante');
    const e = this._ctx._enc; this._ctx._touch();
    e.command(13); e.u8v(2); e.u32(this._id); e.u16(output); e.u32(dest._id); e.u16(input);
    this._links.add(`${output}:${dest._id}:${input}`);
    dest._keep(this);
    return dest;
  }
  // Un nœud alimenté par un autre reste joignable tant que la connexion existe (comme WebAudio).
  _keep() {}
  disconnect(a, b, c) {
    const e = this._ctx._enc; this._ctx._touch();
    const send = (out, dst, inp) => { e.command(13); e.u8v(4); e.u32(this._id); e.i16(out); e.u32(dst); e.i16(inp); };
    if (a === undefined) { send(-1, 0, -1); this._links.clear(); return; }
    if (typeof a === 'number') {
      if (a < 0 || a >= this._nOut) throw domError('IndexSizeError', 'Sortie inexistante');
      send(a, 0, -1); for (const k of [...this._links]) if (k.startsWith(a + ':')) this._links.delete(k); return;
    }
    if (a instanceof NativeAudioParam) {
      const id = a._node._id, keys = [...this._links].filter(k => k.endsWith(`:p${id}:${a._i}`) && (b === undefined || k.startsWith(b + ':')));
      if (!keys.length) throw domError('InvalidAccessError', 'Pas de connexion vers ce paramètre');
      e.command(12); e.u8v(5); e.u32(this._id); e.i16(b === undefined ? -1 : b); e.u32(id); e.u8v(a._i);
      keys.forEach(k => this._links.delete(k)); return;
    }
    if (a instanceof NativeAudioNode) {
      const keys = [...this._links].filter(k => { const [o, d, i] = k.split(':'); return d === String(a._id) && (b === undefined || +o === b) && (c === undefined || +i === c); });
      if (!keys.length) throw domError('InvalidAccessError', 'Pas de connexion vers ce nœud');
      send(b === undefined ? -1 : b, a._id, c === undefined ? -1 : c);
      keys.forEach(k => this._links.delete(k)); return;
    }
    throw new TypeError('Argument de disconnect invalide');
  }
}

class NativeScheduled extends NativeAudioNode {
  constructor(...a) { super(...a); this._started = false; this.onended = null; }
  start(when = 0, offset, duration) {
    if (this._started) throw domError('InvalidStateError', 'Déjà démarré');
    when = +when; if (!Number.isFinite(when) || when < 0) throw new RangeError('Date invalide');
    this._started = true;
    this._beforeStart?.();
    const e = this._ctx._enc; this._ctx._touch();
    e.command(29); e.u8v(10); e.u32(this._id); e.f64(when); e.f64(offset === undefined ? 0 : Math.max(0, +offset)); e.f64(duration === undefined ? -1 : Math.max(0, +duration));
    this._ctx._playing.set(this._id, this);
  }
  stop(when = 0) {
    if (!this._started) throw domError('InvalidStateError', 'Pas démarré');
    when = +when; if (!Number.isFinite(when) || when < 0) throw new RangeError('Date invalide');
    const e = this._ctx._enc; this._ctx._touch();
    e.command(13); e.u8v(11); e.u32(this._id); e.f64(when);
  }
  _ended() {
    this._ctx._playing.delete(this._id);
    const ev = new Event('ended');
    try { if (typeof this.onended === 'function') this.onended(ev); } catch (err) { console.error(err); }
    this.dispatchEvent(ev);
  }
}

class NGain extends NativeAudioNode {
  constructor(ctx) { super(ctx, T.gain, [], 1, 1); this.gain = this._param(0, 1, -FLT_MAX, FLT_MAX); }
}

class NBufferSource extends NativeScheduled {
  constructor(ctx) {
    super(ctx, T.buffer, [], 0, 1);
    this.playbackRate = this._param(0, 1, -FLT_MAX, FLT_MAX, 'k-rate', true);
    this.detune = this._param(1, 0, -FLT_MAX, FLT_MAX, 'k-rate', true);
    this._buf = null; this._loop = false; this._ls = 0; this._le = 0;
  }
  get buffer() { return this._buf; }
  set buffer(b) {
    if (b !== null && !(b instanceof AudioBuffer)) throw new TypeError('AudioBuffer attendu');
    if (this._buf && b !== null) throw domError('InvalidStateError', 'Tampon déjà fixé');
    this._buf = b;
    const id = b ? this._ctx._upload(b) : 0;
    const e = this._ctx._enc; e.command(10); e.u8v(8); e.u32(this._id); e.u32(id); e.u8v(0);
  }
  get loop() { return this._loop; }
  set loop(v) { this._loop = !!v; this._attr(3, this._loop ? 1 : 0); }
  get loopStart() { return this._ls; }
  set loopStart(v) { this._ls = +v || 0; this._attr(4, this._ls); }
  get loopEnd() { return this._le; }
  set loopEnd(v) { this._le = +v || 0; this._attr(5, this._le); }
}

// 3.29.25 : voix d'échantillon fusionnée (nœud natif 16, voir pwa_nodes.cpp). Pour le reste de l'appli c'est un GainNode
// (entrée × gain) ; elle porte en plus une source d'échantillon et un filtre passe-bas internes, présentés avec l'interface
// d'un AudioBufferSourceNode (voice.source) et d'un BiquadFilterNode réduit (voice.lowpass(hz)) : une note d'échantillon
// ne fait plus qu'un nœud au lieu de trois.
class NVoice extends NativeAudioNode {
  constructor(ctx) {
    super(ctx, T.voice, [], 1, 1);
    this.gain = this._param(0, 1, -FLT_MAX, FLT_MAX);
    this._rate = this._param(1, 1, -FLT_MAX, FLT_MAX, 'k-rate', true);
    this._detune = this._param(2, 0, -FLT_MAX, FLT_MAX, 'k-rate', true);
    this._freq = this._param(3, 350, 0, ctx.sampleRate / 2);
    this._q = this._param(4, 1, -FLT_MAX, FLT_MAX);
    // 3.29.40 : plateau aigu qui compense l'interpolation linéaire (voir audio.js interpComp)
    if (ctx._caps.has('voicecomp')) { this._cf = this._param(5, 12000, 0, ctx.sampleRate / 2, 'k-rate', true); this._cg = this._param(6, 0, -40, 40, 'k-rate', true); }
    this._source = null; this._filter = null;
  }
  get isPupitreVoice() { return true; }
  get canCompensate() { return !!this._cf; }
  compensate(hz, db) { if (!this._cf) return false; this._cf.value = hz; this._cg.value = db; this._attr(13, 1); return true; }
  get source() { return this._source || (this._source = new NVoiceSource(this)); }
  lowpass(hz, q = 0.5) {
    if (!this._filter) { this._attr(12, 1); this._filter = { type: 'lowpass', frequency: this._freq, Q: this._q, internal: true, connect() {}, disconnect() {} }; }
    this._freq.value = hz; this._q.value = q; this._filter.hz = hz;
    return this._filter;
  }
}
class NVoiceSource extends EventTarget {
  constructor(v) {
    super(); this._v = v; this.playbackRate = v._rate; this.detune = v._detune;
    this._buf = null; this._loop = false; this._ls = 0; this._le = 0; this._started = false; this.onended = null;
  }
  get internal() { return true; }
  get context() { return this._v._ctx; }
  get buffer() { return this._buf; }
  set buffer(b) {
    if (b !== null && !(b instanceof AudioBuffer)) throw new TypeError('AudioBuffer attendu');
    if (this._buf && b !== null) throw domError('InvalidStateError', 'Tampon déjà fixé');
    this._buf = b;
    const ctx = this._v._ctx, id = b ? ctx._upload(b) : 0;
    const e = ctx._enc; e.command(10); e.u8v(8); e.u32(this._v._id); e.u32(id); e.u8v(0);
  }
  get loop() { return this._loop; }
  set loop(v) { this._loop = !!v; this._v._attr(3, this._loop ? 1 : 0); }
  get loopStart() { return this._ls; }
  set loopStart(v) { this._ls = +v || 0; this._v._attr(4, this._ls); }
  get loopEnd() { return this._le; }
  set loopEnd(v) { this._le = +v || 0; this._v._attr(5, this._le); }
  // déjà branchée à l'intérieur de la voix (filtre puis gain)
  connect(dest) { return dest; }
  disconnect() {}
  start(when = 0, offset, duration) {
    if (this._started) throw domError('InvalidStateError', 'Déjà démarré');
    when = +when; if (!Number.isFinite(when) || when < 0) throw new RangeError('Date invalide');
    this._started = true;
    const ctx = this._v._ctx, e = ctx._enc; ctx._touch();
    e.command(29); e.u8v(10); e.u32(this._v._id); e.f64(when); e.f64(offset === undefined ? 0 : Math.max(0, +offset)); e.f64(duration === undefined ? -1 : Math.max(0, +duration));
    ctx._playing.set(this._v._id, this);
  }
  stop(when = 0) {
    if (!this._started) throw domError('InvalidStateError', 'Pas démarré');
    when = +when; if (!Number.isFinite(when) || when < 0) throw new RangeError('Date invalide');
    const ctx = this._v._ctx, e = ctx._enc; ctx._touch();
    e.command(13); e.u8v(11); e.u32(this._v._id); e.f64(when);
  }
  _ended() {
    this._v._ctx._playing.delete(this._v._id);
    const ev = new Event('ended');
    try { if (typeof this.onended === 'function') this.onended(ev); } catch (err) { console.error(err); }
    this.dispatchEvent(ev);
  }
}

const biquadResponse = (type, f0, Q, gain, detune, sr, freqs, mag, phase) => {
  const nyq = sr / 2, f = Math.max(0, Math.min(1, f0 * Math.pow(2, detune / 1200) / nyq)), A = Math.pow(10, gain / 40);
  let b0 = 1, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;
  const w = Math.PI * f, cs = Math.cos(w), sn = Math.sin(w);
  const set = (...k) => { [b0, b1, b2, a0, a1, a2] = k; };
  const aQ = sn / (2 * Q), aDb = sn / (2 * Math.pow(10, Q / 20)), aS = sn / 2 * Math.SQRT2, k2 = 2 * Math.sqrt(A) * aS;
  switch (type) {
    case 'lowpass': if (f === 1) set(1, 0, 0, 1, 0, 0); else if (f > 0) set((1 - cs) / 2, 1 - cs, (1 - cs) / 2, 1 + aDb, -2 * cs, 1 - aDb); else set(0, 0, 0, 1, 0, 0); break;
    case 'highpass': if (f === 1) set(0, 0, 0, 1, 0, 0); else if (f > 0) set((1 + cs) / 2, -(1 + cs), (1 + cs) / 2, 1 + aDb, -2 * cs, 1 - aDb); else set(1, 0, 0, 1, 0, 0); break;
    case 'bandpass': if (f > 0 && f < 1) { if (Q > 0) set(aQ, 0, -aQ, 1 + aQ, -2 * cs, 1 - aQ); else set(1, 0, 0, 1, 0, 0); } else set(0, 0, 0, 1, 0, 0); break;
    case 'lowshelf': if (f === 1) set(A * A, 0, 0, 1, 0, 0); else if (f > 0) set(A * ((A + 1) - (A - 1) * cs + k2), 2 * A * ((A - 1) - (A + 1) * cs), A * ((A + 1) - (A - 1) * cs - k2), (A + 1) + (A - 1) * cs + k2, -2 * ((A - 1) + (A + 1) * cs), (A + 1) + (A - 1) * cs - k2); else set(1, 0, 0, 1, 0, 0); break;
    case 'highshelf': if (f === 1) set(1, 0, 0, 1, 0, 0); else if (f > 0) set(A * ((A + 1) + (A - 1) * cs + k2), -2 * A * ((A - 1) + (A + 1) * cs), A * ((A + 1) + (A - 1) * cs - k2), (A + 1) - (A - 1) * cs + k2, 2 * ((A - 1) - (A + 1) * cs), (A + 1) - (A - 1) * cs - k2); else set(A * A, 0, 0, 1, 0, 0); break;
    case 'peaking': if (f > 0 && f < 1) { if (Q > 0) set(1 + aQ * A, -2 * cs, 1 - aQ * A, 1 + aQ / A, -2 * cs, 1 - aQ / A); else set(A * A, 0, 0, 1, 0, 0); } else set(1, 0, 0, 1, 0, 0); break;
    case 'notch': if (f > 0 && f < 1) { if (Q > 0) set(1, -2 * cs, 1, 1 + aQ, -2 * cs, 1 - aQ); else set(0, 0, 0, 1, 0, 0); } else set(1, 0, 0, 1, 0, 0); break;
    case 'allpass': if (f > 0 && f < 1) { if (Q > 0) set(1 - aQ, -2 * cs, 1 + aQ, 1 + aQ, -2 * cs, 1 - aQ); else set(-1, 0, 0, 1, 0, 0); } else set(1, 0, 0, 1, 0, 0); break;
  }
  iirResponse([b0 / a0, b1 / a0, b2 / a0], [1, a1 / a0, a2 / a0], sr, freqs, mag, phase);
};
function iirResponse(b, a, sr, freqs, mag, phase) {
  for (let i = 0; i < freqs.length; i++) {
    const fr = freqs[i];
    if (!(fr >= 0 && fr <= sr / 2)) { mag[i] = NaN; phase[i] = NaN; continue; }
    const w = -2 * Math.PI * fr / sr;
    let nr = 0, ni = 0, dr = 0, di = 0;
    b.forEach((c, k) => { nr += c * Math.cos(w * k); ni += c * Math.sin(w * k); });
    a.forEach((c, k) => { dr += c * Math.cos(w * k); di += c * Math.sin(w * k); });
    const den = dr * dr + di * di, re = (nr * dr + ni * di) / den, im = (ni * dr - nr * di) / den;
    mag[i] = Math.hypot(re, im); phase[i] = Math.atan2(im, re);
  }
}

class NBiquad extends NativeAudioNode {
  constructor(ctx) {
    super(ctx, T.biquad, [], 1, 1);
    const nyq = ctx.sampleRate / 2;
    this.frequency = this._param(0, 350, 0, nyq); this.Q = this._param(1, 1, -FLT_MAX, FLT_MAX);
    this.gain = this._param(2, 0, -FLT_MAX, 1541.27); this.detune = this._param(3, 0, -153600, 153600);
    this._type = 'lowpass';
  }
  get type() { return this._type; }
  set type(v) { const i = BIQUAD.indexOf(v); if (i < 0) return; this._type = v; this._attr(1, i); }
  getFrequencyResponse(freqs, mag, phase) { biquadResponse(this._type, this.frequency.value, this.Q.value, this.gain.value, this.detune.value, this._ctx.sampleRate, freqs, mag, phase); }
}

class NIIR extends NativeAudioNode {
  constructor(ctx, ff, fb) {
    const b = Array.from(ff), a = Array.from(fb);
    if (!b.length || b.length > 20 || !a.length || a.length > 20) throw domError('NotSupportedError', 'Coefficients invalides');
    if (a[0] === 0) throw domError('InvalidStateError', 'Premier coefficient de rétroaction nul');
    super(ctx, T.iir, [b.length, ...b, a.length, ...a], 1, 1);
    this._b = b.map(x => x / a[0]); this._a = a.map(x => x / a[0]);
  }
  getFrequencyResponse(freqs, mag, phase) { iirResponse(this._b, this._a, this._ctx.sampleRate, freqs, mag, phase); }
}

class NPanner extends NativeAudioNode {
  constructor(ctx) { super(ctx, T.panner, [], 1, 1, 2, 'clamped-max'); this.pan = this._param(0, 0, -1, 1); }
  set channelCount(v) { if (v > 2) throw domError('NotSupportedError', 'Deux canaux au plus'); super.channelCount = v; }
  get channelCount() { return super.channelCount; }
}

export class NativePeriodicWave {
  constructor(real, imag, disable) { this._real = Float32Array.from(real || []); this._imag = Float32Array.from(imag || []); this._disable = !!disable; }
}

class NOscillator extends NativeScheduled {
  constructor(ctx) {
    super(ctx, T.osc, [], 0, 1);
    const nyq = ctx.sampleRate / 2;
    this.frequency = this._param(0, 440, -nyq, nyq); this.detune = this._param(1, 0, -153600, 153600);
    this._type = 'sine';
  }
  get type() { return this._type; }
  set type(v) {
    if (v === 'custom') throw domError('InvalidStateError', 'Utiliser setPeriodicWave');
    const i = OSC.indexOf(v); if (i < 0) return; this._type = v; this._attr(2, i);
  }
  setPeriodicWave(w) {
    if (!(w instanceof NativePeriodicWave)) throw new TypeError('PeriodicWave attendue');
    const n = Math.max(w._real.length, w._imag.length), re = new Float32Array(n), im = new Float32Array(n);
    re.set(w._real); im.set(w._imag);
    const e = this._ctx._enc; this._ctx._touch();
    e.command(10 + n * 8); e.u8v(15); e.u32(this._id); e.u32(n); e.floats(re); e.floats(im); e.u8v(w._disable ? 1 : 0);
    this._type = 'custom';
  }
}

class NConstant extends NativeScheduled {
  constructor(ctx) { super(ctx, T.constant, [], 0, 1); this.offset = this._param(0, 1, -FLT_MAX, FLT_MAX); }
}

class NDelay extends NativeAudioNode {
  constructor(ctx, max = 1) {
    if (!(max > 0) || max >= 180) throw domError('NotSupportedError', 'Délai maximal invalide');
    super(ctx, T.delay, [max], 1, 1);
    this.delayTime = this._param(0, 0, 0, max);
  }
}

class NSplitter extends NativeAudioNode {
  constructor(ctx, n = 6) { if (n < 1 || n > 32) throw domError('IndexSizeError', 'Sorties invalides'); super(ctx, T.splitter, [n], 1, n, n, 'explicit', 'discrete'); }
}
class NMerger extends NativeAudioNode {
  constructor(ctx, n = 6) { if (n < 1 || n > 32) throw domError('IndexSizeError', 'Entrées invalides'); super(ctx, T.merger, [n], n, 1, 1, 'explicit', 'speakers'); }
}

class NShaper extends NativeAudioNode {
  constructor(ctx) { super(ctx, T.shaper, [], 1, 1); this._curve = null; this._os = 'none'; }
  get curve() { return this._curve; }
  set curve(c) {
    if (c !== null && c !== undefined && c.length < 2) throw domError('InvalidStateError', 'Courbe trop courte');
    this._curve = c || null;
    const e = this._ctx._enc; this._ctx._touch();
    e.command(9 + (c ? c.length * 4 : 0)); e.u8v(9); e.u32(this._id);
    if (!c) e.u32(0); else { const f = c instanceof Float32Array ? c : Float32Array.from(c); e.u32(f.length); e.floats(f); }
  }
  get oversample() { return this._os; }
  set oversample(v) { const i = OVERSAMPLE.indexOf(v); if (i < 0) return; this._os = v; this._attr(6, i); }
}

const fftCache = new Map();
// Tables de la FFT par taille : inversion de bits, fenêtre de Blackman, cos/sin de −2πj/n
export function fftTables(n) {
  let t = fftCache.get(n); if (t) return t;
  const bits = Math.log2(n) | 0, rev = new Uint32Array(n), win = new Float64Array(n), cos = new Float64Array(n / 2), sin = new Float64Array(n / 2);
  for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); rev[i] = r; win[i] = 0.42 - 0.5 * Math.cos(2 * Math.PI * i / n) + 0.08 * Math.cos(4 * Math.PI * i / n); }
  for (let j = 0; j < n / 2; j++) { cos[j] = Math.cos(-2 * Math.PI * j / n); sin[j] = Math.sin(-2 * Math.PI * j / n); }
  t = { rev, win, cos, sin }; fftCache.set(n, t); return t;
}

class NCompressor extends NativeAudioNode {
  constructor(ctx) {
    super(ctx, T.comp, [], 1, 1, 2, 'clamped-max');
    this.threshold = this._param(0, -24, -100, 0, 'k-rate', true); this.knee = this._param(1, 30, 0, 40, 'k-rate', true);
    this.ratio = this._param(2, 12, 1, 20, 'k-rate', true); this.attack = this._param(3, 0.003, 0, 1, 'k-rate', true);
    this.release = this._param(4, 0.25, 0, 1, 'k-rate', true);
  }
  get reduction() { this._ctx._poll(); return this._ctx._reduction.get(this._id) || 0; }
}
// 3.29.39 : garde-fou à anticipation du moteur natif (même calcul que le worklet pupitre-limiter de l'export)
class NLimiter extends NativeAudioNode {
  constructor(ctx) {
    super(ctx, T.limiter, [], 1, 1, 2, 'max');
    this.ceiling = this._param(0, 0.891, 0.05, 1, 'k-rate', true); this.release = this._param(1, 0.25, 0.01, 3, 'k-rate', true);
    this.isp = this._param(2, 0, 0, 1, 'k-rate', true);
  }
  get reduction() { this._ctx._poll(); return this._ctx._reduction.get(this._id) || 0; }
}

class NConvolver extends NativeAudioNode {
  constructor(ctx) { super(ctx, T.conv, [], 1, 1, 2, 'clamped-max'); this._buf = null; this._norm = true; }
  get normalize() { return this._norm; }
  set normalize(v) { this._norm = !!v; this._attr(7, this._norm ? 1 : 0); }
  get buffer() { return this._buf; }
  set buffer(b) {
    if (b !== null && !(b instanceof AudioBuffer)) throw new TypeError('AudioBuffer attendu');
    if (b && ![1, 2, 4].includes(b.numberOfChannels)) throw domError('NotSupportedError', 'Réponse à 1, 2 ou 4 canaux');
    if (b && b.sampleRate !== this._ctx.sampleRate) throw domError('NotSupportedError', 'Fréquence de la réponse différente du contexte');
    this._buf = b;
    const id = b ? this._ctx._upload(b) : 0;
    const e = this._ctx._enc; e.command(10); e.u8v(8); e.u32(this._id); e.u32(id); e.u8v(this._norm ? 1 : 0);
  }
}

class NAnalyser extends NativeAudioNode {
  constructor(ctx) {
    super(ctx, T.analyser, [], 1, 1, 2, 'max');
    this._fft = 2048; this.minDecibels = -100; this.maxDecibels = -30; this.smoothingTimeConstant = 0.8; this._spec = null;
  }
  get fftSize() { return this._fft; }
  set fftSize(v) { v = v | 0; if (v < 32 || v > 32768 || (v & (v - 1))) throw domError('IndexSizeError', 'Taille invalide'); this._fft = v; this._attr(8, v); }
  get frequencyBinCount() { return this._fft / 2; }
  getFloatTimeDomainData(arr) { const d = this._ctx._t.analyser(this._id, Math.min(arr.length, this._fft)); arr.set(d.subarray(0, Math.min(arr.length, d.length))); }
  // 3.29.25 : crête et carré moyen des n dernières trames, calculés par le moteur ; tous les vu-mètres d'une image sont lus
  // en un seul appel au pont (null si le moteur ne le permet pas : relire les échantillons)
  levels(n) { return this._ctx._meterLevels(this, Math.min(n, this._fft)); }
  getByteTimeDomainData(arr) {
    const d = this._ctx._t.analyser(this._id, Math.min(arr.length, this._fft));
    for (let i = 0; i < Math.min(arr.length, d.length); i++) arr[i] = Math.max(0, Math.min(255, 128 * (1 + d[i])));
  }
  _spectrum() {
    // 3.29.38 : FFT radix 2 (n log n) au lieu d'une DFT directe (n², ~200 ms pour 2048 points) ; même fenêtre de
    // Blackman, même normalisation (|X| / n) et même lissage
    const n = this._fft, x = this._ctx._t.analyser(this._id, n), half = n / 2;
    const out = this._spec && this._spec.length === half ? this._spec : (this._spec = new Float32Array(half));
    const k = this.smoothingTimeConstant, t = fftTables(n), re = new Float64Array(n), im = new Float64Array(n);
    for (let i = 0; i < n; i++) re[t.rev[i]] = (x[i] || 0) * t.win[i];
    for (let size = 2; size <= n; size <<= 1) {
      const h2 = size >> 1, step = n / size;
      for (let s0 = 0; s0 < n; s0 += size) for (let j = 0; j < h2; j++) {
        const a = s0 + j, b = a + h2, c = t.cos[j * step], sn = t.sin[j * step];
        const xr = re[b] * c - im[b] * sn, xi = re[b] * sn + im[b] * c;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
      }
    }
    for (let b = 0; b < half; b++) out[b] = k * out[b] + (1 - k) * Math.hypot(re[b], im[b]) / n;
    return out;
  }
  getFloatFrequencyData(arr) { const s = this._spectrum(); for (let i = 0; i < Math.min(arr.length, s.length); i++) arr[i] = 20 * Math.log10(s[i] || 1e-12); }
  getByteFrequencyData(arr) {
    const s = this._spectrum(), r = this.maxDecibels - this.minDecibels;
    for (let i = 0; i < Math.min(arr.length, s.length); i++) arr[i] = Math.max(0, Math.min(255, 255 * (20 * Math.log10(s[i] || 1e-12) - this.minDecibels) / r));
  }
}

// Enregistreur (ScriptProcessorNode limité à la capture de son entrée ; sa sortie est muette).
class NCapture extends NativeAudioNode {
  constructor(ctx, size = 4096) {
    super(ctx, T.capture, [], 1, 1, 2, 'explicit');
    this.bufferSize = size || 4096; this.onaudioprocess = null; this._n = 0;
    // 3.29.38 : file en Float32Array (avant : push échantillon par échantillon puis splice, coûteux pendant l'enregistrement)
    this._pending = [new Float32Array(this.bufferSize * 2), new Float32Array(this.bufferSize * 2)]; this._len = 0;
    ctx._captures.add(this);
  }
  _feed(inter,final=false) {
    const n = inter.length >> 1;
    if (this._len + n > this._pending[0].length) {
      const cap = Math.max(this._len + n, this._pending[0].length * 2);
      this._pending = this._pending.map(a => { const b = new Float32Array(cap); b.set(a.subarray(0, this._len)); return b; });
    }
    const L = this._pending[0], R = this._pending[1];
    for (let i = 0, j = this._len; i < n; i++, j++) { L[j] = inter[2 * i]; R[j] = inter[2 * i + 1]; }
    this._len += n;
    const sr = this._ctx.sampleRate;
    let start = 0;
    while(this._len-start>=this.bufferSize||(final&&this._len>start)){
      const size=Math.min(this.bufferSize,this._len-start);
      const ib = new AudioBuffer({ numberOfChannels: 2, length: size, sampleRate: sr }), ob = new AudioBuffer({ numberOfChannels: 2, length: size, sampleRate: sr });
      for (let c = 0; c < 2; c++) ib.copyToChannel(this._pending[c].subarray(start, start + size), c);
      start += size;
      const ev = new Event('audioprocess'); ev.inputBuffer = ib; ev.outputBuffer = ob; ev.playbackTime = this._ctx.currentTime;
      try { if (typeof this.onaudioprocess === 'function') this.onaudioprocess(ev); } catch (err) { console.error(err); }
    }
    if (start) { for (const a of this._pending) a.copyWithin(0, start, this._len); this._len -= start; }
  }
  connect(...a){this._ctx._captures.add(this);return super.connect(...a);}
  disconnect(...a){
    if(this._ctx._captures.has(this)){this._feed(this._ctx._t.capture(this._id),true);this._ctx._captures.delete(this);}
    super.disconnect(...a);
  }
}

class NDestination extends NativeAudioNode {
  constructor(ctx) { super(ctx, 0, [], 1, 0, 2, 'explicit'); }
  get maxChannelCount() { return 2; }
}

// ---------------------------------------------------------------------------------------------------------------
// Contexte

export class NativeAudioContext extends EventTarget {
  constructor(options = {}, transport = null) {
    super();
    const t = transport || (typeof window !== 'undefined' && window.PupitreEngine ? new BridgeTransport(window.PupitreEngine) : null);
    if (!t) throw domError('NotSupportedError', 'Moteur natif absent');
    const info = t.start({ latencyHint: options.latencyHint, sampleRate: options.sampleRate });
    if (!info || !info.ok) throw domError('NotSupportedError', 'Moteur natif indisponible : ' + ((info && info.error) || 'échec'));
    this._t = t; this._enc = new Encoder(() => { this._flush(); if (this._failed) throw domError('AbortError', 'Transfert audio interrompu'); }); this._nextId = 2; this._sr = info.sampleRate || 48000;
    this._info = info; this._frames = info.frames || 0; this._lastFrameProgress = performance.now(); this._lastPoll = -1e9; this._state = 'running';
    this._clockWall = Number.isFinite(info.monotonicMs) ? info.monotonicMs : this._lastFrameProgress;
    this._playing = new Map(); this._reduction = new Map(); this._captures = new Set();
    this._buffers = new WeakMap(); this._nextBuf = 1; this._stats = {};
    this._preparingBuffers=new WeakMap();this._chunkFloats=PREPARE_PART;
    this._transferStats={preparedBuffers:0,synchronousBuffers:0,synchronousCompletions:0,encodedBytes:0,pending:0,maxPrepareChunkMs:0};
    this._convolutionFaults = new RepeatedNativeFaults(3);this._xrunFaults = new RepeatedNativeFaults(10);
    this._convolutionFaults.reset(info.convolutionLate||0,this._lastFrameProgress);
    this._xrunFaults.reset(Number.isFinite(info.xruns)&&info.xruns>=0?info.xruns:null,this._lastFrameProgress);
    this._registry = typeof FinalizationRegistry === 'function' ? new FinalizationRegistry(id => this._release(id)) : null;
    this._bufRegistry = typeof FinalizationRegistry === 'function' ? new FinalizationRegistry(id => this._releaseBuffer(id)) : null;
    this._flushScheduled = false;
    this.destination = new NDestination(this);
    this.onstatechange = null;
    this.audioWorklet = undefined; // pas d'AudioWorklet : Pupitre prend ses équivalents natifs (comme en 3.26.7)
    this.__native = true;
    this._caps = new Set(String(info.caps || '').split(',').filter(Boolean));
    this._meters = new Map(); this._meterIndex = new Map(); this._meterVals = null; this._meterAt = -1e9; this._meterDirty = false;
    this._decoder = null;
    if (!transport) this._timer = setInterval(() => this._poll(true), 50);
  }
  get sampleRate() { return this._sr; }
  get state() { return this._state; }
  get baseLatency() { return (this._info.buffer || 256) / this._sr; }
  get outputLatency() { return (this._info.latency || 0) / 1000; }
  get currentTime() { this._poll(); return this._time(); }
  // Audio time is the rendered sample counter, just as in AudioContext. Predicting
  // another 40 ms on the UI thread invents samples during a stalled callback.
  _time() { return this._frames / this._sr; }
  clockSnapshot() { this._poll(); return {wallMs:this._clockWall,contextTime:this._time(),state:this._state}; }
  getOutputTimestamp() { const ct = this.currentTime; return { contextTime: Math.max(0, ct - this.outputLatency - this.baseLatency), performanceTime: performance.now() }; }
  engineStats() { this._poll(true); return this.healthStats(); }
  healthStats() { return {...this._stats,transfers:{...this._transferStats}}; }

  // Move sample copies out of the first scheduled note. Each chunk is complete
  // before yielding; no native source can see an unfinished buffer.
  // 3.29.5 : true si ce tampon est déjà dans le moteur (le jouer ne coûte alors aucun transfert)
  isBufferReady(b) { return this._buffers.has(b); }
  // 3.29.5 : taille des morceaux adaptée au temps mesuré. Chaque morceau est un appel au pont Android ; à 64 Kio
  // fixes, un morceau de 500 Mio de sons demandait près de 8 000 appels, chacun suivi d'une pause. Le morceau grossit
  // tant qu'il reste sous ~5 ms sur cet appareil (jusqu'à 1 Mio), et rétrécit dès qu'il dépasse 10 ms : l'interface
  // reste fluide, et le transfert finit plusieurs fois plus vite. urgent : note en attente (10 à 18 ms tolérés).
  prepareBuffer(b,{urgent=false}={}) {
    if(urgent){const j=this._preparingBuffers.get(b);if(j)j.urgent=true;}
    if(!(b instanceof AudioBuffer))return Promise.reject(new TypeError('AudioBuffer attendu'));
    if(this._state==='closed'||this._failed)return Promise.reject(domError('AbortError','Préparation audio interrompue'));
    const ready=this._buffers.get(b);if(ready)return Promise.resolve(ready);
    let job=this._preparingBuffers.get(b);
    if(job?.promise)return job.promise;
    if(!job){
      job={id:this._nextBuf++,channel:0,offset:0,done:false,promise:null,urgent};this._preparingBuffers.set(b,job);
      const e=this._enc;e.command(20);e.u8v(13);e.u32(job.id);e.u16(b.numberOfChannels);e.u32(b.length);e.f64(b.sampleRate);e.u8v(0);
    }
    this._transferStats.pending++;
    job.promise=(async()=>{
      try{
        this._flush();
        while(!job.done){
          if(this._state==='closed'||this._failed)throw domError('AbortError','Préparation audio interrompue');
          const size=Math.min(PART,Math.max(PREPARE_PART,this._chunkFloats|0)),started=performance.now();this._prepareChunk(b,job,size);
          const ms=performance.now()-started,lo=job.urgent?10:5,hi=job.urgent?18:10;
          this._transferStats.maxPrepareChunkMs=Math.max(this._transferStats.maxPrepareChunkMs,ms);this._transferStats.prepareChunks=(this._transferStats.prepareChunks||0)+1;
          if(ms<lo)this._chunkFloats=Math.min(PART,size*2);else if(ms>hi)this._chunkFloats=Math.max(PREPARE_PART,size>>1);
          this._transferStats.chunkBytes=this._chunkFloats*4;
          if(!job.done)await yieldToUi();
        }
        return job.id;
      }finally{this._transferStats.pending--;job.promise=null;}
    })();
    return job.promise;
  }
  _prepareChunk(b,job,limit){
    const d=b.getChannelData(job.channel),part=d.subarray(job.offset,Math.min(d.length,job.offset+limit));
    const e=this._enc;e.command(15 + part.length * 4); e.u8v(16);e.u32(job.id);e.u16(job.channel);e.u32(job.offset);e.u32(part.length);e.floats(part);
    job.offset+=part.length;this._transferStats.encodedBytes+=part.byteLength;
    if(job.offset===b.length){job.channel++;job.offset=0;}
    this._flush();
    if(this._failed)throw domError('AbortError','Transfert audio interrompu');
    if(job.channel===b.numberOfChannels){
      job.done=true;this._buffers.set(b,job.id);this._preparingBuffers.delete(b);
      this._bufRegistry?.register(b,job.id);this._transferStats.preparedBuffers++;
    }
  }

  // 3.29.25 : capacités du moteur natif compilé ('voice', 'meters', 'sleep')
  supports(cap) { return this._caps.has(cap); }
  createPupitreLimiter() { if (!this._caps.has('limiter')) throw domError('NotSupportedError', 'Garde-fou natif absent du moteur'); return new NLimiter(this); }
  createPupitreVoice() { if (!this._caps.has('voice')) throw domError('NotSupportedError', 'Voix fusionnée absente du moteur'); return new NVoice(this); }
  _meterLevels(node, n) {
    if (!this._caps.has('meters') || !this._t.meters || this._state === 'closed') return null;
    const now = performance.now(), key = node._id + ':' + n;
    let m = this._meters.get(key);
    if (!m) { m = { id: node._id, n, used: now }; this._meters.set(key, m); this._meterDirty = true; }
    m.used = now;
    if (this._meterDirty || now - this._meterAt > 12) {
      if (this._meterDirty) {
        // vu-mètres oubliés depuis 3 s retirés de la liste (piste supprimée, feuille fermée)
        for (const [k, x] of this._meters) if (now - x.used > 3000) this._meters.delete(k);
        const list = [...this._meters.entries()].slice(0, 256), e = this._enc;
        e.command(3 + list.length * 8); e.u8v(17); e.u16(list.length); for (const [, x] of list) { e.u32(x.id); e.u32(x.n); }
        this._flush(); this._meterIndex = new Map(list.map(([k], i) => [k, i])); this._meterDirty = false;
      }
      try { this._meterVals = this._t.meters(); } catch (_) { this._meterVals = null; }
      this._meterAt = now;
    }
    const i = this._meterIndex.get(key), v = this._meterVals;
    if (i == null || !v || v.length < 2 * i + 2) return null;
    return { peak: v[2 * i], meanSquare: v[2 * i + 1] };
  }

  // ---- interne ----
  _touch() { if (!this._flushScheduled) { this._flushScheduled = true; queueMicrotask(() => this._flush()); } }
  _flush() {
    this._flushScheduled = false;
    if (!this._enc.n || this._state === 'closed') return;
    try { const packet = this._enc.take(); this._t.submit(packet); this._transferStats.submittedBatches = (this._transferStats.submittedBatches || 0) + 1; this._transferStats.maxBatchBytes = Math.max(this._transferStats.maxBatchBytes || 0, packet.length); } catch (e) { this._fail({error:String(e.message||e)}); }
  }
  _poll(force) {
    const now = performance.now();
    if (!force && now - this._lastPoll < 4) return;
    this._lastPoll = now;
    if (this._state === 'closed') return;
    let s;
    try { s=this._t.poll();this._pollErrors=0; } catch(e) { if((this._pollErrors=(this._pollErrors||0)+1)>=3)this._fail({error:'Le moteur ne répond plus.'});return; }
    if (!s) return;
    const received = performance.now();
    // Native monotonicMs and frames are sampled together. Bridge wait/JSON time
    // must not be counted as an advance of one clock alone.
    this._clockWall = Number.isFinite(s.monotonicMs) ? s.monotonicMs : received;
    if (typeof s.frames === 'number' && s.frames !== this._frames) {
      this._frames = s.frames; this._lastFrameProgress = received;
    }
    // 3.29.38 : table refaite à chaque relevé (les compresseurs libérés n'y restent plus) ; _compressors retiré (jamais lu)
    if (s.comp) { const next = new Map(); for (const [id, v] of Object.entries(s.comp)) next.set(+id, v); this._reduction = next; }
    if(s.load==null&&this._stats.load!=null)s.load=this._stats.load;
    this._stats=s;
    if (s.latency) this._info.latency = s.latency;
    if (s.buffer) this._info.buffer = s.buffer;
    if (s.ended && s.ended.length) for (const id of s.ended) { const n = this._playing.get(id); if (n) n._ended(); }
    if (this._captures.size) for (const c of this._captures) { const d = this._t.capture(c._id); if (d.length) c._feed(d); }
    if(s.failed)this._fail({...s,code:'native_stream',error:typeof s.error==='string'&&s.error?s.error:(s.error?'Flux audio Android interrompu (code '+s.error+').':'Le flux natif a été interrompu.')});
    if(!this._t.offline&&this._state==='running'&&received-this._lastFrameProgress>2500)this._fail({...s,error:'L’horloge du moteur natif est arrêtée.'});
    if(this._convolutionFaults.observe(s.convolutionLate,received))this._fail({...s,code:'convolution_overload',error:'Le calcul des salles reste en retard.'});
    if((s.garbageOverflows||0)>0)this._fail({...s,error:'Le moteur manque de ressources.'});
    // Give an actual native buffer increase time to refill. Fatal errors and
    // convolution/clock failures above remain active throughout recovery.
    if(s.bufferRecovering)this._xrunFaults.reset(Number.isFinite(s.xruns)&&s.xruns>=0?s.xruns:null,received);
    else if(this._xrunFaults.observe(s.xruns,received))this._fail({...s,code:'repeated_xruns',error:'Coupures répétées du flux natif malgré le tampon disponible.'});
  }
  _fail(detail){if(this._failed||this._state==='closed')return;this._failed=true;this.dispatchEvent(new CustomEvent('enginefailure',{detail:{...this.healthStats(),...detail}}));}
  _release(id) { if (this._state === 'closed') return; const e = this._enc; e.command(5); e.u8v(12); e.u32(id); this._touch(); }
  _releaseBuffer(id) { if (this._state === 'closed') return; const e = this._enc; e.command(5); e.u8v(14); e.u32(id); this._touch(); }
  _upload(b) {
    let id = this._buffers.get(b);
    if (id) return id;
    const preparing=this._preparingBuffers.get(b);
    if(preparing){
      this._transferStats.synchronousCompletions++;
      while(!preparing.done)this._prepareChunk(b,preparing,PART);
      return preparing.id;
    }
    id = this._nextBuf++;
    this._buffers.set(b, id);
    const e = this._enc, ch = b.numberOfChannels, len = b.length;
    // Gros tampon : envoyé en morceaux (BUFFER sans données puis BUFFER_PART), pour ne pas créer de chaîne géante.
    const big = ch * len > PART;
    e.command(20 + (big ? 0 : ch * len * 4)); e.u8v(13); e.u32(id); e.u16(ch); e.u32(len); e.f64(b.sampleRate); e.u8v(big ? 0 : 1);
    if (!big) for (let c = 0; c < ch; c++) e.floats(b.getChannelData(c));
    else {
      for (let c = 0; c < ch; c++) {
        const d = b.getChannelData(c);
        for (let o = 0; o < len; o += PART) {
          const part = d.subarray(o, Math.min(len, o + PART));
          e.command(15 + part.length * 4); e.u8v(16); e.u32(id); e.u16(c); e.u32(o); e.u32(part.length); e.floats(part);
          this._flush();
        }
      }
    }
    this._touch();
    this._bufRegistry?.register(b, id);
    this._transferStats.synchronousBuffers++;this._transferStats.encodedBytes+=ch*len*4;
    return id;
  }
  _setState(s) {
    if (this._state === s) return;
    this._state = s;
    const ev = new Event('statechange');
    try { if (typeof this.onstatechange === 'function') this.onstatechange(ev); } catch (err) { console.error(err); }
    this.dispatchEvent(ev);
  }

  resume() { if (this._state === 'closed') return Promise.reject(domError('InvalidStateError', 'Contexte fermé')); if(this._state==='running')return Promise.resolve(); this._t.suspend(false); this._poll(true); this._lastFrameProgress=performance.now(); this._setState('running'); return Promise.resolve(); }
  suspend() { if (this._state === 'closed') return Promise.reject(domError('InvalidStateError', 'Contexte fermé')); this._flush(); this._t.suspend(true); this._poll(true); this._setState('suspended'); return Promise.resolve(); }
  close() {
    if (this._state === 'closed') return Promise.resolve();
    this._flush(); clearInterval(this._timer); this._t.close(); this._setState('closed'); this._playing.clear();
    return Promise.resolve();
  }

  createGain() { return new NGain(this); }
  createBufferSource() { return new NBufferSource(this); }
  createBiquadFilter() { return new NBiquad(this); }
  createIIRFilter(ff, fb) { return new NIIR(this, ff, fb); }
  createStereoPanner() { return new NPanner(this); }
  createOscillator() { return new NOscillator(this); }
  createConstantSource() { return new NConstant(this); }
  createDelay(max = 1) { return new NDelay(this, max); }
  createChannelSplitter(n = 6) { return new NSplitter(this, n); }
  createChannelMerger(n = 6) { return new NMerger(this, n); }
  createWaveShaper() { return new NShaper(this); }
  createDynamicsCompressor() { return new NCompressor(this); }
  createConvolver() { return new NConvolver(this); }
  createAnalyser() { return new NAnalyser(this); }
  createScriptProcessor(size = 4096) { return new NCapture(this, size); }
  createPeriodicWave(real, imag, c = {}) {
    if (real.length !== imag.length || real.length < 2) throw domError('IndexSizeError', 'Tableaux de tailles invalides');
    return new NativePeriodicWave(real, imag, c.disableNormalization);
  }
  createBuffer(ch, len, sr) { return new AudioBuffer({ numberOfChannels: ch, length: len, sampleRate: sr }); }
  decodeAudioData(data, ok, err) {
    if (!this._decoder) this._decoder = new OfflineAudioContext(1, 1, this._sr);
    const p = this._decoder.decodeAudioData(data);
    if (ok || err) p.then(b => ok && ok(b), e => err && err(e));
    return p;
  }
}

// Le moteur natif peut-il démarrer ici ? (pont présent et moteur compilé dans l'appli)
export function nativeEngineAvailable() {
  try { return typeof window !== 'undefined' && !!window.PupitreEngine && window.PupitreEngine.engineAvailable() === true; } catch (_) { return false; }
}


