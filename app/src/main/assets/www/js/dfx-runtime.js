// 3.26.19 : effets d'origine des banques Decent Sampler (réverbération à réponse impulsionnelle fournie par la banque,
// réverbération algorithmique, écho), en série comme dans Decent, entre les notes de l'instrument et le bus de sa piste.
// Les boutons d'effet du preset deviennent des curseurs de piste (valeurs 0…1 sur leur course, voir controlValue).
import { evalTable } from './ctl-table.js';
const roomCache = new WeakMap();
const clamp = (x, a, b) => Math.max(a, Math.min(b, Number.isFinite(+x) ? +x : a));
// réverbération algorithmique (Decent / JUCE : taille de salle, amortissement) rendue par une réponse synthétique
function roomIR(ctx, room, damp) {
  let per = roomCache.get(ctx); if (!per) { per = new Map(); roomCache.set(ctx, per); }
  const key = room.toFixed(2) + '|' + damp.toFixed(2); if (per.has(key)) { const hit = per.get(key); per.delete(key); per.set(key, hit); return hit; }
  const seconds = 0.5 + room * 4.5, n = Math.ceil(ctx.sampleRate * seconds), out = ctx.createBuffer(2, n, ctx.sampleRate), smooth = 0.15 + damp * 0.8;
  let seed = 7213; let energy = 0;
  for (let c = 0; c < 2; c++) { const d = out.getChannelData(c); let prev = 0;
    for (let i = 0; i < n; i++) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; const w = seed / 4294967296 * 2 - 1; const k = Math.min(.97, smooth * (i / n) + smooth * .3); prev = k * prev + (1 - k) * w; d[i] = prev * Math.exp(-i / (ctx.sampleRate * seconds * .23)); energy += d[i] * d[i]; } }
  const g = 1 / Math.sqrt(energy / 2 || 1) * 0.35; for (let c = 0; c < 2; c++) { const d = out.getChannelData(c); for (let i = 0; i < n; i++) d[i] *= g; }
  // 3.29.38 : 6 réponses au plus par contexte (les plus récentes) : chaque mouvement des boutons Taille ou Amortissement
  // en ajoutait une (jusqu'à 5 s stéréo, ~2 Mio), gardée tant que le moteur audio vivait
  per.set(key, out); while (per.size > 6) per.delete(per.keys().next().value); return out;
}
export function effectParams(chain, controls = [], values = {}) {
  const fx = chain.map(e => ({ ...e }));
  for (const c of controls) if (c.fx && fx[c.fx.i]) { const x = clamp(values?.[c.id] ?? c.d, 0, 1); if(c.fx.k==='irChoice'){const e=fx[c.fx.i],q=e.irOptions?.[Math.round(x*((e.irOptions?.length||1)-1))];if(q){if(q.irId)e.irId=q.irId;if(q.ir)e.ir=q.ir;}}else fx[c.fx.i][c.fx.k] = c.t ? evalTable(c.t, x) : c.lo + (c.hi - c.lo) * x; }
  return fx;
}
export function micBusParams(buses = [], controls = [], values = {}) {
  const p = buses.map(b => ({...b,effects:b.effects.map(e=>({...e}))}));
  for(const c of controls)for(const q of c.bus||[]){const b=p[q.i];if(!b)continue;const x=clamp(values?.[c.id]??c.d,0,1),v=q.t?evalTable(q.t,x):q.lo+(q.hi-q.lo)*x;
    if(q.index===null)b[q.k]=v;else if(b.effects[q.index])b.effects[q.index][q.k]=v;}
  return p;
}
// tempo du morceau pour les échos calés (noires → secondes) ; fourni par audio.js
let tempoOf = () => 120;
export function setDfxTempo(fn) { if (typeof fn === 'function') tempoOf = fn; }
const timeOf = e => e.beats !== undefined ? e.beats * 60 / Math.max(20, tempoOf() || 120) : e.time;
// 3.28.1 : une convolution dont le dosage est nul n'est plus calculée (débranchée de son entrée, rebranchée dès que
// le dosage remonte). mode 'room' ou 'off' : les réverbérations de la banque sont coupées ici ; en 'room', roomSend()
// donne l'envoi équivalent vers la salle partagée du morceau (une seule salle pour toutes les pistes).
export const ROOM_SEND = 1.3; // envoi vers la salle partagée qui ajoute autant d'énergie qu'un dosage de 1 dans la banque (mesuré dans le moteur, tests/bank-config-3281)
export function createDecentFx(ctx, destination, chain, irs, controls = [], values = {}, { reverb = 'bank', buses = [], resolveImpulse = null, onError = null } = {}) {
  let mode = reverb, current = values;
  const nodes = [], make = t => { const n = ctx[t](); nodes.push(n); return n; }, input = make('createGain');
  let tail = 0, node = input; const stages = [];
  const micStages=buses.map(b=>{const entry=make('createGain'),gain=make('createGain');let previous=entry;
    // Cahier lot 4 : chaque effet de bus de l'auteur est un étage réel (filtre, gain, chorus ou réverbération),
    // pas un bus court-circuité. Les étages suivent l'ordre écrit dans le preset.
    const stages=b.effects.map(e=>{
      if(e.type==='lowpass'||e.type==='highpass'||e.type==='peak'){const f=make('createBiquadFilter');f.type=e.type==='peak'?'peaking':e.type;previous.connect(f);previous=f;return{kind:'filter',f};}
      if(e.type==='gain'){const g=make('createGain');previous.connect(g);previous=g;return{kind:'gain',g};}
      if(e.type==='chorus'){const inp=make('createGain'),dry=make('createGain'),wet=make('createGain'),out=make('createGain'),d=make('createDelay'),lfo=make('createOscillator'),depth=make('createGain');
        d.delayTime.value=.007;lfo.frequency.value=Math.max(.01,e.rate||.2);depth.gain.value=.005*Math.max(0,Math.min(1,e.depth??.2));lfo.connect(depth);depth.connect(d.delayTime);
        previous.connect(inp);inp.connect(dry);inp.connect(d);d.connect(wet);dry.connect(out);wet.connect(out);previous=out;try{lfo.start(0);}catch(_){}
        return{kind:'chorus',dry,wet};}
      const inp=make('createGain'),dry=make('createGain'),wet=make('createGain'),out=make('createGain'),cv=make('createConvolver');cv.normalize=false;cv.buffer=roomIR(ctx,clamp(e.room,0,1),clamp(e.damp,0,1));
      previous.connect(inp);inp.connect(dry);inp.connect(cv);cv.connect(wet);dry.connect(out);wet.connect(out);previous=out;tail+=cv.buffer.duration;
      return{kind:'reverb',dry,wet,cv};
    });
    previous.connect(gain);gain.connect(input);return{entry,gain,stages};});
  function applyMics(v,at,immediate=false){const p=micBusParams(buses,controls,v),set=(param,x)=>{if(immediate)param.value=x;else param.setTargetAtTime(x,at,.02);};
    for(let i=0;i<micStages.length;i++){const s=micStages[i],b=p[i];set(s.gain.gain,clamp(b.gain,0,16));
      s.stages.forEach((st,j)=>{const e=b.effects[j];
        if(st.kind==='filter'){set(st.f.frequency,clamp(e.hz,10,Math.min(22000,ctx.sampleRate*.49)));set(st.f.Q,e.type==='peak'?clamp(e.q,.0001,24):20*Math.log10(clamp(e.q,.0001,24)));set(st.f.gain,clamp(e.gain,-48,48));}
        else if(st.kind==='gain')set(st.g.gain,clamp(e.gain,0,4));
        else if(st.kind==='chorus'){set(st.dry.gain,1-clamp(e.mix,0,1));set(st.wet.gain,clamp(e.mix,0,1));}
        else{set(st.dry.gain,1);set(st.wet.gain,clamp(e.wet,0,1));}
      });}}
  const initial=effectParams(chain,controls,values);
  // 3.29.27 : étage d'un bus d'envoi (e.send) : alimenté seulement par les envois des voix, sans son direct, et rendu à
  // l'entrée de la chaîne (comme un bus de Decent qui revient sur la sortie principale avant les effets de l'instrument)
  const sendIns = [];
  chain.forEach((e, i) => {
    const isSend = Number.isInteger(e.send) && e.send >= 0 && e.send < 16, main = node;
    if (isSend) node = sendIns[e.send] || (sendIns[e.send] = make('createGain'));
    const out = make('createGain'), dry = make('createGain'), wet = make('createGain'); node.connect(dry); dry.connect(out); if (isSend) dry.gain.value = 0;
    if (e.type === 'conv' && irs[i]) { const cv = make('createConvolver'); cv.normalize = true; cv.buffer = irs[i]; cv.connect(wet); wet.connect(out); tail += irs[i].duration; stages.push({ e, i, dry, wet, cv, src: node, live: false, tail: irs[i].duration }); }
    else if (e.type === 'reverb') { const cv = make('createConvolver'); cv.normalize = false; cv.buffer = roomIR(ctx, clamp(e.room, 0, 1), clamp(e.damp, 0, 1)); cv.connect(wet); wet.connect(out); tail += cv.buffer.duration; stages.push({ e, i, dry, wet, cv, src: node, live: false, tail: cv.buffer.duration }); }
    else if (e.type === 'lp') { const f = make('createBiquadFilter'); f.type = 'lowpass'; node.connect(f); f.connect(wet); wet.connect(out); dry.gain.value = 0; stages.push({ e, i, dry, wet, f }); }
    else if (e.type === 'delay') {
      // 3.29.39 : vrai délai stéréo de Decent : stereoOffset retire sa moitié au temps de gauche et ajoute l'autre
      // moitié à droite (documentation Decent). Avant : un écho mono déplacé par un panoramique.
      const sp = ctx.createChannelSplitter(2), mg = ctx.createChannelMerger(2), dL = ctx.createDelay(4), dR = ctx.createDelay(4); nodes.push(sp, mg, dL, dR);
      const fbL = make('createGain'), fbR = make('createGain'), d = { delayTime: { set value(v) { lr(v, e); }, setTargetAtTime(v, at, k) { lr(v, e, at, k); } } }, fb = { gain: { set value(v) { fbL.gain.value = fbR.gain.value = v; }, setTargetAtTime(v, at, k) { fbL.gain.setTargetAtTime(v, at, k); fbR.gain.setTargetAtTime(v, at, k); } } };
      const lr = (t, x, at, k) => { const o = clamp(x.offset || 0, -10, 10) / 2, l = clamp(t - o, .001, 4), r = clamp(t + o, .001, 4); if (at === undefined) { dL.delayTime.value = l; dR.delayTime.value = r; } else { dL.delayTime.setTargetAtTime(l, at, k); dR.delayTime.setTargetAtTime(r, at, k); } };
      lr(clamp(timeOf(e), .001, 4), e);
      // le séparateur est « discrete » : une entrée mono n'irait qu'à gauche ; un gain stéréo « speakers » la recopie à droite
      const up = make('createGain'); up.channelCount = 2; up.channelCountMode = 'explicit'; up.channelInterpretation = 'speakers';
      node.connect(up); up.connect(sp); sp.connect(dL, 0); sp.connect(dR, 1); dL.connect(fbL); fbL.connect(dL); dR.connect(fbR); fbR.connect(dR); dL.connect(mg, 0, 0); dR.connect(mg, 0, 1); mg.connect(wet); wet.connect(out); tail += clamp(e.time, 0, 4) * 8; stages.push({ e, i, dry, wet, d, fb }); }
    else { node.connect(wet); wet.gain.value = 0; stages.push({ e, i, dry, wet, out, src: node, live: false }); }
    // une réverbération rendait la sortie stéréo ; débranchée, la sortie redeviendrait mono et le panoramique de la
    // piste la jouerait 3 dB moins fort (loi à puissance constante pour une entrée mono) : sortie gardée en stéréo
    if (stages[stages.length - 1].cv) { out.channelCount = 2; out.channelCountMode = 'explicit'; out.channelInterpretation = 'speakers'; }
    stages[stages.length - 1].send = isSend;
    if (isSend) { out.connect(input); node = main; } else node = out;
  });
  node.connect(destination);
  const offline = typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext;
  // dosage réellement entendu d'un étage de réverbération : nul si la banque est réglée sur la salle partagée ou coupée
  const wetOf = (s, e) => mode !== 'bank' || !s.cv ? 0 : s.e.type === 'conv' ? clamp(e.mix, 0, 1) : clamp(e.wet, 0, 1);
  const dryOf = (s, e) => s.send ? 0 : s.e.type === 'conv' ? (mode !== 'bank' || !s.cv ? 1 : 1 - clamp(e.mix, 0, 1)) : 1;
  function link(s, on) {
    if (!s.cv || disposed) return;
    if (on) { clearTimeout(s.timer); s.timer = null; if (!s.live) { s.live = true; try { s.src.connect(s.cv); } catch (_) {} } return; }
    if (!s.live || s.timer) return;
    const cut = () => { s.timer = null; if (s.live && !s.want) { s.live = false; try { s.src.disconnect(s.cv); } catch (_) {} } };
    if (offline) cut(); else s.timer = setTimeout(cut, 250); // le temps que le dosage arrive à zéro (rampe de 20 ms)
  }
  function requestImpulse(s,id){
    if(!resolveImpulse||!id)return;if(id===s.irId){if(s.pendingId){s.request=(s.request||0)+1;s.pendingId=null;}return;}if(id===s.pendingId)return;
    s.pendingId=id;const token=s.request=(s.request||0)+1;
    Promise.resolve(resolveImpulse(id)).then(ir=>{if(disposed||s.request!==token)return;if(!ir)throw Error('Réponse impulsionnelle indisponible');
      if(!s.cv){s.irId=id;attachImpulse(s.i,ir,id);}else{s.cv.buffer=ir;tail+=ir.duration-(s.tail||0);s.tail=ir.duration;}
      s.irId=id;s.pendingId=null;apply(current);
    }).catch(error=>{if(disposed||s.request!==token)return;s.pendingId=null;onError?.(error);});
  }
  function apply(v, at = ctx.currentTime) {
    current = v;
    applyMics(v,at);
    const p = effectParams(chain, controls, v);
    for (const s of stages) { const e = p[s.i], set = (param, x) => { try { param.setTargetAtTime(x, at, .02); } catch (_) { param.value = x; } };
      if (s.e.type === 'conv') { requestImpulse(s,e.irId);const m = wetOf(s, e); set(s.dry.gain, dryOf(s, e)); set(s.wet.gain, m); s.want = m > 1e-4; link(s, s.want); }
      else if (s.e.type === 'reverb') { const w = wetOf(s, e); set(s.dry.gain, 1); set(s.wet.gain, w); s.want = w > 1e-4; link(s, s.want); if (s.cv && s.want && (Math.abs(e.room - s.room) > .02 || Math.abs(e.damp - s.damp) > .02)) { s.room = e.room; s.damp = e.damp; try { s.cv.buffer = roomIR(ctx, clamp(e.room, 0, 1), clamp(e.damp, 0, 1)); } catch (_) {} } }
      else if (s.e.type === 'lp') { set(s.dry.gain, 0); set(s.wet.gain, 1); set(s.f.frequency, clamp(e.hz, 20, ctx.sampleRate * .45)); set(s.f.Q, 20 * Math.log10(clamp(e.res, .1, 10))); }
      else if (s.e.type === 'delay') { set(s.dry.gain, s.send ? 0 : 1); set(s.wet.gain, clamp(e.wet, 0, 1)); set(s.fb.gain, clamp(e.fb, 0, .92)); set(s.d.delayTime, clamp(timeOf(e), .001, 4)); }
      else set(s.dry.gain, 1);
    }
  }
  let disposed = false;
  stages.forEach(s => { s.room = s.e.room; s.damp = s.e.damp;s.irId=initial[s.i]?.irId; });
  apply(values, ctx.currentTime);
  applyMics(values,ctx.currentTime,true);
  // valeurs posées immédiatement (pas de rampe au démarrage)
  for (const s of stages) { s.dry.gain.cancelScheduledValues(0); s.wet.gain.cancelScheduledValues(0); }
  const p0 = effectParams(chain, controls, values);
  for (const s of stages) { const e = p0[s.i]; if (s.e.type === 'conv') { s.dry.gain.value = dryOf(s, e); s.wet.gain.value = wetOf(s, e); } else if (s.e.type === 'lp') { s.dry.gain.value = 0; s.wet.gain.value = 1; s.f.frequency.value = clamp(e.hz, 20, ctx.sampleRate * .45); s.f.Q.value = 20 * Math.log10(clamp(e.res, .1, 10)); } else if (s.e.type === 'reverb' || s.e.type === 'delay') { s.dry.gain.value = s.send ? 0 : 1; s.wet.gain.value = s.e.type === 'reverb' ? wetOf(s, e) : clamp(e.wet, 0, 1); if (s.fb) { s.fb.gain.value = clamp(e.fb, 0, .92); s.d.delayTime.value = clamp(timeOf(e), .001, 4); } } else s.dry.gain.value = 1; }
  // 3.26.31 : échos calés sur le tempo : le temps suit le tempo du morceau (appelé quand le tempo change)
  const retime = () => { for (const s of stages) if (s.e.type === 'delay' && s.e.beats !== undefined && s.d) { try { s.d.delayTime.setTargetAtTime(clamp(timeOf(s.e), .001, 4), ctx.currentTime, .05); } catch (_) {} } };
  // envoi équivalent vers la salle partagée : énergie des réverbérations de la banque à leur dosage courant
  const roomSend = () => { if (mode !== 'room') return 0; const p = effectParams(chain, controls, current); let e2 = 0;
    for (const s of stages) if (s.cv) { const e = p[s.i], w = s.e.type === 'conv' ? clamp(e.mix, 0, 1) : clamp(e.wet, 0, 1); e2 += w * w; }
    return Math.min(2, Math.sqrt(e2) * ROOM_SEND); };
  const setReverbMode = m => { m = m === 'room' || m === 'off' ? m : 'bank'; if (m === mode) return false; mode = m; apply(current); return true; };
  function attachImpulse(index, ir, id = null) {
    if (disposed) return false;
    const stage = stages[index];
    if (!stage || stage.e.type !== 'conv' || stage.cv || id&&stage.irId!==id) return false;
    stage.src.disconnect(stage.wet);
    stage.wet.connect(stage.out);
    stage.cv = make('createConvolver');
    stage.cv.normalize = true;
    stage.cv.buffer = ir;
    stage.cv.connect(stage.wet);
    stage.tail = ir.duration;
    tail += ir.duration;
    apply(current);
    return true;
  }
  return { input, attachImpulse, sendInput: k => sendIns[k] || null, inputFor: i => Number.isInteger(i)&&i>=0 ? micStages[i]?.entry||input : input, get tailSeconds() { return tail + 1; }, apply, retime, roomSend, setReverbMode, reverbMode: () => mode, get hasReverb() { return stages.some(s => !!s.cv); }, liveConvolvers: () => stages.filter(s => s.cv && s.live).length,
    dispose() { if (disposed) return; disposed = true; for (const s of stages) clearTimeout(s.timer); for (const n of nodes) try { n.disconnect(); } catch (_) {} } };
}


