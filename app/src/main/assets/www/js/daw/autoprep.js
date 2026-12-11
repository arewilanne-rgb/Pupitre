import {faithfulPlayback} from '../playback-fidelity.js';
// 3.26.30 : accompagnement préparé automatiquement. Quand le morceau ne bouge plus depuis 5 s (et que rien ne joue),
// toutes les pistes MIDI sauf celle que tu modifies sont calculées en fond, en un seul rendu (comme « Figer » : son
// direct et retours des salles séparés, avant la console et le mastering). À la lecture, cet accompagnement remplace
// ces pistes ; la piste en cours d'édition reste calculée en direct, et console, master et mastering s'appliquent au
// tout comme avant. Mémoire seulement (rien n'est écrit), un seul rendu à la fois, en pause pendant la lecture.
// Pas de préparation avec un tempo variable, une piste en solo, un effet piloté par une autre piste, ou au-delà de 4 min.
import { state, onChange } from '../state.js';
import { renderOffline, ensureAudio, transport, isCapturing } from '../audio.js';
import { songEvents, autoEvents } from './song.js';
import { syncBuses, songTimeMap, setBackingProvider } from './engine.js';
import { preparedSignature } from './freeze.js';
import { setTransient, dropTransient } from './assets.js';

const IDLE_MS = 5000, MAX_SECONDS = 240, SKIP = .05;
const SOUNDLESS = new Set(['name', 'color', 'collapsed', 'height', 'h', 'open', 'view', 'ui', 'sel']);
let backing = null, running = false, timer = null, lastEdited = null, sigs = new Map(), ctxFn = () => ({}), enabledFn = () => true, notify = () => {}, announced = false;
export const autoPrepStats = { renders: 0, discarded: 0, used: 0, last: null };
export function autoPrepState() { return { ready: !!backing, tracks: backing ? backing.ids.size : 0, live: lastEdited, running, seconds: backing?.seconds || 0 }; }

const trackSig = t => { const o = {}; for (const k of Object.keys(t).sort()) if (!SOUNDLESS.has(k)) o[k] = t[k]; return JSON.stringify(o); };
const midiWithNotes = t => t.type !== 'audio' && !t.freeze && !t.prepared && (t.clips || []).some(c => !c.audio && (c.notes || []).length);
function eligible(song, bpm) {
  if (!enabledFn() || !song || song.tempo?.length || song.tracks.some(t => t.solo)) return false;
  const effects = [...(song.masterFx || []), ...song.tracks.flatMap(t => t.fx || [])].filter(f => f && f.on !== false);
  if (effects.some(f => f.params?.source && f.params.source !== 'interne')) return false;
  const included = song.tracks.filter(t => midiWithNotes(t) && t.id !== lastEdited);
  if (included.length < 2) return false;
  const end = Math.max(0, ...song.tracks.flatMap(t => t.clips.map(c => c.start + c.len)));
  return end * 60 / bpm <= MAX_SECONDS;
}
function includedOf(song) { return song.tracks.filter(t => midiWithNotes(t) && t.id !== lastEdited); }
const signOf = (song, tracks) => preparedSignature({ ...song, tracks }, ctxFn()) + ':' + tracks.map(t => t.id).join(',');

function schedule(ms = IDLE_MS) { clearTimeout(timer); timer = setTimeout(run, ms); }
async function run() {
  const p = state.project, song = p?.song;
  if (!song || running) return;
  if (transport.playing || isCapturing()) { schedule(3000); return; }
  // piste « en direct » : celle qui a changé depuis le dernier passage (calculé au repos, pas à chaque geste)
  const next = new Map(song.tracks.map(t => [t.id, trackSig(t)])), changed = [...next].filter(([id, x]) => sigs.get(id) !== x).map(([id]) => id);
  if (sigs.size && changed.length && !changed.includes(lastEdited)) lastEdited = changed[changed.length - 1];
  sigs = next;
  if (!eligible(song, p.bpm)) { clear(); return; }
  const tracks = includedOf(song), sig = signOf(song, tracks);
  if (backing?.sig === sig) return;
  running = true; notify(autoPrepState());
  const bpm = p.bpm, rs = { ...structuredClone(song), tracks: structuredClone(tracks), __listen: 'render' };
  let buffer = null;
  try {
    const events = songEvents(rs), end = Math.max(0, ...events.map(e => e.beat + e.dur));
    if (!events.length || !end) return;
    events.push(...autoEvents(rs, 0, end));
    await syncBuses(rs);
    try { buffer = await renderOffline(events, bpm, end, ensureAudio().sampleRate, songTimeMap(rs, bpm), { mastering: [], raw: true, freeze: true, yieldWhile: () => transport.playing || isCapturing() }); }
    finally { await syncBuses(state.project.song); }
  } catch (e) { autoPrepStats.last = String(e.message || e).slice(0, 160); }
  finally { running = false; }
  // le morceau a pu changer pendant le calcul : on ne garde que ce qui correspond encore
  const now = state.project?.song;
  if (!buffer || !now || state.project.bpm !== bpm || signOf(now, includedOf(now)) !== sig) { autoPrepStats.discarded++; notify(autoPrepState()); schedule(); return; }
  if (backing) dropTransient(backing.assetId);
  const assetId = 'autoprep:' + sig.slice(0, 40) + ':' + Date.now().toString(36);
  setTransient(assetId, buffer);
  backing = { sig, ids: new Set(tracks.map(t => t.id)), assetId, bpm, seconds: buffer.duration - SKIP };
  autoPrepStats.renders++; notify(autoPrepState());
  if (!announced) { announced = true; notify({ ...autoPrepState(), first: true }); }
}
function clear() { if (backing) dropTransient(backing.assetId); backing = null; notify(autoPrepState()); }

// lecture : morceau avec l'accompagnement à la place des pistes qu'il contient, s'il correspond encore exactement
const cache = new WeakMap();
function provide(song) {
  if (!backing || song.__listen || song.tempo?.length || song.tracks.some(t => t.solo) || state.project.bpm !== backing.bpm) return null;
  const mode=faithfulPlayback();if(cache.has(song)&&cache.get(song).mode===mode)return cache.get(song).out;
  const tracks = song.tracks.filter(t => backing.ids.has(t.id));
  let out = null;
  if (tracks.length === backing.ids.size && signOf(song, tracks) === backing.sig) {
    const beats = backing.seconds * backing.bpm / 60;
    const carrier = { id: '__backing', name: 'Accompagnement préparé', type: 'audio', inst: 'piano', vol: 1, pan: 0, mute: false, solo: false, fx: [], tone: null, clips: [{ id: '__backing_c', name: 'Accompagnement', start: 0, len: beats, notes: [], audio: { assetId: backing.assetId, sourceDuration: backing.seconds + SKIP, offset: SKIP, duration: backing.seconds, gain: 1, fadeIn: 0, fadeOut: 0, split4: true } }] };
    out = { ...song, tracks: [carrier, ...song.tracks.filter(t => !backing.ids.has(t.id))], __listen: 'backing' };
    autoPrepStats.used++;
  }
  cache.set(song, {mode,out});
  return out;
}

export function initAutoPrep({ context, enabled, onStatus } = {}) {
  if (context) ctxFn = context; if (enabled) enabledFn = enabled; if (onStatus) notify = onStatus;
  setBackingProvider(provide);
  const seed = () => { sigs = new Map((state.project?.song?.tracks || []).map(t => [t.id, trackSig(t)])); };
  seed();
  // seul un changement du projet relance l'attente (les réglages, sauvegardes et affichages ne comptent pas)
  let seen = state.project;
  onChange(() => { if (state.project === seen) return; seen = state.project; schedule(); });
  schedule();
}
// réglage coupé : on libère tout de suite
export function autoPrepRefresh() { if (!enabledFn()) clear(); else schedule(500); }
export async function autoPrepNow() { clearTimeout(timer); await run(); return autoPrepState(); } // tests
export const autoPrepEligible = () => eligible(state.project?.song, state.project?.bpm); // tests


