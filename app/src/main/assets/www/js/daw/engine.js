import {faithfulPlayback} from '../playback-fidelity.js';
// Moteur du DAW : lecture du morceau depuis le curseur ou en boucle, bus de pistes, enregistrement MIDI.
import {performanceSettings} from '../performance.js';
import { setBusExpression, setTrackControls, transport, outputDelay, ensureAudio, preload, setBusParams, retainTrackBuses, setTrackTone, setTrackExternal, setTrackFx, setTrackModMode, setMasterFx, setMastering, setSendRoom, resetTrackBus, setTrackStage, setTrackSection, setTrackAmbiance, getEngine, getVariants,prepareAmbianceRooms,cancelInstrumentPreload } from '../audio.js';
import { trackPlan, ambBypass } from './ambiances.js';
import { segmentAt, layersFor, lifeKind } from './ambx.js';
import { inst } from '../instruments.js';
import { songEvents, metronomeEvents, songLength, trackGain, BEATS_PER_BAR, newClip, r6, autoEvents, hasAuto, syncMeter, stringSection } from './song.js';
import { tempoPoints, timeMap, hasTempoChanges } from './tempo.js';
import { audioEvents } from './audioclip.js';

let playRequest=0,preparation=null,busGeneration=0,refreshGeneration=0;
function nextPreparation(){preparation?.abort();return preparation=new AbortController();}
let offset = 0; // position (en temps) du début de la lecture en cours
// Zone d'écoute imposée par le piano roll : { start, end, only } (only = id de piste à jouer seule)
let focus = null;
let audioSignature='',scoreSignature=null;
const scoreStats={builds:0,reused:0};export const schedulingStats=()=>({...scoreStats,frozenBusStates:frozenBuses.size});
function scoreKey(song){const {masterFx,mastering,sendRoom,...rest}=song;return JSON.stringify([offset,focus,recordReach,transport.bpm,getEngine(),getVariants(),performanceSettings(),faithfulPlayback(),[...ambBypass],{...rest,tracks:song.tracks.map(t=>{const {fx,...track}=t;return track;})}]);}
const signature=events=>JSON.stringify(events.filter(e=>e.audio));
// Enregistrement en cours : position (en temps, depuis le début du morceau) jusqu'où la lecture doit aller, 0 = aucun
let recordReach = 0;
export function setRecordReach(beat) { recordReach = Math.max(0, beat || 0); }
export function setFocus(f) { focus = f; }
export function getFocus() { return focus; }

const frozenBuses=new Map();
// 3.26.4 : Préparer ajoute une piste audio porteuse (t.prepared) qui contient tout le morceau déjà mixé. Si la
// signature du morceau n'a pas changé depuis, seule elle est jouée (aucune note, aucune salle, aucun effet en direct) ;
// sinon elle est ignorée et les pistes jouent en direct. preparedCheck(song, porteuse) est fourni par le studio.
let preparedCheck=null;
export function setPreparedCheck(fn){preparedCheck=fn;}
export function preparedState(song){const c=song.tracks.find(t=>t.prepared);if(!c)return null;let ok=false;try{ok=!!(preparedCheck&&preparedCheck(song,c));}catch(_){ok=false;}return{carrier:c,valid:ok};}
// idempotent : un morceau déjà choisi (porteuse seule ou pistes en direct) est marqué et rendu tel quel
// 3.26.30 : accompagnement préparé automatiquement (daw/autoprep.js) : fourni par le studio, sinon rien
let backingProvider=null;export function setBackingProvider(fn){backingProvider=fn;}
export function listenSong(song){if(!song||song.__listen)return song;const st=preparedState(song);if(!st){if(backingProvider&&!focus){let b=null;try{b=backingProvider(song);}catch(_){b=null;}if(b)return b;}return song;}if(st.valid&&!focus&&!st.carrier.mute)return{...song,tracks:[st.carrier],__listen:'prepared'};return{...song,tracks:song.tracks.filter(t=>!t.prepared),__listen:'live'};}
export function syncBuses(song){song=listenSong(song);const generation=++busGeneration,plans=new Map(),rooms=[];for(const t of song.tracks){const plan=trackPlan(song,t,BEATS_PER_BAR);plans.set(t.id,plan);rooms.push(...(plan.shape?.spaces||[]));}const pending=prepareAmbianceRooms(rooms);if(pending)return pending.then(()=>{if(generation===busGeneration)applyBuses(song,plans);});applyBuses(song,plans);}
function applyBuses(song,plans) {
  const currentIds=new Set(song.tracks.map(t=>t.id));for(const id of frozenBuses.keys())if(!currentIds.has(id))frozenBuses.delete(id);
  retainTrackBuses(song.tracks.map(t=>t.id));
  song.tracks.forEach(t => {
    // 3.18.2 : la 3.18.2 de test imposait le mode de jeu de certains presets cinéma (trémolo, pizzicato…) : retiré
    if (/^cin_/.test(t.preset || '') && ['trem', 'pizz', 'stac', 'marc', 'spic', 'accent'].includes(t.art)) t.art = null;
    if(frozenBuses.has(t.id)&&frozenBuses.get(t.id)!==!!t.freeze)resetTrackBus(t.id);frozenBuses.set(t.id,!!t.freeze);
    // avec une automation de volume, le fader ne sert plus qu'à couper (lecture de l'automation)
    const vol = hasAuto(t, 'vol') ? 1 : t.vol;
    const g = focus && focus.only ? (t.id === focus.only ? vol : 0) : (trackGain(song, t) > 0 ? vol : 0);
    setBusParams(t.id, { gain: g, pan: t.pan || 0,frozen:!!t.freeze });
    // 3.19.0 : ambiance de la piste (salle propre, effets du preset après le panoramique, place sur la scène, résonance,
    // intensité, A/B) ; pendant la lecture, celle de la section où se trouve la tête de lecture
    const plan = plans.get(t.id), seg = transport.playing ? segmentAt(plan, Math.max(0, songPosition())) : plan.segs[0];
    setTrackAmbiance(t.id, plan.shape ? { x: { space: seg.x.space, reso: seg.x.reso || 0, stageD: seg.x.stageD, trim: seg.x.trim || 0 }, shape: plan.shape, fx: seg.fx } : null);
    setTrackTone(t.id, plan.shape ? seg.tone : t.tone || null);
    setTrackFx(t.id, t.fx || []);
    setTrackControls(t.id, t.type === 'audio' || t.freeze || t.instCtl?.inst !== t.inst ? null : t.instCtl.v || null);
    if(t.live?.inst===t.inst&&!t.freeze&&(!transport.playing||!hasAuto(t,'expr')))setBusExpression(t.id,t.live.gain??1);
    setTrackExternal(t.id,t.freeze?null:t.inst,t.external||{});
    setTrackModMode(t.id, t.modMode || 'nuance');
    // 3.29.34 : profondeur sur la scène : celle de l'ambiance de la section, sinon celle du mixage automatique
    setTrackStage(t.id, t.type === 'audio' || t.freeze ? null : t.inst, Number.isFinite(seg.x.stageD) ? seg.x.stageD : Number.isFinite(t.stageDepth) ? t.stageDepth : null);
    setTrackSection(t.id, t.type !== 'audio' && !t.freeze && stringSection(t));
  });
  setMasterFx(song.masterFx || []);
  setMastering(song.mastering || null);
  void setSendRoom(song.sendRoom?.params || null);
}

// 3.19.0 : comparaison A/B : la piste joue sans son ambiance (même structure, réglages au neutre : pas de clic)
export function setAmbianceAB(trackId, on) { if (on) ambBypass.add(trackId); else ambBypass.delete(trackId); }
export const ambianceAB = trackId => ambBypass.has(trackId);
export function clearAmbianceAB() { ambBypass.clear(); }
// Options d'une note jouée au clavier : doublures et bruits de jeu de l'ambiance (le souffle avant la note demande
// de connaître la note à l'avance : lecture et export seulement)
export function liveAmbOpts(song, t, midi) {
  if (!t || t.type === 'audio') return {};
  const plan = trackPlan(song, t, BEATS_PER_BAR);
  if (!plan.shape) return t.external?{external:{...t.external}}:{};
  const seg = transport.playing ? segmentAt(plan, Math.max(0, songPosition())) : plan.segs[0], I = inst(t.inst), out = t.external?{external:{...t.external}}:{};
  const L = layersFor(seg.x, I, midi, 4, t.art);
  if (L) out.layer = L;
  const lk = lifeKind(I);
  if (lk && seg.x.life > 0) out.life = { kind: lk, k: seg.x.life, start: true };
  if (plan.segs.length > 1) out.toneAt = seg.tone;
  return out;
}

function lastNoteEnd(song) {
  let end = 0;
  song.tracks.forEach(t => t.clips.forEach(c => { end = Math.max(end, c.start + c.len); }));
  return end;
}

// Partition à jouer à partir d'une position, ou de la boucle
export function buildScore(song, from, bpm=transport.bpm) {
  scoreStats.builds++;
  song = listenSong(song);
  syncMeter(song);
  const L = focus ? { on: true, start: focus.start, end: focus.end } : song.loop;
  if (focus && focus.only) song = { ...song, tracks: song.tracks.filter(t => t.id === focus.only) };
  if (L.on && L.end > L.start) {
    const ev = songEvents(song, { from: L.start, to: L.end }).concat(audioEvents(song,bpm,{from:L.start,to:L.end})).map(e => ({ ...e, beat: e.beat - L.start })).concat(autoEvents(song, L.start, L.end));
    if (song.metro) metronomeEvents(L.start, L.end).forEach(e => ev.push({ ...e, beat: e.beat - L.start }));
    return { events: ev, length: L.end - L.start, loop: true, offset: L.start };
  }
  // pendant un enregistrement, la lecture continue au-delà du dernier clip (et de la fin du morceau)
  const reach = recordReach > from ? recordReach : 0;
  const end = Math.max(lastNoteEnd(song), from + BEATS_PER_BAR, reach);
  const to = reach ? Math.ceil(end / BEATS_PER_BAR) * BEATS_PER_BAR : Math.min(songLength(song), Math.ceil(end / BEATS_PER_BAR) * BEATS_PER_BAR);
  const ev = songEvents(song, { from, to }).concat(audioEvents(song,bpm,{from,to})).map(e => ({ ...e, beat: e.beat - from })).concat(autoEvents(song, from, to));
  if (song.metro) metronomeEvents(from, to).forEach(e => ev.push({ ...e, beat: e.beat - from }));
  return { events: ev, length: Math.max(1, to - from), loop: false, offset: from };
}

export async function playSong(song, bpm, from, onEnd) {
  song = listenSong(song);
  const request=++playRequest,controller=nextPreparation();cancelInstrumentPreload();
  const generation = transport.id;
  ensureAudio();
  await syncBuses(song);if(request!==playRequest||controller.signal.aborted)return false;
  from = Math.min(Math.max(0, from || 0), Math.max(0, songLength(song) - 1));
  const sc = buildScore(song, from,bpm);
  // Démarrage rapide : on attend seulement les sons des ~2 premières secondes (et les fichiers audio importés,
  // qui n'ont pas de son de secours) ; le reste se charge pendant la lecture, dans l'ordre où il sera joué
  // (une note dont le son arrive un peu tard l'attend jusqu'à 0,35 s). 3.8 : 6 s → 2 s, démarrage 2 à 3 fois plus rapide.
  const notes = sc.events.filter(e => !e.click && !e.auto).sort((a, b) => a.beat - b.beat);
  const headBeats = Math.max(2, bpm / 60 * 2);
  const head = notes.filter(e => e.audio || e.beat < headBeats);
  await preload(head,0,10,{signal:controller.signal});
  if (request !== playRequest || generation !== transport.id) return false;
  if (head.length < notes.length) preload(notes, 0,0,{signal:controller.signal}).catch(() => {});
  offset = sc.offset;
  audioSignature=signature(sc.events);
  tempoSignature = tempoSig(song);
  // tempo variable : carte temps ↔ secondes à partir du début de la lecture
  const mapFactory = hasTempoChanges(song) ? b => timeMap(tempoPoints(song, b), sc.offset) : null;
  transport.play(sc.events, { bpm, length: sc.length, loop: sc.loop, onEnd, map: mapFactory ? mapFactory(bpm) : null, mapFactory });
  scoreSignature=scoreKey(song);
}
let tempoSignature = '';
const tempoSig = song => JSON.stringify([song.tempo || [], song.meter || '4/4']);
// carte du tempo d'un morceau depuis une position (export WAV, décompte)
export function songTimeMap(song, bpm, from = 0) { syncMeter(song); return hasTempoChanges(song) ? timeMap(tempoPoints(song, bpm), from) : null; }

// Après une modification pendant la lecture : on remplace la partition sans couper le son
export function refreshScore(song){const generation=++refreshGeneration,pending=syncBuses(song);if(pending){pending.then(()=>{if(generation===refreshGeneration)refreshPrepared(song);}).catch(e=>document.dispatchEvent(new CustomEvent('audio-error',{detail:e.message})));return;}refreshPrepared(song);}
function refreshPrepared(song) {

  if (!transport.playing) return;
  const key=scoreKey(song);if(key===scoreSignature){scoreStats.reused++;return;}
  const sc = buildScore(song, offset,transport.bpm);
  if (sc.offset !== offset) return;
  if(signature(sc.events)!==audioSignature || tempoSig(song)!==tempoSignature) {
    // Un BufferSource déjà démarré ne peut pas changer de passage. Préparer et reprendre.
    const position=songPosition(),bpm=transport.bpm;
    stopSong();playSong(song,bpm,position).catch(e=>document.dispatchEvent(new CustomEvent('audio-error',{detail:e.message})));
    return;
  }
  const controller=nextPreparation();preload(sc.events.filter(e => !e.click && !e.auto),0,0,{signal:controller.signal}).catch(()=>{}); // prochaine lecture affiche une erreur de média manquant
  transport.swap(sc.events, sc.length);
  scoreSignature=key;
}

export function songPosition() {
  if (!transport.playing) return -1;
  return offset + transport.position();
}
// Position dans « ahead » secondes (pour animer la tête de lecture) ; -1 si à l'arrêt
export function songPositionAhead(ahead) {
  if (!transport.playing) return -1;
  return offset + transport.position(-ahead);
}
// Position entendue (retard de la sortie compensé) : pour allumer les notes au moment où elles sonnent
export function heardPosition() {
  if (!transport.playing) return -1;
  return offset + transport.position(outputDelay());
}

export function stopSong() { playRequest++;refreshGeneration++;busGeneration++;preparation?.abort();preparation=null;cancelInstrumentPreload(); transport.stop(); }

// ---------- Enregistrement MIDI ----------
// Les notes jouées au clavier pendant la lecture sont rangées dans un clip de la piste choisie.
export function mergeRecorded(track, notes, grid, preferId = null) {
  if (!notes.length) return null;
  const qn = notes.map(n => ({ ...n, t: r6(Math.round(n.t / grid) * grid), d: r6(Math.max(grid, Math.round(n.d / grid) * grid)) }));
  const first = Math.min(...qn.map(n => n.t));
  const last = Math.max(...qn.map(n => n.t + n.d));
  const start = Math.floor(first / BEATS_PER_BAR) * BEATS_PER_BAR;
  const end = Math.ceil(last / BEATS_PER_BAR) * BEATS_PER_BAR;
  // Fusion transitive : une longue prise peut traverser plusieurs clips préexistants.
  // Conserver toutes leurs notes, sans créer de clips superposés sur la piste MIDI.
  let lo=start,hi=end,overlaps=[];
  for(;;){const next=track.clips.filter(c=>!c.audio&&c.start<hi&&c.start+c.len>lo);const nl=Math.min(lo,...next.map(c=>c.start)),nh=Math.max(hi,...next.map(c=>c.start+c.len));overlaps=next;if(nl===lo&&nh===hi)break;lo=nl;hi=nh;}
  // Clips superposés dans la zone : on ne fusionne pas les couches. La prise va dans le clip choisi
  // (ou la première couche touchée), qui s'allonge au besoin ; les autres couches restent intactes.
  const layered = overlaps.some((a, i) => overlaps.some((b, j) => j > i && a.start < b.start + b.len && b.start < a.start + a.len));
  if (layered) {
    const touched = track.clips.filter(c => !c.audio && c.start < end && c.start + c.len > start);
    const clip = touched.find(c => c.id === preferId) || touched.slice().sort((a, b) => a.start - b.start)[0];
    const ns = Math.min(clip.start, start), ne = Math.max(clip.start + clip.len, end);
    clip.notes.forEach(n => { n.t = r6(n.t + clip.start - ns); });
    clip.start = ns; clip.len = ne - ns;
    qn.forEach(n => clip.notes.push({ t: r6(n.t - clip.start), d: n.d, m: n.m, v: n.v, ...(n.art?{art:n.art}:{}) }));
    clip.notes.sort((a, b) => a.t - b.t || a.m - b.m);
    return clip;
  }
  let clip = overlaps[0];
  if (!clip) {
    clip = newClip(start, end - start, [], 'Prise');
    track.clips.push(clip);
  } else {
    const ns=lo,ne=hi;
    const shift = clip.start - ns;
    clip.notes.forEach(n => { n.t += shift; });
    overlaps.slice(1).forEach(c=>c.notes.forEach(n=>clip.notes.push({...n,t:n.t+c.start-ns})));
    track.clips=track.clips.filter(c=>c===clip||!overlaps.includes(c));
    clip.start = ns; clip.len = ne - ns;
  }
  qn.forEach(n => clip.notes.push({ t: r6(n.t - clip.start), d: n.d, m: n.m, v: n.v, ...(n.art?{art:n.art}:{}) }));
  clip.notes.sort((a, b) => a.t - b.t || a.m - b.m);
  return clip;
}

// Invalidate asynchronous play/preload requests before replacing a faulty output.
document.addEventListener('audio-recovery-pause',()=>stopSong());


