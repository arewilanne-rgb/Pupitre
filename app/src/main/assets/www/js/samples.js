import {bankProgram,zoneProgram} from './bank-program.js';
import {behaviorGate} from './bank-behavior.js';
import { nextSequencePosition } from './sample-sequence.js';
import {waveWorkerStats} from './pcm-decode-client.js';
import {prepareMappedSampleAsync,findPreparedMappedSample} from './mapped-loop.js';
import {prepareMarkIR} from './mark-runtime.js';
import {markDuration} from './runtime-metrics.js';
import {readDecodedPCM,rememberDecodedPCM,decodedPCMStats} from './decoded-pcm-store.js';
import {invalidateRegionIndex,mappedPool,regionById,switchKind,regionIndexStats} from './region-index.js';
import {prepareSustain} from './performance-buffer.js';
import {PriorityTaskQueue} from './audio-jobs.js';
const sampleLoads=new PriorityTaskQueue(2,'samples');
export const sampleLoadingStats=()=>sampleLoads.stats();
import {PcmCacheLedger} from './pcm-cache-ledger.js';
import {legatoPool,legatoPreloadPool} from './recorded-legato.js';
import {decodePcmWaveCooperative} from './pcm-wave.js';
import {performanceOn,performancePool,performanceLayers,performancePlayable} from './performance.js';
import {performanceSource} from './performance-routing.js';
import {expressiveLayers} from './performance-dynamics.js';
// Échantillons HD : vrais instruments enregistrés (MusyngKite CC BY-SA 3.0, VSCO 2 et VCSL CC0), une note tous les
// 4 demi-tons, transposée à la volée. Chargés à la demande pour économiser la mémoire.
import { inst,extensionInstrument } from './instruments.js';
import { packSample, packFile } from './packs.js';
import { openSegmented, decodeSegmented,canonicalDecodedFlac, clearStreamCache, streamStats } from './stream-samples.js';
const BASE = 'samples/';
let manifest = null;
let manifestPromise = null;
const extra = {}; // échantillons des banques ajoutées
const sampleRevisions=new Map();
const pcmLedger=new PcmCacheLedger();
const fullCache=pcmLedger.createCache();
export function releaseExportPins(){exportPins.clear();trimCache();}
export function releaseFullSamples(){
 // Keep recently used complete buffers warm after an export/preview. They still
 // count toward the existing global PCM budget; never keep more than 128 MiB here.
 let kept=0;const list=[...fullCache].sort(([a],[b])=>(lastUse.get(b)||0)-(lastUse.get(a)||0));
 for(const [id,s]of list){const bytes=s?.buf?s.buf.length*s.buf.numberOfChannels*4:0;if(!bytes||kept+bytes>128*1048576)fullCache.delete(id);else kept+=bytes;}
 trimCache();
}
export function removeManifest(names){for(const name of names){keyswitchState.delete(name);for(const key of roundRobin.keys())if(key.startsWith(name+':')||key.startsWith('performance:'+name+':'))roundRobin.delete(key);for(const key of sampleErrors.keys())if(key.startsWith(name+'/'))sampleErrors.delete(key);sampleRevisions.set(name,(sampleRevisions.get(name)||0)+1);clearStreamCache(name+'/');for(const id of fullCache.keys())if(id.startsWith(name+'/'))fullCache.delete(id);delete extra[name];if(manifest)delete manifest[name];for(const id of cache.keys())if(id.startsWith(name+'/')){cache.delete(id);lastUse.delete(id);pinned.delete(id);}}}
export function addManifest(entries) { Object.values(entries).forEach(e=>{invalidateRegionIndex(e);bankProgram(e);});Object.assign(extra, entries); if (manifest) Object.assign(manifest, entries); }
export function sampleMeta(name) { return manifest && typeof name==='string' ? manifest[name.replace('__p', '')] || null : null; }
const roundRobin=new Map(),keyswitchState=new Map();
export function selectPerformance(name,midi,vel,opts={}){const e=manifest?.[name],key='performance:'+name+':'+midi+':'+(opts.art||'sus'),seq=roundRobin.get(key)||0;roundRobin.set(key,seq+1);return expressiveLayers(e,midi,vel,opts,seq);}
export function setSampleKeyswitch(name,midi){const e=manifest?.[name];if(e?.mapped){const kind=switchKind(e,midi);if(kind==='key'){keyswitchState.set(name,'ks_'+midi);return true;}return kind==='range';}return false;}
const selectionPlans=new WeakMap();
function selectionPlan(pool){let plan=selectionPlans.get(pool);if(plan)return plan;const plain=[],groups=new Map();for(const r of pool){if(r.rrLength>1){if(!groups.has(r.rrGroup))groups.set(r.rrGroup,[]);groups.get(r.rrGroup).push(r);}else plain.push(r);}plan={plain,groups:[...groups].map(([id,rs])=>{const bySeq=new Map();for(const r of rs){if(!bySeq.has(r.seq))bySeq.set(r.seq,[]);bySeq.get(r.seq).push(r);}return{id,rs,bySeq,gated:rs.some(r=>r.behavior)};})};selectionPlans.set(pool,plan);return plan;}
export function selectRegions(name,midi,vel,opts={}){
 const e=manifest?.[name];if(!e?.mapped){const r=selectRegion(name,midi,vel,opts);return r?.id?[r]:[];}
 const plan=selectionPlan(regionPool(name,midi,vel,opts)),out=[],allowed=r=>!r.behavior||behaviorGate(zoneProgram(r).behavior,opts.bankControls);
 for(const r of plan.plain)if(allowed(r))out.push(r);
 for(const g of plan.groups){const rs=g.gated?g.rs.filter(allowed):g.rs;if(!rs.length)continue;const key=name+':mapped:'+g.id,n=roundRobin.get(key)||0,q=nextSequencePosition(rs[0].rrMode,rs[0].rrLength,n);roundRobin.set(key,q.state);for(const r of g.gated?rs.filter(r=>r.seq===q.position):g.bySeq.get(q.position)||[])out.push(r);}return out;
}

export function regionPool(name,midi,vel,opts={}){const e=manifest?.[name];if(!e?.regions)return null;if(e.mapped){if(e.recordedLegato)return legatoPool(e,midi,vel,opts);const requested=opts.art||keyswitchState.get(name)||e.defaultArt||'sus';const pool=mappedPool(e,midi,vel,requested,opts.trigger||'attack');return !(opts.heldSeconds>=0)||opts.trigger==='attack'?pool:pool.filter(r=>opts.heldSeconds>=(r.releaseHoldLow??0)&&opts.heldSeconds<(r.releaseHoldHigh??Infinity));}const art=opts.pizz?'pizz':opts.trem?'trem':opts.stac?'stac':opts.art||'sus',target=e.regions.some(r=>r.art===art)?art:'sus',v=Math.round(vel*127);let pool=e.regions.filter(r=>r.art===target&&v>=r.lovel&&v<=r.hivel);if(!pool.length)return[];const distance=Math.min(...pool.map(r=>Math.abs(midi-r.root)));/* 3.29.41 : trou entre deux prises plus écartées que 2 × maxTranspose (cor, piano) : prise la plus proche jusqu’à 7 demi-tons, comme performancePool */if(!e.fixed&&distance>(e.maxTranspose??4)&&!(target==='sus'&&distance<=7&&pool.some(r=>r.root<midi)&&pool.some(r=>r.root>midi)))return[];const root=Math.min(...pool.filter(r=>Math.abs(midi-r.root)===distance).map(r=>r.root));return pool.filter(r=>r.root===root).sort((a,b)=>a.seq-b.seq);}
export function selectRegion(name,midi,vel,opts={}){const p=regionPool(name,midi,vel,opts);if(!p)return null;if(!p.length)return{id:null};const id=name+':'+p.map(r=>r.id).join(','),n=roundRobin.get(id)||0;roundRobin.set(id,n+1);return p[n%p.length];}
const nativeDecoders=new Map(),decodedRegions=new Map(),pendingNative=new Map();
const sampleErrors=new Map();
export const sampleLoadErrors=()=>[...sampleErrors.values()];
export function sampleLoadError(name,key){return sampleErrors.get(name+'/'+key)?.message||null;}
export function resetRoundRobin(){roundRobin.clear();keyswitchState.clear();}
export function captureSamplePlaybackState(){return{roundRobin:new Map(roundRobin),keyswitches:new Map(keyswitchState)};}
export function restoreSamplePlaybackState(state){roundRobin.clear();keyswitchState.clear();for(const [k,v]of state.roundRobin)roundRobin.set(k,v);for(const [k,v]of state.keyswitches)keyswitchState.set(k,v);}
const cache = pcmLedger.createCache(); // 'nom/midi' -> { buf, loopStart, loopEnd } ou Promise

export function loadManifest() {
  if (manifest) return Promise.resolve(manifest);
  if (!manifestPromise) {
    manifestPromise = fetch(BASE + 'manifest.json').then(r => r.json()).then(m => { manifest = Object.assign(m, extra); Object.values(manifest).forEach(bankProgram);return manifest; }).catch(() => { manifest = { ...extra }; return manifest; });
  }
  return manifestPromise;
}
export function manifestReady() { return !!manifest; }

// Échantillon à utiliser selon l'instrument, sa variante et l'articulation.
// Sources : MusyngKite (CC BY-SA 3.0), VSCO 2 CE et VCSL de Versilian Studios (CC0).
const STRINGS = ['vln1', 'vln2', 'vla', 'vc', 'cb'];
const SEC = { vln1: 'vln', vln2: 'vln', vla: 'vla', vc: 'vc', cb: 'cb' };
// Articulation courte (staccato, spiccato) : vrais coups d'archet et de langue enregistrés
const STAC = { vln1: 'vs_vln_spic', vln2: 'vs_vln_spic', vla: 'vs_vla_spic', vc: 'vs_vc_spic', cb: 'vs_cb_spic', fl: 'vs_fl_stac', picc: 'vs_fl_stac', flalt: 'vs_fl_stac', hb: 'vs_ob_stac', ca: 'vs_ob_stac', cl: 'vs_cl_stac', clb: 'vs_cl_stac', bn: 'vs_bn_stac', cbn: 'vs_bn_stac', cor: 'vs_hn_stac', tp: 'vs_tp_stac', bugle: 'vs_tp_stac', tb: 'vs_tb_stac', cimb: 'vs_tb_stac', tu: 'vs_tu_stac', euph: 'vs_tu_stac' };
export function hasStac(instId) { return !!STAC[instId]; }
export function sampleName(instId, variant, opts = {}) {
  if(inst(instId)?.hybrid||inst(instId)?.kit)return null;
  const ext=extensionInstrument(instId,variant);if(ext&&!opts.pizz&&!opts.trem&&!opts.stac&&(!opts.art||['rleg','detach','leg','sus'].includes(opts.art)))return ext.sample;
  const native=performanceSource(instId,variant,opts,manifest);if(native)return native;
  if (opts.stac && STAC[instId]) return STAC[instId];
  if (STRINGS.includes(instId)) {
    const sec = SEC[instId];
    if (opts.pizz) return 'vs_' + sec + '_pizz';
    if (opts.trem) return 'vs_' + sec + '_trem';
    if (variant === 'chambre') return 'vs_' + sec + '_sus';
    if (variant === 'solo') return { vln1: 'vs_vln_solo', vln2: 'vs_vln_solo', vla: 'viola', vc: 'cello', cb: 'vs_cb_sus' }[instId];
    if (instId === 'cb') return 'contrabass';
    if (variant === 'sourdine') return 'string_ensemble_2';
    return 'string_ensemble_1';
  }
  const I = inst(instId);
  if (I && I.stacSample && opts.stac) return I.stacSample;
  if (I && I.sample) return typeof I.sample === 'function' ? I.sample(variant, opts) : I.sample;
  switch (instId) {
    case 'fl': return variant === 'aerienne' ? 'pan_flute' : variant === 'solo' ? 'vs_fl_solo' : 'flute';
    case 'hb': return variant === 'solo' ? 'vs_ob_solo' : 'oboe';
    case 'cl': case 'clb': return 'clarinet';
    case 'bn': return variant === 'solo' ? 'vs_bn_solo' : 'bassoon';
    case 'cbn': return 'bassoon';
    case 'picc': return 'piccolo';
    case 'ca': return 'english_horn';
    case 'cor': return variant === 'epique' ? 'brass_section' : variant === 'sourdine' ? 'vs_hn_mute' : 'french_horn';
    case 'tp': return variant === 'harmon' ? 'vs_tp_harmon' : variant === 'sourdine' ? 'muted_trumpet' : variant === 'epique' ? 'brass_section' : variant === 'solo' ? 'vs_tp_solo' : 'trumpet';
    case 'tb': return variant === 'epique' ? 'brass_section' : variant === 'solo' ? 'vs_tb_solo' : 'trombone';
    case 'tu': return 'tuba';
    case 'timp': return 'timpani';
    case 'taiko': return 'taiko_drum';
    case 'hp': return 'vc_harp';
    case 'guit': return 'acoustic_guitar_nylon';
    case 'piano': return 'vc_piano';
    case 'celesta': return variant === 'glock' ? 'vc_glock' : variant === 'boite' ? 'music_box' : 'celesta';
    case 'choeur': return variant === 'ooh' || variant === 'mmm' ? 'voice_oohs' : 'choir_aahs';
    case 'nappe': return variant === 'sombre' ? 'pad_5_bowed' : variant === 'cristal' ? 'pad_7_halo' : 'pad_2_warm';
    case 'orgue': return variant === 'doux' ? 'vc_organq' : variant === 'positif' ? 'vc_renorgan' : 'vc_organ';
    case 'vibra': return 'vc_vibes';
    case 'marimba': return 'vc_marimba';
    case 'cloches': return 'vc_chimes';
    case 'cymb': return variant === 'roll' ? 'vc_suscym' : 'vc_crash';
    case 'cc': return 'vc_snare';
    default: return null; // impact : synthèse
  }
}

// Couche de nuance : un échantillon joué doucement quand la nuance est faible (piano, harpe, percussions…)
// 3.29.25 : couche voisine de la même note (douce ↔ forte), pour le fondu de nuance (CC1) ; null s'il n'y en a pas
export function layerPartner(name, key) {
  if (!manifest || !name) return null;
  const soft = name.endsWith('__p'), other = soft ? name.slice(0, -3) : name + '__p', main = manifest[soft ? other : name], e = manifest[other];
  if (!main || !main.soft || !e || !Array.isArray(e.keys) || !e.keys.includes(key)) return null;
  return other;
}
export function layerName(name, vel, midi = 60) {
  if (!manifest || !name) return name;
  const e = manifest[name], p = manifest[name + '__p'];
  if (!e || !e.soft || !p || vel >= 0.5) return name;
  // la couche douce n'est utilisée que si elle possède la même note (ou le même son) que la couche forte
  return p.keys.includes(nearestKey(name, midi)) ? name + '__p' : name;
}
export function isFixed(name) { return !!(manifest && manifest[name] && manifest[name].fixed); }
// 3.17.5 : niveau tenu mesuré de chaque échantillon (dB, « lv » du manifeste, même ordre que « keys ») ; sert à
// rendre homogènes les lignes liées (audio.js, levelNorm). Absent pour les banques ajoutées.
export function levelTable(name) { const e = manifest && name ? manifest[name] : null; return e && Array.isArray(e.lv) && Array.isArray(e.keys) && e.lv.length === e.keys.length ? e : null; }
// Sons sans hauteur (ou à hauteur libre) : Do = 1er son, Ré = 2e, Mi = 3e… dans toutes les octaves
const WHITE_INDEX = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
function hitKey(e, midi) {
  // batterie « General MIDI » : chaque touche a son propre son (Do grosse caisse, Ré caisse claire…), sur deux octaves répétées
  if (e.drumMap) {
    const lo = e.keys[0], span = 24, m = e.keys.includes(midi) ? midi : lo + (((midi - lo) % span) + span) % span;
    return e.keys.includes(m) ? m : null;
  }
  const i = WHITE_INDEX[((midi % 12) + 12) % 12] % e.keys.length;
  return e.keys[i];
}

export function nearestKey(name, midi) {
  const e = manifest && manifest[name];
  if (!e) return null;
  if (isHitSet(name)) return hitKey(e, midi);
  // 3.17.9 : cordes frottées : transposer un échantillon vers l'aigu remonte aussi la résonance de la caisse (son
  // pincé, nasal) ; vers le grave il reste chaleureux. On préfère donc l'échantillon du dessus joué plus bas :
  // au plus 1 demi-ton vers l'aigu (au lieu de 2), jusqu'à 2 vers le grave.
  const up = BOWED.test(name) ? 1.7 : 1, cost = k => (midi > k ? (midi - k) * up : k - midi);
  let best = e.keys[0];
  for (const k of e.keys) if (cost(k) < cost(best)) best = k;
  return best;
}
const BOWED = /^(string_ensemble|vs_(vln|vla|vc|cb)_(sus|trem|solo)|violin|viola|cello|contrabass|fiddle)/;

// jeux de frappes (percussions sans hauteur, transposables ou non)
const HIT_SETS = /^vc_(gong|crash|suscym|triangle|tamb|sleigh|marktree|ratchet|slapstick|anvil|snare|bassdrum|framedrum|darbuka|vibraslap|flexatone|siren|ocean|didge|wartoms|tenors|marchsnare|epicdrum|epiccrash|bigong|brake|belltree|latin)(__p)?$|^vs_glockgliss$/;
function isHitSet(name) { return HIT_SETS.test(name) || !!(manifest && manifest[name] && manifest[name].hit); }
// Échantillon voisin (≤ 3 demi-tons) d'une note, pour varier les notes répétées : la même note rejouée prend
// alternativement l'échantillon le plus proche et son voisin transposé (fausse « alternance d'archet », 3.16).
export function altKey(name, midi, primary) {
  const e = manifest && manifest[name];
  if (!e || !e.keys || isHitSet(name) || e.fixed) return null;
  let best = null;
  for (const k of e.keys) if (k !== primary && Math.abs(k - midi) <= 3 && (best === null || Math.abs(k - midi) < Math.abs(best - midi))) best = k;
  return best;
}
export function hitShift(name, midi) { return isFixed(name) || !isHitSet(name) ? null : Math.max(-9, Math.min(6, Math.floor((midi - 60) / 12) * 3)); }
export function isDecaying(name) { return !!(manifest && manifest[name] && manifest[name].decay); }

// Mémoire : chaque échantillon décodé pèse environ 0,5 Mo. Au-delà de la limite, on libère ceux
// qui n'ont pas servi depuis le plus longtemps (jamais ceux de la partition en cours).
const lowMemory = (navigator.deviceMemory && navigator.deviceMemory <= 4) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
const CACHE_CAP = lowMemory ? 160 : 320;
const lastUse = new Map();
const exportPins = new Set();
const pinned = new Set();let pinGeneration=0;const preloadStats={activeGroups:0,cancelledGroups:0,skippedSamples:0},transient={sourceBytesInFlight:0,peakSourceBytesInFlight:0};
let cacheBudget = 384 * 1048576;
export function configureSampleCache(mib = 384) {
  cacheBudget = ([192,384,512].includes(mib) ? mib : 384) * 1048576;
  trimCache();
  return cacheBudget;
}
export function sampleCacheSummary(names = null) {
  const wanted = names ? new Set(names) : null, buffers = new Set(), ids = new Set(), protectedBuffers = new Set();
  for (const store of [cache,fullCache]) for (const [id,s] of store) {
    if (!s?.buf || wanted && !wanted.has(id.slice(0,id.indexOf('/')))) continue;
    buffers.add(s.buf); ids.add(id);
    if (pinned.has(id) || exportPins.has(id)) protectedBuffers.add(s.buf);
  }
  const bytes = list => [...list].reduce((n,b) => n+b.length*b.numberOfChannels*4,0);
  return {bytes:bytes(buffers), protectedBytes:bytes(protectedBuffers), samples:ids.size, buffers:buffers.size, budgetBytes:cacheBudget};
}
// Call only while idle. In-flight requests and current score/export pins survive.
export function releaseUnusedSamples(names = null) {
  const before = pcmLedger.bytes, wanted = names ? new Set(names) : null, ids = new Set([...cache.keys(),...fullCache.keys()]);
  let removed = 0;
  for (const id of ids) {
    if (pinned.has(id) || exportPins.has(id) || wanted && !wanted.has(id.slice(0,id.indexOf('/'))) || cache.get(id) instanceof Promise || fullCache.get(id) instanceof Promise) continue;
    cache.delete(id); fullCache.delete(id); lastUse.delete(id); removed++;
  }
  return {removed, releasedBytes:before-pcmLedger.bytes, remainingBytes:pcmLedger.bytes};
}
export function getSample(name, key, full=false) {
  const id = name + '/' + key;
  if(full){const f=fullCache.get(id);if(f&&!(f instanceof Promise)){lastUse.set(id,performance.now());return f;}}
  const v = cache.get(id);
  if (v && !(v instanceof Promise)&&(!full||!v.stream)) { lastUse.set(id, performance.now()); return v; }
  return null;
}
// Both complete native PCM and streaming heads count toward the cache budget.
function decodedBytes(){return pcmLedger.bytes;}
function trimCache(keep=null){if(decodedBytes()<=cacheBudget)return;const old=[...lastUse].filter(([id])=>id!==keep&&!pinned.has(id)&&!exportPins.has(id)).sort((a,b)=>a[1]-b[1]);for(const [id]of old){cache.delete(id);fullCache.delete(id);lastUse.delete(id);if(decodedBytes()<=cacheBudget*5/6)break;}}

// Points de boucle sur des passages par zéro montants, pour tenir une note plus longue que l'échantillon
function loopPoints(buf) {
  const d = buf.getChannelData(0);
  const rate = buf.sampleRate;
  const find = target => {
    const c = Math.floor(target * rate);
    for (let r = 0; r < rate * 0.03; r++) {
      for (const i of [c + r, c - r]) if (i > 0 && i < d.length && d[i - 1] < 0 && d[i] >= 0) return i / rate;
    }
    return target;
  };
  const end = buf.duration - 0.3;
  return { loopStart: find(Math.min(1.1, end * 0.45)), loopEnd: find(end) };
}
// 3.16 : boucle en fondu enchaîné. Avant, la note tenue sautait de la fin de la boucle à son début sur un
// simple passage par zéro : timbre et volume changeaient d'un coup (petit « clac » toutes les 1,3 s environ sur
// les longues tenues de cordes, de chœur, de cuivres). Les dernières 250 ms avant la fin de la boucle sont
// remplacées par un fondu (puissance constante) vers le son qui précède son début : le saut devient inaudible.
// Une note jouée sans boucle passe aussi par ce fondu (même instrument, même note) : rien d'audible.
const bakedBuffers = new WeakSet();
// 3.29.17: decoded PCM keeps the bank timbre. Historical tg/tf/tl metadata
// remains readable but cannot activate the removed destructive EQ/gain baking.
export const toneBakeCount = () => 0; // historical diagnostic API
function loopPointsFor(buf, name) {
  const lp = loopPoints(buf);
  if (isDecaying(name) || isHitSet(name) || bakedBuffers.has(buf)) return lp;
  bakedBuffers.add(buf);
  return bakeLoop(buf, lp);
}
function bakeLoop(buf, lp) {
  const rate = buf.sampleRate, a = Math.floor(lp.loopStart * rate), b = Math.floor(lp.loopEnd * rate);
  const n = Math.min(Math.floor(0.25 * rate), Math.floor((b - a) * 0.4), a);
  if (n < 64 || b > buf.length) return lp;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < n; i++) { const x = (i + 1) / n, e = b - n + i, s0 = a - n + i; d[e] = d[e] * Math.cos(x * Math.PI / 2) + d[s0] * Math.sin(x * Math.PI / 2); }
  }
  return { ...lp, loopBaked: true };
}

async function decodeNativeRegion(blob,region,rate,pcmLookupDone){
 const key=region.sha256?region.sha256+':'+rate:null,ready=key&&decodedRegions.get(key)?.deref?.();if(ready)return ready;
 let pending=key&&pendingNative.get(key);if(pending)return pending;
 pending=Promise.resolve().then(async()=>{const cached=!pcmLookupDone && await readDecodedPCM(region);if(cached)return cached;const started=performance.now();let buf;{const ab=await blob.arrayBuffer();buf=await decodePcmWaveCooperative(ab,(channels,length,sampleRate)=>new AudioBuffer({numberOfChannels:channels,length,sampleRate}));if(!buf){let decoder=nativeDecoders.get(rate);if(!decoder){decoder=new OfflineAudioContext(2,128,rate);nativeDecoders.set(rate,decoder);}buf=await decoder.decodeAudioData(ab);if(/\.flac$/i.test(region.file))await canonicalDecodedFlac(buf,region.bitDepth);}}markDuration('sample.decode',started);void rememberDecodedPCM(region,buf);return buf;});
 if(key){pendingNative.set(key,pending);pending.then(buf=>{if(typeof WeakRef!=='undefined')decodedRegions.set(key,new WeakRef(buf));},()=>{}).then(()=>{if(pendingNative.get(key)===pending)pendingNative.delete(key);});}
 return pending;
}

const sampleDemands=new Map();
function addDemand(demand,signal){if(signal)demand.signals.add(signal);else demand.foreground=true;}
function demandAlive(demand){return demand.foreground||[...demand.signals].some(s=>!s.aborted);}
export function loadSample(ctx, name, key, full=false, priority=10,{signal=null,pcmLookupDone=false}={}) {
  if(signal?.aborted)return Promise.resolve(null);
  const id = name + '/' + key;
  const jobKey=id+'@'+(sampleRevisions.get(name)||0);const sharedDemand=sampleDemands.get(jobKey);if(sharedDemand)addDemand(sharedDemand,signal);sampleLoads.promote(jobKey,priority);
  const head=cache.get(id);if(head?.stream)head.stream.priority=Math.max(head.stream.priority||0,priority);
  if(full){
    if(fullCache.has(id))return Promise.resolve(fullCache.get(id));
    const revision=sampleRevisions.get(name)||0;
    const demand=sharedDemand||{foreground:false,signals:new Set()};
    addDemand(demand,signal);sampleDemands.set(jobKey,demand);
    const job=(async()=>{
      const ready=getSample(name,key,true);if(ready)return ready;
      const region=regionById(manifest?.[name],key),prepared=findPreparedMappedSample(region);
      if(prepared)return prepared;
      const cached=region&&await readDecodedPCM(region);
      if(cached)return{buf:cached,region,stream:null,duration:cached.duration};
      if(!demandAlive(demand))return null;
      const liveSignal=demand.foreground?undefined:[...demand.signals].find(s=>!s.aborted);
      return loadSample(ctx,name,key,false,priority,{signal:liveSignal,pcmLookupDone:!!region});
    })().then(async s=>{if(!s)return null;if(!s.stream)return s;
      const sharedId=s.region?.sha256?s.region.sha256+':'+s.stream.rate:null;
      let buf=sharedId&&decodedRegions.get(sharedId)?.deref?.();
      if(!buf){let pending=sharedId&&pendingNative.get(sharedId);if(!pending){pending=(async()=>{const b=await decodeSegmented(s.stream,priority);void rememberDecodedPCM(s.region,b);return b;})();if(sharedId){pendingNative.set(sharedId,pending);pending.then(b=>{if(typeof WeakRef!=='undefined')decodedRegions.set(sharedId,new WeakRef(b));},()=>{}).finally(()=>pendingNative.delete(sharedId));}}buf=await pending;}
      return {...s,buf,stream:null};
    }).then(async s=>{s=await prepareMappedSampleAsync(ctx,s);if((sampleRevisions.get(name)||0)!==revision)return null;if(fullCache.get(id)!==job)return s;if(s){fullCache.set(id,s);lastUse.set(id,performance.now());trimCache(id);}else fullCache.delete(id);return s;}).catch(e=>{if(fullCache.get(id)===job)fullCache.delete(id);throw e;}).finally(()=>{if(sampleDemands.get(jobKey)===demand)sampleDemands.delete(jobKey);});fullCache.set(id,job);return job;
  }
  if (cache.has(id)) return Promise.resolve(cache.get(id));
  const revision=sampleRevisions.get(name)||0;
  const meta=manifest?.[name],region=regionById(meta,key);if(region)zoneProgram(region);
  const pk = meta?.pack,demand=sharedDemand||{foreground:false,signals:new Set()};addDemand(demand,signal);sampleDemands.set(jobKey,demand);
  const p = sampleLoads.run(jobKey,async()=>{
    if(!demandAlive(demand))throw new DOMException('Préchargement abandonné','AbortError');
    const readStarted=performance.now();const file=pk?await packFile(pk,name,key):await fetch(BASE+(region?.file||`${name}/${key}.${meta?.format||'ogg'}`)).then(r=>{if(!r.ok)throw Error('absent');return r.blob();});
    markDuration('sample.read',readStarted);if(!file)throw Error('absent');
    const blob=file instanceof Blob?file:new Blob([file]);transient.sourceBytesInFlight+=blob.size;transient.peakSourceBytesInFlight=Math.max(transient.peakSourceBytesInFlight,transient.sourceBytesInFlight);try{const stream=region?await openSegmented(blob,name+'/'+(region.sha256||key)):null;
    let buf;
    if(stream){if(stream.rate!==region.sampleRate||stream.channels!==region.channels||stream.bits!==region.bitDepth)throw Error('Métadonnées FLAC incohérentes');buf=await stream.load(0);}
    else{if(region){const rate=region.sampleRate||44100;buf=await decodeNativeRegion(blob,region,rate,pcmLookupDone);const mismatch=[];if(buf.sampleRate!==rate)mismatch.push('fréquence '+buf.sampleRate+' Hz, attendue '+rate+' Hz');if(region.channels!=null&&buf.numberOfChannels!==region.channels)mismatch.push('canaux '+buf.numberOfChannels+', attendus '+region.channels);if(region.frames!=null&&buf.length!==region.frames)mismatch.push('trames '+buf.length+', attendues '+region.frames);if(mismatch.length)throw Error('Format décodé différent du manifeste : '+mismatch.join(' ; '));}else buf=await ctx.decodeAudioData(await blob.arrayBuffer());}

    if((sampleRevisions.get(name)||0)!==revision)throw Error('Banque retirée');
    const s=await prepareMappedSampleAsync(ctx,{buf,region,stream,duration:stream?.duration||buf.duration,...(region?{}:loopPointsFor(buf,name))});sampleErrors.delete(id);cache.set(id,s);lastUse.set(id,performance.now());trimCache(id);return s;}finally{transient.sourceBytesInFlight-=blob.size;}
  },priority).catch(e=>{if(cache.get(id)===p)cache.delete(id);if(e.name==='AbortError')return null;if((sampleRevisions.get(name)||0)!==revision)return null;const message=name+'/'+key+' : '+(e.message||'Décodage impossible');sampleErrors.delete(id);sampleErrors.set(id,{name,key,message,at:new Date().toISOString()});if(sampleErrors.size>60)sampleErrors.delete(sampleErrors.keys().next().value);document.dispatchEvent(new CustomEvent('sample-load-error',{detail:message}));document.dispatchEvent(new CustomEvent('audio-error',{detail:message}));return null;}).finally(()=>{if(sampleDemands.get(jobKey)===demand)sampleDemands.delete(jobKey);});
  cache.set(id, p);
  return p;
}

// Charge d'avance les échantillons nécessaires à une liste d'événements
export async function preloadEvents(ctx, events, variants = {}, limitMs = 4000, full=false, priority=0,{signal=null,pin=true,exporting=false,nativeWarmBytes=0}={}) {
  if(signal?.aborted)return;await loadManifest();if(signal?.aborted)return;
  const want = new Set(),savedSwitches=new Map(keyswitchState),repeats=new Set(),fullIds=new Set();
  events.slice().sort((a,b)=>a.beat-b.beat).forEach(ev => {
    if (ev.auto || ev.click || !ev.inst) return;
    const name = layerName(sampleName(ev.inst, (ev.opts && ev.opts.variant) || variants[ev.inst], {...(ev.opts||{}),noteMidi:ev.midi}), (ev.vel ?? 0.75) / ((ev.opts && ev.opts.velK) || 1), ev.midi);
    if (!name) return;
    if(setSampleKeyswitch(name,ev.midi))return;
    if(name==='vc_suscym'&&ev.opts?.variant==='roll'){manifest[name].keys.forEach(k=>want.add(name+'/'+k));return;}
    const entry=sampleMeta(name),selVel=(ev.vel??.75)/(ev.opts?.velK||1),pool=performanceOn()&&performancePlayable(entry)&&!ev.opts?.reverse?performancePool(entry,ev.midi,ev.opts||{}):entry?.recordedLegato?legatoPreloadPool(entry,ev.midi,selVel,ev.opts||{}):regionPool(name,ev.midi,selVel,ev.opts||{});
    if(entry?.releaseTriggerVersion===1)for(const trigger of ['release','release_key'])for(const r of regionPool(name,ev.midi,selVel,{...ev.opts,trigger})||[])want.add(name+'/'+r.id);
    if(pool){if(entry?.mapped)selectionPlan(pool);pool.forEach(r=>{want.add(name+'/'+r.id);if(r.tailId)want.add(name+'/'+r.tailId);});return;}
    const key = nearestKey(name, ev.midi);
    if (key !== null) want.add(name + '/' + key);
    // 3.29.25 : note dont la nuance suit la modulation : sa seconde couche aussi
    if (key !== null && ev.opts?.layerCurve) { const pn = layerPartner(name, key); if (pn) want.add(pn + '/' + key); }
    if (key !== null && ev.opts && ev.opts.reverse) fullIds.add(name + '/' + key); // 3.19.0 : souffle avant la note (son entier, joué à l'envers)
    // note répétée : son voisin aussi (variation des notes répétées)
    const rk = name + '#' + ev.midi;
    if (key !== null && repeats.has(rk)) { const alt = altKey(name, ev.midi, key); if (alt !== null) want.add(name + '/' + alt); }
    repeats.add(rk);
  });
  keyswitchState.clear();for(const [name,art]of savedSwitches)keyswitchState.set(name,art);
  // la partition en cours reste en mémoire

  want.forEach(id => { if (lastUse.has(id)) lastUse.set(id, performance.now()); });
  // Mapped voices always consume complete buffers: decode before scheduling the phrase,
  // otherwise a cold first note has not started when the next interval is selected.
  for(const id of [...want]){const n=id.split('/')[0],ir=sampleMeta(n)?.mark?.irId;if(ir)want.add(n+'/'+ir);for(const x of sampleMeta(n)?.dfx?.chain||[])if(x.type==='conv')want.add(n+'/'+x.irId);}
  if(exporting){
    exportPins.clear();
    for(const id of want)exportPins.add(id);
  }else if(pin){
    const generation=++pinGeneration;
    pinned.clear();
    for(const id of want)pinned.add(id);
    signal?.addEventListener('abort',()=>{
      if(generation===pinGeneration){pinned.clear();trimCache();}
    },{once:true});
  }
  const needsFull=id=>full||fullIds.has(id)||!!sampleMeta(id.split('/')[0])?.mapped||(performanceOn()&&!!sampleMeta(id.split('/')[0])?.regions);
  let warmedBytes = 0;
  const warmed = new Set();
  const jobs = [...want].map(id => { const [n,k]=id.split('/');return async()=>{
    const sample=getSample(n,k,needsFull(id))||await loadSample(ctx,n,/^r/.test(k)?k:+k,needsFull(id),priority,{signal});
    if(signal?.aborted)return null;
    const meta=sampleMeta(n),art=sample?.region?.art,isIR=sample&&(meta?.mark?.irId===k||meta?.dfx?.chain?.some(x=>x.irId===k));
    const nativeBuffer=sample?.buf;
    if(isIR)await prepareMarkIR(ctx,sample.buf);
    if(!signal?.aborted&&sample&&performanceOn()&&performancePlayable(meta)&&!meta.decay&&!['pizz','stac'].includes(art))await prepareSustain(ctx,sample.buf,priority);
    // Only preload selected song samples, not every candidate of an instrument.
    if(!exporting&&!signal?.aborted&&ctx.__native&&ctx.prepareBuffer&&nativeBuffer&&!sample.stream&&!isIR){
      const bytes = nativeBuffer.length * nativeBuffer.numberOfChannels * 4;
      if (pin || warmed.has(nativeBuffer) || warmedBytes + bytes <= nativeWarmBytes) {
        if (!warmed.has(nativeBuffer)) { warmed.add(nativeBuffer); warmedBytes += bytes; }
        await ctx.prepareBuffer(nativeBuffer);
      }
    }
    return sample;
  }; });
  const run = (async () => {
    const queue = jobs.slice();
    const failures=[];preloadStats.activeGroups++;
    const worker=async()=>{while(queue.length&&!signal?.aborted){const task=queue.shift();if(!await task())failures.push(true);}};

    try{await Promise.all([worker(),worker()]);}finally{preloadStats.activeGroups--;if(signal?.aborted){preloadStats.cancelledGroups++;preloadStats.skippedSamples+=queue.length;queue.length=0;}}
    if(!signal?.aborted&&!limitMs&&failures.length)throw Error(`${failures.length} échantillon(s) indisponible(s) : export interrompu pour éviter un son de remplacement`);
  })();
  if (!limitMs) return run;
  let timeout;try{return await Promise.race([run,new Promise(r=>{timeout=setTimeout(r,limitMs);})]);}finally{clearTimeout(timeout);}
}

export function loadedCount() { const ids=new Set();for(const entries of [cache,fullCache])entries.forEach((v,id)=>{if(v?.buf)ids.add(id);});return ids.size; }
// État du cache (tests et diagnostic)
export function cacheInfo() { const buffers=new Set(),fullBuffers=new Set();cache.forEach(v=>{if(v?.buf)buffers.add(v.buf);});fullCache.forEach(v=>{if(v?.buf){buffers.add(v.buf);fullBuffers.add(v.buf);}});let bytes=0;for(const b of buffers)bytes+=b.length*b.numberOfChannels*4;return { waveWorker:waveWorkerStats(),persistentPCM:decodedPCMStats(),bytes,fullBuffers:fullBuffers.size,streaming:streamStats(),fullSamples:fullCache.size,regionIndex:regionIndexStats(),preloads:{...preloadStats},sourceTransfers:{...transient,scope:'source file sizes of active reads, not measured JS heap allocation'},loading:sampleLoads.stats(),budgetBytes:cacheBudget,overBudget:bytes>cacheBudget, loaded: loadedCount(), pinned: pinned.size, cap: CACHE_CAP, pending: [...cache.values()].filter(v => v instanceof Promise).length }; }


