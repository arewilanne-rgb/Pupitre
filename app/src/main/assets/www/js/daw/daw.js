import {livePanel} from './live-ui.js';
import {liveState,liveTargets,liveValue,mergeLiveTake} from './live-model.js';
import {setBankMidiCC,trackControlValues} from '../audio.js';
import {bankSettingsActions} from '../bank-settings-ui.js';
import {sampleMeta} from '../samples.js';
import {markControls} from '../mark-runtime.js';
import {creditsForSong} from '../bank-credits.js';
import {mergeControllerTake} from './controller-recording.js';
import {saveBlob} from '../file-export.js';
import {prepareMix,preparedSignature,freezeTrack,thawTrack,thawInvalidTracks} from './freeze.js';
import {bankSoundSignature,applyTrackDefaults} from '../bank-config.js';
import {openBankConfig} from '../bank-config-ui.js';
// 3.26.4 : ce qui, hors du morceau, change le son d'un mixage préparé
const preparedContext=()=>{const S=state.settings||{};return{bpm:state.project.bpm,fx:state.project.fx||null,variants:state.project.variants||{},settings:{playbackFidelity:S.playbackFidelity!==false,playbackRevision:32924,engine:S.engine||'hd',finish:S.finish!==false,stage:S.stage!==false,variation:S.variation!==false,performance:S.performance||null,...(bankSoundSignature()?{bank:bankSoundSignature()}:{})}};};
setPreparedCheck((s,carrier)=>!!carrier.prepared&&carrier.prepared.sig===preparedSignature(s,preparedContext()));
// 3.28.1 : un réglage de banque (famille, volume, réverbération) change la scène et les effets des pistes qui la jouent
document.addEventListener('bank-config',()=>{try{if(state.project?.song)syncBuses(state.project.song);}catch(_){/* studio pas encore ouvert */}});
// 3.26.30 : accompagnement préparé automatiquement (pistes non modifiées calculées en fond)
initAutoPrep({context:preparedContext,enabled:()=>state.settings.autoPrep!==false,onStatus:st=>{if(st.first)toast(`Accompagnement préparé : ${st.tracks} pistes calculées d’avance pour une écoute légère ; la piste que tu modifies reste en direct.`);}});
import {projectArchive,readProjectArchive} from './projectarchive.js';
import {initAutoPrep} from './autoprep.js';
// Écran principal du DAW : transport, pistes, timeline à clips, piste d'accords, clavier, mixeur.
import { sceneRack, withScene, sceneSignature, isSceneFx } from '../inst-presets.js';
import { configureOutput, preloadKeyboard, cancelKeyboardPreload, playbackStartDelay } from '../audio.js';
import { effectPresets } from '../fx-presets.js';
import { defaultParams as defaultFxParams } from '../fxrack.js';
import { presetsFor as ctlPresetsFor, presetValues as ctlPresetValues, sameValues as sameCtlValues, savePreset as saveCtlPreset, deletePreset as deleteCtlPreset, MARK_PRESETS, MARK_KEYS, markUserPresets, saveMarkPreset, deleteMarkPreset } from '../inst-presets.js';
import { evalTable as evalCtlTable } from '../ctl-table.js';
import { authorPanel } from './author-panel.js';
import { duplicateTrack } from './track-copy.js';
import { instrumentPanel } from './inst-panel.js';
import { applyMelodyFocus, removeMelodyFocus, melodyFocusActive, isMelodyFx } from './melody-focus.js';
import { h, svg, ICONS, haptic, toast, sheet, confirmSheet, seg, bridge } from '../ui.js';
import { openCompare } from './compare-ui.js';
import { openHistory } from './history-ui.js';
import { openMotifSheet, saveClipAsMotif } from './motifs-ui.js';
import { tempoCurveSection } from './tempo-curve-ui.js';
import { bankArtsBlock } from './bank-arts-ui.js';
import { state, update, updateQuiet, onChange, undo, redo, canUndo, canRedo, saveToCarnet, updateSettings, recoveryStatus, recoveryCopies, restoreRecovery, save as saveState } from '../state.js';
import { encodeWavBlob } from '../wav.js';
import { setTrackControls, transport, holdNote, ensureAudio, preload, preloadInstrument, renderOffline, masterBuffer, encodeWav, silence, setBusExpression, setBusPressure, beginControllerTouch, setBusMod, playClick, setScalePcs, playNote, activeVoices, isCapturing } from '../audio.js';
import { getKey, keyShort, chordsOf, chordById, suggestChords, noteName, scaleNotes, isChordTone, mapProgression, scaleChords, chordFitsScale, FN_LABEL } from '../theory.js';
import { inst, variantsOf, variantOf, gmOf, hitLabel, ART_INFO } from '../instruments.js';
import { buildMidi, toBase64, parseMidi } from '../midi.js';
import { pickInstrument, previewInstrument } from '../sons.js';
import { openFxConsole } from '../fxui.js';
import { openKeySheet } from '../app.js';
import {
  songFromProject, emptySong, newTrack, newClip, songLength, songEvents, findClip, BEATS_PER_BAR, uid, COLORS, r6,
  AUTO_PARAMS, autoPoints, autoValue, autoEvents, songFromMidi, chordAt, syncMeter, meterOf, METERS, currentMeter, meterGrid, clipLayers,
 expressive } from './song.js';
import { tempoPoints, timeMap, tempoAt, hasTempoChanges } from './tempo.js';
import { openScoreView, musicXmlOf } from './scoreview.js';
import { playSong, stopSong, songPosition, songPositionAhead, heardPosition, refreshScore, syncBuses, mergeRecorded, songTimeMap, setRecordReach, liveAmbOpts, setPreparedCheck, preparedState } from './engine.js';
import { generateFromChords, STYLES } from './generate.js';
import { openRhythmSheet } from './rhythmui.js';
import { isPitched } from './rhythm.js';
import { keyboardPanel } from './keyboardui.js';
import { keyboardPrefs } from './keyboardprefs.js';
import { mixerPanel } from './mixer.js';
import { openPianoRoll, closePianoRoll, pianoRollOpen } from './pianoroll.js';
import { forEachPart } from '../parts.js';
import { openComposer } from './composerui.js';
import { resolveChord, EXTENSIONS } from './harmony.js';
import { bundleBytes, parseBundle } from './projectbundle.js';
import { importAsset, referencedAssets, getAssetInfo } from './assets.js';
import { audioEvents, retimeAudio, trimAudio, splitAudio, waveformSvg } from './audioclip.js';
import { startMidiInput, onMidi, midiDevices } from './midiin.js';
import { openTonePanel, presetLabel } from './toneui.js';
import { presetsFor, userPresets, normalizeTone, isNeutralTone, AMBIANCES, refreshAmbiance } from './ambiances.js';
import { openFxRackSheet, fxCount } from './fxrackui.js';
import { openMasteringSheet, masteringCount } from './masteringui.js';
import { scaleView, keyClasses, keyText, scaleTitle, openScaleSheet } from './scaleview.js';
import { playheadAnimator, PLAYHEAD_AHEAD } from './playhead.js';
import { SECTION_NAMES, SECTION_COLORS, sectionsOf, freeSpace, colorFor, addSection, duplicateSection, deleteSection, moveSection, sectionsFromClips, copyBars, clearBars, insertBars, deleteBars, pasteBars, transposeBars } from './sections.js';

// taille d'écran mémorisée : lire innerWidth force une mise en page, et dimensions() est appelée à chaque dessin
let tabletCache = null;
const tablet = () => (tabletCache === null ? (tabletCache = window.innerWidth >= 1000 && window.innerHeight >= 540) : tabletCache);
window.addEventListener('resize', () => { tabletCache = null; });
let recoveryNotified=false;


// 3.16.1 : un nouveau projet (« Nouveau projet », premier lancement) part d'une feuille vierge — 4 pistes, aucune
// note, aucun accord — au lieu du morceau de démonstration. Un projet existant n'est jamais modifié.
// 3.26.12 : boutons de l'instrument importé (Decent Sampler : volumes de couches, attaque, relâchement, molette CC1…).
// Réglés par piste, enregistrés avec le projet (liés à l'instrument choisi), pris en compte par Préparer et l'export.
// 3.26.22 : « Faire ressortir la mélodie » depuis la fiche de la piste qui porte la mélodie
function melodyFocusBlock(trackId, redraw = () => {}) {
  const song = state.project.song, active = melodyFocusActive(song), mine = active && (song.tracks.find(t => t.id === trackId)?.fx || []).some(f => isMelodyFx(f) && f.type === 'peq' && f.params.g3 > 0);
  const apply = () => { let r; update(pr => { r = applyMelodyFocus(pr.song, trackId); }); haptic('select'); const n = [...r.plan.values()].reduce((a, l) => a + l.length, 0) - 1; toast(`Mélodie mise en avant : ${n} réglage${n > 1 ? 's' : ''} sur les autres pistes (égaliseur, coupe-bas${[...r.plan.values()].some(l => l.some(f => f.type === 'studiocomp')) ? ', retrait quand la mélodie joue' : ''}).`); };
  const remove = () => { let n = 0; update(pr => { n = removeMelodyFocus(pr.song); }); haptic('tap'); toast(n ? 'Réglages « Faire ressortir la mélodie » retirés' : 'Rien à retirer'); };
  return h('div', {}, h('p', { class: 'sheet-label' }, 'Mixage'),
    h('div', { class: 'row-gap wrap' },
      h('button', { class: 'btn small' + (mine ? ' on' : ''), onclick: () => { apply(); redraw(); } }, mine ? 'Remettre en avant (recalculer)' : 'Faire ressortir cette piste (mélodie)'),
      active ? h('button', { class: 'btn small ghost', onclick: () => { remove(); redraw(); } }, 'Retirer') : null),
    h('p', { class: 'fine' }, 'Les autres pistes sont creusées là où la mélodie chante, celles qui n’ont pas besoin de grave reçoivent un coupe-bas, et jusqu’à quatre accompagnements dans son registre baissent un peu quand elle joue. Tout reste visible et réglable dans les effets de chaque piste.'));
}
export function instrumentControls(tr, I) {
  // 3.29.38 : piste relue dans le projet courant (après une annulation, « tr » peut être une copie périmée : les
  // valeurs affichées et enregistrées venaient alors de l'état d'avant l'annulation)
  const cur = () => state.project.song.tracks.find(y => y.id === tr.id) || tr;
  const list = Array.isArray(I.controls) ? I.controls : [];
  if (!list.length) return null;
  const values = () => (cur().instCtl?.inst === cur().inst ? { ...(cur().instCtl.v || {}) } : {});
  const show = (c, x) => {
    if(c.options)return c.options[Math.round(x*(c.options.length-1))]||'';
    if (c.unit === 'Hz' && c.t) { const hz = evalCtlTable(c.t, x); return hz >= 1000 ? (hz / 1000).toFixed(hz >= 10000 ? 0 : 1) + ' kHz' : Math.round(hz) + ' Hz'; }
    if (c.unit === 's' || ['attack', 'release', 'decay'].includes(c.kind)) return (c.lo + (c.hi - c.lo) * x).toFixed(2).replace(/\.?0+$/, '') + ' s';
    if (c.unit === 'q') return (c.lo + (c.hi - c.lo) * x).toFixed(1);
    return Math.round(x * 100) + ' %';
  };
  const box = h('div', { class: 'inst-ctl' }), chips = h('div', { class: 'inst-presets' });
  // 3.29.31 : panneau rangé par défaut ; le plan de l'auteur reste disponible pour les banques qui en ont un
  let view = 'panel'; try { view = localStorage.getItem('pupitre.instView') || 'panel'; } catch {}
  if (view === 'author' && !I.ui?.controls?.length) view = 'panel';
  if (list.length <= 2) view = 'list'; // un ou deux boutons : de simples curseurs suffisent
  const tabState = { tab: 0 };
  const commit = (v, rack) => { const id = tr.id; update(pr => { const x = pr.song.tracks.find(y => y.id === id); if (!x) return; x.instCtl = Object.keys(v).length ? { inst: x.inst, v } : null; if (rack) { const next = withScene(x.fx, rack); if (next.length) x.fx = next; else delete x.fx; } }); };
  // 3.28.1 : préréglages « scène » : boutons de la banque + effets de piste (remplacés d'un préréglage à l'autre)
  const rackOf = p => sceneRack(p, (type, id) => ({ ...defaultFxParams(type), ...(id ? effectPresets(type).find(x => x.id === id)?.params : null) }));
  const sceneOn = p => sceneSignature(cur().fx) === sceneSignature(p ? rackOf(p) : []);
  // 3.26.15 : préréglages (fournis pour The Spellsinger et le Tenor Saxophone, et les tiens)
  const apply = (vals, exact=false, scene=undefined) => { const now = exact ? Object.fromEntries(list.filter(c=>Number.isFinite(vals[c.id])&&vals[c.id]!==c.d).map(c=>[c.id,vals[c.id]])) : ctlPresetValues(list, vals); cur().instCtl = Object.keys(now).length ? { inst: cur().inst, v: now } : null; setTrackControls(tr.id, now); const hadScene = (cur().fx || []).some(isSceneFx), rack = scene === undefined ? null : scene ? rackOf(scene) : []; if (rack && (rack.length || hadScene)) { cur().fx = withScene(cur().fx, rack); commit(now, rack); if (rack.length) toast(`« ${scene.name} » : ${rack.length} effet${rack.length > 1 ? 's' : ''} de piste posé${rack.length > 1 ? 's' : ''} (visibles dans Effets de la piste)`); } else commit(now); haptic('select'); draw(); };
  const drawPresets = () => {
    chips.innerHTML = '';
    const v = values(), all = ctlPresetsFor(list, state.settings, I);
    chips.append(h('button', { class: 'chip' + (sameCtlValues(list, v, {}) && sceneOn(null) ? ' on' : ''), title: 'Réglages du preset d’origine', onclick: () => apply({}, false, null) }, 'Origine'));
    for (const p of all) {
      const on = sameCtlValues(list, v, p.values) && (p.mine || sceneOn(p));
      chips.append(h('span', { class: 'inst-preset' }, h('button', { class: 'chip' + (on ? ' on' : '') + (p.mine ? ' mine' : ''), title: p.text || 'Mon préréglage', onclick: () => apply(p.values, false, p.mine ? undefined : p) }, p.mine ? '★ ' + p.name : p.fx?.length ? '✦ ' + p.name : p.name),
        p.mine ? h('button', { class: 'icon-btn small', 'aria-label': 'Supprimer le préréglage ' + p.name, onclick: () => { updateSettings(x => deleteCtlPreset(x, list, p.name)); drawPresets(); } }, '×') : null));
    }
    const name = h('input', { class: 'field small', type: 'text', maxlength: '32', placeholder: 'Nom de mon réglage', 'aria-label': 'Nom du préréglage' });
    chips.append(h('span', { class: 'inst-preset-save' }, name, h('button', { class: 'btn small', onclick: () => { const n = name.value.trim(); if (!n) { name.focus(); return; } updateSettings(x => saveCtlPreset(x, list, n, values())); toast('Préréglage « ' + n + ' » enregistré'); drawPresets(); } }, 'Enregistrer')));
    const active = all.find(p => sameCtlValues(list, v, p.values) && (p.mine || sceneOn(p)));
    if (active?.text) chips.append(h('p', { class: 'fine' }, active.text));
    if (all.some(p => p.fx?.length)) chips.append(h('p', { class: 'fine' }, '✦ : règle les boutons et pose aussi des effets sur la piste. Ils changent avec le préréglage ; « Origine » les retire. Tes propres effets ne sont pas touchés.'));
  };
  const draw = () => {
    drawPresets();
    box.innerHTML = '';
    const v = values();
    // 3.29.27 : interface de l'auteur (boutons à leur place sur sa couverture), la liste reste à un appui
    const handlers = {
      show,
      live: (c, x) => { const now = values(); now[c.id] = x; setTrackControls(tr.id, now); },
      done: (c, x) => { const now = values(); now[c.id] = x; if (Math.abs(x - c.d) < 0.005) delete now[c.id]; cur().instCtl = Object.keys(now).length ? { inst: cur().inst, v: now } : null; commit(now); drawPresets(); draw(); },
      redraw: () => draw(),
    };
    const panel = view === 'author' ? authorPanel(I, list, values, handlers, tabState) : view === 'panel' ? instrumentPanel(I, list, values, handlers) : null;
    const views = [{ value: 'panel', label: 'Panneau' }, { value: 'list', label: 'Liste' }, ...(I.ui?.controls?.length ? [{ value: 'author', label: 'Plan de l’auteur' }] : [])];
    if (list.length > 2) box.append(h('div', { class: 'row-gap wrap' }, seg(views, view, x => { view = x; try { localStorage.setItem('pupitre.instView', x); } catch {} draw(); })));
    if (panel) box.append(panel.el, h('p', { class: 'fine' }, 'Glisse une molette vers le haut pour monter · double appui : valeur du preset.'));
    for (const c of list) {
      if (panel?.placed.has(c.id)) continue;
      const x = Number(v[c.id] ?? c.d), out = h('small', { class: 'inst-ctl-val' }, show(c, x));
      const input = c.options?h('select',{'aria-label':c.label},...c.options.map((label,i)=>h('option',{value:String(i/Math.max(1,c.options.length-1)),selected:i===Math.round(x*(c.options.length-1))},label))):h('input', { type: 'range', min: '0', max: '1', step: '0.01', value: String(x), 'aria-label': c.label });
      input.addEventListener('input', () => { const now = values(); now[c.id] = Number(input.value); out.textContent = show(c, Number(input.value)); setTrackControls(tr.id, now); });
      input.addEventListener('change', () => { const now = values(); now[c.id] = Number(input.value); if (Math.abs(now[c.id] - c.d) < 0.005) delete now[c.id]; cur().instCtl = Object.keys(now).length ? { inst: cur().inst, v: now } : null; commit(now); drawPresets(); });
      box.append(h('label', { class: 'inst-ctl-row' }, h('span', {}, c.label), input, out));
    }
    if (Object.keys(v).length) box.append(h('button', { class: 'btn small ghost', onclick: () => { haptic('tap'); cur().instCtl = null; setTrackControls(tr.id, null); commit({}); draw(); } }, 'Valeurs du preset'));
  };
  draw();
  const cc = list.find(c => c.cc === 1), drawn = !!tr.auto?.mod?.length;
  return h('div', {}, h('p', { class: 'sheet-label' }, 'Boutons de l’instrument'), I.unsupportedCC?.length?h('p',{class:'fine'},'CC '+I.unsupportedCC.join(', ')+' : comportement auteur non reproduit. Aucune modulation de remplacement. Détails dans Source · qualité.'):null, chips, box, bankSettingsActions(tr, I, values, apply), h('p', { class: 'fine' }, 'Les réglages du preset d’origine, propres à cette piste. Ils agissent sur les notes suivantes et sont repris par Préparer et l’export.'),
    cc ? h('p', { class: 'fine' }, drawn ? '« ' + cc.label + ' » suit la courbe Modulation dessinée sur cette piste, comme la molette dans Decent (le curseur sert au jeu en direct).' : 'Dessine une courbe Modulation sur cette piste pour faire varier « ' + cc.label + ' » au fil du morceau, comme avec la molette.') : null);
}
const blankSong = () => { const s = emptySong(null); s.chords = []; return s; };
export function ensureSong() {
  if (!state.project.song) {
    // un ancien projet des ateliers (mélodie, parties ou pistes écrites, sans studio) garde sa conversion
    const p = state.project, old = (p.melody && p.melody.length) || (p.tracks && p.tracks.length) || Object.values(p.parts || {}).some(x => x && Object.keys(x).length);
    const song = old ? songFromProject(p) : blankSong();
    updateQuiet(pr => { pr.song = song; });
  }
  return state.project.song;
}

// presse-papiers du studio (gardé quand on change d'écran) : mesures copiées ou groupe de clips
let barClipboard = null, clipClipboard = null;

export function renderDaw(root, { go }) {
  ensureSong();
  if(!recoveryNotified){recoveryNotified=true;if(recoveryStatus.recovered)setTimeout(()=>toast('Projet récupéré depuis une sauvegarde de secours. Vérifie les dernières modifications.'),600);else if(recoveryStatus.corrupt)setTimeout(()=>toast('Sauvegarde illisible et aucune copie de secours. Ouvre un projet exporté depuis le menu.'),600);}
  let HEADER_W, LANE_H, RULER_H, CHORD_H, BASE_PPB, AUTO_H, SEC_H;
  let destroyed = false;
  let starting = false;
  let openingWarmup = null;
  let selTrack = state.project.song.tracks[0] ? state.project.song.tracks[0].id : null;
  let selClip = null;
  let cursor = 0;
  let panel = null; // 'keys' | 'mixer'
  let keyboardFull = false;
  let keyboardEl = null;
  let lastKeyboardChord = null;
  let keyboardOptionsOpen = false;
  let armed = false;
  let recNotes = [];
  let recLive = [];
  let recMod = []; // mouvements de la roue de modulation pendant l'enregistrement : { trackId, b, v }
  const expressionLive={},pressureLive={};
  const modLive = {}; // position de la roue par piste
  const activeTakes = new Set();
  let mixerEl = null;
  let composerClose = null;
  let lastTap = { t: 0, x: 0, lane: null };
  const autoOpen = {}; // piste → paramètre d'automation affiché
  let multi = null; // sélection de plusieurs pistes (Set d'identifiants) ou null
  let selSection = null; // section choisie dans la piste des sections
  let barSel = null;     // mesures choisies sur la règle : { from, to } (to exclue), toutes pistes
  let clipMulti = null;  // plusieurs clips choisis (appui long) : Set d'identifiants
  let autoSel = null;    // points d'automation choisis : { trackId, param, bs: Set des positions (temps) }
  let pressTimer = 0, pressFired = false;
  const sustain = new Set();
  const deferred = new Set();
  const held = new Map(); // notes MIDI tenues → relâchement

  const previousBack=window.pupitreBack;
  const keyboardBack=()=>{
    if(document.querySelector('.sheet.open')||document.querySelector('.pr.open'))return previousBack?previousBack():false;
    if(multi){multi=null;render();return true;}
    if(selSection){selSection=null;render();return true;}
    if(keyboardFull){keyboardFull=false;render();return true;}
    return previousBack?previousBack():false;
  };
  window.pupitreBack=keyboardBack;

  if (bridge && bridge.setOrientation) bridge.setOrientation('landscape');
  startMidiInput();

  const song = () => state.project.song;
  const ppb = () => BASE_PPB * (song().zoom || 1);
  const trackById = id => song().tracks.find(t => t.id === id);

  const wrap = h('div', { class: 'daw' });
  function dimensions() {
    const big = tablet();
    HEADER_W = big ? 184 : 128;
    const requested=Number(state.settings.trackHeight);
    LANE_H = Number.isFinite(requested)&&requested>0?Math.max(big?80:54,Math.min(160,requested)):(big?80:54);
    RULER_H = big ? 38 : 30; CHORD_H = big ? 44 : 30; SEC_H = big ? 32 : 26;
    BASE_PPB = big ? 32 : 22; AUTO_H = (big ? 80 : 58) * Math.max(1, Math.min(3, state.settings.autoHeight || 1));
    Object.entries({ 'hdr-w': HEADER_W, 'lane-h': LANE_H, 'ruler-h': RULER_H, 'chord-h': CHORD_H, 'auto-h': AUTO_H, 'sec-h': SEC_H }).forEach(([k,v]) => wrap.style.setProperty('--' + k, v + 'px'));
  }
  dimensions();
  const top = h('div', { class: 'daw-top' });
  const scroller = h('div', { class: 'daw-scroll' });
  const content = h('div', { class: 'daw-content' });
  const playhead = h('div', { class: 'daw-playhead' });
  const cursorEl = h('div', { class: 'daw-cursor' });
  // Repères dans la règle (toujours visibles, même quand on fait défiler les pistes)
  const rulerCur = h('div', { class: 'ruler-cur' }, h('span', { class: 'ruler-cur-lab mono' }));
  const rulerPlay = h('div', { class: 'ruler-play' });
  // Retour à la tête de lecture quand on a fait défiler la vue pendant la lecture
  const followBtn = h('button', { class: 'follow-pill', hidden: true, onclick: () => { haptic('tap'); resumeFollow(true); } }, 'Revenir à la lecture ▸');
  const bottom = h('div', { class: 'daw-bottom' });
  scroller.append(content);
  wrap.append(top, scroller, followBtn, bottom);
  root.append(wrap);

  // ---------- Barre de transport ----------
  const playBtn = h('button', { class: 'tb-btn play', 'aria-label': 'Lecture' }, svg(ICONS.play));
  const recBtn = h('button', { class: 'tb-btn rec', 'aria-label': 'Enregistrer des notes au clavier' }, svg(ICONS.rec));
  const posEl = h('button', { class: 'tb-pos mono', 'aria-label': 'Position : toucher pour aller à une mesure', onclick: () => goToSheet() });
  // 3.26.30 : appui long sur Annuler (ou clic droit) : historique des étapes
  let undoHeld = null, undoLong = false;
  const undoBtn = h('button', { class: 'tb-btn', 'aria-label': 'Annuler (appui long : historique)', title: 'Annuler — appui long : historique', onclick: () => { if (undoLong) { undoLong = false; return; } if (undo()) haptic('tap'); },
    onpointerdown: () => { undoLong = false; clearTimeout(undoHeld); undoHeld = setTimeout(() => { undoLong = true; haptic('select'); openHistory(); }, 500); },
    onpointerup: () => clearTimeout(undoHeld), onpointerleave: () => clearTimeout(undoHeld), oncontextmenu: e => { e.preventDefault(); clearTimeout(undoHeld); undoLong = true; openHistory(); } }, svg(ICONS.undo));
  const redoBtn = h('button', { class: 'tb-btn', 'aria-label': 'Rétablir', onclick: () => { if (redo()) haptic('tap'); } }, svg(ICONS.redo));

  playBtn.addEventListener('click', () => togglePlay());
  recBtn.addEventListener('click', () => {
    armed = !armed;
    haptic('select');
    recBtn.classList.toggle('on', armed);
    if (armed) {
      if (!trackById(selTrack) || trackById(selTrack).type==='audio') { toast('Choisis une piste instrument pour enregistrer des notes'); armed = false; recBtn.classList.remove('on'); return; }
      openPanel('keys');
      recFrom = transport.playing ? transport.absolutePosition() : 0;
      const rl = recLength();
      // la lecture doit durer tout l'enregistrement, même sur un morceau vide ou après le dernier clip
      const startAt = transport.playing ? Math.max(0, songPosition()) : cursor;
      setRecordReach(startAt + (rl ? rl + BEATS_PER_BAR : 256 * BEATS_PER_BAR));
      if (transport.playing) refreshScore(song());
      if (rl) toast(`Enregistrement de ${fmtBeats(rl)}, puis arrêt automatique`);
      if (!transport.playing) {
        if (countBars() > 0 && !song().loop.on) countInThenPlay();
        else togglePlay();
      }
      if (!recLength()) toast(`Enregistrement sur « ${trackById(selTrack).name} » : joue au clavier`);
    } else finishRecording();
    keyboardEl?.sync(transport.playing,armed);
  });

  // Réglages d'enregistrement : décompte (en mesures) et durée avant l'arrêt automatique (en temps, 0 = libre)
  let recFrom = 0;
  const countBars = () => state.settings.countIn === false ? 0 : Math.max(1, Math.min(2, state.settings.countBars || 1));
  const recLength = () => Math.max(0, Math.min(256, Math.round(state.settings.recBeats || 0)));
  const fmtBeats = b => b % BEATS_PER_BAR === 0 ? `${b / BEATS_PER_BAR} mesure${b / BEATS_PER_BAR > 1 ? 's' : ''} (${b} temps)` : `${b} temps`;
  function openRecSheet() {
    sheet('Enregistrement', (body, close) => {
      const draw = () => {
        body.innerHTML = '';
        const n = recLength();
        const setN = v => { updateSettings(x => { x.recBeats = Math.max(0, Math.min(256, v)); }); draw(); };
        body.append(
          h('p', { class: 'sheet-text' }, 'Choisis combien de temps dure l\'enregistrement : il s\'arrête tout seul à la fin, comme une boucle à remplir. Un temps = une pulsation du métronome ; une mesure = 4 temps.'),
          h('p', { class: 'sheet-label' }, 'Durée'),
          seg([{ value: 0, label: 'Libre' }, { value: 4, label: '1 mes.' }, { value: 8, label: '2 mes.' }, { value: 16, label: '4 mes.' }, { value: 32, label: '8 mes.' }, { value: 64, label: '16 mes.' }], [0, 4, 8, 16, 32, 64].includes(n) ? n : -1, v => setN(v)),
          h('div', { class: 'rec-beats' },
            h('span', {}, 'Nombre de temps'),
            h('button', { class: 'icon-btn small', 'aria-label': 'Un temps de moins', onclick: () => setN(n - 1) }, svg(ICONS.minus)),
            h('b', { class: 'mono' }, n ? String(n) : '∞'),
            h('button', { class: 'icon-btn small', 'aria-label': 'Un temps de plus', onclick: () => setN(n + 1) }, svg(ICONS.plus))),
          h('p', { class: 'fine' }, n ? `L'enregistrement s'arrêtera après ${fmtBeats(n)}.` : 'L\'enregistrement continue jusqu\'à ce que tu touches ● ou ■.'),
          h('p', { class: 'sheet-label' }, 'Décompte avant de commencer'),
          seg([{ value: 0, label: 'Aucun' }, { value: 1, label: '1 mesure' }, { value: 2, label: '2 mesures' }], countBars(), v => { updateSettings(x => { x.countIn = v > 0; x.countBars = v || 1; }); draw(); }),
          h('div', { class: 'row-end' }, h('button', { class: 'btn primary', onclick: close }, 'OK')));
      };
      draw();
    });
  }
  // Appui long sur ● : réglages d'enregistrement
  {
    let t = 0, fired = false;
    recBtn.addEventListener('pointerdown', () => { fired = false; clearTimeout(t); t = setTimeout(() => { fired = true; haptic('select'); openRecSheet(); }, 500); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => recBtn.addEventListener(ev, () => clearTimeout(t)));
    recBtn.addEventListener('click', e => { if (fired) { fired = false; e.stopImmediatePropagation(); } }, true);
  }

  // Décompte au métronome avant l'enregistrement
  let countingIn = false;
  async function countInThenPlay() {
    if (countingIn) return;
    countingIn = true;
    const ctx = ensureAudio();
    try { await preload(songEvents(song()).filter(e => !e.click && !e.auto && e.beat >= cursor && e.beat < cursor + 16), 0); } catch (_) { /* on joue quand même */ }
    if (!armed) { countingIn = false; return; }
    const bpmHere = tempoAt(tempoPoints(song(), state.project.bpm), cursor);
    const pulse = currentMeter().pulse, spb = 60 / bpmHere * pulse, t0 = ctx.currentTime + 0.08;
    const perBar = Math.round(BEATS_PER_BAR / pulse), beats = perBar * countBars();
    for (let i = 0; i < beats; i++) playClick(t0 + i * spb, i % perBar === 0);
    recBtn.classList.add('counting');
    posEl.textContent = 'Décompte';
    setTimeout(() => {
      countingIn = false; recBtn.classList.remove('counting');
      if (armed && !transport.playing) togglePlay(); else placeCursor();
    }, Math.max(0, (t0 - ctx.currentTime + beats * spb - playbackStartDelay()) * 1000));
  }

  let preparing=false;
  async function prepareListening(){
    if(preparing)return;
    stopSong();
    if(armed){toast('Arrête l’enregistrement avant de préparer l’écoute.');return;}
    preparing=true;
    const originalSong=song(),originalProject=state.project,bpm=state.project.bpm;
    const signature=JSON.stringify(originalSong);
    let cancelled=false;
    sheet('Préparer l’écoute',(body,close)=>{
      const progress=h('p',{class:'sheet-text'},'Calcul du morceau entier…');
      body.append(progress,h('p',{class:'fine'},'Le morceau est calculé une fois, comme l’export WAV (salles, effets et mastering compris), puis joué tel quel : la tablette n’a plus rien à calculer pendant l’écoute. Les pistes ne sont pas modifiées ; dès qu’une note ou un réglage change, la lecture repasse en direct jusqu’à la prochaine préparation.'),
        h('button',{class:'btn',onclick:()=>{cancelled=true;close();}},'Annuler'));
      const valid=()=>!cancelled&&!destroyed&&state.project===originalProject&&state.project.bpm===bpm&&JSON.stringify(song())===signature;
      prepareMix(originalSong,bpm,{signature:preparedSignature(originalSong,preparedContext()),isCurrent:valid,onProgress:st=>{progress.textContent=st.phase==='render'?'Calcul du morceau entier…':'Enregistrement du mixage · '+Math.round(st.ratio*100)+' %';}})
        .then(result=>{
          if(!valid())return;
          update(pr=>{pr.song=result.song;});
          const m=Math.floor(result.seconds/60),sec=String(Math.round(result.seconds%60)).padStart(2,'0');
          close();toast('Morceau préparé ('+m+' min '+sec+'). Appuie sur Lecture. Une modification repasse en lecture directe.','gold');
        }).catch(error=>{close();toast(error.message);})
        .finally(()=>{preparing=false;});
    },{onClose:()=>{cancelled=true;}});
  }

  async function togglePlay() {
    if(preparing){toast('Préparation en cours. Attends sa fin ou annule-la.');return;}
    ensureAudio();
    if (transport.playing || starting) {
      const p = songPosition();
      starting = false; stopSong();
      // Comme dans Cubase : la lecture reprendra là où on l'a arrêtée
      if (p >= 0 && !song().loop.on) { cursor = Math.floor(p); placeCursor(); drawBottom(); }
      resumeFollow(false);
      return;
    }
    starting = true;
    openingWarmup?.abort();
    playBtn.classList.add('loading');
    try {
      if(song().tracks.some(t=>t.freeze&&t.freeze.stamp!==JSON.stringify([state.project.bpm,song().tempo||[],song().meter||'4/4'])))update(pr=>{thawInvalidTracks(pr.song,pr.bpm);});
      const prep=preparedState(song());if(prep&&!prep.valid)toast('Le morceau a changé depuis Préparer : lecture en direct. Touche Préparer pour mettre à jour l’écoute.');
      await playSong(song(), state.project.bpm, song().loop.on ? song().loop.start : cursor);
    } catch (e) { toast('Lecture impossible : ' + (e.message || 'moteur audio')); }
    finally { starting = false; playBtn.classList.remove('loading'); }
  }
  window.pupitreTogglePlay = () => togglePlay();

  function finishRecording() {
    activeTakes.forEach(finish => finish());
    if(recLive.length){const moves=recLive;recLive=[];update(pr=>pr.song.tracks.forEach(t=>mergeLiveTake(t,moves)));toast('Gestes de couches enregistrés · relecture et export audio');}
    if (recMod.length) {
      const moves = recMod.slice();
      recMod = [];
      update(pr => {
        pr.song.tracks.forEach(t => {
          mergeControllerTake(t,moves);
        });
      });
      toast('Modulation, expression et pression enregistrées dans leurs courbes', 'gold');
    }
    if (!recNotes.length) return;
    const notes = recNotes.slice();
    recNotes = [];
    update(pr => {
      pr.song.tracks.forEach(t => {
        const take = notes.filter(n => n.trackId === t.id);
        if (take.length) { const clip = mergeRecorded(t, take, pr.song.grid || 0.5, selClip); pr.song.bars = Math.max(pr.song.bars, Math.ceil((clip.start + clip.len) / BEATS_PER_BAR)); }
      });
    });
    toast(`${notes.length} note${notes.length > 1 ? 's' : ''} enregistrée${notes.length > 1 ? 's' : ''}`, 'gold');
  }

  function drawTop() {
    const s = song();
    top.innerHTML = '';
    top.append(
      h('button', { class: 'tb-btn labeled', 'aria-label': 'Mes versions enregistrées', onclick: () => window.pupitreOpenCarnet && window.pupitreOpenCarnet() }, svg(ICONS.book), h('span', {}, 'Versions')),
      h('button', { class:'tb-btn labeled composer-launch', 'aria-label':'Composer pas à pas', onclick:()=>composer() },svg(ICONS.wand),h('span',{},'Composer')),
      h('button', { class:'tb-btn labeled' + (state.settings.guided !== false ? ' on' : ''), 'aria-label':'Afficher le guide débutant', 'aria-pressed':String(state.settings.guided!==false), onclick:()=>updateSettings(s=>{s.guided=s.guided===false;}) },svg(ICONS.book),h('span',{},'Guide')),
      h('div', { class: 'tb-group' }, undoBtn, redoBtn),
      h('div', { class: 'tb-group transport-g' },
        h('button', { class: 'tb-btn', 'aria-label': 'Revenir au début', onclick: () => { haptic('tap'); seekTo(0, true); } }, svg(ICONS.back)),
        playBtn, recBtn,
        h('button',{class:'tb-btn labeled','aria-label':'Préparer l’écoute',onclick:prepareListening},svg(ICONS.wand),h('span',{},'Préparer')),
        h('button', { class: 'tb-btn' + (s.loop.on ? ' on' : ''), 'aria-label': 'Boucle', 'aria-pressed': s.loop.on ? 'true' : 'false', onclick: toggleLoop }, svg(ICONS.loop)),
        h('button', { class: 'tb-btn' + (s.metro ? ' on' : ''), 'aria-label': 'Métronome', 'aria-pressed': s.metro ? 'true' : 'false', onclick: () => { haptic('tap'); update(pr => { pr.song.metro = !pr.song.metro; }); } }, svg(ICONS.metro))),
      posEl,
      h('div', { class: 'tb-group' },
        h('button', { class: 'tb-btn small', 'aria-label': 'Ralentir', onclick: () => bpm(-2) }, svg(ICONS.minus)),
        h('button', { class: 'tb-bpm mono tb-tempo', 'aria-label': 'Tempo et mesure', title: 'Tempo, mesure et changements de tempo', onclick: () => openTempoSheet() }, `♩${state.project.bpm}`, h('small', {}, meterOf(s).id + (hasTempoChanges(s) ? ' ·~' : ''))),
        h('button', { class: 'tb-btn small', 'aria-label': 'Accélérer', onclick: () => bpm(2) }, svg(ICONS.plus))),
      h('button', { class: 'tb-chip', onclick: () => openKeySheet() }, keyShort(getKey(state.project.keyId))),
      h('span', { class: 'tb-flex' }),
      h('button', { class: 'tb-btn labeled' + (panel === 'keys' ? ' on' : ''), onclick: () => openPanel(panel === 'keys' ? null : 'keys') }, svg(ICONS.piano), h('span', {}, 'Clavier')),
      h('button', { class: 'tb-btn labeled' + (panel === 'mixer' ? ' on' : ''), onclick: () => openPanel(panel === 'mixer' ? null : 'mixer') }, svg(ICONS.mixer), h('span', {}, 'Mixage')),
      h('button', { class: 'tb-btn labeled', onclick: () => openFxConsole() }, svg(ICONS.fx), h('span', {}, 'Effets')),
      h('button', { class: 'tb-btn', 'aria-label': 'Menu du morceau', onclick: openMenu }, svg(ICONS.more)));
    undoBtn.disabled = !canUndo();
    redoBtn.disabled = !canRedo();
  }

  function bpm(d) {
    haptic('tap');
    const wasPlaying=transport.playing,hasAudio=referencedAssets(song()).length>0;
    if(hasAudio)stopSong();
    try{update(pr => { for(let i=0;i<pr.song.tracks.length;i++)if(pr.song.tracks[i].freeze)pr.song.tracks[i]=thawTrack(pr.song.tracks[i]);pr.bpm = Math.max(40, Math.min(200, pr.bpm + d)); retimeAudio(pr.song,pr.bpm); });}catch(e){toast(e.message);return;}
    transport.setBpm(state.project.bpm);
    if(hasAudio&&wasPlaying)togglePlay();
  }

  function toggleLoop() {
    haptic('tap');
    update(pr => {
      const L = pr.song.loop;
      if (!L.on) {
        // la boucle prend le clip sélectionné, sinon 4 mesures à partir du curseur
        const f = selClip && findClip(pr.song, selClip);
        if (f) { L.start = f.clip.start; L.end = f.clip.start + f.clip.len; }
        else { L.start = Math.floor(cursor / BEATS_PER_BAR) * BEATS_PER_BAR; L.end = L.start + 4 * BEATS_PER_BAR; }
      }
      L.on = !L.on;
    });
    if (transport.playing) { stopSong(); togglePlay(); }
  }

  // ---------- Timeline ----------
  // Aperçu des notes d'un clip, mis en cache tant que le clip et le zoom ne changent pas
  const svgCache = new Map();
  function clipSvg(c, color) {
    const W = Math.max(1, c.len * ppb());
    const Hh = LANE_H - 25; // hauteur du clip (piste − 8) moins le nom (15) et une marge
    if(c.audio)return waveformSvg(c,getAssetInfo(c.audio.assetId),W,Hh);
    if (!c.notes.length) return '';
    let sig = c.len * 1000 + ppb() + c.notes.length * 7;
    for (const n of c.notes) sig = (sig * 31 + n.t * 977 + n.m * 13 + n.d * 389) % 1e12;
    const hit = svgCache.get(c.id);
    if (hit && hit.sig === sig) return hit.html;
    const html = buildClipSvg(c, W, Hh);
    svgCache.set(c.id, { sig, html });
    if (svgCache.size > 3000) svgCache.delete(svgCache.keys().next().value);
    return html;
  }
  function buildClipSvg(c, W, Hh) {
    const ms = c.notes.map(n => n.m);
    const lo = Math.min(...ms) - 1, hi = Math.max(...ms) + 1;
    const y = m => Hh - ((m - lo) / Math.max(1, hi - lo)) * Hh;
    // un seul chemin pour toutes les notes (au lieu d'un rectangle chacune) : bien moins d'éléments à mettre en page
    const d = c.notes.filter(n => n.t < c.len).map(n => { const w = Math.max(1.5, Math.min(n.d, c.len - n.t) * ppb() - 1).toFixed(1); return `M${(n.t * ppb()).toFixed(1)} ${(y(n.m) - 1.5).toFixed(1)}h${w}v3h-${w}z`; }).join('');
    return `<svg class="clip-notes" width="${W}" height="${Hh}" viewBox="0 0 ${W} ${Hh}" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/></svg>`;
  }

  // Seuls les clips visibles (plus une marge d'un écran) sont construits ; le défilement complète au besoin
  let lanes = [];
  let drawn = null;
  const clipEls = new Map(); // identifiant du clip → son élément, réutilisé d'un dessin à l'autre
  const view = { x: 0, y: 0, w: 1200, h: 800 };
  const measureView = () => { view.x = scroller.scrollLeft; view.y = scroller.scrollTop; view.w = scroller.clientWidth || view.w; view.h = scroller.clientHeight || view.h; };
  function viewWindow() {
    const pb = ppb();
    const x0 = view.x, w = view.w, y0 = view.y, hgt = view.h;
    return { from: Math.max(0, (x0 - HEADER_W) / pb), to: (x0 + w) / pb, top: y0, bottom: y0 + hgt };
  }
  function fillLanes(force = false) {
    const v = viewWindow();
    if (!force && drawn && v.from >= drawn.from && v.to <= drawn.to && v.top >= drawn.top && v.bottom <= drawn.bottom) return;
    const pb = ppb();
    const span = v.to - v.from, tall = v.bottom - v.top;
    const margin = { from: Math.max(0, v.from - span * 0.6), to: v.to + span * 0.6, top: v.top - tall * 0.6, bottom: v.bottom + tall * 0.6 };
    drawn = margin;
    // positions calculées sans lire la mise en page (évite les recalculs forcés)
    let y = RULER_H + SEC_H + CHORD_H;
    const rows = lanes.map(lane => { const top = y; y += LANE_H + (autoOpen[lane._track.id] ? AUTO_H : 0); return top; });
    lanes.forEach((lane, i) => {
      const t = lane._track;
      const visibleRow = rows[i] + LANE_H >= margin.top && rows[i] <= margin.bottom;
      const want = visibleRow ? t.clips.filter(c => !(c.start + c.len < margin.from || c.start > margin.to)) : [];
      const have = new Map();
      for (const el of lane.children) if (el.dataset && el.dataset.clip) have.set(el.dataset.clip, el);
      const keep = new Set();
      // clips superposés : rangés en rangées dans la hauteur de la piste
      const layers = want.length ? clipLayers(t.clips) : null;
      const layer = el => { const L = layers.get(el._c.id) || { row: 0, rows: 1 }, key = L.rows > 1 ? L.row + '/' + L.rows : ''; if (el._layer !== key) { el._layer = key; el.classList.toggle('layered', L.rows > 1); el.style.setProperty('--cr', L.row); el.style.setProperty('--cn', L.rows); } };
      want.forEach(c => {
        const el0 = have.get(c.id);
        if (el0 && !force) { keep.add(c.id); el0._c = c; layer(el0); return; }
        // l'élément du clip est gardé entre deux dessins : seul son contenu (aperçu des notes) est refait s'il a changé
        let el = clipEls.get(c.id);
        if (!el) {
          el = h('div', { 'data-clip': c.id });
          el.addEventListener('pointerdown', e => clipPointer(e, el._t, el._c, el));
          clipEls.set(c.id, el);
        }
        el._t = t; el._c = c;
        el.className = 'clip' + (c.id === selClip ? ' sel' : '') + (clipMulti && clipMulti.has(c.id) ? ' msel' : '') + (t.mute ? ' muted' : '');
        el._layer = null; layer(el);
        el.style.left = c.start * pb + 'px'; el.style.width = Math.max(8, c.len * pb - 1) + 'px'; el.style.transform = '';
        el.style.setProperty('--tc', t.color);
        const html = `<span class="clip-name">${(c.name || '').replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch])}</span>${clipSvg(c, t.color)}<span class="clip-rs" data-rs="1"></span>`;
        if (el._html !== html) { el.innerHTML = html; el._html = html; }
        if (el.parentNode !== lane) lane.append(el);
        keep.add(c.id);
      });
      have.forEach((el, id) => { if (!keep.has(id)) el.remove(); });
    });
  }
  let scrollFrame = 0;
  scroller.addEventListener('scroll', () => { if (!scrollFrame) scrollFrame = requestAnimationFrame(() => { scrollFrame = 0; measureView(); fillLanes(); }); }, { passive: true });

  // Signature de tout ce que la timeline affiche hors clips (règle, sections, accords, en-têtes de pistes,
  // automation ouverte). Identique : la timeline n'est pas reconstruite, seuls les clips sont réconciliés
  // (fillLanes réutilise leurs éléments) et les boutons M / S / sélection mis à jour. Un changement de volume,
  // d'effet, de son ou de réglage ne refait donc plus toute la mise en page.
  let tlSig = '';
  function timelineSig(s) {
    const sv = scaleView();
    return JSON.stringify([ppb(), songLength(s), s.bars, meterOf(s).id, s.loop, s.tempo || null, state.project.bpm, s.sections || null, s.chords,
      state.project.keyId, sv.id, sv.root, state.settings.guided !== false, state.settings.notation || '', selSection, multi ? [...multi] : null,
      autoSel ? [autoSel.trackId, autoSel.param, [...autoSel.bs]] : null,
      s.tracks.map(t => [t.id, t.name, t.inst, t.variant || '', t.color, t.type || '', presetLabel(t) || '', autoOpen[t.id] || '',
        autoOpen[t.id] ? JSON.stringify(t.auto || null) : Object.keys(AUTO_PARAMS).some(k => autoPoints(t, k).length)])]);
  }
  function drawTimeline() {
    const s = song();
    const sig = timelineSig(s);
    if (sig === tlSig && lanes.length === s.tracks.length && content.isConnected) {
      lanes.forEach((lane, i) => { lane._track = s.tracks[i]; });
      s.tracks.forEach(t => {
        const r = hdrRefs.get(t.id); if (!r) return;
        const m = r.hdr.querySelector('.th-m'), so = r.hdr.querySelector('.th-s');
        if (m) { m.classList.toggle('on', !!t.mute); m.setAttribute('aria-pressed', String(!!t.mute)); }
        if (so) { so.classList.toggle('on', !!t.solo); so.classList.toggle('solo', !!t.solo); so.setAttribute('aria-pressed', String(!!t.solo)); }
        r.hdr.classList.toggle('sel', t.id === selTrack && !multi); r.lane.classList.toggle('sel', t.id === selTrack);
      });
      content.querySelectorAll('.auto-tip').forEach(x => x.remove()); // bulle d'un geste d'automation terminé
      placeBarBand();
      fillLanes(true);
      placeCursor();
      return;
    }
    tlSig = sig;
    const W = songLength(s) * ppb();
    // 3.9 : la nouvelle timeline est montée hors du document puis échangée d'un coup (replaceChildren) :
    // le contenu n'est jamais vide entre-temps, le défilement garde sa position sans qu'on le réécrive,
    // et réécrire scrollLeft / scrollTop (qui forçait une mise en page complète à chaque dessin) devient inutile.
    const frag = document.createDocumentFragment();
    lanes = [];
    hdrRefs.clear();
    content.style.width = (HEADER_W + W) + 'px';
    // règle
    const ruler = h('div', { class: 'lane ruler', style: { width: W + 'px' } });
    for (let b = 0; b < s.bars; b++) {
      ruler.append(h('span', { class: 'bar-num mono', style: { left: (b * BEATS_PER_BAR * ppb()) + 'px' } }, b + 1));
    }
    if (s.loop.on) {
      const lp = h('div', { class: 'loop-zone', style: { left: s.loop.start * ppb() + 'px', width: (s.loop.end - s.loop.start) * ppb() + 'px' } },
        h('span', { class: 'loop-h l', 'data-edge': 'start' }), h('span', { class: 'loop-h r', 'data-edge': 'end' }));
      ruler.append(lp);
      lp.querySelectorAll('.loop-h').forEach(hd => hd.addEventListener('pointerdown', e => dragLoop(e, hd.dataset.edge)));
    }
    // changements de tempo : repère au début de la mesure, bande « rit. / accel. » pour les changements progressifs
    if (hasTempoChanges(s)) {
      const pts = tempoPoints(s, state.project.bpm);
      // 3.26.30 : points calculés (courbe dessinée, respiration) : une seule bande « rubato », pas un repère par point
      const autos = pts.filter(p => p.auto);
      if (autos.length) ruler.append(h('span', { class: 'tempo-ramp', style: { left: autos[0].beat * ppb() + 'px', width: Math.max(24, (autos[autos.length - 1].beat - autos[0].beat) * ppb()) + 'px' }, onpointerdown: e => e.stopPropagation(), onclick: () => openTempoSheet() }, 'rubato'));
      pts.slice(1).forEach((p, i) => {
        const prev = pts[i];
        const stop = e => e.stopPropagation();
        if (p.auto) return;
        if (p.ramp && p.beat > prev.beat) ruler.append(h('span', { class: 'tempo-ramp', style: { left: prev.beat * ppb() + 'px', width: (p.beat - prev.beat) * ppb() + 'px' }, onpointerdown: stop, onclick: () => openTempoSheet() }, p.bpm < prev.bpm ? 'rit.' : 'accel.'));
        ruler.append(h('button', { class: 'tempo-mark mono', style: { left: p.beat * ppb() + 'px' }, onpointerdown: stop, onclick: () => openTempoSheet(), 'aria-label': `Tempo ${p.bpm} à la mesure ${p.bar + 1}` }, `♩${Math.round(p.bpm)}`));
      });
    }
    ruler.append(rulerCur, rulerPlay);
    ruler.addEventListener('pointerdown', e => scrubRuler(e, ruler));
    frag.append(h('div', { class: 'daw-row ruler-row' }, h('div', { class: 'hdr corner' }, h('span', { class: 'mono' }, 'Mesures · ' + meterOf(s).id)), ruler));
    // piste des sections (Intro, Couplet, Refrain…)
    const secLane = h('div', { class: 'lane sec-lane', style: { width: W + 'px' } });
    const secs = sectionsOf(s);
    secLane.addEventListener('click', e => { if (e.target !== secLane && !e.target.classList.contains('sec-hint')) return; const r = secLane.getBoundingClientRect(); openNewSection(Math.max(0, Math.floor((e.clientX - r.left) / ppb() / BEATS_PER_BAR))); });
    if (!secs.length && state.settings.guided !== false) secLane.append(h('span', { class: 'sec-hint' }, 'Touche ici pour découper ton morceau en sections : Intro, Couplet, Refrain…'));
    secs.forEach(sec => {
      const w = sec.len * BEATS_PER_BAR * ppb();
      secLane.append(h('button', { class: 'sec-block' + (sec.id === selSection ? ' sel' : ''), style: { left: (sec.start * BEATS_PER_BAR * ppb()) + 'px', width: w + 'px', '--sc': sec.color }, title: `${sec.name} · mesures ${sec.start + 1} à ${sec.start + sec.len}`, onclick: () => selectSection(sec.id) },
        h('b', {}, sec.name), w > 90 ? h('small', {}, `${sec.len} mes.`) : null));
    });
    frag.append(h('div', { class: 'daw-row sec-row' }, h('div', { class: 'hdr sec-hdr' }, h('b', {}, 'Sections'),
      h('button', { class: 'chord-help', 'aria-label': 'Ajouter une section', onclick: () => { const end = secs.length ? secs[secs.length - 1].start + secs[secs.length - 1].len : 0; openNewSection(end < s.bars ? end : 0); } }, '+')), secLane));
    // piste d'accords
    const chordLane = h('div', { class: 'lane chord-lane', style: { width: W + 'px' } });
    const key = getKey(state.project.keyId);
    const sview = scaleView(), custom = sview.id !== 'key', scalePcsArr = [...sview.pcs];
    const guided = state.settings.guided !== false, wide = ppb() > 14;
    for (let b = 0; b < s.bars; b++) {
      const c = s.chords.find(x => x.bar === b);
      const ch = c ? resolveChord(c,key) : null;
      const out = !!(ch && custom && !chordFitsScale(ch, scalePcsArr));
      chordLane.append(h('button', {
        class: 'chord-cell' + (ch ? ' fn-' + ch.fn : ' empty') + (out ? ' out' : ''), style: { left: (b * BEATS_PER_BAR * ppb()) + 'px', width: (BEATS_PER_BAR * ppb()) + 'px' },
        title: ch ? `${ch.name} · ${FN_LABEL[ch.fn] || ''} · ${ch.roman}${out ? ' · contient des notes hors de ta gamme' : ''}` : `Mesure ${b + 1} : toucher pour choisir un accord`,
        onclick: () => openChordSheet(b),
      }, ch ? [h('b', {}, ch.name), wide ? (guided ? h('small', { class: 'fn-lab' }, FN_LABEL[ch.fn] || ch.roman) : h('small', {}, ch.roman)) : null, out ? h('span', { class: 'chord-out', 'aria-label': 'hors de la gamme' }, '≠') : null]
        : (wide && guided ? h('span', { class: 'chord-plus' }, '+') : '')));
    }
    frag.append(h('div', { class: 'daw-row chord-row' }, h('div', { class: 'hdr chord-hdr' },
      h('b', {}, 'Accords'),
      h('button', { class: 'chord-scale-btn', title: 'Tonalité et gamme : toucher pour changer de gamme', onclick: () => openScaleSheet(() => render()) }, custom ? `${keyShort(key)} · ${sview.scale.nom}` : keyShort(key)),
      h('button', { class: 'chord-help', 'aria-label': 'Comprendre les accords', onclick: openChordHelp }, '?')), chordLane));
    // pistes
    s.tracks.forEach((t, ti) => {
      const I = inst(t.inst);
      // lignes de mesure dessinées en fond (un seul élément par piste au lieu d'un par mesure)
      const lane = h('div', { class: 'lane track-lane' + (t.id === selTrack ? ' sel' : ''), style: { width: W + 'px', '--tc': t.color, backgroundSize: `${4 * BEATS_PER_BAR * ppb()}px 100%, ${BEATS_PER_BAR * ppb()}px 100%` }, 'data-track': t.id });
      lane._track = t;
      lanes.push(lane);
      lane.addEventListener('pointerdown', e => { if (e.target === lane || e.target.classList.contains('grid-bar')) lanePointer(e, lane._track || t, lane); });
      const picked = !!(multi && multi.has(t.id));
      const hdr = h('div', { class: 'hdr track-hdr' + (t.id === selTrack && !multi ? ' sel' : '') + (multi ? ' multi' : '') + (picked ? ' picked' : ''), style: { '--tc': t.color } },
        h('button', { class: 'th-main', title: t.name + (t.type === 'audio' ? ' — audio' : I ? ' — ' + I.nom : ''), 'aria-pressed': multi ? String(picked) : null, onclick: e => trackTap(e, t.id), ondblclick: () => { if (!multi) openTrackSheet(t.id); }, onpointerdown: e => trackPress(e, t.id), onpointerup: () => clearTimeout(pressTimer), onpointerleave: () => clearTimeout(pressTimer), oncontextmenu: e => e.preventDefault() },
          multi ? h('span', { class: 'th-check', 'aria-hidden': 'true' }, picked ? '✓' : '') : null,
          h('b', {}, t.name), h('small', {title:t.type==='audio'?'Le son garde sa vitesse et sa hauteur originales':''}, t.type==='audio'?'Audio':(I ? I.nom : '') + (t.variant ? ' · ' + (variantOf(I, { [t.inst]: t.variant }) || {}).nom : '')), presetLabel(t) ? h('span', { class: 'th-amb' }, presetLabel(t)) : null),
        h('div', { class: 'th-btns' },
          h('button', { class: 'th-b th-m' + (t.mute ? ' on' : ''), 'aria-label': 'Couper ' + t.name, 'aria-pressed': t.mute ? 'true' : 'false', onclick: () => { haptic('tap'); quick(pr => { const x = pr.song.tracks.find(y => y.id === t.id); x.mute = !x.mute; }); } }, 'M'),
          h('button', { class: 'th-b th-s' + (t.solo ? ' on solo' : ''), 'aria-label': 'Solo ' + t.name, 'aria-pressed': t.solo ? 'true' : 'false', onclick: () => { haptic('tap'); quick(pr => { const x = pr.song.tracks.find(y => y.id === t.id); x.solo = !x.solo; }); } }, 'S'),
          h('button', { class: 'th-b auto-b' + (autoOpen[t.id] ? ' on' : '') + (Object.keys(AUTO_PARAMS).some(k => autoPoints(t, k).length) ? ' has' : ''), 'aria-label': 'Automation de ' + t.name, 'aria-pressed': autoOpen[t.id] ? 'true' : 'false', onclick: () => { haptic('tap'); autoOpen[t.id] = autoOpen[t.id] ? null : (Object.keys(AUTO_PARAMS).find(k => autoPoints(t, k).length) || 'vol'); render(); } }, 'A'),
          h('button', { class: 'th-b', 'aria-label': 'Réglages de ' + t.name, onclick: () => openTrackSheet(t.id) }, '⋯')));
      hdrRefs.set(t.id, { hdr, lane });
      frag.append(h('div', { class: 'daw-row track-row' }, hdr, lane));
      if (autoOpen[t.id]) frag.append(autoRow(t, W));
    });
    frag.append(h('div', { class: 'daw-row add-row' },
      h('div', { class: 'hdr add-hdr' }, h('button', { class: 'btn small add-track', onclick: addTrack }, svg(ICONS.plus), 'Piste'),
        s.tracks.length > 1 ? h('button', { class: 'btn small ghost multi-btn' + (multi ? ' on' : ''), 'aria-pressed': String(!!multi), 'aria-label': 'Sélectionner plusieurs pistes', onclick: () => { haptic('select'); multi = multi ? null : new Set(selTrack ? [selTrack] : []); if (multi) toast('Touche les pistes à ajouter ou retirer de la sélection'); render(); } }, '☑ Plusieurs') : null),
      h('div', { class: 'lane', style: { width: W + 'px' } })));
    frag.append(playhead, cursorEl);
    const openAutos = s.tracks.filter(t => autoOpen[t.id]).length;
    const totalH = RULER_H + SEC_H + CHORD_H + s.tracks.length * LANE_H + openAutos * AUTO_H;
    playhead.style.height = cursorEl.style.height = totalH + 'px';
    // section choisie : bande colorée sur toutes les pistes
    const selSec = selSection && sectionsOf(s).find(x => x.id === selSection);
    if (selSec) frag.append(h('div', { class: 'sec-band', style: { left: (HEADER_W + selSec.start * BEATS_PER_BAR * ppb()) + 'px', width: (selSec.len * BEATS_PER_BAR * ppb()) + 'px', top: RULER_H + 'px', height: (totalH - RULER_H) + 'px', '--sc': selSec.color } }));
    content.replaceChildren(frag);
    barBand = null; placeBarBand();
    fillLanes(true);
    placeCursor();
    if (clipEls.size > 400) { const ids = new Set(s.tracks.flatMap(t => t.clips.map(c => c.id))); for (const id of clipEls.keys()) if (!ids.has(id)) clipEls.delete(id); }
  }

  function placeCursor() {
    cursorEl.style.transform = `translateX(${HEADER_W + cursor * ppb()}px)`;
    rulerCur.style.transform = `translateX(${cursor * ppb()}px)`;
    rulerCur.firstChild.textContent = fmtPos(cursor);
    posEl.textContent = fmtPos(transport.playing ? Math.max(0, songPosition()) : cursor);
  }

  // Place le curseur (et la lecture si elle tourne) ; montre l'endroit à l'écran
  function seekTo(beat, reveal = false) {
    cursor = Math.max(0, Math.min(songLength(song()) - 1, Math.round(beat)));
    placeCursor();
    if (reveal) {
      const x = cursor * ppb(), vw = scroller.clientWidth - HEADER_W;
      if (x < scroller.scrollLeft || x > scroller.scrollLeft + vw - 40) scroller.scrollLeft = Math.max(0, x - 40);
    }
    resumeFollow(false);
    if (transport.playing && !song().loop.on) { stopSong(); togglePlay(); }
    else drawBottom();
  }

  // Glisser le doigt sur la règle : le curseur suit, la lecture repart au relâchement
  let scrubbing = false;
  function scrubRuler(e, ruler) {
    if (e.target.classList.contains('loop-h')) return;
    e.preventDefault();
    // la règle peut être redessinée pendant le glissé (préchargement, sauvegarde…) : on relit toujours la règle affichée
    const liveRuler = () => (ruler.isConnected ? ruler : content.querySelector('.lane.ruler')) || ruler;
    const at = ev => { const r = liveRuler().getBoundingClientRect(); return Math.max(0, Math.min(songLength(song()) - 1, Math.round((ev.clientX - r.left) / ppb()))); };
    try { ruler.setPointerCapture(e.pointerId); } catch (_) { /* ancien navigateur */ }
    // double appui sur la règle : la mesure est choisie ; appui long puis glisser : plusieurs mesures
    const barAt = ev => { const r = liveRuler().getBoundingClientRect(); return Math.max(0, Math.min(song().bars - 1, Math.floor((ev.clientX - r.left) / ppb() / BEATS_PER_BAR))); };
    const tapBar = barAt(e), nowT = Date.now();
    if (nowT - rulerTap.t < 320 && rulerTap.bar === tapBar) { rulerTap = { t: 0 }; haptic('select'); selectBars(tapBar, tapBar + 1); return; }
    rulerTap = { t: nowT, bar: tapBar };
    let rangeMode = false, anchor = tapBar;
    const x00 = e.clientX;
    const pressT = setTimeout(() => {
      rangeMode = true; scrubbing = false; rulerCur.classList.remove('drag'); haptic('select');
      selectBars(anchor, anchor + 1, true); drawBottom();
    }, 450);
    scrubbing = true; rulerCur.classList.add('drag');
    let last = at(e), lastEv = e;
    cursor = last; haptic('tap'); placeCursor();
    const apply = ev => {
      if (rangeMode) { const b = barAt(ev); selectBars(Math.min(anchor, b), Math.max(anchor, b) + 1, true); return; }
      if (Math.abs(ev.clientX - x00) > 8) clearTimeout(pressT);
      const b = at(ev); if (b !== last) { last = b; cursor = b; placeCursor(); if (b % BEATS_PER_BAR === 0) haptic('select'); }
    };
    // Au bord de l'écran, la vue défile toute seule
    let edgeRaf = 0;
    const edge = () => {
      if (!scrubbing && !rangeMode) return;
      const sr = scroller.getBoundingClientRect(); let d = 0;
      if (lastEv.clientX > sr.right - 40) d = 14;
      else if (lastEv.clientX < sr.left + HEADER_W + 30 && scroller.scrollLeft > 0) d = -14;
      if (d) { scroller.scrollLeft += d; apply(lastEv); }
      edgeRaf = requestAnimationFrame(edge);
    };
    edgeRaf = requestAnimationFrame(edge);
    const move = ev => { lastEv = ev; apply(ev); };
    const up = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      clearTimeout(pressT);
      scrubbing = false; cancelAnimationFrame(edgeRaf); rulerCur.classList.remove('drag');
      if (rangeMode) { rangeMode = false; cursor = barSel.from * BEATS_PER_BAR; placeCursor(); drawBottom(); if (!state.settings.barTipDone) updateSettings(x => { x.barTipDone = true; }); return; }
      seekTo(cursor);
      if (!state.settings.barTipDone) { updateSettings(x => { x.barTipDone = true; }); toast('Astuce : double appui sur la règle pour choisir une mesure, appui long puis glisser pour en choisir plusieurs'); }
    };
    // écoute sur la fenêtre : le relâcher est reçu même si la règle a été remplacée entre-temps
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  }

  let rulerTap = { t: 0 };
  // Suivi automatique de la lecture : suspendu si l'utilisateur fait défiler la vue lui-même
  let followHeld = false, expectLeft = 0;
  scroller.addEventListener('scroll', () => {
    if (!transport.playing || scrubbing) { expectLeft = scroller.scrollLeft; return; }
    if (Math.abs(scroller.scrollLeft - expectLeft) > 3 && !followHeld) { followHeld = true; followBtn.hidden = false; }
  }, { passive: true });
  function resumeFollow(jump) {
    followHeld = false; followBtn.hidden = true;
    if (jump && transport.playing) { const x = HEADER_W + Math.max(0, songPosition()) * ppb(); scroller.scrollLeft = Math.max(0, x - HEADER_W - 40); }
    expectLeft = scroller.scrollLeft;
  }

  // Aller directement à une mesure
  function goToSheet() {
    haptic('tap');
    const bars = Math.max(1, Math.ceil(songLength(song()) / BEATS_PER_BAR));
    sheet('Aller à une mesure', (body, close) => {
      const cur = Math.floor(cursor / BEATS_PER_BAR) + 1;
      const input = h('input', { type: 'number', class: 'field mono goto-input', min: '1', max: String(bars), value: String(cur), inputmode: 'numeric', 'aria-label': 'Numéro de mesure' });
      const go = bar => { close(); seekTo((Math.max(1, Math.min(bars, bar)) - 1) * BEATS_PER_BAR, true); };
      input.addEventListener('keydown', e => { if (e.key === 'Enter') go(+input.value || 1); });
      body.append(
        h('p', { class: 'sheet-text' }, `Le morceau compte ${bars} mesure${bars > 1 ? 's' : ''}. Tu peux aussi glisser le doigt sur la règle des mesures, en haut de la timeline.`),
        h('div', { class: 'goto-row' },
          h('button', { class: 'btn ghost', onclick: () => go(1) }, 'Début'),
          h('button', { class: 'btn ghost', onclick: () => go(cur - 1) }, '− 1 mesure'),
          input,
          h('button', { class: 'btn ghost', onclick: () => go(cur + 1) }, '+ 1 mesure'),
          h('button', { class: 'btn ghost', onclick: () => go(bars) }, 'Fin')),
        h('div', { class: 'row-end' }, h('button', { class: 'btn primary', onclick: () => go(+input.value || 1) }, 'Aller')));
      setTimeout(() => { try { input.select(); } catch (_) { /* rien */ } }, 50);
    });
  }

  function fmtPos(b) {
    const bar = Math.floor(b / BEATS_PER_BAR) + 1;
    const beat = Math.floor(b % BEATS_PER_BAR) + 1;
    return `${bar}.${beat}`;
  }

  function dragLoop(e, edge) {
    e.preventDefault(); e.stopPropagation();
    const ruler = e.target.closest('.ruler');
    const r = ruler.getBoundingClientRect();
    const zone = e.target.parentElement;
    const L = { ...song().loop };
    const move = ev => {
      const b = Math.min(songLength(song()), Math.max(0, Math.round((ev.clientX - r.left) / ppb() / BEATS_PER_BAR) * BEATS_PER_BAR));
      if (edge === 'start') L.start = Math.min(b, L.end - BEATS_PER_BAR); else L.end = Math.max(b, L.start + BEATS_PER_BAR);
      zone.style.left = L.start * ppb() + 'px'; zone.style.width = (L.end - L.start) * ppb() + 'px';
    };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); update(pr => { pr.song.loop.start = L.start; pr.song.loop.end = L.end; }); if (transport.playing) { stopSong(); togglePlay(); } };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  // Toucher sur une piste vide : place le curseur ; double toucher : crée un clip d'une mesure
  function lanePointer(e, t, lane) {
    const r = lane.getBoundingClientRect();
    const beat = Math.max(0, (e.clientX - r.left) / ppb());
    const now = Date.now();
    selTrack = t.id;
    if (now - lastTap.t < 320 && lastTap.lane === t.id && Math.abs(lastTap.x - e.clientX) < 24) {
      const start = Math.floor(beat / BEATS_PER_BAR) * BEATS_PER_BAR;
      createClip(t.id, start, BEATS_PER_BAR);
      lastTap = { t: 0 };
      return;
    }
    lastTap = { t: now, x: e.clientX, lane: t.id };
    cursor = Math.round(beat);
    const hadClip = selClip || clipMulti || barSel;
    selClip = null; clipMulti = null; barSel = null;
    if (hadClip || selSection) { selSection = null; render(); } else { patchTracks(); placeCursor(); drawBottom(); }
  }

  function createClip(trackId, start, len) {
    if(trackById(trackId)?.type==='audio'){importAudio(trackId);return;}
    const id = uid('c');
    update(pr => {
      const t = pr.song.tracks.find(x => x.id === trackId);
      t.clips.push({ ...newClip(start, len, [], ''), id });
      t.clips.sort((a, b) => a.start - b.start);
    });
    if (findClip(song(), id)) { selClip = id; haptic('select'); render(); toast('Clip créé : touche « Éditer » pour écrire les notes'); }
  }

  // Déplacer (horizontalement et entre pistes) ou redimensionner un clip au doigt
  function clipPointer(e, t, c, el) {
    e.stopPropagation();
    e.preventDefault();
    try { el.setPointerCapture(e.pointerId); } catch (_) { /* ok */ }
    const resize = e.target.dataset.rs === '1';
    const x0 = e.clientX, y0 = e.clientY;
    const now = Date.now();
    const dbl = now - lastTap.t < 320 && lastTap.clip === c.id;
    lastTap = { t: now, clip: c.id };
    const hadSection = !!selSection || !!barSel;
    if (e.isPrimary === false) return; // deuxième doigt (pincement)
    const seq0 = pinchSeq;
    const group = clipMulti && clipMulti.has(c.id) && !resize; // déplacer tout le groupe
    if (!clipMulti) {
      selClip = c.id; selTrack = t.id; selSection = null; barSel = null;
      document.querySelectorAll('.clip.sel').forEach(x => x.classList.remove('sel'));
      el.classList.add('sel');
      drawBottom();
      if (dbl) { editClip(t.id,c.id); return; }
    }
    // appui long sans bouger : sélection de plusieurs clips (puis toucher les autres pour les ajouter ou retirer)
    let pressFired = false;
    const pressT = setTimeout(() => {
      if (moved) return;
      pressFired = true; haptic('select');
      if (!clipMulti) { clipMulti = new Set([c.id]); selClip = null; toast('Sélection de plusieurs clips : touche les autres pour les ajouter'); }
      else if (clipMulti.has(c.id)) { clipMulti.delete(c.id); if (!clipMulti.size) clipMulti = null; }
      else clipMulti.add(c.id);
      patchClipSel(); drawBottom();
    }, 450);
    let moved = false, newStart = c.start, newLen = c.len, newTrack = t.id;
    const tracks = song().tracks;
    const ti0 = tracks.findIndex(x => x.id === t.id);
    const rects = tracks.map(x => { const l = content.querySelector(`.track-lane[data-track="${x.id}"]`); return l ? l.getBoundingClientRect() : null; });
    const members = group ? [...clipEls].filter(([id]) => clipMulti.has(id)).map(([, x]) => x).filter(x => x.isConnected) : [];
    let dBeat = 0, dTrack = 0;
    const move = ev => {
      const dx = ev.clientX - x0, dy = ev.clientY - y0;
      if (!moved && Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      if (pinchSeq !== seq0) return; // pincement en cours : on ne déplace rien
      moved = true; clearTimeout(pressT);
      const snap = 1; // un temps
      if (group) {
        // groupe : même décalage pour tous (en temps et en pistes)
        let ti = rects.findIndex(r => r && ev.clientY >= r.top && ev.clientY < r.bottom);
        if (ti < 0) ti = ti0;
        dBeat = Math.round(dx / ppb() / snap) * snap; dTrack = ti - ti0;
        const ty = rects[ti] && rects[ti0] ? rects[ti].top - rects[ti0].top : 0;
        members.forEach(x => { x.style.transform = `translate(${dBeat * ppb()}px, ${ty}px)`; });
        return;
      }
      if (resize) {
        newLen = Math.max(1, Math.round((c.len * ppb() + dx) / ppb() / snap) * snap);
        el.style.width = Math.max(8, newLen * ppb() - 1) + 'px';
      } else {
        newStart = Math.max(0, Math.round((c.start * ppb() + dx) / ppb() / snap) * snap);
        newStart = Math.min(newStart, songLength(song()) - c.len);
        let ti = rects.findIndex(r => r && ev.clientY >= r.top && ev.clientY < r.bottom);
        if (ti < 0) ti = ev.clientY < rects[0].top ? 0 : (rects[ti0] && ev.clientY > rects[ti0].bottom ? tracks.length - 1 : ti0);
        newTrack = tracks[ti].id;
        el.style.left = newStart * ppb() + 'px';
        el.style.transform = `translateY(${rects[ti] && rects[ti0] ? rects[ti].top - rects[ti0].top : 0}px)`;
      }
    };
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      clearTimeout(pressT);
      if (pressFired) return;
      if (pinchSeq !== seq0) { fillLanes(true); return; }
      if (!moved && clipMulti) {
        // en sélection multiple, toucher un clip l'ajoute ou le retire
        if (clipMulti.has(c.id)) { clipMulti.delete(c.id); if (!clipMulti.size) clipMulti = null; } else clipMulti.add(c.id);
        haptic('tap'); patchClipSel(); drawBottom(); return;
      }
      if (!moved) { if (hadSection) render(); else { patchSel(); drawTop(); } return; }
      if (group) { moveClipGroup(dBeat, dTrack); return; }
      let layered = false;
      update(pr => {
        const src = pr.song.tracks.find(x => x.id === t.id);
        const clip = src.clips.find(x => x.id === c.id);
        if (!clip) return;
        if (resize) {
          clip.len = newLen; // les clips peuvent se superposer : pas de butée contre le clip suivant
          if(clip.audio)trimAudio(clip,clip.audio.offset,Math.min(clip.len*60/pr.bpm,clip.audio.sourceDuration-clip.audio.offset),pr.bpm,clip.audio.sourceDuration);
          pr.song.bars = Math.max(pr.song.bars, Math.ceil((clip.start + clip.len) / BEATS_PER_BAR));
          return;
        }
        const dst = pr.song.tracks.find(x => x.id === newTrack);
        if((src.type==='audio')!==(dst.type==='audio')){toast('Déplace ce clip vers une piste du même type');return;}
        const over = dst.clips.some(x => x.id !== clip.id && x.start < newStart + clip.len && x.start + x.len > newStart);
        clip.start = newStart;
        layered = over;
        if (dst !== src) { src.clips = src.clips.filter(x => x.id !== clip.id); dst.clips.push(clip); selTrack = dst.id; }
        dst.clips.sort((a, b) => a.start - b.start);
      });
      haptic('select');
      if (layered && !state.settings.layerTipDone) { updateSettings(x => { x.layerTipDone = true; }); toast('Clips superposés : ils jouent en même temps. Touche un clip pour le choisir.'); }
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }

  // ---------- Points d'automation choisis ----------
  function autoTools(tools) {
    const t = trackById(autoSel.trackId), param = autoSel.param, meta = AUTO_PARAMS[param];
    if (!t || !meta || !autoOpen[t.id]) { autoSel = null; return false; }
    const pts = autoPoints(t, param), chosen = pts.filter(p => autoSel.bs.has(p.b));
    if (!chosen.length) { autoSel = null; return false; }
    const span = meta.max - meta.min, n = chosen.length;
    const edit = fn => {
      let next = [];
      update(pr => { const x = pr.song.tracks.find(y => y.id === t.id); const list = x.auto[param].map(p => ({ ...p })); const sel = list.filter(p => autoSel.bs.has(p.b)); fn(sel, list); const keep = list.filter(p => sel.includes(p) || !sel.some(k => k.b === p.b)).sort((a, b) => a.b - b.b); x.auto[param] = keep; next = sel.map(p => p.b); autoSel = next.length ? { trackId: t.id, param, bs: new Set(next) } : null; });
      haptic('tap'); render();
    };
    const nudgeV = d => edit(sel => sel.forEach(p => { p.v = Math.round(Math.max(meta.min, Math.min(meta.max, p.v + d)) * 1000) / 1000; }));
    const nudgeB = d => edit(sel => { const minB = Math.min(...sel.map(p => p.b)); const dd = Math.max(-minB, d); sel.forEach(p => { p.b = r6(p.b + dd); }); });
    const p0 = chosen[0];
    const fine = span / 100;
    tools.append(
      h('span', { class: 'tool-title' }, h('b', {}, meta.nom), n > 1 ? ` · ${n} points` : ` · ${fmtPos(p0.b)} · ${meta.fmt(p0.v)}`),
      h('button', { class: 'btn small', 'aria-label': 'Baisser la valeur', onclick: () => nudgeV(-fine) }, '▼'),
      h('button', { class: 'btn small', 'aria-label': 'Monter la valeur', onclick: () => nudgeV(fine) }, '▲'),
      n === 1 ? (() => {
        const out = h('output', { class: 'mono fx-val' }, meta.fmt(p0.v));
        const input = h('input', { type: 'range', class: 'range auto-range', min: String(meta.min), max: String(meta.max), step: String(span / 200), value: String(p0.v), 'aria-label': 'Valeur du point' });
        input.addEventListener('input', () => { out.textContent = meta.fmt(+input.value); });
        input.addEventListener('change', () => edit(sel => { sel[0].v = Math.round(+input.value * 1000) / 1000; }));
        return h('label', { class: 'auto-val' }, input, out);
      })() : null,
      h('button', { class: 'btn small', 'aria-label': 'Plus tôt d\'un quart de temps', onclick: () => nudgeB(-0.25) }, '◀'),
      h('button', { class: 'btn small', 'aria-label': 'Plus tard d\'un quart de temps', onclick: () => nudgeB(0.25) }, '▶'),
      n > 1 ? h('button', { class: 'btn small', title: 'Met tous les points choisis à la valeur du premier', onclick: () => edit(sel => sel.forEach(p => { p.v = sel[0].v; })) }, 'Aligner') : null,
      h('button', { class: 'btn small', onclick: () => { autoSel = { trackId: t.id, param, bs: new Set(pts.map(p => p.b)) }; render(); } }, 'Tout choisir'),
      h('button', { class: 'icon-btn small', 'aria-label': 'Supprimer les points choisis', onclick: () => { const bs = autoSel.bs; update(pr => { const x = pr.song.tracks.find(y => y.id === t.id); x.auto[param] = x.auto[param].filter(p => !bs.has(p.b)); }); autoSel = null; haptic('tap'); render(); } }, svg(ICONS.trash)),
      h('button', { class: 'btn small ghost', onclick: () => { autoSel = null; render(); } }, 'Terminé'));
    return true;
  }

  // ---------- Zoom de la timeline (boutons, pincement à deux doigts, Ctrl + molette) ----------
  const ZMIN = 0.25, ZMAX = 4;
  let pinchSeq = 0; // un pincement annule le geste en cours sur un clip
  function setZoom(z, anchorClientX = null) {
    z = Math.max(ZMIN, Math.min(ZMAX, Math.round(z * 100) / 100));
    const old = song().zoom || 1; if (Math.abs(z - old) < 0.005) return;
    const sr = scroller.getBoundingClientRect();
    const ax = anchorClientX === null ? sr.left + HEADER_W + (sr.width - HEADER_W) / 2 : anchorClientX;
    const beat = (scroller.scrollLeft + ax - sr.left - HEADER_W) / (BASE_PPB * old);
    updateQuiet(pr => { pr.song.zoom = z; }); // le zoom n'est pas une étape d'annulation
    scroller.scrollLeft = Math.max(0, beat * BASE_PPB * z - (ax - sr.left - HEADER_W)); measureView(); fillLanes(true);
  }
  function zoomBy(f) { haptic('tap'); setZoom((song().zoom || 1) * f); }
  {
    let pinch = null;
    const dist = tl => Math.hypot(tl[0].clientX - tl[1].clientX, tl[0].clientY - tl[1].clientY);
    scroller.addEventListener('touchstart', e => { if (e.touches.length === 2) { pinch = { d: dist(e.touches), z: song().zoom || 1, last: 0 }; pinchSeq++; } }, { passive: true });
    scroller.addEventListener('touchmove', e => {
      if (!pinch || e.touches.length !== 2) return;
      e.preventDefault();
      const now = performance.now(); if (now - pinch.last < 60) return; pinch.last = now;
      setZoom(pinch.z * dist(e.touches) / pinch.d, (e.touches[0].clientX + e.touches[1].clientX) / 2);
    }, { passive: false });
    scroller.addEventListener('touchend', e => { if (e.touches.length < 2) pinch = null; }, { passive: true });
    scroller.addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); setZoom((song().zoom || 1) * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX); }, { passive: false });
  }

  // ---------- Plusieurs clips ----------
  function patchClipSel() {
    for (const [id, x] of clipEls) { x.classList.toggle('msel', !!(clipMulti && clipMulti.has(id))); x.classList.toggle('sel', id === selClip); }
  }
  const groupOf = s => { const out = []; s.tracks.forEach((t, ti) => t.clips.forEach(c => { if (clipMulti && clipMulti.has(c.id)) out.push({ t, ti, c }); })); return out; };
  function moveClipGroup(dBeat, dTrack) {
    update(pr => {
      const g = groupOf(pr.song), n = pr.song.tracks.length;
      // changement de piste seulement si toutes les destinations existent et sont du même type
      const okTrack = dTrack !== 0 && g.every(({ t, ti }) => ti + dTrack >= 0 && ti + dTrack < n && (pr.song.tracks[ti + dTrack].type === 'audio') === (t.type === 'audio'));
      const minStart = Math.min(...g.map(x => x.c.start));
      const d = Math.max(-minStart, dBeat);
      g.forEach(({ t, ti, c }) => {
        c.start = r6(c.start + d);
        if (okTrack) { t.clips = t.clips.filter(x => x !== c); pr.song.tracks[ti + dTrack].clips.push(c); }
      });
      pr.song.tracks.forEach(t => t.clips.sort((a, b) => a.start - b.start));
      const end = Math.max(...g.map(x => x.c.start + x.c.len));
      if (end > songLength(pr.song)) pr.song.bars = Math.ceil(end / BEATS_PER_BAR);
    });
    haptic('select');
  }
  function clipMultiTools(tools) {
    const s = song(), g = groupOf(s);
    if (!g.length) { clipMulti = null; return false; }
    const from = Math.min(...g.map(x => x.c.start)), to = Math.max(...g.map(x => x.c.start + x.c.len));
    const shift = d => moveClipGroup(d, 0);
    tools.append(
      h('span', { class: 'tool-title' }, h('b', {}, `${g.length} clip${g.length > 1 ? 's' : ''}`), ` · mesures ${Math.floor(from / BEATS_PER_BAR) + 1} à ${Math.ceil(to / BEATS_PER_BAR)}`),
      h('button', { class: 'btn small', 'aria-label': 'Reculer le groupe d\'une mesure', onclick: () => shift(-BEATS_PER_BAR) }, '◀ 1 mes.'),
      h('button', { class: 'btn small', 'aria-label': 'Avancer le groupe d\'une mesure', onclick: () => shift(BEATS_PER_BAR) }, '1 mes. ▶'),
      h('button', { class: 'btn small', onclick: () => {
        // copie juste après le groupe (calée sur la mesure), mêmes pistes
        const d = Math.ceil(to / BEATS_PER_BAR) * BEATS_PER_BAR - Math.floor(from / BEATS_PER_BAR) * BEATS_PER_BAR;
        const ids = new Set();
        update(pr => { groupOf(pr.song).forEach(({ t, c }) => { const id = uid('c'); ids.add(id); t.clips.push({ ...JSON.parse(JSON.stringify(c)), id, start: r6(c.start + d) }); }); pr.song.tracks.forEach(t => t.clips.sort((a, b) => a.start - b.start)); const end = to + d; if (end > songLength(pr.song)) pr.song.bars = Math.ceil(end / BEATS_PER_BAR); });
        clipMulti = ids; haptic('select'); render(); toast('Groupe dupliqué juste après');
      } }, 'Dupliquer'),
      h('button', { class: 'btn small', onclick: () => {
        clipClipboard = { items: g.map(({ ti, c }) => ({ ti, start: c.start - Math.floor(from / BEATS_PER_BAR) * BEATS_PER_BAR, clip: JSON.parse(JSON.stringify(c)) })), minTi: Math.min(...g.map(x => x.ti)) };
        haptic('tap'); toast(`${g.length} clip${g.length > 1 ? 's' : ''} copié${g.length > 1 ? 's' : ''} : place le curseur puis « Coller »`);
        drawBottom();
      } }, 'Copier'),
      h('button', { class: 'icon-btn small', 'aria-label': 'Supprimer les clips choisis', onclick: () => { const ids = new Set(clipMulti); update(pr => { pr.song.tracks.forEach(t => { t.clips = t.clips.filter(c => !ids.has(c.id)); }); }); clipMulti = null; haptic('tap'); render(); toast('Clips supprimés (Annuler pour revenir)'); } }, svg(ICONS.trash)),
      h('button', { class: 'btn small ghost', onclick: () => { clipMulti = null; patchClipSel(); drawBottom(); } }, 'Terminé'));
    return true;
  }
  function pasteClips() {
    const cb = clipClipboard; if (!cb) return;
    const s = song(), baseTi = Math.max(0, s.tracks.findIndex(t => t.id === selTrack));
    const at = Math.floor(cursor / BEATS_PER_BAR) * BEATS_PER_BAR;
    const ids = new Set(); let skipped = 0;
    update(pr => {
      cb.items.forEach(it => {
        const t = pr.song.tracks[baseTi + it.ti - cb.minTi];
        if (!t || (t.type === 'audio') !== !!it.clip.audio) { skipped++; return; }
        const id = uid('c'); ids.add(id);
        t.clips.push({ ...JSON.parse(JSON.stringify(it.clip)), id, start: r6(at + it.start) });
        t.clips.sort((a, b) => a.start - b.start);
      });
      const end = Math.max(0, ...pr.song.tracks.flatMap(t => t.clips.filter(c => ids.has(c.id)).map(c => c.start + c.len)));
      if (end > songLength(pr.song)) pr.song.bars = Math.ceil(end / BEATS_PER_BAR);
    });
    clipMulti = ids.size ? ids : null; selClip = null; haptic('select'); render();
    toast(skipped ? `Collé ; ${skipped} clip(s) sans piste du bon type` : `Collé à la mesure ${at / BEATS_PER_BAR + 1}`);
  }

  // ---------- Mesures choisies sur la règle ----------
  let barBand = null;
  function placeBarBand() {
    if (!barSel) { if (barBand) { barBand.remove(); barBand = null; } content.querySelectorAll('.bar-sel-ruler').forEach(x => x.remove()); return; }
    const s = song(), openAutos = s.tracks.filter(t => autoOpen[t.id]).length;
    const totalH = RULER_H + SEC_H + CHORD_H + s.tracks.length * LANE_H + openAutos * AUTO_H;
    if (!barBand || !barBand.isConnected) { barBand = h('div', { class: 'bar-band' }); content.append(barBand); }
    Object.assign(barBand.style, { left: (HEADER_W + barSel.from * BEATS_PER_BAR * ppb()) + 'px', width: ((barSel.to - barSel.from) * BEATS_PER_BAR * ppb()) + 'px', top: '0px', height: totalH + 'px' });
  }
  function selectBars(from, to, quiet = false) {
    const n = song().bars;
    from = Math.max(0, Math.min(n - 1, from)); to = Math.max(from + 1, Math.min(n, to));
    barSel = { from, to }; selClip = null; clipMulti = null; selSection = null;
    placeBarBand();
    if (!quiet) { patchClipSel(); drawBottom(); }
  }
  function barTools(tools) {
    const { from, to } = barSel, n = to - from, bpm = state.project.bpm;
    const done = (msg, sel) => { if (sel) barSel = sel; haptic('select'); render(); if (msg) toast(msg); };
    const cb = barClipboard;
    tools.append(
      h('span', { class: 'tool-title' }, h('b', {}, n > 1 ? `Mesures ${from + 1} à ${to}` : `Mesure ${from + 1}`), n > 1 ? ` · ${n} mes.` : ''),
      h('button', { class: 'icon-btn small', 'aria-label': 'Une mesure de moins', disabled: n <= 1 ? true : null, onclick: () => selectBars(from, to - 1) }, svg(ICONS.minus)),
      h('button', { class: 'icon-btn small', 'aria-label': 'Une mesure de plus', disabled: to >= song().bars ? true : null, onclick: () => selectBars(from, to + 1) }, svg(ICONS.plus)),
      h('button', { class: 'btn small primary', onclick: () => {
        update(pr => { pr.song.loop = { on: true, start: from * BEATS_PER_BAR, end: to * BEATS_PER_BAR }; });
        if (transport.playing) stopSong();
        togglePlay(); toast(n > 1 ? `Mesures ${from + 1} à ${to} en boucle` : `Mesure ${from + 1} en boucle`);
      } }, svg(ICONS.loop), 'Boucle'),
      h('button', { class: 'btn small', onclick: () => { barClipboard = copyBars(song(), from, to); haptic('tap'); toast(`${n} mesure${n > 1 ? 's' : ''} copiée${n > 1 ? 's' : ''} : choisis où coller (toucher la règle) puis « Coller »`); drawBottom(); } }, svg(ICONS.copy), 'Copier'),
      cb ? h('button', { class: 'btn small', onclick: () => pasteBarsSheet(from) }, svg(ICONS.paste), `Coller (${cb.bars} mes.)`) : null,
      h('button', { class: 'btn small', onclick: () => { const data = copyBars(song(), from, to); update(pr => { pasteBars(pr.song, data, to, 'insert', bpm); }); done('Copie insérée juste après : la suite du morceau a avancé', { from: to, to: to + n }); } }, 'Dupliquer'),
      h('button', { class: 'btn small', onclick: () => { update(pr => { insertBars(pr.song, from, n, bpm); }); done(`${n} mesure${n > 1 ? 's' : ''} vide${n > 1 ? 's' : ''} insérée${n > 1 ? 's' : ''} avant`, { from, to }); } }, 'Insérer du vide'),
      h('button', { class: 'btn small', onclick: () => openTransposeBars(from, to) }, 'Transposer'),
      (() => { const tr = trackById(selTrack); return tr && tr.type !== 'audio' ? h('button', { class: 'btn small', title: 'Écrit un rythme sur ces mesures, dans la piste « ' + tr.name + ' »', onclick: () => openRhythm(tr.id, from, n) }, svg(ICONS.metro), 'Rythme ici') : null; })(),
      h('button', { class: 'btn small', onclick: () => { update(pr => { const sec = addSection(pr.song, from, n, SECTION_NAMES[Math.min(SECTION_NAMES.length - 1, sectionsOf(pr.song).filter(x => x.start < from).length)]); selSection = sec.id; }); barSel = null; render(); toast('Section créée : touche-la pour la renommer'); } }, 'Créer une section'),
      h('button', { class: 'btn small', onclick: () => { update(pr => { clearBars(pr.song, from, to, bpm); }); done('Mesures vidées (la place reste)'); } }, 'Vider'),
      h('button', { class: 'icon-btn small', 'aria-label': 'Supprimer ces mesures', onclick: () => confirmSheet('Supprimer les mesures', `Supprimer ${n > 1 ? `les mesures ${from + 1} à ${to}` : `la mesure ${from + 1}`} sur toutes les pistes ? La suite du morceau reculera. Tu pourras annuler.`, 'Supprimer', () => { update(pr => { deleteBars(pr.song, from, to, bpm); }); barSel = null; done('Mesures supprimées'); }) }, svg(ICONS.trash)),
      h('button', { class: 'btn small ghost', onclick: () => { barSel = null; placeBarBand(); drawBottom(); } }, 'Fermer'));
  }
  function pasteBarsSheet(atBar) {
    const cb = barClipboard; if (!cb) return;
    const bpm = state.project.bpm;
    sheet(`Coller ${cb.bars} mesure${cb.bars > 1 ? 's' : ''} · mesure ${atBar + 1}`, (body, close) => {
      body.append(
        h('p', { class: 'sheet-text' }, 'Insérer pousse la suite du morceau ; remplacer écrase ce qui se trouve à cet endroit.'),
        h('div', { class: 'col-gap' },
          h('button', { class: 'btn primary', onclick: () => { update(pr => { pasteBars(pr.song, cb, atBar, 'insert', bpm); }); close(); barSel = { from: atBar, to: atBar + cb.bars }; render(); toast('Mesures insérées'); } }, 'Insérer (la suite avance)'),
          h('button', { class: 'btn', onclick: () => { update(pr => { pasteBars(pr.song, cb, atBar, 'replace', bpm); }); close(); barSel = { from: atBar, to: atBar + cb.bars }; render(); toast('Mesures remplacées'); } }, 'Remplacer ce qui s\'y trouve')));
    });
  }
  function openTransposeBars(from, to) {
    sheet('Transposer les mesures', (body, close) => {
      const go2 = d => { let n = 0; update(pr => { n = transposeBars(pr.song, from, to, d, t => { const I = inst(t.inst); return !!(I && (I.hits || I.drumNames)); }); }); close(); render(); toast(`${n} note${n > 1 ? 's' : ''} transposée${n > 1 ? 's' : ''} de ${d > 0 ? '+' : ''}${d} demi-ton${Math.abs(d) > 1 ? 's' : ''}`); };
      body.append(h('p', { class: 'sheet-text' }, 'Toutes les notes de ces mesures, sur toutes les pistes (sauf les percussions).'),
        h('div', { class: 'row-gap wrap' }, [-12, -2, -1, 1, 2, 12].map(d => h('button', { class: 'btn', onclick: () => go2(d) }, (d > 0 ? '+' : '') + d + (Math.abs(d) === 12 ? ' (octave)' : '')))));
    });
  }

  // ---------- Panneau du bas : outils, clavier, mixeur ----------
  function openPanel(p) {
    let changed = false;
    if(p==='keys'&&trackById(selTrack)?.type==='audio') {
      const instrument=song().tracks.find(t=>t.type!=='audio');
      if(!instrument){toast('Ajoute une piste instrument pour jouer au clavier');return;}
      selTrack=instrument.id;selClip=null;changed=true;
    }
    if(p !== 'keys') keyboardFull=false;
    panel = p;
    if (mixerEl) { mixerEl.destroy(); mixerEl = null; }
    if (changed) { render(); return; }
    // la timeline ne change pas : seuls la barre du haut et le panneau du bas sont refaits (bien plus rapide)
    drawTop(); drawBottom();
    requestAnimationFrame(() => { if (!destroyed) { measureView(); fillLanes(); } });
  }

  function composer() {
    if (BEATS_PER_BAR !== 4) { toast('Le Compositeur pas à pas écrit en 4/4 : passe le morceau en 4/4 (touche le tempo) pour l\'utiliser.'); return; }
    composerClose?.();
    composerClose = openComposer({clipId:selClip,trackId:selTrack,onApplied:id=>{
      composerClose=null;
      const f=id&&findClip(song(),id);selClip=f?.clip.id||null;selTrack=f?.track.id||song().tracks[0]?.id||null;cursor=f?.clip.start||0;
      render();
    }});
  }

  let keyboardWarmSignature = '';
  const keyboardLive = () => panel === 'keys' || midiDevices().length > 0;
  function syncKeyboardOutput() {
    const live = keyboardLive();
    if (live) openingWarmup?.abort();
    configureOutput({ keyboard:live });
    warmKeyboardTrack();
  }
  function warmKeyboardTrack() {
    const on = keyboardLive(), tr = trackById(selTrack);
    if (!on || !tr || tr.type === 'audio') { keyboardWarmSignature = ''; cancelKeyboardPreload(); return; }
    const prefs = {...keyboardPrefs(state.settings.keyboard)}, playing=keyboardEl?.liveTrack?.()||tr;
    prefs.velocity=liveState(playing).velocity??prefs.velocity;
    const sig = JSON.stringify([tr.inst, tr.variant, tr.art, prefs.base, prefs.span, prefs.velocity]);
    if (sig !== keyboardWarmSignature) {
      keyboardWarmSignature = sig;
      preloadKeyboard(tr.inst, tr.variant, prefs, {bus:tr.id,...(tr.art?{art:tr.art,[tr.art]:true}:{})}).then(info=>{if(info?.state==='incomplete'&&keyboardWarmSignature===sig)keyboardWarmSignature='';}).catch(()=>{if(keyboardWarmSignature===sig)keyboardWarmSignature='';});
    }
  }
  function createKeyboardLive(original){
    const id=original.id,I=inst(original.inst),meta=sampleMeta(I?.sample),targets=liveTargets(I,meta);
    let live=JSON.parse(JSON.stringify(liveState(original))),values={...(original.instCtl?.inst===original.inst?original.instCtl.v:{})},dirty=false,previous=0;
    const current=()=>({...trackById(id),live,instCtl:{inst:I.id,v:values}});
    const commit=()=>{if(!dirty||trackById(id)?.inst!==I.id)return;dirty=false;updateQuiet(pr=>{const t=pr.song.tracks.find(t=>t.id===id);if(t){t.live=JSON.parse(JSON.stringify(live));t.instCtl={inst:t.inst,v:{...values}};}});};
    const write=(key,v)=>{previous=liveValue(current(),key,targets);dirty=true;ensureAudio();
      if(key==='$gain'){if(armed&&transport.playing)beginControllerTouch(id,'expr');live.gain=v;setBusExpression(id,v);expressionLive[id]=v;}
      else if(key==='$velocity')live.velocity=v;
      else if(key==='$expression')live.expression=v;else if(key==='$profile')live.profile=v;else if(key==='$pad')live.pad=v;else if(key==='$timbre')live.timbre=v;else if(key==='$routes')live.routes=v;else if(key==='$axes')live.axes=v;else if(key==='$slots')live.slots=v;
      else{values[key]=v;setTrackControls(id,values);}
    };
    const gesture=(key,v,recordable)=>{if(!(armed&&transport.playing)||!recordable)return;
      if(key==='$gain'){recMod.push({trackId:id,param:'expr',b:songPosition(),v});return;}
      const b=songPosition(),last=recLive.findLast(p=>p.trackId===id&&p.control===key);if(!last||b-last.b>=.04||Math.abs(last.v-v)>.015)recLive.push({trackId:id,inst:I.id,control:key,b,v,initial:last?.initial??previous});
    };
    const panel=livePanel({track:current,instrument:I,meta,write,gesture,commit,onArt:art=>{const x=trackById(id);if(!x)return;update(pr=>{pr.song.tracks.find(t=>t.id===id).art=art;});warmKeyboardTrack();},onRecord:()=>recBtn.click(),isRecording:()=>armed});
    const destroy=panel.destroy;panel.destroy=()=>{commit();destroy();};panel.currentTrack=current;return panel;
  }
  function drawBottom() {
    syncKeyboardOutput();
    if (mixerEl) { mixerEl.destroy(); mixerEl = null; }
    // le clavier n'est reconstruit que si la piste, la tonalité, la gamme ou le plein écran changent
    const kt = trackById(selTrack);
    const kbSig = panel === 'keys' && kt && kt.type !== 'audio' ? [kt.id, kt.inst, kt.name, kt.modMode || '', keyboardFull, state.project.keyId, scaleTitle(scaleView())].join('|') : '';
    let keptKeyboard = null;
    if (keyboardEl && kbSig && keyboardEl._sig === kbSig) { keptKeyboard = keyboardEl; }
    else { keyboardEl?.destroy(); keyboardEl = null; }
    bottom.classList.toggle('has-keys',panel==='keys');
    wrap.classList.toggle('keyboard-full',keyboardFull&&panel==='keys');
    // Keep the playable subtree connected during a settings commit. Detaching
    // it resets nested scroll positions and can disturb pointer capture.
    if(keptKeyboard){for(const node of [...bottom.childNodes])if(node!==keptKeyboard)node.remove();}
    else bottom.replaceChildren();
    const appendBottom=node=>keptKeyboard?bottom.insertBefore(node,keptKeyboard):bottom.append(node);
    const s = song();
    const sel = selClip && findClip(s, selClip);
    const t = trackById(selTrack);
    const tools = h('div', { class: 'daw-tools' });
    { const add = tools.append.bind(tools); tools.append = (...xs) => add(...xs.filter(x => x !== null && x !== undefined && x !== false)); } // boutons facultatifs
    const secSel = selSection && sectionsOf(s).find(x => x.id === selSection);
    if (multi) multiTools(tools);
    else if (autoSel && autoTools(tools)) { /* points d'automation */ }
    else if (barSel) barTools(tools);
    else if (clipMulti && clipMultiTools(tools)) { /* plusieurs clips */ }
    else if (secSel) sectionTools(tools, secSel);
    else if (sel) {
      const { clip } = sel;
      const L = clipLayers(sel.track.clips).get(clip.id) || { row: 0, rows: 1 };
      const overlapping = sel.track.clips.filter(c => c.id !== clip.id && c.start < clip.start + clip.len && c.start + c.len > clip.start);
      tools.append(
        h('span', { class: 'tool-title' }, h('b', {}, clip.name || 'Clip'), clip.audio?` · ${clip.audio.duration.toFixed(1)} s`:` · ${fmtLen(clip.len)} · ${clip.notes.length} notes`, L.rows > 1 ? ` · couche ${L.row + 1}/${L.rows}` : ''),
        h('button', { class: 'btn small primary', onclick: () => editClip(sel.track.id, clip.id) }, svg(ICONS.edit), 'Éditer'),
        h('button', { class: 'btn small', onclick: duplicateClip }, 'Dupliquer'),
        !clip.audio && clip.notes.length && isPitched(sel.track.inst) ? h('button', { class: 'btn small', title: 'Copie ces notes sur un autre instrument, à l\'unisson ou à l\'octave', onclick: () => openDoubleSheet(sel.track.id, clip.id) }, 'Doubler sur…') : null,
        !clip.audio ? h('button', { class: 'btn small', title: 'Ajoute un clip vide par-dessus, aux mêmes mesures, pour écrire une autre partie sur la même piste', onclick: () => layerClip(false) }, svg(ICONS.plus), 'Superposer') : null,
        !clip.audio && overlapping.some(c => !c.audio) ? h('button', { class: 'btn small', title: 'Réunit en un seul clip ce clip et ceux qui le chevauchent', onclick: mergeLayers }, 'Fusionner les couches') : null,
        !clip.audio && (clip.rhythm || !isPitched(sel.track.inst)) ? h('button', { class: 'btn small', onclick: () => openRhythmSheet({ trackId: sel.track.id, clipId: clip.id }) }, svg(ICONS.metro), 'Grille rythmique') : null,
        !clip.audio && clip.notes.length ? h('button', { class: 'btn small', title: 'Range ces notes dans Mes motifs : elles suivront les accords là où tu les reposes', onclick: () => saveClipAsMotif(sel.track.id, clip.id) }, 'Garder comme motif') : null,
        h('button', { class: 'btn small', onclick: splitClip }, 'Couper au curseur'),
        h('button', { class: 'btn small', onclick: renameClip }, 'Renommer'),
        h('button', { class: 'icon-btn small', 'aria-label': 'Supprimer le clip', onclick: deleteClip }, svg(ICONS.trash)));
    } else if (t) {
      tools.append(
        h('span', { class: 'tool-title' }, h('b', {}, t.name), ' · curseur ', fmtPos(cursor)),
        h('button', { class: 'btn small primary', onclick: () => createClip(t.id, Math.floor(cursor / BEATS_PER_BAR) * BEATS_PER_BAR, BEATS_PER_BAR) }, svg(ICONS.plus), t.type==='audio'?'Ajouter un son':'Clip ici'),
        barClipboard ? h('button', { class: 'btn small', onclick: () => pasteBarsSheet(Math.floor(cursor / BEATS_PER_BAR)) }, svg(ICONS.paste), `Coller ${barClipboard.bars} mes.`) : null,
        clipClipboard ? h('button', { class: 'btn small', onclick: pasteClips }, svg(ICONS.paste), `Coller ${clipClipboard.items.length} clip${clipClipboard.items.length > 1 ? 's' : ''}`) : null,
        h('button', { class: 'btn small', title: 'Ou appui long sur la règle des mesures', onclick: () => selectBars(Math.floor(cursor / BEATS_PER_BAR), Math.floor(cursor / BEATS_PER_BAR) + 1) }, 'Choisir des mesures'),
        t.type!=='audio'?h('button', { class: 'btn small', onclick: () => openRhythm(t.id, Math.floor(cursor / BEATS_PER_BAR)) }, svg(ICONS.metro), 'Rythmes'):null,
        t.type!=='audio'?h('button', { class: 'btn small', title: 'Ostinatos, arpèges, appels… qui suivent les accords', onclick: () => openMotifSheet({ trackId: t.id, startBar: Math.floor(cursor / BEATS_PER_BAR) }) }, 'Motifs'):null,
        t.type!=='audio'?h('button', { class: 'btn small', onclick: () => openGenerate(t.id) }, svg(ICONS.wand), 'Générer depuis les accords'):null,
        t.type!=='audio'?h('button', { class: 'btn small amb-btn', onclick: () => openTonePanel(t.id) }, svg(ICONS.fx), presetLabel(t) || 'Ambiance'):null,
        h('button', { class: 'btn small', onclick: () => openFxRackSheet({ trackId: t.id }) }, svg(ICONS.mixer), fxCount(t) ? `Effets (${fxCount(t)})` : 'Effets'),
        t.type!=='audio'?h('button', { class: 'btn small', onclick: () => showScore(t.id) }, svg(ICONS.book), 'Partition'):null,
        h('button', { class: 'btn small', onclick: () => openTrackSheet(t.id) }, 'Réglages de la piste'));
    }
    if(state.settings.guided!==false){
      const hasNotes=s.tracks.some(t=>t.clips.some(c=>c.audio||c.notes.some(n=>n.t<c.len)));
      const title=sel?'2 · Change ta phrase':hasNotes?'1 · Choisis une phrase':'1 · Crée une première idée';
      const help=sel?.clip.audio?'Ce clip contient un son. Éditer permet de choisir le passage et ses fondus sans toucher au fichier original.':sel?'Un clip est une petite phrase. Éditer permet de dessiner, déplacer et allonger ses notes.':hasNotes?'Touche un rectangle coloré : c’est un clip. Puis Éditer pour le modifier, ou Composer pour tes notes.':'Choisis une ambiance dans Composer. Tu pourras écouter le résultat avant de le garder.';
      appendBottom(h('div',{class:'daw-coach'},h('div',{},h('b',{},title),h('span',{},help)),hasNotes?h('button',{class:'btn small coach-listen','aria-label':'Écouter le morceau',onclick:()=>togglePlay()},transport.playing?'Arrêter':'Écouter'):null,h('button',{class:'btn small',onclick:()=>composer()},hasNotes?'Améliorer avec Composer':'Créer une idée'),h('button',{class:'coach-close','aria-label':'Masquer le guide',onclick:()=>updateSettings(x=>{x.guided=false;})},'×')));
    }
    appendBottom(tools);
    if (keptKeyboard) {
      keyboardEl = keptKeyboard;
      const chord = chordAt(song(), state.project.keyId, Math.max(0, transport.playing ? songPosition() : cursor));
      if ((chord?.name || '') !== lastKeyboardChord) { const view = scaleView(); lastKeyboardChord = chord?.name || ''; keyboardEl.setHighlight(m => keyClasses(view, m, chord)); keyboardEl.refreshPads && keyboardEl.refreshPads(); }
      keyboardEl.sync(transport.playing, armed);
    } else if (panel === 'keys' && t && t.type!=='audio') {
      const key=getKey(state.project.keyId);
      const view=scaleView();
      const chord=chordAt(song(),state.project.keyId,Math.max(0,transport.playing?songPosition():cursor));
      const highlight=m=>keyClasses(view,m,chord);
      lastKeyboardChord=chord?.name||'';
      keyboardEl=keyboardPanel({liveFactory:()=>createKeyboardLive(t),liveConfigured:t.live?.inst===t.inst&&typeof t.live.expression==='string',prefs:keyboardPrefs(state.settings.keyboard),key,trackName:t.name,full:keyboardFull,highlight,
        modName:sampleMeta(inst(t.inst)?.sample)?.mark?'Experimental':null,
        modValue:modLive[t.id]??(sampleMeta(inst(t.inst)?.sample)?.mark?(t.external?.mix??0):((t.modMode||'nuance')==='vibrato'?0:1)),modMode:t.modMode||'nuance',
        onMod:(v,mode)=>modWheel(v,mode),
        expressionValue:expressionLive[t.id]??1,pressureValue:pressureLive[t.id]??1,
        onExpression:v=>expressionWheel('expr',v),onPressure:v=>expressionWheel('pressure',v),
        onModMode:mode=>{update(pr=>{const x=pr.song.tracks.find(y=>y.id===selTrack);if(x)x.modMode=mode;});toast({nuance:'Roue : nuance (volume et brillance, comme le CC1 des banques orchestrales)',vibrato:'Roue : vibrato de plus en plus large',filtre:'Roue : filtre résonant qui s\'ouvre'}[mode]);},
        label:(m,white)=>{const hl=hitLabel(inst(t.inst),m);return hl!==null?hl:keyText(view,m,white);},scaleName:scaleTitle(view),onScale:()=>openScaleSheet(()=>{lastKeyboardChord='#';}),optionsOpen:keyboardOptionsOpen,onOptionsOpen:value=>{keyboardOptionsOpen=value;},
        onDown:(m,v)=>noteDown(m,v),savePrefs:value=>{updateSettings(s=>{s.keyboard=value;});syncKeyboardOutput();},
        chordPads:{
          chords:()=>{const sv=scaleView(),k=getKey(state.project.keyId);return sv.id!=='key'?scaleChords(k,[...sv.pcs],sv.root):chordsOf(k);},
          key:()=>getKey(state.project.keyId),
          current:()=>{const c=chordAt(song(),state.project.keyId,Math.max(0,transport.playing?songPosition():cursor));return c?c.name:null;},
          currentChord:()=>chordAt(song(),state.project.keyId,Math.max(0,transport.playing?songPosition():cursor)),
          scale:()=>[...scaleView().pcs],
          // notes des autres pistes dans la mesure en cours : les accords conseillés s'accordent à la mélodie
          context:()=>{const s=song(),B=BEATS_PER_BAR,bar=Math.floor(Math.max(0,transport.playing?songPosition():cursor)/B),w=new Map();
            const tr=s.tracks.filter(x=>x.id!==selTrack&&x.type!=='audio'&&!x.mute&&!inst(x.inst).drum&&!inst(x.inst).hits);
            if(tr.length)songEvents({...s,tracks:tr},{from:bar*B,to:(bar+1)*B}).forEach(e=>{const p=((e.midi%12)+12)%12;w.set(p,(w.get(p)||0)+Math.min(B,e.dur)*(Math.abs(e.beat-Math.round(e.beat))<0.01?1.5:1));});
            return {melody:w.size?w:null};},
          onWriteChords:(entries,nom)=>{const bar=Math.floor(Math.max(0,cursor)/BEATS_PER_BAR);update(pr=>{entries.forEach((en,i)=>{pr.song.chords=pr.song.chords.filter(c=>c.bar!==bar+i);pr.song.chords.push({bar:bar+i,id:en.id,ext:en.ext||'',inv:0});});pr.song.chords.sort((a,b)=>a.bar-b.bar);if(bar+entries.length>pr.song.bars)pr.song.bars=bar+entries.length;});toast(`Suite « ${nom} » écrite sur la piste d'accords, mesures ${bar+1} à ${bar+entries.length}`,'gold');},
          bpm:()=>state.project.bpm,
          prefs:{mode:state.settings.kbMode,style:state.settings.chordStyle,bank:state.settings.chordBank,...(state.settings.chordPad||{})},
          onPrefs:p=>{if(p.mode)state.settings.kbMode=p.mode;if(p.style)state.settings.chordStyle=p.style;if(p.bank)state.settings.chordBank=p.bank;
            const extra={};['bass','color','smooth','prog'].forEach(k=>{if(k in p)extra[k]=p[k];});if(Object.keys(extra).length)state.settings.chordPad={...(state.settings.chordPad||{}),...extra};saveState();},
        },
        playing:transport.playing,recording:armed,
        onInstrument:()=>pickInstrument('Son du clavier',id=>{update(pr=>{const x=pr.song.tracks.find(x=>x.id===selTrack);if(x){if(x.name===inst(x.inst).nom)x.name=inst(id).nom;x.inst=id;x.variant=null;applyTrackDefaults(x);}});},{current:t.inst}),
        onPlay:()=>togglePlay(),onRecord:()=>recBtn.click(),onFull:value=>{keyboardFull=value;render();},onClose:()=>openPanel(null),
        onPanic:()=>{held.forEach(r=>r());held.clear();deferred.clear();sustain.clear();silence(.05);},
        availableHeight:()=>keyboardFull?wrap.clientHeight:wrap.clientHeight-top.offsetHeight-
          [...bottom.children].filter(el=>el!==keyboardEl).reduce((sum,el)=>sum+el.getBoundingClientRect().height,0)-80,
      });
      keyboardEl._sig = kbSig;
      bottom.append(keyboardEl);
    }
    if(bridge?.keepAwake)bridge.keepAwake(panel==='keys'||transport.playing);
    if (panel === 'mixer') {
      mixerEl = mixerPanel({ onSelect: id => { selTrack = id; render(); } });
      bottom.append(mixerEl);
    }
  }

  // Note jouée au clavier de l'écran ou sur un clavier MIDI : on l'entend et on l'enregistre si ● est armé
  function noteDown(m, vel) {
    openingWarmup?.abort();
    const tr = trackById(selTrack);
    if (!tr || tr.type==='audio') return () => {};
    const playingTrack=keyboardEl?.liveTrack?.()||tr;
    vel=liveState(playingTrack).velocity??vel;
    if(playingTrack.live?.inst===tr.inst&&!transport.playing){ensureAudio();setBusExpression(tr.id,playingTrack.live.gain??1);}
    const rel = holdNote(tr.inst, m, vel, { bus: tr.id, ...(tr.art?{art:tr.art,[tr.art]:true}:{}), ...(tr.variant ? { variant: tr.variant } : {}), ...(tr.legato ? { legato: tr.legato } : {}), ...(expressive(tr) ? { expr: true } : {}), ...liveAmbOpts(song(), tr, m) });
    const start = transport.playing ? songPosition() : -1;
    const elapsed = transport.absolutePosition();
    let record = armed && start >= 0;
    const noteArt=tr.art||'';
    const finish = () => {
      if (!record) return;
      record = false; activeTakes.delete(finish);
      recNotes.push({ t: start, d: Math.max(0.1, transport.absolutePosition() - elapsed), m, art:noteArt, trackId: tr.id, v: Math.round(vel * 100) / 100 });
    };
    if (record) activeTakes.add(finish);
    const up=()=>{rel();finish();};up.keyUp=()=>rel.keyUp?.();return up;
  }

  // Roue de modulation (écran ou CC1 d'un clavier MIDI) : son en direct et enregistrement si ● est armé
  let lastModRec = 0;
  function modWheel(v, mode) {
    const tr = trackById(selTrack);
    if (!tr || tr.type === 'audio') return;
    modLive[tr.id] = v;
    ensureAudio();
    if(armed&&transport.playing)beginControllerTouch(tr.id,'mod');
    if(!setBankMidiCC(tr.id,tr.inst,1,v))setBusMod(tr.id, v, mode || tr.modMode || 'nuance');
    else if(!armed)updateQuiet(pr=>{const x=pr.song.tracks.find(t=>t.id===tr.id);if(x)x.instCtl={inst:x.inst,v:{...trackControlValues(tr.id)}};});
    if(sampleMeta(inst(tr.inst)?.sample)?.mark&&!armed)updateQuiet(pr=>{const x=pr.song.tracks.find(t=>t.id===tr.id);if(x)x.external={...(x.external||{}),mix:v};});
    if (armed && transport.playing) {
      const now = performance.now();
      const last = recMod[recMod.length - 1];
      if (!last || now - lastModRec > 40 || Math.abs(last.v - v) > 0.04) { recMod.push({ trackId: tr.id, b: songPosition(), v }); lastModRec = now; }
    }
  }

  function expressionWheel(param,value){
    if(!selTrack)return;ensureAudio();if(armed&&transport.playing)beginControllerTouch(selTrack,param);const v=Math.max(0,Math.min(1,value));
    if(param==='pressure'){pressureLive[selTrack]=v;setBusPressure(selTrack,v);keyboardEl?.setPressure?.(v);}else{expressionLive[selTrack]=v;setBusExpression(selTrack,v);keyboardEl?.setExpression?.(v);}
    if(armed&&transport.playing){const last=[...recMod].reverse().find(p=>p.trackId===selTrack&&p.param===param),b=songPosition();if(!last||b-last.b>=.04||Math.abs(last.v-v)>.015)recMod.push({trackId:selTrack,param,b,v});}
  }
  const offMidi = onMidi(msg => {
    if(keyboardEl?.liveMidi?.(msg))return;
    if(msg.type==='cc'&&msg.cc!==1){const tr=trackById(selTrack);if(tr&&setBankMidiCC(tr.id,tr.inst,msg.cc,msg.val)){updateQuiet(pr=>{const x=pr.song.tracks.find(t=>t.id===tr.id);if(x)x.instCtl={inst:x.inst,v:{...trackControlValues(tr.id)}};});if(msg.cc!==64)return;}}
    if((msg.type==='cc'&&msg.cc===11)||msg.type==='pressure'){expressionWheel(msg.type==='pressure'?'pressure':'expr',msg.val);return;}
    if (msg.type === 'cc' && msg.cc === 1) { modWheel(msg.val); keyboardEl?.setMod(msg.val); return; }
    const release = key => { held.get(key)?.(); held.delete(key); deferred.delete(key); const m=+key.split(':')[1]; keyboardEl?.markMidi(m,[...held.keys()].some(k=>+k.split(':')[1]===m)); };
    if (msg.type === 'panic') { [...held.keys()].forEach(release); sustain.clear(); return; }
    if (msg.type==='on' && (document.querySelector('.pr.open') || document.querySelector('.sheet.open'))) return;
    const channel = msg.channel || 0;
    const key = channel + ':' + msg.note;
    if (msg.type === 'cc' && msg.cc === 64) {
      if (msg.val >= .5) sustain.add(channel);
      else { sustain.delete(channel); [...deferred].filter(k => k.startsWith(channel + ':')).forEach(release); }
    } else if (msg.type === 'on') {
      release(key);
      held.set(key, noteDown(msg.note, Math.max(1/127, msg.vel)));
      keyboardEl?.markMidi(msg.note,true);
    } else if (msg.type === 'off') {
      held.get(key)?.keyUp?.();
      if (sustain.has(channel)) deferred.add(key);
      else release(key);
    }
  });

  // ---------- Automation ----------
  function autoRow(t, W) {
    const param = autoOpen[t.id];
    const meta = AUTO_PARAMS[param];
    const pts = autoPoints(t, param);
    const lane = h('div', { class: 'lane auto-lane', style: { width: W + 'px', height: AUTO_H + 'px', '--tc': t.color } });
    const H = AUTO_H - 8;
    const yOf = v => 4 + (1 - (v - meta.min) / (meta.max - meta.min)) * H;
    const vOf = y => Math.max(meta.min, Math.min(meta.max, meta.min + (1 - (y - 4) / H) * (meta.max - meta.min)));
    const selSet = () => (autoSel && autoSel.trackId === t.id && autoSel.param === param ? autoSel.bs : null);
    const draw = (list, chosen = selSet(), band = null) => {
      const base = param === 'vol' ? t.vol : param === 'pan' ? (t.pan || 0) : 1;
      const path = list.length
        ? [`M0 ${yOf(list[0].v).toFixed(1)}`, ...list.map(p => `L${(p.b * ppb()).toFixed(1)} ${yOf(p.v).toFixed(1)}`), `L${W} ${yOf(list[list.length - 1].v).toFixed(1)}`].join(' ')
        : `M0 ${yOf(base).toFixed(1)} L${W} ${yOf(base).toFixed(1)}`;
      const isSel = p => (chosen instanceof Set ? chosen.has(p.b) : chosen && chosen.includes(p));
      lane.innerHTML = `<svg class="auto-svg" width="${W}" height="${AUTO_H}" aria-hidden="true">${band ? `<rect class="auto-band" x="${band[0]}" y="0" width="${band[1] - band[0]}" height="${AUTO_H}"/>` : ''}<path d="${path}" class="${list.length ? 'on' : 'off'}"/>${list.map(p => `<circle cx="${(p.b * ppb()).toFixed(1)}" cy="${yOf(p.v).toFixed(1)}" r="${isSel(p) ? 7 : 5}"${isSel(p) ? ' class="sel"' : ''}/>`).join('')}</svg>`;
      if (!list.length) lane.append(h('span', { class: 'auto-empty' }, 'Touche pour poser un point · appui long et glisser pour en choisir plusieurs'));
    };
    draw(pts);
    const save = (list, chosen) => {
      // la sélection est posée avant l'enregistrement : le redessin qui suit la montre déjà
      autoSel = chosen && chosen.length ? { trackId: t.id, param, bs: new Set(chosen.map(p => p.b)) } : null;
      update(pr => { const x = pr.song.tracks.find(y => y.id === t.id); x.auto = x.auto || {}; x.auto[param] = list.slice().sort((a, b) => a.b - b.b); });
      drawBottom();
    };
    lane.addEventListener('pointerdown', e => {
      e.preventDefault();
      try { lane.setPointerCapture(e.pointerId); } catch (_) { /* ok */ }
      const r = lane.getBoundingClientRect();
      const list = autoPoints(t, param).map(p => ({ ...p }));
      const step = 0.25; // un quart de temps
      const bOf = x => Math.max(0, r6(Math.round((x - r.left) / ppb() / step) * step));
      const x0 = e.clientX - r.left, y0 = e.clientY - r.top;
      let hit = list.findIndex(p => Math.abs(p.b * ppb() - x0) < 14 && Math.abs(yOf(p.v) - y0) < 16);
      const now = Date.now();
      if (hit >= 0 && lastTap.auto === t.id + param + list[hit].b && now - lastTap.t < 320) {
        // double appui sur un point : il est supprimé
        const gone = list[hit];
        lastTap = { t: 0 };
        save(list.filter(p => p !== gone), null);
        haptic('tap');
        return;
      }
      const prevSel = selSet();
      // point déjà choisi parmi plusieurs : on déplace tout le groupe
      const group = hit >= 0 && prevSel && prevSel.size > 1 && prevSel.has(list[hit].b) ? list.filter(p => prevSel.has(p.b)) : null;
      let added = null;
      if (hit < 0) {
        added = { b: bOf(e.clientX), v: Math.round(vOf(y0) * 100) / 100 };
        list.push(added); list.sort((a, b) => a.b - b.b);
        hit = list.indexOf(added);
      }
      const pt = list[hit];
      lastTap = { t: now, auto: t.id + param + pt.b };
      const tip = h('span', { class: 'auto-tip mono' }, meta.fmt(pt.v));
      const show = () => { tip.textContent = group ? `${group.length} points` : `${fmtPos(pt.b)} · ${meta.fmt(pt.v)}`; tip.style.left = pt.b * ppb() + 'px'; tip.style.top = Math.max(0, yOf(pt.v) - 26) + 'px'; };
      draw(list, group || [pt]); lane.append(tip); show();
      // appui long sans bouger sur une zone vide : choix de plusieurs points par une plage de temps
      let moved = false, rangeMode = false;
      const pressT = added ? setTimeout(() => {
        if (moved) return;
        rangeMode = true; haptic('select');
        list.splice(list.indexOf(added), 1);
        tip.remove(); draw(list, [], [x0, x0 + 1]);
      }, 450) : 0;
      const orig = group ? group.map(p => ({ p, b: p.b, v: p.v })) : null;
      const move = ev => {
        const dx = ev.clientX - r.left - x0, dy = ev.clientY - r.top - y0;
        if (!moved && Math.abs(dx) < 5 && Math.abs(dy) < 5) return;
        moved = true; clearTimeout(pressT);
        if (rangeMode) {
          const a = Math.min(x0, ev.clientX - r.left), b = Math.max(x0, ev.clientX - r.left);
          const inside = list.filter(p => p.b * ppb() >= a - 2 && p.b * ppb() <= b + 2);
          draw(list, inside, [a, b]);
          return;
        }
        if (group) {
          // même décalage pour tout le groupe (temps et valeur), sans sortir des limites
          const db = Math.round(dx / ppb() / step) * step, span = meta.max - meta.min;
          const dv = -dy / H * span;
          const minB = Math.min(...orig.map(o => o.b));
          const d = Math.max(-minB, db);
          orig.forEach(o => { o.p.b = r6(o.b + d); o.p.v = Math.round(Math.max(meta.min, Math.min(meta.max, o.v + dv)) * 100) / 100; });
          list.sort((a, b) => a.b - b.b);
          draw(list, group); lane.append(tip); show();
          return;
        }
        pt.b = bOf(ev.clientX);
        pt.v = Math.round(vOf(ev.clientY - r.top) * 100) / 100;
        if (param === 'pan' && Math.abs(pt.v) < 0.04) pt.v = 0;
        list.sort((a, b) => a.b - b.b);
        draw(list, [pt]); lane.append(tip); show();
      };
      const up = ev => {
        lane.removeEventListener('pointermove', move);
        lane.removeEventListener('pointerup', up);
        lane.removeEventListener('pointercancel', up);
        clearTimeout(pressT);
        if (rangeMode) {
          const xe = (ev && ev.clientX !== undefined ? ev.clientX - r.left : x0);
          const a = Math.min(x0, xe), b = Math.max(x0, xe);
          const inside = list.filter(p => p.b * ppb() >= a - 2 && p.b * ppb() <= b + 2);
          autoSel = inside.length ? { trackId: t.id, param, bs: new Set(inside.map(p => p.b)) } : null;
          draw(list); drawBottom();
          if (inside.length) toast(`${inside.length} point${inside.length > 1 ? 's' : ''} choisi${inside.length > 1 ? 's' : ''}`);
          return;
        }
        if (group) { if (!moved) { autoSel = null; draw(list); drawBottom(); return; } save(dedupe(list, group), group); return; }
        // deux points au même endroit : on garde le dernier posé
        save(list.filter(p => p === pt || p.b !== pt.b), [pt]);
      };
      lane.addEventListener('pointermove', move);
      lane.addEventListener('pointerup', up);
      lane.addEventListener('pointercancel', up);
    });
    const dedupe = (list, keep) => list.filter(p => keep.includes(p) || !keep.some(k => k.b === p.b));
    const hdr = h('div', { class: 'hdr auto-hdr', style: { '--tc': t.color } },
      h('div', { class: 'auto-params' }, Object.entries(AUTO_PARAMS).map(([k, m]) => h('button', {
        class: 'ap-btn' + (k === param ? ' on' : '') + (autoPoints(t, k).length ? ' has' : ''),
        onclick: () => { haptic('select'); autoOpen[t.id] = k; render(); },
      }, k === 'vol' ? 'Vol' : k === 'pan' ? 'Pan' : k === 'mod' ? 'Mod' : 'Expr'))),
      h('div', { class: 'ap-zoom' },
        h('button', { class: 'ap-z', 'aria-label': 'Dézoomer la timeline', onclick: () => zoomBy(1 / 1.5) }, '−'),
        h('button', { class: 'ap-z', 'aria-label': 'Zoomer la timeline', onclick: () => zoomBy(1.5) }, '+'),
        h('button', { class: 'ap-z', 'aria-label': 'Hauteur de l\'automation', title: 'Agrandir la zone d\'automation', onclick: () => { haptic('select'); updateSettings(x => { x.autoHeight = ((x.autoHeight || 1) % 3) + 1; }); dimensions(); render(); } }, '⇕'),
        h('button', { class: 'ap-clear', disabled: pts.length ? null : true, onclick: () => { update(pr => { const x = pr.song.tracks.find(y => y.id === t.id); if (x.auto) x.auto[param] = []; }); autoSel = null; toast(meta.nom + ' : automation effacée'); } }, 'Effacer')));
    return h('div', { class: 'daw-row auto-row' }, hdr, lane);
  }

  const fmtLen = beats => (beats % BEATS_PER_BAR === 0 ? `${beats / BEATS_PER_BAR} mes.` : `${beats} temps`);

  // ---------- Doublure (3.16) ----------
  // Orchestrer, c'est souvent doubler : la mélodie des violons à la flûte une octave au-dessus, la basse des
  // violoncelles aux contrebasses une octave au-dessous… Le clip est copié sur la piste choisie, transposé, et
  // les notes qui sortent de la tessiture de l'instrument sont repliées d'une octave (on dit lesquelles).
  function openDoubleSheet(trackId, clipId) {
    const f = findClip(song(), clipId);
    if (!f) return;
    const src = f.clip, notes = src.notes.filter(n => n.t < src.len);
    const med = notes.map(n => n.m).sort((a, b) => a - b)[Math.floor(notes.length / 2)] ?? 60;
    const candidates = () => song().tracks.filter(t => t.id !== trackId && t.type !== 'audio' && !t.freeze && isPitched(t.inst));
    let target = null, shift = null, fold = true;
    const bestShift = id => { const I = inst(id), c = I ? (I.comfort[0] + I.comfort[1]) / 2 : 60; let best = 0; for (const o of [-24, -12, 0, 12, 24]) if (Math.abs(med + o - c) < Math.abs(med + best - c)) best = o; return best; };
    const plan = () => {
      const I = inst(target), [lo, hi] = I ? I.range : [0, 127];
      let folded = 0;
      const out = notes.map(n => { let m = n.m + shift; if (fold && I) { while (m < lo && m + 12 <= hi) { m += 12; folded++; } while (m > hi && m - 12 >= lo) { m -= 12; folded++; } } return { ...n, m: Math.max(0, Math.min(127, m)) }; });
      const outside = I ? out.filter(n => n.m < lo || n.m > hi).length : 0;
      return { out, folded, outside };
    };
    sheet('Doubler « ' + (src.name || 'clip') + ' »', (body, close) => {
      const draw = () => {
        body.innerHTML = '';
        const list = candidates();
        body.append(h('p', { class: 'sheet-text' }, 'Copie les notes de ce clip sur un autre instrument, aux mêmes mesures. Doubler une mélodie à l\'octave la rend plus brillante (flûte, piccolo, glockenspiel au-dessus) ou plus profonde (violoncelles, bassons, cors en dessous).'));
        body.append(h('p', { class: 'sheet-label' }, 'Sur quelle piste ?'));
        body.append(h('div', { class: 'row-gap wrap' },
          list.map(t => h('button', { class: 'chip' + (target === t.id ? ' on' : ''), onclick: () => { target = t.id; shift = bestShift(t.inst); draw(); } }, t.name)),
          h('button', { class: 'chip', onclick: () => pickInstrument('Nouvelle piste de doublure', id => {
            let nid = null;
            update(pr => { const nt = newTrack(id, null, pr.song.tracks.length); nid = nt.id; const i = pr.song.tracks.findIndex(x => x.id === trackId); pr.song.tracks.splice(i + 1, 0, nt); });
            target = nid; shift = bestShift(id); draw();
          }) }, svg(ICONS.plus), 'Nouvelle piste…')));
        if (!target) { body.append(h('p', { class: 'fine' }, list.length ? 'Choisis une piste, ou crée-en une avec l\'instrument voulu.' : 'Aucune autre piste mélodique : crée-en une.')); return; }
        const tt = trackById(target), I = inst(tt.inst);
        body.append(h('p', { class: 'sheet-label' }, 'Hauteur'),
          seg([{ value: -24, label: '−2 oct.' }, { value: -12, label: '−1 oct.' }, { value: 0, label: 'Unisson' }, { value: 12, label: '+1 oct.' }, { value: 24, label: '+2 oct.' }], shift, v => { shift = v; draw(); }),
          h('label', { class: 'check-row' }, (() => { const c = h('input', { type: 'checkbox', checked: fold ? true : null }); c.addEventListener('change', () => { fold = c.checked; draw(); }); return c; })(), ' Replier dans la tessiture de l\'instrument'));
        const p = plan();
        body.append(h('p', { class: 'fine' }, `${I.nom} : tessiture ${noteName(I.range[0])}–${noteName(I.range[1])}, confortable ${noteName(I.comfort[0])}–${noteName(I.comfort[1])}. `
          + (p.folded ? `${p.folded} note${p.folded > 1 ? 's' : ''} repliée${p.folded > 1 ? 's' : ''} d'une octave. ` : '')
          + (p.outside ? `Attention : ${p.outside} note${p.outside > 1 ? 's' : ''} hors de portée de l'instrument.` : p.folded ? '' : 'Toutes les notes sont jouables.')));
        body.append(h('div', { class: 'row-gap top' },
          h('button', { class: 'btn primary', onclick: () => {
            const { out } = plan();
            let nid = uid('c');
            update(pr => { const t = pr.song.tracks.find(x => x.id === target); if (!t) return; t.clips.push({ id: nid, start: src.start, len: src.len, name: (src.name || 'Clip') + ' (doublure)', notes: out.map(n => ({ ...n })) }); t.clips.sort((a, b) => a.start - b.start); });
            selClip = nid; selTrack = target; close(); haptic('success'); toast(`Doublure écrite sur « ${tt.name} »`, 'gold'); render();
          } }, 'Doubler')));
      };
      draw();
    });
  }

  function duplicateClip() {
    const f = findClip(song(), selClip);
    if (!f) return;
    let newId = uid('c');
    update(pr => {
      const g = findClip(pr.song, selClip);
      const t = g.track;
      let start = g.clip.start + g.clip.len;
      while (t.clips.some(c => c.start < start + g.clip.len && c.start + c.len > start)) start += BEATS_PER_BAR;
      if (start + g.clip.len > songLength(pr.song)) pr.song.bars = Math.ceil((start + g.clip.len) / BEATS_PER_BAR);
      t.clips.push({ ...JSON.parse(JSON.stringify(g.clip)), id: newId, start });
      t.clips.sort((a, b) => a.start - b.start);
    });
    selClip = newId;
    haptic('select'); render();
  }

  // Clip vide (ou copie) par-dessus le clip choisi, aux mêmes mesures
  function layerClip(copy) {
    const f = findClip(song(), selClip);
    if (!f || f.clip.audio) return;
    const newId = uid('c');
    update(pr => {
      const g = findClip(pr.song, selClip);
      const base = copy ? JSON.parse(JSON.stringify(g.clip)) : newClip(g.clip.start, g.clip.len, [], '');
      const n = g.track.clips.filter(c => c.start < g.clip.start + g.clip.len && c.start + c.len > g.clip.start).length + 1;
      g.track.clips.push({ ...base, id: newId, name: copy ? base.name : `${g.clip.name || 'Clip'} · couche ${n}` });
      g.track.clips.sort((a, b) => a.start - b.start);
    });
    selClip = newId;
    haptic('select'); render();
    toast('Couche ajoutée : touche « Éditer » pour écrire une autre partie par-dessus');
  }

  // Réunit le clip choisi et tous ceux qui le chevauchent (de proche en proche) en un seul clip
  function mergeLayers() {
    const f = findClip(song(), selClip);
    if (!f || f.clip.audio) return;
    update(pr => {
      const g = findClip(pr.song, selClip), t = g.track;
      let lo = g.clip.start, hi = g.clip.start + g.clip.len, group = [g.clip];
      for (;;) {
        const next = t.clips.filter(c => !c.audio && c.start < hi && c.start + c.len > lo);
        const nl = Math.min(lo, ...next.map(c => c.start)), nh = Math.max(hi, ...next.map(c => c.start + c.len));
        group = next;
        if (nl === lo && nh === hi) break;
        lo = nl; hi = nh;
      }
      const keep = g.clip;
      const notes = [];
      group.forEach(c => c.notes.filter(n => n.t < c.len).forEach(n => notes.push({ ...n, t: r6(n.t + c.start - lo), d: r6(Math.min(n.d, c.len - n.t)) })));
      notes.sort((a, b) => a.t - b.t || a.m - b.m);
      // une note identique (même hauteur, même départ) dans deux couches n'est gardée qu'une fois
      const seen = new Set();
      keep.notes = notes.filter(n => { const k = n.t + ':' + n.m; if (seen.has(k)) return false; seen.add(k); return true; });
      keep.start = lo; keep.len = hi - lo;
      keep.name = (group.slice().sort((a, b) => a.start - b.start)[0].name || '').replace(/ · couche \d+$/, '');
      t.clips = t.clips.filter(c => c === keep || !group.includes(c));
    });
    haptic('select'); render();
    toast('Couches fusionnées en un seul clip');
  }

  function splitClip() {
    const f = findClip(song(), selClip);
    if (!f) return;
    const at = cursor - f.clip.start;
    if (at <= 0 || at >= f.clip.len) { toast('Place le curseur à l\'intérieur du clip (touche la règle)'); return; }
    update(pr => {
      const g = findClip(pr.song, selClip);
      const c = g.clip;
      if(c.audio){g.track.clips.push(splitAudio(c,at,pr.bpm,uid('c')));g.track.clips.sort((a,b)=>a.start-b.start);return;}
      const right = newClip(c.start + at, c.len - at, c.notes.filter(n => n.t + n.d > at).map(n => ({ ...n, t: r6(Math.max(0, n.t - at)), d: r6(n.d - Math.max(0, at - n.t)) })), c.name);
      c.notes = c.notes.filter(n => n.t < at).map(n => ({ ...n, d: Math.min(n.d, at - n.t) }));
      c.len = at;
      g.track.clips.push(right);
      g.track.clips.sort((a, b) => a.start - b.start);
    });
    haptic('select'); toast('Clip coupé en deux');
  }

  function renameClip() {
    const f = findClip(song(), selClip);
    if (!f) return;
    sheet('Renommer le clip', (body, close) => {
      const input = h('input', { id: 'clip-name', class: 'field', type: 'text', maxlength: '24', value: f.clip.name || '' });
      const ok = () => { update(pr => { findClip(pr.song, selClip).clip.name = input.value.trim(); }); close(); };
      input.addEventListener('keydown', e => { if (e.key === 'Enter') ok(); });
      body.append(input, h('div', { class: 'row-end' }, h('button', { class: 'btn primary', onclick: ok }, 'Valider')));
      setTimeout(() => input.focus(), 50);
    });
  }

  function deleteClip() {
    const id = selClip;
    selClip = null;
    update(pr => { pr.song.tracks.forEach(t => { t.clips = t.clips.filter(c => c.id !== id); }); });
    haptic('tap'); toast('Clip supprimé (Annuler pour revenir)');
  }

  function editClip(trackId,clipId) {
    const found=findClip(song(),clipId);
    if(!found?.clip.audio){openPianoRoll(trackId,clipId);return;}
    const original=found.clip,a=original.audio;
    sheet('Éditer le son', (body,close)=>{
      body.append(h('p',{class:'sheet-text'},'Choisis le passage en secondes. Le fichier original est conservé ; tu peux rétablir les parties coupées. Les fondus évitent une coupure brusque.'));
      const fields={};
      const field=(key,title,value,min,max)=>{
        const input=h('input',{class:'field',type:'number',step:'.01',min:String(min),max:String(max),value:String(Math.round(value*1000)/1000),'aria-label':title});fields[key]=input;
        body.append(h('p',{class:'sheet-label'},title),input);
      };
      field('offset','Début dans le fichier (secondes)',a.offset,0,a.sourceDuration);
      field('duration','Durée du passage (secondes)',a.duration,.03,a.sourceDuration);
      field('fadeIn','Fondu d’entrée (secondes)',a.fadeIn,0,a.duration/2);
      field('fadeOut','Fondu de sortie (secondes)',a.fadeOut,0,a.duration/2);
      field('gain','Niveau du clip (1 = original)',a.gain,0,2);
      body.append(h('div',{class:'row-gap top'},
        h('button',{class:'btn',onclick:()=>{fields.offset.value='0';fields.duration.value=String(a.sourceDuration);}},'Passage entier'),
        h('button',{class:'btn primary',onclick:()=>{
          const values=Object.fromEntries(Object.entries(fields).map(([key,input])=>[key,+input.value]));
          if(Object.values(values).some(v=>!Number.isFinite(v))||values.fadeIn<0||values.fadeOut<0||values.gain<0||values.gain>2){toast('Vérifie les valeurs du passage');return;}
          if(values.fadeIn>values.duration/2||values.fadeOut>values.duration/2){toast('Chaque fondu doit tenir dans la moitié du passage');return;}
          try {
            const copy=JSON.parse(JSON.stringify(original));trimAudio(copy,values.offset,values.duration,state.project.bpm,a.sourceDuration);
            const next=found.track.clips.filter(c=>c.id!==clipId&&c.start>=copy.start+original.len).sort((x,y)=>x.start-y.start)[0];
            if(next&&copy.start+copy.len>next.start)throw new Error('Le passage empiète sur le clip suivant. Déplace-le avant de l’allonger.');
            stopSong();
            update(pr=>{const c=findClip(pr.song,clipId)?.clip;if(!c)return;trimAudio(c,values.offset,values.duration,pr.bpm,a.sourceDuration);Object.assign(c.audio,{fadeIn:values.fadeIn,fadeOut:values.fadeOut,gain:values.gain});pr.song.bars=Math.max(pr.song.bars,Math.ceil((c.start+c.len)/BEATS_PER_BAR));});
            close();toast('Passage modifié · Annuler reste disponible','gold');
          }catch(e){toast(e.message);}
        }},'Appliquer le passage')),
        h('button',{class:'btn top',onclick:()=>importAudio(null,a.assetId)},'Retrouver le fichier original'));
    });
  }

  function importAudio(trackId=null,expectedId=null) {
    const input=h('input',{type:'file',accept:'.wav,.mp3,.flac,audio/wav,audio/mpeg,audio/flac',style:{display:'none'}});
    input.addEventListener('cancel',()=>input.remove());
    input.addEventListener('change',async()=>{
      const file=input.files?.[0];input.remove();if(!file)return;
      try {
        stopSong(); // le décodage et la forme d'onde sont préparés hors lecture
        toast('Préparation du son…');
        const meta=await importAsset(file,ensureAudio());
        if(expectedId){if(meta.id!==expectedId)throw new Error('Ce fichier n’est pas l’original attendu');render();toast('Son retrouvé','gold');return;}
        if(song().tracks.length>=128&&!trackId)throw new Error('128 pistes maximum');
        stopSong();
        const name=file.name.replace(/\.[^.]+$/,'').slice(0,24),start=Math.floor(cursor/BEATS_PER_BAR)*BEATS_PER_BAR;
        const track=trackId&&trackById(trackId);
        if(track&&track.type!=='audio')throw new Error('Choisis une piste audio');
        const t=track||{...newTrack('piano',name||'Audio',song().tracks.length),type:'audio'};
        const clip={...newClip(start,meta.duration*state.project.bpm/60,[],name),audio:{assetId:meta.id,sourceDuration:meta.duration,offset:0,duration:meta.duration,gain:1,fadeIn:.005,fadeOut:.005}};
        if(clip.len<1/48||start+clip.len>4096*BEATS_PER_BAR)throw new Error('Durée du son hors des limites du morceau');
        update(pr=>{if(!track)pr.song.tracks.push(t);pr.song.tracks.find(x=>x.id===t.id).clips.push(clip);pr.song.bars=Math.max(pr.song.bars,Math.ceil((start+clip.len)/BEATS_PER_BAR));});
        selTrack=t.id;selClip=clip.id;render();toast('Son ajouté : Éditer pour choisir son passage','gold');
      }catch(e){toast(e.message||'Import audio impossible');}
    });
    document.body.append(input);input.click();
  }

  function addTrack() {
    pickInstrument('Instrument de la nouvelle piste', id => {
      const t = newTrack(id, inst(id).nom, song().tracks.length);
      update(pr => { pr.song.tracks.push(t); });
      selTrack = t.id; selClip = null;
      render();
      scroller.scrollTop = scroller.scrollHeight;
    });
  }

  // ---------- Mises à jour légères ----------
  // Muet, solo, choix de piste, curseur : seuls les éléments concernés changent (pas de reconstruction
  // de toute la timeline), ce qui garde l'appli fluide sur les tablettes modestes.
  const hdrRefs = new Map();
  let lightNext = null;
  function patchTracks() {
    song().tracks.forEach(t => {
      const r = hdrRefs.get(t.id);
      if (!r) return;
      const m = r.hdr.querySelector('.th-m'), so = r.hdr.querySelector('.th-s');
      if (m) { m.classList.toggle('on', !!t.mute); m.setAttribute('aria-pressed', String(!!t.mute)); }
      if (so) { so.classList.toggle('on', !!t.solo); so.classList.toggle('solo', !!t.solo); so.setAttribute('aria-pressed', String(!!t.solo)); }
      const isSel = t.id === selTrack && !multi;
      r.hdr.classList.toggle('sel', isSel); r.lane.classList.toggle('sel', t.id === selTrack);
    });
    refreshScore(song());
  }
  // sélection seule (piste, clip) : classes mises à jour sans redessiner la timeline
  function patchSel() {
    song().tracks.forEach(t => {
      const r = hdrRefs.get(t.id);
      if (!r) return;
      r.hdr.classList.toggle('sel', t.id === selTrack && !multi); r.lane.classList.toggle('sel', t.id === selTrack);
    });
  }
  function quick(mutator) { lightNext = patchTracks; update(mutator); if (lightNext) { lightNext = null; patchTracks(); } }

  // ---------- Sections ----------
  function selectSection(id) {
    haptic('select');
    selSection = selSection === id ? null : id;
    if (selSection) { selClip = null; multi = null; const sec = sectionsOf(song()).find(x => x.id === id); if (sec) { cursor = sec.start * BEATS_PER_BAR; } }
    render();
  }
  function sectionTools(tools, sec) {
    const list = sectionsOf(song()), i = list.findIndex(x => x.id === sec.id);
    const touchesPrev = i > 0 && list[i - 1].start + list[i - 1].len === sec.start;
    const touchesNext = i < list.length - 1 && sec.start + sec.len === list[i + 1].start;
    const bpm = state.project.bpm;
    tools.append(
      h('span', { class: 'tool-title' }, h('b', { style: { color: sec.color } }, sec.name), ` · mesures ${sec.start + 1} à ${sec.start + sec.len}` + ((sec.amb && Object.keys(sec.amb).length) || Number.isFinite(sec.ambK) ? ' · ambiance propre' : '')),
      h('button', { class: 'btn small primary', onclick: () => {
        update(pr => { pr.song.loop = { on: true, start: sec.start * BEATS_PER_BAR, end: (sec.start + sec.len) * BEATS_PER_BAR }; });
        if (transport.playing) stopSong();
        togglePlay(); toast(`« ${sec.name} » en boucle`);
      } }, svg(ICONS.loop), 'Écouter en boucle'),
      h('button', { class: 'btn small', onclick: () => { let copy = null; update(pr => { copy = duplicateSection(pr.song, sec.id, bpm); }); if (copy) { selSection = copy.id; toast(`« ${sec.name} » dupliquée : la suite du morceau a été décalée`); render(); } } }, 'Dupliquer'),
      h('button', { class: 'btn small', disabled: touchesPrev ? null : true, 'aria-label': 'Échanger avec la section précédente', onclick: () => { update(pr => { moveSection(pr.song, sec.id, -1, bpm); }); render(); } }, '◀ Plus tôt'),
      h('button', { class: 'btn small', disabled: touchesNext ? null : true, 'aria-label': 'Échanger avec la section suivante', onclick: () => { update(pr => { moveSection(pr.song, sec.id, 1, bpm); }); render(); } }, 'Plus tard ▶'),
      h('button', { class: 'btn small', onclick: () => openEditSection(sec.id) }, 'Modifier'),
      h('button', { class: 'icon-btn small', 'aria-label': 'Supprimer la section et sa musique', onclick: () => confirmSheet('Supprimer la section', `Supprimer « ${sec.name} » (${sec.len} mesures) et toute la musique qu'elle contient ? La suite du morceau reculera. Tu pourras annuler.`, 'Supprimer', () => { update(pr => { deleteSection(pr.song, sec.id, bpm); }); selSection = null; render(); }) }, svg(ICONS.trash)),
      h('button', { class: 'btn small ghost', onclick: () => { selSection = null; render(); } }, 'Fermer'));
  }
  function openNewSection(bar) {
    const s = song();
    const room = freeSpace(s, bar);
    const suggestion = !sectionsOf(s).length ? sectionsFromClips(s) : [];
    let name = SECTION_NAMES[Math.min(SECTION_NAMES.length - 1, sectionsOf(s).filter(x => x.start < bar).length)] || 'Couplet';
    let len = Math.min(room, 4);
    sheet(`Nouvelle section · mesure ${bar + 1}`, (body, close) => {
      const draw = () => {
        body.innerHTML = '';
        const input = h('input', { class: 'field', type: 'text', maxlength: '20', value: name, 'aria-label': 'Nom de la section' });
        input.addEventListener('input', () => { name = input.value; });
        body.append(
          h('p', { class: 'sheet-text' }, 'Une section regroupe plusieurs mesures : tu peux ensuite l\'écouter en boucle, la dupliquer, la déplacer ou la supprimer d\'un coup, sur toutes les pistes.'),
          suggestion.length ? h('button', { class: 'btn wide', onclick: () => { update(pr => { suggestion.forEach(r => addSection(pr.song, r.start, r.len, r.name)); }); close(); toast(`${suggestion.length} sections créées d'après tes clips`, 'gold'); } }, `Créer ${suggestion.length} sections d'après les clips (${suggestion.map(x => x.name).join(', ')})`) : null,
          h('p', { class: 'sheet-label' }, 'Nom'),
          h('div', { class: 'chips-wrap' }, SECTION_NAMES.map(n => h('button', { class: 'chip' + (n === name ? ' on' : ''), style: { '--sc': colorFor(n) }, onclick: () => { name = n; draw(); } }, n))),
          input,
          h('p', { class: 'sheet-label' }, `Longueur (${room} mesure${room > 1 ? 's' : ''} libres ici)`),
          seg([1, 2, 4, 8, 16].filter(n => n <= Math.max(room, 1)).map(n => ({ value: n, label: n + (n > 1 ? ' mesures' : ' mesure') })), len, v => { len = v; }),
          h('div', { class: 'row-end' }, h('button', { class: 'btn primary', onclick: () => { let sec = null; update(pr => { sec = addSection(pr.song, bar, Math.max(1, Math.min(len, Math.max(room, 1))), (name || 'Section').trim().slice(0, 20)); }); close(); selSection = sec ? sec.id : null; render(); } }, 'Créer la section')));
      };
      draw();
    });
  }
  function openEditSection(id) {
    const sec0 = sectionsOf(song()).find(x => x.id === id);
    if (!sec0) return;
    sheet('Modifier la section', (body, close) => {
      const sec = { ...sec0 };
      const next = sectionsOf(song()).find(x => x.start > sec.start);
      const maxLen = (next ? next.start : song().bars + 64) - sec.start;
      const input = h('input', { class: 'field', type: 'text', maxlength: '20', value: sec.name, 'aria-label': 'Nom de la section' });
      const lenOut = h('b', { class: 'mono' }, String(sec.len));
      const setLen = d => { sec.len = Math.max(1, Math.min(maxLen, sec.len + d)); lenOut.textContent = String(sec.len); };
      body.append(
        h('p', { class: 'sheet-label' }, 'Nom'), input,
        h('div', { class: 'chips-wrap' }, SECTION_NAMES.map(n => h('button', { class: 'chip', onclick: () => { input.value = n; } }, n))),
        h('p', { class: 'sheet-label' }, 'Longueur en mesures (le repère seulement : la musique ne bouge pas)'),
        h('div', { class: 'rec-beats' }, h('span', {}, 'Mesures'), h('button', { class: 'icon-btn small', 'aria-label': 'Une mesure de moins', onclick: () => setLen(-1) }, svg(ICONS.minus)), lenOut, h('button', { class: 'icon-btn small', 'aria-label': 'Une mesure de plus', onclick: () => setLen(1) }, svg(ICONS.plus))),
        h('p', { class: 'sheet-label' }, 'Couleur'),
        h('div', { class: 'colors' }, SECTION_COLORS.map(c => h('button', { class: 'color-dot' + (sec.color === c ? ' on' : ''), style: { background: c }, 'aria-label': 'Couleur', onclick: e => { sec.color = c; body.querySelectorAll('.color-dot').forEach(d => d.classList.toggle('on', d === e.currentTarget)); } }))),
        ...sectionAmbianceFields(sec),
        h('div', { class: 'row-end' },
          h('button', { class: 'btn ghost', onclick: () => { update(pr => { deleteSection(pr.song, id, state.project.bpm, true); }); selSection = null; close(); render(); toast('Repère retiré, la musique est gardée'); } }, 'Retirer le repère'),
          h('button', { class: 'btn primary', onclick: () => { update(pr => { const x = (pr.song.sections || []).find(y => y.id === id); if (x) { x.name = input.value.trim().slice(0, 20) || x.name; x.len = sec.len; x.color = sec.color; if (x.start + x.len > pr.song.bars) pr.song.bars = x.start + x.len; if (Math.abs((sec.ambK ?? 1) - 1) > 1e-3) x.ambK = sec.ambK; else delete x.ambK; if (sec.amb && Object.keys(sec.amb).length) x.amb = sec.amb; else delete x.amb; } }); close(); render(); } }, 'Valider')));
    });
  }
  // 3.19.0 : ambiance par section : intensité de toutes les ambiances de la section et preset propre à une piste
  // (couplet intime, refrain héroïque…) ; le son change en une demi-seconde au début de la section
  function sectionAmbianceFields(sec) {
    sec.amb = JSON.parse(JSON.stringify(sec.amb || {}));
    const k = Number.isFinite(sec.ambK) ? sec.ambK : 1;
    const out = h('output', { class: 'mono tone-val' }, Math.round(k * 100) + ' %');
    const range = h('input', { type: 'range', class: 'range', min: '0', max: '1.5', step: '0.05', value: String(k), 'aria-label': 'Intensité des ambiances de la section' });
    range.addEventListener('input', () => { sec.ambK = +range.value; out.textContent = Math.round(sec.ambK * 100) + ' %'; });
    const rows = song().tracks.filter(t => t.type !== 'audio').map(t => {
      const list = [...userPresets(state.settings, t.inst), ...presetsFor(t.inst)];
      const cur = sec.amb[t.id] ? sec.amb[t.id].preset : '';
      const sel = h('select', { class: 'field', 'aria-label': 'Ambiance de ' + t.name + ' dans la section' },
        h('option', { value: '' }, 'Comme la piste' + (t.presetName ? ' (' + t.presetName + ')' : '')),
        h('option', { value: 'neutre', selected: cur === 'neutre' ? true : null }, 'Neutre (son brut)'),
        ...list.map(p => h('option', { value: p.id, selected: cur === p.id ? true : null }, p.nom + ' · ' + (p.user ? 'Perso' : AMBIANCES[p.amb] || ''))));
      sel.addEventListener('change', () => {
        const v = sel.value;
        if (!v) { delete sec.amb[t.id]; return; }
        if (v === 'neutre') { sec.amb[t.id] = { preset: 'neutre', presetName: 'Neutre', tone: null, ax: null }; return; }
        const p = list.find(x => x.id === v);
        if (p) sec.amb[t.id] = { preset: p.id, presetName: p.nom, tone: isNeutralTone(p.tone) ? null : normalizeTone(p.tone), ax: p.ax ? JSON.parse(JSON.stringify(p.ax)) : null, trim: p.trim || 0 };
      });
      return [h('span', {}, t.name), sel];
    });
    return [
      h('p', { class: 'sheet-label' }, 'Ambiance de la section'),
      h('p', { class: 'sheet-text' }, 'Change l\'ambiance pendant cette section seulement : le son y glisse en une demi-seconde, en lecture comme à l\'export.'),
      h('label', { class: 'tone-row' }, h('span', {}, 'Intensité'), range, out),
      rows.length ? h('div', { class: 'sec-amb' }, ...rows.flat()) : null,
    ];
  }

  // ---------- Sélection de plusieurs pistes ----------
  function trackTap(e, id) {
    if (pressFired) { pressFired = false; return; }
    if (multi || e.ctrlKey || e.metaKey || e.shiftKey) {
      if (!multi) multi = new Set(selTrack ? [selTrack] : []);
      if (multi.has(id)) multi.delete(id); else multi.add(id);
      haptic('select'); render(); return;
    }
    selTrack = id; haptic('select'); patchTracks(); drawBottom();
  }
  // Appui long sur le nom d'une piste : passe en sélection multiple
  function trackPress(e, id) {
    clearTimeout(pressTimer); pressFired = false;
    if (multi || e.button > 0) return;
    pressTimer = setTimeout(() => {
      pressFired = true;
      multi = new Set([id]);
      if (selTrack && selTrack !== id) multi.add(selTrack);
      haptic('success');
      toast('Sélection multiple : touche d\'autres pistes pour les ajouter');
      render();
    }, 480);
  }
  const pickedTracks = () => song().tracks.filter(x => multi && multi.has(x.id));
  const eachPicked = fn => update(pr => pr.song.tracks.forEach(x => { if (multi && multi.has(x.id)) fn(x, pr); }));

  function multiTools(tools) {
    multi = new Set([...multi].filter(id => trackById(id)));
    const list = pickedTracks(), n = list.length;
    const all = song().tracks.length > 0 && song().tracks.every(x => multi.has(x.id));
    tools.append(
      h('span', { class: 'tool-title' }, h('b', {}, n ? `${n} piste${n > 1 ? 's' : ''} sélectionnée${n > 1 ? 's' : ''}` : 'Touche les pistes à sélectionner')),
      h('button', { class: 'btn small', onclick: () => { haptic('select'); multi = new Set(all ? [] : song().tracks.map(x => x.id)); render(); } }, all ? 'Aucune' : 'Toutes'));
    if (n) tools.append(
      h('button', { class: 'btn small' + (list.every(x => x.mute) ? ' on' : ''), onclick: () => { haptic('tap'); const on = list.some(x => !x.mute); eachPicked(x => { x.mute = on; }); } }, 'Muet'),
      h('button', { class: 'btn small' + (list.every(x => x.solo) ? ' on' : ''), onclick: () => { haptic('tap'); const on = list.some(x => !x.solo); eachPicked(x => { x.solo = on; }); } }, 'Solo'),
      h('button', { class: 'btn small', onclick: openMultiSheet }, svg(ICONS.mixer), 'Volume, effets…'),
      h('button', { class: 'btn small', onclick: () => duplicateTracks() }, 'Dupliquer'),
      h('button', { class: 'icon-btn small', 'aria-label': 'Supprimer les pistes sélectionnées', onclick: () => deleteTracks() }, svg(ICONS.trash)));
    tools.append(h('button', { class: 'btn small primary', onclick: () => { multi = null; render(); } }, 'Terminer'));
  }

  function duplicateTracks() {
    const ids = pickedTracks().map(x => x.id);
    const fresh = [];
    update(pr => {
      ids.slice().reverse().forEach(id => {
        // 3.29.35 : même copie que partout (ambiances des sections, gel dégelable) : track-copy.js
        const copy = duplicateTrack(pr.song, id); if (copy) fresh.push(copy.id);
      });
    });
    multi = new Set(fresh);
    toast(`${ids.length} piste${ids.length > 1 ? 's' : ''} dupliquée${ids.length > 1 ? 's' : ''} (les copies sont sélectionnées)`);
    render();
  }

  function deleteTracks() {
    const list = pickedTracks();
    if (!list.length) return;
    if (list.length >= song().tracks.length) { toast('Garde au moins une piste dans le morceau'); return; }
    confirmSheet('Supprimer des pistes', `Supprimer ${list.length} piste${list.length > 1 ? 's' : ''} (${list.map(x => '« ' + x.name + ' »').join(', ')}) et leurs clips ? Tu pourras annuler.`, 'Supprimer', () => {
      const ids = new Set(list.map(x => x.id));
      update(pr => { pr.song.tracks = pr.song.tracks.filter(x => !ids.has(x.id)); });
      if (ids.has(selTrack)) selTrack = song().tracks[0]?.id || null;
      selClip = null; multi = null; render();
    });
  }

  // Réglages communs : volume relatif, stéréo, transposition, couleur, son copié, instrument
  function openMultiSheet() {
    const list0 = pickedTracks();
    if (!list0.length) return;
    sheet(`${list0.length} pistes sélectionnées`, (body, close) => {
      const base = new Map(list0.map(x => [x.id, x.vol ?? 0.8]));
      const scaled = db => { const k = Math.pow(10, db / 20); return id => Math.max(0, Math.min(1.25, Math.round(base.get(id) * k * 100) / 100)); };
      const volOut = h('output', { class: 'mono fx-val' }, '0 dB');
      const vol = h('input', { type: 'range', class: 'range', min: '-12', max: '12', step: '1', value: '0', 'aria-label': 'Volume relatif' });
      vol.addEventListener('input', () => {
        const db = +vol.value, f = scaled(db);
        volOut.textContent = (db > 0 ? '+' : db < 0 ? '−' : '') + Math.abs(db) + ' dB';
        syncBuses({ ...song(), tracks: song().tracks.map(x => base.has(x.id) ? { ...x, vol: f(x.id) } : x) });
      });
      vol.addEventListener('change', () => { const f = scaled(+vol.value); eachPicked(x => { x.vol = f(x.id); }); });
      const transpose = d => {
        let moved = 0;
        eachPicked(x => { if (x.type === 'audio') return; (x.clips || []).forEach(c => (c.notes || []).forEach(nt => { const m = nt.m + d; if (m >= 0 && m <= 127) { nt.m = m; moved++; } })); });
        haptic('tap'); toast(moved ? `${moved} notes transposées de ${d > 0 ? '+' : ''}${d} demi-ton${Math.abs(d) > 1 ? 's' : ''}` : 'Aucune note à transposer');
      };
      const first = list0[0];
      body.append(
        h('p', { class: 'sheet-text' }, list0.map(x => x.name).join(' · ')),
        h('p', { class: 'sheet-label' }, 'Volume de toutes ces pistes'),
        h('label', { class: 'fx-row' }, h('span', {}, 'Plus fort / moins fort'), vol, volOut),
        h('p', { class: 'sheet-label' }, 'Stéréo'),
        h('div', { class: 'row-gap wrap' },
          h('button', { class: 'btn small', onclick: () => { const ids = list0.map(x => x.id), n = ids.length; eachPicked(x => { const i = ids.indexOf(x.id); x.pan = n === 1 ? 0 : Math.round((-0.6 + 1.2 * i / (n - 1)) * 100) / 100; }); toast('Pistes étalées de gauche à droite'); } }, 'Étaler de gauche à droite'),
          h('button', { class: 'btn small', onclick: () => { eachPicked(x => { x.pan = 0; }); toast('Pistes au centre'); } }, 'Tout au centre')),
        h('p', { class: 'sheet-label' }, 'Transposer toutes les notes'),
        h('div', { class: 'row-gap wrap' }, [[-12, '− octave'], [-1, '− ½ ton'], [1, '+ ½ ton'], [12, '+ octave']].map(([d, l]) => h('button', { class: 'btn small', onclick: () => transpose(d) }, l))),
        h('p', { class: 'sheet-label' }, 'Couleur'),
        h('div', { class: 'colors' }, COLORS.map(c => h('button', { class: 'color-dot', style: { background: c }, 'aria-label': 'Couleur', onclick: () => { eachPicked(x => { x.color = c; }); haptic('select'); } }))),
        h('p', { class: 'sheet-label' }, 'Son commun'),
        list0.length > 1 ? h('button', { class: 'btn wide', onclick: () => {
          const src = trackById(first.id); if (!src) return;
          const keep = JSON.parse(JSON.stringify({ tone: src.tone, preset: src.preset, presetName: src.presetName, ax: src.ax ?? null, int: Number.isFinite(src.int) ? src.int : 1, trim: Number.isFinite(src.trim) ? src.trim : 0, fx: src.fx || [], modMode: src.modMode }));
          eachPicked(x => {
            if (x.id === src.id) return;
            Object.assign(x, JSON.parse(JSON.stringify(keep)));
            if (src.ax === undefined) { delete x.ax; if (!Number.isFinite(src.trim)) delete x.trim; }
            // 3.19.0 : signature et recalage du preset pris pour l'instrument de chaque piste (doublures, scène, volume)
            const P = x.type !== 'audio' && src.ax !== undefined && src.preset ? presetsFor(x.inst).find(p => p.id === src.preset) : null;
            if (P) { x.ax = P.ax ? JSON.parse(JSON.stringify(P.ax)) : null; x.trim = P.trim || 0; }
            (x.fx || []).forEach(f => { f.id = uid('fx'); });
          });
          toast(`Ambiance et effets de « ${src.name} » copiés`, 'gold');
        } }, svg(ICONS.fx), `Copier l'ambiance et les effets de « ${first.name} » sur les autres`) : null,
        h('button', { class: 'btn wide', onclick: () => {
          const audio = list0.some(x => x.type === 'audio');
          pickInstrument('Instrument des pistes sélectionnées', id => { eachPicked((x, pr) => { if (x.type === 'audio') return; if (x.name === inst(x.inst).nom) x.name = inst(id).nom; x.inst = id; x.variant = null; applyTrackDefaults(x); refreshAmbiance(x, pr.song); }); if (audio) toast('Les pistes audio gardent leur son'); close(); });
        } }, svg(ICONS.piano), 'Changer l\'instrument de toutes'),
        h('p', { class: 'sheet-label' }, 'Exporter'),
        h('button', { class: 'btn wide', onclick: () => { close(); exportStems(list0.map(x => x.id)); } }, svg(ICONS.wave), `Exporter ces ${list0.length} pistes en WAV séparés`),
        h('div', { class: 'row-end' }, h('button', { class: 'btn primary', onclick: close }, 'OK')));
    });
  }

  function openTrackSheet(trackId) {
    const t = trackById(trackId);
    if (!t) return;
    sheet('Piste « ' + t.name + ' »', (body, close) => {
      const draw = () => {
        const tr = trackById(trackId);
        if (!tr) { close(); return; }
        const I = inst(tr.inst);
        const name = h('input', { id: 'track-name', class: 'field', type: 'text', maxlength: '24', value: tr.name, 'aria-label': 'Nom de la piste' });
        name.addEventListener('change', () => update(pr => { pr.song.tracks.find(x => x.id === trackId).name = name.value.trim() || I.nom; }));
        const vars = variantsOf(I);
        body.innerHTML = '';
        body.append(
          h('p', { class: 'sheet-label' }, 'Nom'), name,
          h('p', { class: 'sheet-label' }, tr.type==='audio'?'Piste audio · fichiers originaux conservés':'Instrument'),
          tr.type!=='audio'?h('div', { class: 'row-gap wrap' },
            h('button', { class: 'inst-pick fam-' + I.fam, onclick: () => pickInstrument('Instrument de la piste', id => { update(pr => { const x = pr.song.tracks.find(y => y.id === trackId); const old = inst(x.inst).nom; if (x.name === old) x.name = inst(id).nom; x.inst = id; x.variant = null; applyTrackDefaults(x); refreshAmbiance(x, pr.song); }); draw(); }, { current: tr.inst }) }, h('span', { class: 'fam-dot' }), I.nom),
            I.pack && !I.missing && !I.stack ? h('button', { class: 'btn small', onclick: () => openBankConfig(I.id, () => draw()) }, 'Régler la banque') : null,
            I.retired && inst(I.retired) ? h('button', { class: 'btn small primary', title: 'Cet instrument à quelques notes a été remplacé par une version complète', onclick: () => { update(pr => { const x = pr.song.tracks.find(y => y.id === trackId); if (x.name === I.nom) x.name = inst(I.retired).nom; x.inst = I.retired; x.variant = null; refreshAmbiance(x, pr.song); }); toast('Piste passée à « ' + inst(I.retired).nom + ' »'); draw(); } }, 'Passer à « ' + inst(I.retired).nom + ' »') : null,
            h('button', { class: 'btn small', onclick: () => previewInstrument(I) }, svg(ICONS.play), 'Écouter'),
            /* 3.29.39 : écoute A/B déjà écrite (compare-ui.js) mais jamais proposée */
            I.missing ? null : h('button', { class: 'btn small', title: 'Même passage : A l’instrument seul, B dans le morceau, au même volume', onclick: () => { close(); openCompare(trackId); } }, 'Comparer A/B')):null,
          tr.type!=='audio'&&vars.length > 1 ? h('p', { class: 'sheet-label' }, 'Variante de son') : null,
          tr.type!=='audio'&&vars.length > 1 ? h('div', { class: 'snd-vars' }, vars.map(v => h('button', {
            class: 'snd-var' + ((tr.variant || vars[0].id) === v.id ? ' on' : ''),
            onclick: () => { haptic('select'); update(pr => { pr.song.tracks.find(x => x.id === trackId).variant = v.id; }); draw(); },
          }, v.nom))) : null,
          tr.type!=='audio' ? instrumentControls(tr, I) : null,
          tr.type!=='audio' ? bankArtsBlock(tr, I, () => draw()) : null,
          melodyFocusBlock(trackId, () => draw()),
          tr.type!=='audio' && !I.hits && !I.drum ? h('p', { class: 'sheet-label' }, 'Jeu lié (legato)') : null,
          tr.type!=='audio' && !I.hits && !I.drum ? seg([{ value: '', label: 'Détaché' }, { value: 'leg', label: 'Lié' }, { value: 'port', label: 'Portamento' }], tr.legato || '', v => { update(pr => { const x = pr.song.tracks.find(y => y.id === trackId); if (v) x.legato = v; else delete x.legato; }); draw(); }) : null,
          tr.type!=='audio' && !I.hits && !I.drum ? h('p', { class: 'fine' }, tr.legato === 'port' ? 'Les notes qui s\'enchaînent sans silence glissent nettement de l\'une à l\'autre, comme un violoniste ou un chanteur expressif : le glissé part avant le temps et se pose dessus. La vélocité règle sa vitesse (douce = lent, forte = vif). Au clavier, garde la note précédente enfoncée.' : tr.legato === 'leg' ? 'Les notes qui s\'enchaînent sans silence sont liées : pas de nouveau coup d\'archet ni de nouvelle attaque, un glissé très bref. La vélocité règle sa vitesse (douce = plus lent). Une note répétée change juste d\'archet. Les accords restent joués normalement.' : 'Chaque note est rejouée avec son attaque. Choisis « Lié » pour une mélodie chantante (cordes, bois, cuivres, voix).') : null,
          tr.type!=='audio' && !I.hits && !I.drum ? h('p', { class: 'sheet-label' }, 'Jeu expressif') : null,
          tr.type!=='audio' && !I.hits && !I.drum ? seg([{ value: 'on', label: 'Naturel' }, { value: 'off', label: 'Neutre' }], expressive(tr) ? 'on' : 'off', v => { update(pr => { const x = pr.song.tracks.find(y => y.id === trackId); x.expr = v === 'on'; }); draw(); }) : null,
          tr.type!=='audio' && !I.hits && !I.drum ? h('p', { class: 'fine' }, expressive(tr) ? 'Comme un musicien : chaque phrase monte vers son sommet puis s\'apaise, les notes longues s\'épanouissent, la dernière s\'éteint doucement, et un vibrato vivant arrive sur les notes tenues. Le timbre suit la nuance : rond et voilé en p, riche et brillant en f (beaucoup plus pour les cuivres). Activé d\'office pour les cordes, bois, cuivres et voix ; tes notes et vélocités restent la base.' : 'Chaque note est jouée exactement à la vélocité écrite, sans courbe de phrase ni vibrato ajouté.') : null,
          tr.type!=='audio' && tr.legato && I.fam === 'cordes' && (!tr.variant || tr.variant === 'ensemble') ? h('p', { class: 'fine' }, 'Conseil : la variante « Chambre » (vraies cordes enregistrées) donne un legato plus naturel que « Ensemble ».') : null,
          tr.type!=='audio' ? h('p', { class: 'sheet-label' }, 'Ambiance du son') : null,
          tr.type!=='audio' ? h('button', { class: 'btn amb-open', onclick: () => { close(); openTonePanel(trackId); } }, svg(ICONS.fx), presetLabel(tr) || 'Choisir une ambiance (presets)') : null,
          h('button', { class: 'btn amb-open', onclick: () => { close(); openFxRackSheet({ trackId }); } }, svg(ICONS.mixer), fxCount(tr) ? `Effets de la piste (${fxCount(tr)})` : 'Ajouter des effets : delay, écho, chorus…'),
          tr.freeze?h('button',{class:'btn primary',onclick:()=>{stopSong();update(pr=>{const i=pr.song.tracks.findIndex(x=>x.id===trackId);pr.song.tracks[i]=thawTrack(pr.song.tracks[i]);});draw();toast('Notes et réglages de la piste restaurés');}},'Dégeler — retrouver les notes et effets initiaux'):
          tr.type!=='audio'?h('button',{class:'btn primary',onclick:async()=>{close();stopSong();try{toast('Gel de la piste en cours…');const before=JSON.stringify(trackById(trackId)),stamp=JSON.stringify([state.project.bpm,song().tempo||[],song().meter||'4/4']),frozen=await freezeTrack(song(),trackId,state.project.bpm);if(before!==JSON.stringify(trackById(trackId))||stamp!==JSON.stringify([state.project.bpm,song().tempo||[],song().meter||'4/4']))throw Error('La piste a changé pendant le rendu : aucun remplacement effectué');update(pr=>{const i=pr.song.tracks.findIndex(x=>x.id===trackId);pr.song.tracks[i]=frozen;pr.song.bars=Math.max(pr.song.bars,Math.ceil(Math.max(...frozen.clips.map(c=>c.start+c.len))/BEATS_PER_BAR));});toast('Piste gelée en Float32 ; notes et réglages conservés');}catch(e){toast(e.message);}}},'Geler les notes et effets — alléger le calcul'):null,
          tr.freeze?h('p',{class:'fine'},'Le gel conserve une copie des notes et effets initiaux. Dégeler les restaure ; un changement de tempo dégèle la piste. Le gel utilise du stockage audio supplémentaire.'):null,
          h('p', { class: 'sheet-label' }, 'Couleur'),
          h('div', { class: 'colors' }, COLORS.map(c => h('button', { class: 'color-dot' + (tr.color === c ? ' on' : ''), style: { background: c }, 'aria-label': 'Couleur', onclick: () => { update(pr => { pr.song.tracks.find(x => x.id === trackId).color = c; }); draw(); } }))),
          h('div', { class: 'col-gap top' },
            tr.type!=='audio'?h('button', { class: 'btn', onclick: () => { close(); openRhythm(trackId, Math.floor(cursor / BEATS_PER_BAR)); } }, svg(ICONS.metro), 'Créer un rythme (grille, styles)'):null,
            tr.type!=='audio'?h('button', { class: 'btn', onclick: () => { close(); openGenerate(trackId); } }, svg(ICONS.wand), 'Générer depuis la piste d\'accords'):h('button',{class:'btn',onclick:()=>{close();importAudio(trackId);}},'Ajouter un son sur cette piste'),
            h('button', { class: 'btn', onclick: () => { update(pr => { duplicateTrack(pr.song, trackId); }); close(); } }, 'Dupliquer la piste'),
            song().tracks.length > 1 ? h('button', { class: 'btn', onclick: () => { close(); multi = new Set([trackId]); toast('Touche d\'autres pistes pour les ajouter'); render(); } }, '☑ Sélectionner plusieurs pistes') : null,
            h('div', { class: 'row-gap' },
              h('button', { class: 'btn small', onclick: () => moveTrack(trackId, -1) }, 'Monter'),
              h('button', { class: 'btn small', onclick: () => moveTrack(trackId, 1) }, 'Descendre')),
            h('button', { class: 'btn ghost danger', onclick: () => { close(); confirmSheet('Supprimer la piste', `Supprimer « ${tr.name} » et ses clips ? Tu pourras annuler.`, 'Supprimer', () => { update(pr => { pr.song.tracks = pr.song.tracks.filter(x => x.id !== trackId); }); if (selTrack === trackId) selTrack = song().tracks[0] && song().tracks[0].id; }); } }, svg(ICONS.trash), 'Supprimer la piste')));
        const mark=tr.type!=='audio'&&sampleMeta(I.sample)?.mark;
        if(mark&&!tr.freeze){const values=markControls(tr.external||{},mark),box=h('div',{class:'col-gap top'});box.append(h('p',{class:'sheet-label'},'Violin Experiments'),h('p',{class:'fine'},'Experimental / roue CC1 : mélange Naturel ↔ Expérimental. Expression / CC11 : volume. Convolution : IR originale ; réverbération : adaptation Pupitre.'));
         { // 3.26.15 : préréglages Violin Experiments (fournis et les tiens)
          const chipsV=h('div',{class:'inst-presets'}),same=p=>MARK_KEYS.every(k=>Math.abs((p[k]??0)-values[k])<(k==='filterHz'?20:.005));
          const applyV=p=>{updateQuiet(pr=>{const x=pr.song.tracks.find(t=>t.id===trackId);if(x)x.external={...(x.external||{}),...p};});saveState();syncBuses(song());setBusMod(trackId,p.mix,'nuance');if(trackId===selTrack){modLive[trackId]=p.mix;keyboardEl?.setMod?.(p.mix);}haptic('select');draw();};
          const orig={mix:mark.initialMix??0,roomMix:mark.roomMix??.25,reverb:mark.reverb??.07,filterHz:mark.filterHz??22000};
          chipsV.append(h('button',{class:'chip'+(same(orig)?' on':''),onclick:()=>applyV(orig)},'Origine'));
          for(const p of MARK_PRESETS)chipsV.append(h('button',{class:'chip'+(same(p.v)?' on':''),title:p.text,onclick:()=>applyV(p.v)},p.name));
          for(const p of markUserPresets(state.settings))chipsV.append(h('span',{class:'inst-preset'},h('button',{class:'chip mine'+(same(p.v)?' on':''),onclick:()=>applyV(p.v)},'★ '+p.name),h('button',{class:'icon-btn small','aria-label':'Supprimer le préréglage '+p.name,onclick:()=>{updateSettings(x=>deleteMarkPreset(x,p.name));draw();}},'×')));
          const nm=h('input',{class:'field small',type:'text',maxlength:'32',placeholder:'Nom de mon réglage','aria-label':'Nom du préréglage'});
          chipsV.append(h('span',{class:'inst-preset-save'},nm,h('button',{class:'btn small',onclick:()=>{const n=nm.value.trim();if(!n){nm.focus();return;}updateSettings(x=>saveMarkPreset(x,n,markControls(song().tracks.find(t=>t.id===trackId)?.external||{},mark)));toast('Préréglage « '+n+' » enregistré');draw();}},'Enregistrer')));
          const act=MARK_PRESETS.find(p=>same(p.v));if(act)chipsV.append(h('p',{class:'fine'},act.text));
          box.append(chipsV);
         }
         for(const [key,label,min,max,step]of [['mix','Experimental',0,1,.01],['roomMix','Pièce · convolution',0,1,.01],['reverb','Réverbération Mark',0,1,.01],['filterHz','Filtre Mark (Hz)',20,22000,10]]){const input=h('input',{class:'field',type:'range',min,max,step,value:values[key],'aria-label':label}),value=h('span',{class:'fine'},key==='filterHz'?Math.round(values[key])+' Hz':Math.round(values[key]*100)+' %');input.oninput=()=>{const v=+input.value;value.textContent=key==='filterHz'?Math.round(v)+' Hz':Math.round(v*100)+' %';updateQuiet(pr=>{const x=pr.song.tracks.find(t=>t.id===trackId);if(x)x.external={...(x.external||{}),[key]:v};});syncBuses(song());if(key==='mix'){setBusMod(trackId,v,'nuance');if(trackId===selTrack){modLive[trackId]=v;keyboardEl?.setMod?.(v);}};};box.append(h('label',{class:'external-field'},h('span',{},label),input,value));}
         body.prepend(box);
        }
        // les éléments absents (null) ne doivent pas s'afficher en toutes lettres
        [...body.childNodes].forEach(n => { if (n.nodeType === 3 && (n.textContent === 'null' || n.textContent === 'false')) n.remove(); });
      };
      draw();
    });
  }

  function moveTrack(id, d) {
    update(pr => {
      const i = pr.song.tracks.findIndex(x => x.id === id);
      const j = i + d;
      if (j < 0 || j >= pr.song.tracks.length) return;
      const [t] = pr.song.tracks.splice(i, 1);
      pr.song.tracks.splice(j, 0, t);
    });
  }

  function openRhythm(trackId, startBar = 0, bars = 0) {
    if (transport.playing) stopSong();
    const sb = Math.max(0, Math.min(song().bars - 1, startBar));
    openRhythmSheet({ trackId, startBar: sb, bars: bars || Math.min(4, Math.max(1, song().bars - sb)) });
  }

  function openGenerate(trackId) {
    const t = trackById(trackId);
    if (!song().chords.length) { toast('Écris d\'abord des accords dans la ligne « Accords »'); return; }
    sheet('Générer pour « ' + t.name + ' »', (body, close) => {
      body.append(h('p', { class: 'sheet-text' }, 'Crée un clip qui suit la piste d\'accords, dans le style choisi. Il remplace ce qui se trouvait au même endroit sur cette piste. Tu pourras le retoucher dans le piano roll.'));
      STYLES.forEach(st => body.append(h('button', {
        class: 'gen-opt', onclick: () => {
          let n = 0;
          update(pr => { n = generateFromChords(pr.song, state.project.keyId, pr.song.tracks.find(x => x.id === trackId), st.id); });
          close(); haptic('success'); toast(n ? `${st.nom} sur ${n} mesures` : 'Aucun accord à suivre', n ? 'gold' : '');
        },
      }, h('b', {}, st.nom), h('span', {}, st.aide))));
      body.append(h('button', { class: 'gen-opt', onclick: () => { close(); openRhythm(trackId, Math.floor(cursor / BEATS_PER_BAR)); } }, h('b', {}, 'Rythme sur mesure…'), h('span', {}, 'Choisis ou dessine un rythme (rock, valse, bossa, galop…) : l\'instrument joue les accords sur ce rythme')));
    });
  }

  // ---------- Piste d'accords ----------
  // Fait entendre un accord (instrument de la piste choisie, sinon piano)
  function previewChord(entry) {
    try {
      const ch = resolveChord(entry, getKey(state.project.keyId));
      if (!ch) return;
      const t = trackById(selTrack);
      const id = t && t.type !== 'audio' && !inst(t.inst).hits ? t.inst : 'piano';
      const base = 48 + ((ch.bassPc ?? ch.rootPc) + 12 - 0) % 12;
      ensureAudio();
      const notes = [base, ...ch.pcs.map(p => { let m = 60 + p; while (m <= base) m += 12; return m; })];
      notes.forEach((m, i) => playNote(id, m, 0, 1.2, 0.6, t ? { bus: t.id, variant: t.variant || undefined } : {}));
    } catch (e) { /* aperçu facultatif */ }
  }

  // Explication simple des couleurs et symboles de la piste d'accords
  function openChordHelp() {
    const key = getKey(state.project.keyId), view = scaleView();
    sheet('Comprendre les accords', body => {
      const chip = (fn, nom, aide) => h('div', { class: 'help-row' }, h('span', { class: 'help-chip fn-' + fn }, nom), h('span', {}, aide));
      body.append(
        h('p', { class: 'sheet-text' }, 'Un accord, c\'est plusieurs notes jouées ensemble. La ligne « Accords » donne la couleur harmonique de chaque mesure : le piano roll éclaire les notes qui vont bien avec, et les générateurs s\'en servent pour écrire l\'accompagnement.'),
        h('p', { class: 'sheet-label' }, 'Les couleurs : le rôle de l\'accord'),
        chip('T', 'Repos', 'Stable, comme à la maison. On peut commencer et finir dessus.'),
        chip('S', 'Préparation', 'On s\'éloigne un peu : le morceau avance.'),
        chip('D', 'Tension', 'Ça appelle une suite : l\'oreille attend le retour au repos.'),
        chip('X', 'Couleur', 'Accord propre à ta gamme spéciale (orientale, japonaise…), hors des accords habituels.'),
        h('p', { class: 'sheet-label' }, 'Les symboles'),
        h('div', { class: 'help-row' }, h('span', { class: 'help-chip' }, 'Lam'), h('span', {}, 'Le nom de l\'accord : la note de base, puis « m » s\'il est mineur (plus sombre). Sans « m », il est majeur (plus lumineux).')),
        h('div', { class: 'help-row' }, h('span', { class: 'help-chip mono' }, 'I · iv · V'), h('span', {}, 'La place de l\'accord dans la gamme (chiffres romains). Majuscule = majeur, minuscule = mineur. Visible quand le Guide est désactivé.')),
        h('div', { class: 'help-row' }, h('span', { class: 'help-chip out' }, '≠'), h('span', {}, `Cet accord contient des notes qui ne sont pas dans ta gamme${view.id !== 'key' ? ' « ' + view.scale.nom + ' »' : ''}. Ce n'est pas interdit : ça crée un frottement voulu.`)),
        h('div', { class: 'help-row' }, h('span', { class: 'help-chip' }, '+'), h('span', {}, 'Mesure sans accord : touche-la pour en choisir un.')),
        h('p', { class: 'sheet-label' }, 'Pour démarrer'),
        h('p', { class: 'sheet-text' }, `Une suite qui marche toujours : Repos → Préparation → Tension → Repos. En ${keyShort(key)}, par exemple ${chordsOf(key).filter(c => !c.harmonic).filter((c, i) => [0, 3, 4, 0].includes(c.deg)).map(c => c.name).join(' → ')}. Touche une mesure, puis « Écrire une suite à partir d'ici » pour en essayer d'autres.`),
        h('p', { class: 'fine' }, 'La gamme se choisit en touchant le nom de la tonalité, à côté de « Accords ». Avec une gamme spéciale, la fenêtre d\'accord propose en premier les accords construits sur cette gamme.'));
    });
  }

  function openChordSheet(bar) {
    const key = getKey(state.project.keyId);
    const s = song();
    const ids = [];
    for (let b = 0; b <= Math.max(bar, ...s.chords.map(c => c.bar)); b++) { const c = s.chords.find(x => x.bar === b); ids.push(c ? c.id : (ids[ids.length - 1] || chordsOf(key)[0].id)); }
    const scope=trackById(selTrack);
    const melody=songEvents({...s,tracks:scope?[scope]:s.tracks.filter(t=>!inst(t.inst).drum)},{from:bar*meterOf(s).beats,to:(bar+1)*meterOf(s).beats}).map(e=>({s:e.beat*2,l:e.dur*2,m:e.midi}));
    const ranked = suggestChords(key, ids, bar, melody, meterGrid(s)).slice(0, 3).map(r => r.chord.id);
    const sv = scaleView();
    const scaleInfo = { custom: sv.id !== 'key', pcs: [...sv.pcs], nom: sv.scale.nom, list: sv.id !== 'key' ? scaleChords(key, [...sv.pcs], sv.root) : [] };
    sheet(`Accord de la mesure ${bar + 1}`, (body, close) => {
      let extension=s.chords.find(c=>c.bar===bar)?.ext||'';
      let inversion=s.chords.find(c=>c.bar===bar)?.inv||0;
      const pick = id => { haptic('select'); if (id) previewChord({ id, ext: extension, inv: inversion }); update(pr => { pr.song.chords = pr.song.chords.filter(c => c.bar !== bar); if (id) pr.song.chords.push({ bar, id, ext:extension, inv:inversion }); pr.song.chords.sort((a, b) => a.bar - b.bar); }); close(); };
      body.append(h('p', { class: 'sheet-text' }, 'Un accord est un groupe de notes jouées ensemble. Touche un pavé : tu l\'entends, et il guide l\'accompagnement. L\'étoile ★ marque l\'accord qui va le mieux avec ta mélodie. Couleur du pavé : bleu = repos, vert = préparation, rouge = tension.'),
        ...(scaleInfo.custom && scaleInfo.list.length ? [
          h('p', { class: 'sheet-label' }, `Accords de ta gamme « ${scaleInfo.nom} »`),
          h('p', { class: 'fine' }, 'Toutes leurs notes sont dans la gamme : ils sonnent toujours juste avec une mélodie écrite dans cette gamme.'),
          h('div', { class: 'pads' }, scaleInfo.list.map(c => h('button', { class: 'pad fn-' + c.fn + (ranked.includes(c.id) ? ' suggest' : ''), onclick: () => pick(c.id) },
            h('span', { class: 'pad-roman' }, c.name), h('span', { class: 'pad-name' }, c.roman), h('span', { class: 'pad-fn' }, FN_LABEL[c.fn] || '')))),
          h('p', { class: 'sheet-label' }, 'Accords de la tonalité')] : []),
        h('div', { class: 'pads' }, chordsOf(key).map(c => h('button', { class: 'pad fn-' + c.fn + (ranked.includes(c.id) ? ' suggest' + (ranked[0] === c.id ? ' best' : '') : ''), onclick: () => pick(c.id) },
          ranked.includes(c.id) ? h('span', { class: 'pad-badge' }, ranked[0] === c.id ? '★' : '•') : null,
          h('span', { class: 'pad-roman' }, c.name), h('span', { class: 'pad-name' }, c.roman), h('span', { class: 'pad-fn' }, FN_LABEL[c.fn] || ''),
          scaleInfo.custom && !chordFitsScale(c, scaleInfo.pcs) ? h('span', { class: 'pad-out', title: 'Hors de ta gamme' }, '≠') : null))),
        h('details',{class:'chord-advanced'},h('summary',{},'Enrichir l’accord (facultatif)'),
          h('p',{class:'fine'},'Une couleur ajoute ou remplace des notes. Un renversement change la note la plus grave. Choisis tes options, puis touche l’accord.'),
          seg(EXTENSIONS,extension,v=>{extension=v;body.querySelectorAll('.chord-advanced .seg').item(0).querySelectorAll('.seg-btn').forEach((b,i)=>{b.classList.toggle('on',EXTENSIONS[i].value===v);b.setAttribute('aria-checked',String(EXTENSIONS[i].value===v));});},'small'),
          seg([{value:0,label:'Basse normale'},{value:1,label:'1er renversement'},{value:2,label:'2e renversement'}],inversion,v=>{inversion=v;body.querySelectorAll('.chord-advanced .seg').item(1).querySelectorAll('.seg-btn').forEach((b,i)=>{b.classList.toggle('on',i===v);b.setAttribute('aria-checked',String(i===v));});},'small')),
        h('div', { class: 'row-end' },
          h('button', { class: 'btn ghost', onclick: () => pick(null) }, 'Pas d\'accord ici'),
          h('button', { class: 'btn', onclick: () => { close(); fillProgression(bar); } }, 'Écrire une suite à partir d\'ici')));
    });
  }

  function fillProgression(bar) {
    const key = getKey(state.project.keyId);
    const minor = key.mode === 'min';
    const RECIPES = minor
      ? [['Épique', ['i', 'VI', 'III', 'VII']], ['Dramatique', ['i', 'iv', 'V', 'i']], ['Descente', ['i', 'VII', 'VI', 'V']], ['Quête', ['i', 'III', 'VII', 'iv']]]
      : [['Pop', ['I', 'V', 'vi', 'IV']], ['Classique', ['I', 'IV', 'V', 'I']], ['Rêverie', ['I', 'iii', 'vi', 'IV']], ['Pachelbel', ['I', 'V', 'vi', 'iii', 'IV', 'I', 'IV', 'V']]];
    sheet('Écrire une suite d\'accords', (body, close) => {
      body.append(h('p', { class: 'sheet-text' }, `À partir de la mesure ${bar + 1}, une mesure par accord.`));
      RECIPES.forEach(([nom, ids]) => body.append(h('button', {
        class: 'gen-opt', onclick: () => {
          update(pr => {
            ids.forEach((id, i) => { pr.song.chords = pr.song.chords.filter(c => c.bar !== bar + i); pr.song.chords.push({ bar: bar + i, id }); });
            pr.song.chords.sort((a, b) => a.bar - b.bar);
            if (bar + ids.length > pr.song.bars) pr.song.bars = bar + ids.length;
          });
          close(); haptic('success');
        },
      }, h('b', {}, nom), h('span', { class: 'mono' }, ids.join(' – ')))));
    });
  }

  // ---------- Menu du morceau ----------
  // ---------- Tempo, mesure et changements de tempo ----------
  function openTempoSheet() {
    haptic('tap');
    sheet('Tempo et mesure', (body, close) => {
      // 3.16 : taper le tempo (moyenne des derniers écarts) et termes italiens de la partition
      let taps = [];
      const TERMS = [['Grave', 40], ['Largo', 50], ['Adagio', 66], ['Andante', 80], ['Moderato', 100], ['Allegretto', 112], ['Allegro', 132], ['Vivace', 152], ['Presto', 176]];
      const termOf = b => TERMS.reduce((best, x) => Math.abs(x[1] - b) < Math.abs(best[1] - b) ? x : best)[0];
      const setBpmTo = v => { const d = Math.round(Math.max(40, Math.min(200, v))) - state.project.bpm; if (d) bpm(d); };
      const tap = () => {
        const now = performance.now();
        if (taps.length && now - taps[taps.length - 1] > 2000) taps = [];
        taps.push(now); if (taps.length > 8) taps.shift();
        haptic('tap');
        if (taps.length >= 3) { const gaps = taps.slice(1).map((t, i) => t - taps[i]); setBpmTo(60000 / (gaps.reduce((a, b) => a + b, 0) / gaps.length)); }
        draw();
      };
      const draw = () => {
        body.innerHTML = '';
        const s = song(), m = meterOf(s);
        const cursorBar = Math.max(1, Math.floor(cursor / BEATS_PER_BAR));
        const changes = (s.tempo || []).filter(x => !x.drawn && !x.breath).sort((a, b) => a.bar - b.bar);
        const setTempo = fn => { update(pr => { pr.song.tempo = (pr.song.tempo || []).map(x => ({ ...x })); fn(pr.song.tempo, pr); pr.song.tempo = pr.song.tempo.filter(x => x.bar > 0 && x.bar < pr.song.bars).sort((a, b) => a.bar - b.bar).filter((x, i, arr) => !i || arr[i - 1].bar !== x.bar); if (!pr.song.tempo.length) delete pr.song.tempo; }); draw(); };
        body.append(
          h('p', { class: 'sheet-label' }, 'Mesure'),
          seg(METERS.map(x => ({ value: x.id, label: x.id })), m.id, id => {
            if (id === m.id) return;
            update(pr => {
              if (id === '4/4') delete pr.song.meter; else pr.song.meter = id;
              const B = METERS.find(x => x.id === id).beats;
              const used = Math.max(0, ...pr.song.tracks.flatMap(t => t.clips.map(c => c.start + c.len)));
              pr.song.bars = Math.min(512, Math.max(pr.song.bars, Math.ceil(used / B)));
            });
            haptic('select'); draw();
          }),
          h('p', { class: 'fine' }, m.aide + '. Les notes restent à leur place ; les accords et les sections suivent les nouvelles mesures : choisis la mesure au début de ton morceau.'),
          h('p', { class: 'sheet-label' }, 'Tempo de départ'),
          h('div', { class: 'row-gap' },
            h('button', { class: 'btn small', onclick: () => { bpm(-5); draw(); } }, '−5'),
            h('button', { class: 'icon-btn small', 'aria-label': 'Ralentir', onclick: () => { bpm(-1); draw(); } }, svg(ICONS.minus)),
            h('b', { class: 'mono tempo-big' }, `♩ = ${state.project.bpm}`),
            h('button', { class: 'icon-btn small', 'aria-label': 'Accélérer', onclick: () => { bpm(1); draw(); } }, svg(ICONS.plus)),
            h('button', { class: 'btn small', onclick: () => { bpm(5); draw(); } }, '+5'),
            h('button', { class: 'btn small primary tap-tempo', onclick: tap }, taps.length && performance.now() - taps[taps.length - 1] < 2000 ? `Tape encore… (${taps.length})` : 'Taper le tempo')),
          h('p', { class: 'fine' }, `${termOf(state.project.bpm)} — tape au moins 3 fois en rythme sur « Taper le tempo », ou choisis une indication :`),
          h('div', { class: 'row-gap wrap tempo-terms' }, TERMS.map(([nom, v]) => h('button', { class: 'chip' + (termOf(state.project.bpm) === nom ? ' on' : ''), onclick: () => { setBpmTo(v); draw(); } }, `${nom} · ${v}`))),
          h('p', { class: 'sheet-label' }, 'Changements de tempo'),
          h('p', { class: 'fine' }, changes.length ? 'Chaque changement part du début de sa mesure. « Progressif » y arrive en douceur depuis le changement précédent : rallentando (rit.) pour ralentir, accelerando (accel.) pour accélérer.' : 'Aucun : le morceau garde le même tempo du début à la fin. Ajoute un changement pour un final qui ralentit ou une partie plus rapide.'));
        const pts = tempoPoints(s, state.project.bpm);
        changes.forEach((c, i) => {
          const prevBpm = tempoAt(pts, c.bar * BEATS_PER_BAR - 0.01);
          const kind = c.ramp ? (c.bpm < prevBpm ? 'rit.' : c.bpm > prevBpm ? 'accel.' : '') : '';
          const edit = fn => setTempo(list => { const x = list.find(y => y.bar === c.bar); if (x) fn(x, list); });
          body.append(h('div', { class: 'tempo-row' },
            h('span', { class: 'tempo-bar' }, 'Mesure ', h('b', {}, String(c.bar + 1))),
            h('button', { class: 'icon-btn small', 'aria-label': 'Mesure précédente', disabled: c.bar <= 1 ? true : null, onclick: () => edit(x => { x.bar = Math.max(1, x.bar - 1); }) }, svg(ICONS.minus)),
            h('button', { class: 'icon-btn small', 'aria-label': 'Mesure suivante', onclick: () => edit(x => { x.bar = Math.min(s.bars - 1, x.bar + 1); }) }, svg(ICONS.plus)),
            h('span', { class: 'tempo-sep' }),
            h('button', { class: 'btn small', onclick: () => edit(x => { x.bpm = Math.max(30, x.bpm - 5); }) }, '−5'),
            h('b', { class: 'mono' }, `♩ ${c.bpm}`),
            h('button', { class: 'btn small', onclick: () => edit(x => { x.bpm = Math.min(240, x.bpm + 5); }) }, '+5'),
            h('button', { class: 'chip' + (c.ramp ? ' on' : ''), 'aria-pressed': String(!!c.ramp), onclick: () => edit(x => { x.ramp = !x.ramp; }) }, c.ramp ? 'Progressif' : 'D\'un coup'),
            h('small', { class: 'tempo-kind' }, kind),
            h('button', { class: 'icon-btn small', 'aria-label': 'Supprimer ce changement', onclick: () => setTempo(list => { const k = list.findIndex(y => y.bar === c.bar); if (k >= 0) list.splice(k, 1); }) }, svg(ICONS.trash))));
        });
        const lastUsed = Math.max(0, ...s.tracks.flatMap(t => t.clips.map(c => c.start + c.len)));
        const endBar = Math.max(2, Math.ceil(lastUsed / BEATS_PER_BAR));
        body.append(h('div', { class: 'row-gap wrap top' },
          h('button', { class: 'btn', onclick: () => setTempo(list => { const at = Math.min(s.bars - 1, cursorBar); if (!list.some(x => x.bar === at)) list.push({ bar: at, bpm: Math.round(tempoAt(pts, at * BEATS_PER_BAR)), ramp: false }); }) }, svg(ICONS.plus), `Changement à la mesure ${Math.min(s.bars - 1, cursorBar) + 1}`),
          h('button', { class: 'btn ghost', onclick: () => setTempo((list, pr) => { const at = endBar; if (at >= pr.song.bars) pr.song.bars = at + 1; const k = list.findIndex(x => x.bar === at); const target = Math.round(tempoAt(pts, Math.max(0, at - 2) * BEATS_PER_BAR) * 0.7); if (k >= 0) list.splice(k, 1); list.push({ bar: at, bpm: Math.max(30, target), ramp: true }); if (!list.some(x => x.bar === at - 2) && at - 2 >= 1) list.push({ bar: at - 2, bpm: Math.round(tempoAt(pts, (at - 2) * BEATS_PER_BAR)), ramp: false }); }) }, 'Ralentir à la fin (rit.)')));
        body.append(...tempoCurveSection(draw).filter(Boolean));
        body.append(h('p', { class: 'fine' }, 'Les changements de tempo sont joués, exportés en WAV, en MIDI et dans la partition. Les fichiers audio importés gardent leur vitesse.'));
      };
      draw();
      void close;
    });
  }

  function openMenu() {
    sheet('Morceau', (body, close) => {
      const s = song();
      const titleInput = h('input', { class: 'field', type: 'text', maxlength: '40', value: state.project.name, 'aria-label': 'Nom du morceau' });
      titleInput.addEventListener('change', () => update(pr => { pr.name = titleInput.value.trim() || 'Morceau'; }));
      body.append(
        h('p', { class: 'sheet-label' }, 'Nom du morceau'), titleInput,
        h('p', { class: 'sheet-label' }, 'Longueur'),
        h('div', { class: 'row-gap' },
          h('button', { class: 'icon-btn small', 'aria-label': 'Raccourcir', onclick: () => { update(pr => { const used = Math.max(0, ...pr.song.tracks.flatMap(t => t.clips.map(c => c.start + c.len))); pr.song.bars = Math.max(4, Math.ceil(used / BEATS_PER_BAR), pr.song.bars - 4); pr.song.loop.end = Math.min(pr.song.loop.end, songLength(pr.song)); }); close(); openMenu(); } }, svg(ICONS.minus)),
          h('span', { class: 'mono' }, `${s.bars} mesures`),
          h('button', { class: 'icon-btn small', 'aria-label': 'Allonger', onclick: () => { update(pr => { pr.song.bars = Math.min(256, pr.song.bars + 4); }); close(); openMenu(); } }, svg(ICONS.plus))),
        h('p', { class: 'sheet-label' }, 'Zoom de la timeline'),
        seg([0.5, 0.75, 1, 1.5, 2].map(z => ({ value: z, label: `×${z}`.replace('.', ',') })), s.zoom || 1, z => { update(pr => { pr.song.zoom = z; }); }),
        h('p', { class: 'sheet-label' }, 'Taille des pistes'),
        seg([{value:0,label:'Automatique'},{value:112,label:'Confort'},{value:144,label:'Très grandes'}],state.settings.trackHeight||0,value=>updateSettings(s=>{s.trackHeight=value;})),
        h('div', { class: 'col-gap top' },
          h('button', { class: 'btn primary', onclick: () => { saveToCarnet(state.project.name || 'Morceau'); toast('Version rangée dans le carnet', 'gold'); close(); } }, svg(ICONS.save), 'Enregistrer une version'),
          h('button', { class: 'btn', onclick: () => { close(); window.pupitreNewProject && window.pupitreNewProject(); } }, svg(ICONS.wand), 'Nouveau projet : feuille vierge ou modèle (épique, folk-rock, féerie…)'),
          h('button', { class: 'btn', onclick: () => { close(); window.pupitreOpenSettings && window.pupitreOpenSettings(); } }, svg(ICONS.gear), 'Réglages (son, sortie audio, notes…)'),
          h('button', { class: 'btn', onclick: () => { close(); window.pupitreOpenCarnet && window.pupitreOpenCarnet(); } }, svg(ICONS.book), 'Mes versions enregistrées'),
          h('button', { class: 'btn', onclick: () => { close(); openRecovery(); } }, svg(ICONS.undo), 'Restaurer une sauvegarde de secours'),
          h('button', { class: 'btn', onclick: async () => { close();try{toast('Préparation du projet avec ses sons…');deliver(await bundleBytes(state.project), baseName() + '.pupitre.json', 'application/json');}catch(e){toast(e.message);} } }, svg(ICONS.save), 'Sauvegarder le projet (.pupitre.json)'),
          h('button',{class:'btn',onclick:async()=>{close();try{stopSong();toast('Préparation de l’archive portable…');const blob=await projectArchive(state.project);await saveBlob(blob,baseName()+'.pupitre.zip','application/zip');}catch(e){toast(e.message);}}},'Sauvegarder le projet avec ses médias (.pupitre.zip)'),

          h('button', { class: 'btn', onclick: () => { close(); confirmSheet('Ouvrir un projet', 'Le morceau actuel sera remplacé. Tu pourras annuler.', 'Choisir le projet', importProject); } }, svg(ICONS.book), 'Ouvrir un projet Pupitre'),
          h('button', { class: 'btn', onclick: () => { close(); showScore(null); } }, svg(ICONS.book), 'Voir la partition'),
          h('button', { class: 'btn', onclick: () => { close(); exportMusicXml(); } }, svg(ICONS.export), 'Exporter la partition (MusicXML : MuseScore, Sibelius…)'),
          h('button', { class: 'btn', onclick: () => { close(); exportMidi(); } }, svg(ICONS.export), 'Exporter en MIDI (Cubase)'),
          h('button', { class: 'btn', onclick: () => { close(); openMastering(); } }, svg(ICONS.wand), masteringCount(s) ? `Mastering (${masteringCount(s)} modules)` : 'Mastering : volume final, couleur, largeur'),
          h('button', { class: 'btn', onclick: () => { close(); exportWav(); } }, svg(ICONS.wave), masteringCount(s) ? 'Exporter en WAV (masterisé)' : 'Exporter en WAV'),
          h('button', { class: 'btn', onclick: () => { close(); exportStems(null); } }, svg(ICONS.wave), 'Exporter chaque piste en WAV (pour Cubase)'),
          h('button', { class: 'btn', onclick: () => { close(); importAudio(); } }, svg(ICONS.wave), 'Ajouter un fichier audio'),
          h('button', { class: 'btn', onclick: () => { close(); confirmSheet('Importer un fichier MIDI', 'Le morceau actuel sera remplacé par le fichier (une piste par instrument, tonalité et accords détectés). Tu pourras annuler.', 'Choisir le fichier', importMidi); } }, svg(ICONS.export), 'Importer un fichier MIDI'),
          h('p', { class: 'fine' }, midiDevices().length ? `Clavier MIDI : ${midiDevices().join(', ')}` : 'Branche un clavier MIDI USB (adaptateur OTG) : il joue la piste choisie et enregistre avec ●.'),
          h('button', { class: 'btn ghost', onclick: () => { close(); confirmSheet('Nouveau morceau', 'Une page blanche avec 4 pistes. Enregistre une version d\'abord si tu veux garder celui-ci. Tu pourras annuler.', 'Nouveau morceau', () => { update(pr => { stopSong(); pr.song = emptySong(null); pr.song.chords = []; }); selClip = null; selTrack = song().tracks[0].id; cursor = 0; render(); }); } }, 'Nouveau morceau vide')));
    });
  }

  function showScore(trackId) { haptic('tap'); stopSong(); openScoreView(song(), { trackId, deliver, baseName: baseName() }); }
  function exportMusicXml() {
    try { deliver(new TextEncoder().encode(musicXmlOf(song())), baseName() + '.musicxml', 'application/vnd.recordare.musicxml+xml'); }
    catch (e) { toast(e.message || 'Export impossible'); }
  }

  function baseName() {
    return (state.project.name || 'morceau').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'morceau';
  }

  function openRecovery() {
    sheet('Sauvegardes de secours',(body,close)=>{
      const copies=recoveryCopies();
      body.append(h('p',{class:'sheet-text'},'Les deux copies locales protègent les versions précédentes de ta session. Une restauration reste annulable. Pour garder une composition durablement, utilise le carnet et le projet portable.'));
      if(!copies.length)body.append(h('p',{class:'sheet-text'},'Aucune copie pour le moment. La première apparaît après une sauvegarde du projet.'));
      copies.forEach(copy=>body.append(h('button',{class:'gen-opt',onclick:()=>{close();confirmSheet('Restaurer cette copie',copy.name+' · '+new Date(copy.at).toLocaleString('fr-FR')+'. Les dernières modifications seront remplacées ; tu pourras annuler.','Restaurer',()=>{stopSong();if(restoreRecovery(copy.key)){selClip=null;cursor=0;render();toast('Copie restaurée','gold');}else toast('Cette copie n’est plus disponible');});}},h('b',{},copy.name),h('span',{},new Date(copy.at).toLocaleString('fr-FR')))));
    });
  }

  function deliver(bytes,name,mime){return saveBlob(new Blob([bytes],{type:mime}),name,mime).catch(e=>toast(e.message));}

  // ---------- Export MIDI : tempo, mesure et modes de jeu ----------
  // Keyswitches : une note courte dans le grave, juste avant la note, choisit le mode de jeu dans la banque de sons
  // (Cubase : Expression Map, ou keyswitches de la banque). Ordre fixe, à partir de la note de base choisie.
  const KS_ARTS = ['', 'leg', 'stac', 'spic', 'pizz', 'trem', 'marc', 'accent', 'sfz', 'fp', 'trill', 'pont', 'tasto', 'flutter', 'mute', 'vib'];
  const cubaseName = n => ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][((n % 12) + 12) % 12] + (Math.floor(n / 12) - 2);
  const artName = a => (a ? (ART_INFO[a] || {}).nom || a : 'Normal (tenu, arco)');
  function exportMidi() {
    const s = sourceSongForExport(true);
    if (!s.tracks.some(t => t.type !== 'audio' && t.clips.some(c => c.notes.length))) { toast('Aucune note à exporter'); return; }
    sheet('Exporter en MIDI', (body, close) => {
      let mode = state.settings.midiArts || 'split', base = state.settings.ksBase ?? 24;
      const draw = () => {
        body.innerHTML = '';
        body.append(
          h('p', { class: 'sheet-text' }, `Mesure ${meterOf(s).id}, tempo ${state.project.bpm}${hasTempoChanges(s) ? ' avec ses changements' : ''} : tout est repris dans le fichier.`),
          h('p', { class: 'sheet-label' }, 'Modes de jeu'),
          seg([{ value: 'split', label: 'Pistes séparées' }, { value: 'ks', label: 'Keyswitches' }, { value: 'none', label: 'Notes seules' }], mode, v => { mode = v; draw(); }),
          h('p', { class: 'fine' }, mode === 'split' ? 'Pour un lecteur MIDI standard : pizzicato et trémolo des cordes partent sur des pistes à part, avec le bon son General MIDI. Les autres modes de jeu ne sont pas transmis.'
            : mode === 'ks' ? 'Pour Cubase et les banques orchestrales : chaque changement de mode de jeu ajoute une note courte dans le grave, juste avant la note. Règle les mêmes notes dans ton Expression Map ou ta banque.'
            : 'Seulement les notes, sans indication de mode de jeu.'));
        if (mode === 'ks') {
          body.append(h('p', { class: 'sheet-label' }, 'Première note (noms Cubase, Do central = C3)'),
            seg([{ value: 0, label: 'C-2' }, { value: 12, label: 'C-1' }, { value: 24, label: 'C0' }], base, v => { base = v; draw(); }),
            h('div', { class: 'ks-table' }, KS_ARTS.map((a, i) => h('span', { class: 'ks-cell' }, h('b', { class: 'mono' }, cubaseName(base + i)), artName(a)))),
            h('p', { class: 'fine' }, 'Les glissés, l\'appoggiature, le crescendo et le soufflet sont joués « Normal ». La liste est aussi écrite au début de chaque piste du fichier.'));
        }
        body.append(h('div', { class: 'row-end top' }, h('button', { class: 'btn primary', onclick: () => { updateSettings(x => { x.midiArts = mode; x.ksBase = base; }); close(); writeMidi(mode, base); } }, svg(ICONS.export), 'Exporter le MIDI')));
      };
      draw();
    });
  }

  function writeMidi(mode, base) {
    // 3.29.38 : pistes gelées dégelées comme pour la vérification d'exportMidi (avant : song(), les pistes gelées
    // devenues audio étaient absentes du fichier sans avertissement)
    const s = sourceSongForExport(true);
    const m = syncMeter(s);
    // tempo : paliers, et pour les changements progressifs un point tous les demi-temps
    const pts = tempoPoints(s, state.project.bpm), tempos = [];
    pts.slice(1).forEach((p, i) => {
      const prev = pts[i];
      if (p.ramp && p.beat > prev.beat) for (let b = prev.beat + 0.5; b < p.beat - 1e-6; b += 0.5) tempos.push({ beat: b, bpm: tempoAt(pts, b) });
      tempos.push({ beat: p.beat, bpm: p.bpm });
    });
    const tracks = s.tracks.filter(t => t.type !== 'audio').flatMap(t => {
      const I = inst(t.inst), drum = !!(I.drum || I.drumNames), groups = new Map();
      const all = [];
      t.clips.forEach(c => c.notes.forEach(n => {
        if (n.t >= c.len) return;
        all.push({ beat: c.start + n.t, dur: Math.min(n.d, c.len - n.t), midi: I.drumNames ? n.m : (I.drum || n.m), vel: n.v ?? .75, art: n.art || t.art || '' });
      }));
      all.sort((a, b) => a.beat - b.beat || a.midi - b.midi);
      if (mode === 'split') {
        all.forEach(n => {
          const art = I.fam === 'cordes' && ['pizz', 'trem'].includes(n.art) ? n.art : '';
          if (!groups.has(art)) groups.set(art, []);
          groups.get(art).push(n);
        });
        return [...groups].map(([art, notes]) => ({
          name: t.name + (art ? ' · ' + (art === 'pizz' ? 'Pizzicato' : 'Trémolo') : ''),
          program: art === 'pizz' ? 45 : art === 'trem' ? 44 : gmOf(I, { [t.inst]: t.variant }), drum, notes, cc: midiCC(t, s),
        }));
      }
      const tr = { name: t.name, program: gmOf(I, { [t.inst]: t.variant }), drum, notes: all, cc: midiCC(t, s) };
      if (mode === 'ks' && !drum && all.length) {
        const ks = [], used = new Set();
        let cur = null;
        all.forEach(n => {
          const a = KS_ARTS.includes(n.art) ? n.art : '';
          if (a !== cur) { ks.push({ beat: n.beat, midi: base + KS_ARTS.indexOf(a) }); cur = a; }
          used.add(a);
        });
        tr.ks = ks;
        tr.text = 'Keyswitches Pupitre : ' + KS_ARTS.filter(a => used.has(a)).map(a => `${cubaseName(base + KS_ARTS.indexOf(a))} ${artName(a)}`).join(', ');
      }
      return [tr];
    }).filter(t => t.notes.length);
    if (!tracks.length) { toast('Aucune note à exporter'); return; }
    deliver(buildMidi({ bpm: state.project.bpm, name: state.project.name || 'Pupitre', meter: { num: m.num, den: m.den, pulse: m.pulse }, tempos, tracks }), baseName() + '.mid', 'audio/midi');
    if (referencedAssets(s).length) setTimeout(() => toast('MIDI : les notes seules. Utilise WAV pour écouter les pistes audio.'), 1800);
  }

  // Fader et panoramique en CC7 / CC10, automation densifiée (un point tous les 1/8 de temps dans les rampes)
  function midiCC(t, s = song()) {
    const out = [];
    const conv = { vol: v => Math.min(127, Math.round(v * 100)), pan: v => Math.round(64 + v * 63), expr: v => Math.round(v * 127), mod: v => Math.round(v * 127),pressure:v=>Math.round(v*127) };
    Object.keys(AUTO_PARAMS).forEach(param => {
      const pts = autoPoints(t, param);
      const cc = param==='pressure'?128:AUTO_PARAMS[param].cc;
      if(cc==null)return;
      if (!pts.length) {
        if (param === 'vol') out.push({ beat: 0, cc, val: (t.mute || (s.tracks.some(x => x.solo) && !t.solo)) ? 0 : conv.vol(t.vol) });
        if (param === 'pan') out.push({ beat: 0, cc, val: conv.pan(t.pan || 0) });
        return;
      }
      if (param === 'vol' && (t.mute || (s.tracks.some(x => x.solo) && !t.solo))) { out.push({beat:0,cc,val:0}); return; }
      let last = -1;
      const push = (b, v) => { const val = conv[param](v); if (val !== last) { out.push({ beat: b, cc, val }); last = val; } };
      push(0, pts[0].v);
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i], prev = pts[i - 1];
        if (prev && prev.v !== p.v) for (let b = prev.b + 0.125; b < p.b; b += 0.125) push(b, autoValue(pts, b, 0));
        push(p.b, p.v);
      }
    });
    return out;
  }

  // Import d'un fichier .mid : remplace le morceau (annulable)
  function importMidi() {
    const input = h('input', { type: 'file', accept: '.mid,.midi,audio/midi,audio/x-midi', style: { display: 'none' } });
    input.addEventListener('cancel', () => input.remove());
    input.addEventListener('change', async () => {
      const f = input.files && input.files[0];
      input.remove();
      if (!f) return;
      try {
        if (f.size > 8 * 1024 * 1024) throw new Error('Fichier MIDI trop volumineux (8 Mo maximum)');
        const parsed = parseMidi(new Uint8Array(await f.arrayBuffer()));
        if (!parsed.tracks.length) { toast('Aucune note dans ce fichier'); return; }
        const res = songFromMidi(parsed);
        stopSong();
        update(pr => {
          pr.song = res.song;
          pr.bpm = res.bpm;
          if (res.keyId) {
            const from = getKey(pr.keyId), to = getKey(res.keyId);
            forEachPart(pr, part => { part.prog = mapProgression(part.prog || [], from, to); part.voicings = null; part.voicingsSig = ''; });
            pr.keyId = res.keyId;
          }
          if (res.name || f.name) pr.name = (res.name || f.name.replace(/\.midi?$/i, '')).slice(0, 40);
        });
        selClip = null; selTrack = song().tracks[0] && song().tracks[0].id;
        scroller.scrollLeft = 0;
        render();
        if (parsed.warnings.length) setTimeout(() => toast(parsed.warnings.join(' ')), 2800);
        toast(`${res.song.tracks.length} pistes importées · ${keyShort(getKey(state.project.keyId))} · accords détectés`, 'gold');
      } catch (e) { toast(e.message || 'Fichier MIDI illisible'); }
    });
    document.body.append(input);
    input.click();
  }

  function importProject() {
    const input = h('input', { type:'file', accept:'.json,.zip,application/json,application/zip', style:{display:'none'} });
    const clean = () => input.remove();
    input.addEventListener('cancel', clean);
    input.addEventListener('change', async () => {
      const file = input.files?.[0]; clean(); if (!file) return;
      try {
        const archive=/\.zip$/i.test(file.name)?await readProjectArchive(file,ensureAudio()):null;
        if(/\.zip$/i.test(file.name)&&!archive)throw Error('Cette archive ne contient pas de projet Pupitre');
        if(!archive&&file.size>64*1048576)throw Error('Projet JSON : 64 Mio maximum ; utiliser une archive portable');
        const project=archive?.project||await parseBundle(await file.text(),ensureAudio());
        if(archive?.missing.length)toast(archive.missing.length+' banque(s) absente(s) ou de version différente : importer d’abord la banque, puis rouvrir le projet');else if(archive?.relinked)toast('Banques retrouvées sur cet appareil : '+archive.relinked+' instrument(s) reliés','gold');
        stopSong();
        update(pr => { Object.keys(pr).forEach(k => delete pr[k]); Object.assign(pr, project); });
        selClip = null; selTrack = song().tracks[0]?.id || null; cursor = 0; render();
        toast('Projet ouvert : ' + project.name, 'gold');
      } catch (e) { toast(e.message || 'Projet illisible'); }
    });
    document.body.append(input); input.click();
  }

  function sourceSongForExport(originals=false){const s=structuredClone(song());s.tracks=s.tracks.filter(t=>!t.prepared);thawInvalidTracks(s,state.project.bpm);if(originals)s.tracks=s.tracks.map(t=>t.freeze?thawTrack(t):t);return s;}
  // Rendu du morceau entier ; mastering : null = celui du morceau, [] = aucun, liste = chaîne imposée
  async function renderSong(mastering = null, raw = false) {
    const s = sourceSongForExport(true);
    await syncBuses(s);
    const ev = songEvents(s).concat(audioEvents(s,state.project.bpm));
    if (!ev.length) throw new Error('Aucun son à exporter');
    const end = Math.max(...ev.map(e => e.beat + e.dur));
    ev.push(...autoEvents(s, 0, end));
    return renderOffline(ev, state.project.bpm, end, 44100, songTimeMap(song(), state.project.bpm), { mastering, raw });
  }
  // 3.29.33 : export WAV : le mastering du morceau est réellement appliqué (avant : toujours le mixage brut, même avec
  // « Exporter en WAV (masterisé) ») ; fenêtre de suivi : étape, barre d'avancement, temps écoulé, résultat ou erreur.
  function exportWav(){sheet('Export WAV',(body,close)=>{
    const mastered=masteringCount(song())>0;
    const rate=h('select',{class:'field'},[44100,48000,96000].map(r=>h('option',{value:r,selected:r===48000},r+' Hz'))),fmt=h('select',{class:'field'},h('option',{value:'24'},'PCM 24 bits'),h('option',{value:'32'},'32 bits flottants'),h('option',{value:'16'},'PCM 16 bits')),
      originals=h('input',{type:'checkbox',checked:true}),dither=h('input',{type:'checkbox',checked:false});
    let mode=mastered?'master':'finish';
    const modes=[mastered?{value:'master',label:'Masterisé'}:{value:'finish',label:'Finition automatique'},{value:'raw',label:'Mixage brut'}];
    const help=h('p',{class:'fine'});const explain=()=>{help.textContent=mode==='master'?'Ton mastering ('+masteringCount(song())+' module'+(masteringCount(song())>1?'s':'')+') puis le limiteur de sécurité : le même son qu’à l’écoute.':mode==='finish'?'La finition automatique de Pupitre (égaliseur doux, colle, volume vers −14 LUFS), comme à l’écoute.':'Sans mastering, sans finition ni limiteur, sans normalisation : pour finir dans Cubase. Les crêtes au-delà de 0 dBFS demandent le 32 bits flottants.';};explain();
    const modeSeg=h('div',{});const drawSeg=()=>modeSeg.replaceChildren(seg(modes,mode,v=>{mode=v;drawSeg();explain();}));drawSeg();
    body.append(modeSeg,help,rate,fmt,
      h('label',{class:'fine'},originals,' Recalculer les pistes gelées depuis leurs notes pour le rendu final. Nécessite les banques et ignore les retouches des clips gelés.'),
      h('label',{class:'fine'},dither,' Dithering TPDF à la quantification finale PCM 16/24 bits. Ignoré en Float32.'),
      h('button',{class:'btn',onclick:async()=>{try{const text=creditsForSong(sourceSongForExport(true),state.project.variants);if(text)await saveBlob(new Blob([text],{type:'text/plain'}),baseName()+'-credits.txt','text/plain');else toast('Voir les crédits des sons historiques dans le guide de l’application');}catch(e){toast(e.message);}}},'Enregistrer les crédits des banques'),
      h('button',{class:'btn primary',onclick:()=>{const opts={rate:+rate.value,bits:+fmt.value,mode,originals:originals.checked,dither:dither.checked};close();runWavExport(opts);}},'Exporter'));
  });}
  function runWavExport({rate,bits,mode,originals,dither}){
    stopSong();
    const PHASES={load:'Chargement des sons',prepare:'Préparation des effets et des salles',render:'Calcul du mixage',finish:'Finition',encode:'Encodage WAV',save:'Enregistrement du fichier'};
    let phase='load',p=null,last=performance.now(),finished=false;const t0=performance.now();
    const title=h('p',{class:'sheet-text'},PHASES.load+'…'),bar=h('progress',{max:'1',style:'width:100%'}),info=h('p',{class:'fine'},''),actions=h('div',{class:'row-gap wrap'});
    const fmtTime=ms=>{const s=Math.round(ms/1000);return s<60?s+' s':Math.floor(s/60)+' min '+String(s%60).padStart(2,'0')+' s';};
    const paint=()=>{title.textContent=PHASES[phase]+(p!=null?' · '+Math.round(p*100)+' %':'…');if(p!=null)bar.value=p;else bar.removeAttribute('value');const quiet=performance.now()-last;info.textContent='Temps écoulé : '+fmtTime(performance.now()-t0)+(quiet>60000?' · aucune avancée depuis '+fmtTime(quiet)+' : l’appareil travaille encore ou l’étape « '+PHASES[phase]+' » bloque.':'');};
    const set=(ph,x=null)=>{phase=ph;p=x;last=performance.now();paint();};
    let closeSheet=()=>{};
    sheet(mode==='master'?'Export WAV masterisé':'Export WAV',(body,close)=>{closeSheet=close;body.append(title,bar,info,actions);});
    const timer=setInterval(()=>{if(!finished)paint();},1000);
    (async()=>{let s=null;try{
      s=sourceSongForExport(originals);await syncBuses(s);
      const ev=songEvents(s).concat(audioEvents(s,state.project.bpm));if(!ev.length)throw Error('Aucun son à exporter : le morceau est vide ou toutes les pistes sont muettes.');
      const end=Math.max(...ev.map(e=>e.beat+e.dur));ev.push(...autoEvents(s,0,end));
      await new Promise(r=>setTimeout(r,30));
      const buf=await renderOffline(ev,state.project.bpm,end,rate,songTimeMap(s,state.project.bpm),{...(mode==='raw'?{mastering:[],raw:true}:mode==='master'?{mastering:(s.mastering&&s.mastering.on!==false?(s.mastering.fx||[]).filter(f=>f&&f.type):[])}:{}),exporting:true,onProgress:x=>set(x.phase,x.p??null)});
      set('encode');await new Promise(r=>setTimeout(r,30));
      const wavBlob=encodeWavBlob(buf,{bitDepth:bits,float:bits===32,normalize:false,dither:dither&&bits!==32,attribution:creditsForSong(s,state.project.variants)}),bytes={byteLength:wavBlob.size};
      let peak=0;for(let c=0;c<buf.numberOfChannels;c++){const d=buf.getChannelData(c);for(let i=0;i<d.length;i+=2)peak=Math.max(peak,Math.abs(d[i]));}
      set('save');const name=baseName()+(mode==='master'?'-master':mode==='raw'?'-brut':'')+'.wav';
      await saveBlob(wavBlob,name,'audio/wav');
      finished=true;bar.value=1;title.textContent='Export terminé : '+name;
      info.textContent=`${fmtTime(buf.duration*1000)} de musique · ${(bytes.byteLength/1048576).toFixed(1).replace('.',',')} Mo · ${rate} Hz ${bits===32?'32 bits flottants':bits+' bits'} · crête ${(20*Math.log10(Math.max(peak,1e-9))).toFixed(1).replace('.',',')} dBFS · calculé en ${fmtTime(performance.now()-t0)}.`;
      actions.replaceChildren(h('button',{class:'btn primary',onclick:()=>closeSheet()},'Fermer'));toast('WAV exporté : '+name,'gold');
    }catch(e){finished=true;bar.value=0;title.textContent='Export impossible ('+(PHASES[phase]||phase)+')';info.textContent=(e&&e.message)||'Rendu audio impossible sur cet appareil';
      actions.replaceChildren(h('button',{class:'btn',onclick:()=>closeSheet()},'Fermer'));}
    finally{clearInterval(timer);syncBuses(song());}})();
  }
  function openMastering() {
    openMasteringSheet({ renderRaw: () => { stopSong(); return renderSong([], true); }, process: (buf, chain) => masterBuffer(buf, chain, state.project.bpm), togglePlay: () => togglePlay() });
  }
  window.pupitreOpenMastering = openMastering;
  window.pupitreExportWav = exportWav; window.pupitreRunWavExport = runWavExport; window.pupitreWriteMidi = writeMidi; // 3.29.33 : tests et raccourcis (3.29.38 : MIDI)

  // Une piste = un fichier WAV, tous de la même longueur : à glisser tels quels dans Cubase
  async function exportStems(ids) {
    const s = sourceSongForExport(true);
    const open = { ...s, tracks: s.tracks.map(t => ({ ...t, mute: false, solo: false })) };
    const all = songEvents(open).concat(audioEvents(open, state.project.bpm));
    const list = s.tracks.filter(t => (!ids || ids.includes(t.id)) && all.some(e => e.opts && e.opts.bus === t.id));
    if (!list.length) { toast('Aucune piste avec des notes à exporter'); return; }
    const end = Math.max(...all.map(e => e.beat + e.dur));
    stopSong();
    syncBuses(open);
    try {
      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        toast(`Rendu ${i + 1}/${list.length} : ${t.name}…`);
        const ev = all.filter(e => e.opts && e.opts.bus === t.id).concat(autoEvents(open, 0, end).filter(e => e.bus === t.id));
        const buf = await renderOffline(ev, state.project.bpm, end, 44100, songTimeMap(song(), state.project.bpm), { mastering: [] }); // pistes séparées : sans mastering
        const safe = t.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'piste';
        await saveBlob(encodeWavBlob(buf, { normalize: false, attribution:creditsForSong({...s,tracks:[t]},state.project.variants) }), `${baseName()}-${String(i + 1).padStart(2, '0')}-${safe}.wav`, 'audio/wav').catch(e=>toast(e.message));
      }
      toast(`${list.length} fichier${list.length > 1 ? 's' : ''} WAV exporté${list.length > 1 ? 's' : ''}, alignés sur le début du morceau`, 'gold');
    } catch (e) { toast(e.message || 'Rendu audio impossible sur cet appareil'); }
    finally { syncBuses(song()); }
  }

  // ---------- Boucle d'affichage ----------
  function render() {
    if (destroyed) return;
    syncMeter(song());
    if (!trackById(selTrack)) selTrack = song().tracks[0]?.id || null;
    cursor = Math.min(cursor, songLength(song()) - 1);
    setScalePcs([...scaleView().pcs]); // les trilles suivent la gamme
    { const n = recLength(); if (n) recBtn.dataset.len = String(n); else delete recBtn.dataset.len; recBtn.title = (n ? `Enregistre ${n} temps puis s'arrête. ` : '') + 'Appui long : durée et décompte'; }
    drawTop();
    drawTimeline();
    drawBottom();
    refreshScore(song());
  }

  // Clavier ouvert pendant la lecture : les notes de la piste choisie s'allument quand elles sonnent
  let kbLit = '', kbLitEl = null;
  function lightKeyboard() {
    if (!keyboardEl || !keyboardEl.markPlay) { kbLit = ''; kbLitEl = null; return; }
    const heard = heardPosition(), t = heard >= 0 ? trackById(selTrack) : null;
    const midis = [];
    if (t) t.clips.forEach(c => { if (c.audio || heard < c.start || heard >= c.start + c.len) return; const r = heard - c.start; c.notes.forEach(n => { if (n.t <= r + 1e-6 && r < n.t + n.d && n.t < c.len) midis.push(n.m); }); });
    const sig = midis.sort((a, b) => a - b).join(',');
    if (sig === kbLit && kbLitEl === keyboardEl) return;
    keyboardEl.clearPlay(); midis.forEach(m => keyboardEl.markPlay(m, true));
    kbLit = sig; kbLitEl = keyboardEl;
  }
  // Boucle d'affichage : à chaque image pendant la lecture, quelques fois par seconde au repos (économie de batterie).
  // Aucune lecture de mise en page ici (positions de défilement tenues à jour par l'événement « scroll ») :
  // déplacer la tête de lecture ne coûte alors qu'une mise à jour du compositeur.
  let raf = 0, idleT = 0, headShown = null, posText = '', chordKey = '';
  // en lecture : ~12 passages par seconde (la tête de lecture glisse seule entre deux) ; au repos : ~6
  const schedule = () => {
    if (destroyed) return;
    if (scrubbing) raf = requestAnimationFrame(loop);
    else idleT = setTimeout(() => { idleT = 0; raf = requestAnimationFrame(loop); }, transport.playing || countingIn ? 80 : 160);
  };
  const heads = playheadAnimator();
  let lastSync = 0, lastPpb = 0;
  const kickLoop = () => { clearTimeout(idleT); idleT = 0; cancelAnimationFrame(raf); lastSync = 0; raf = requestAnimationFrame(loop); };
  const loop = () => {
    if (keyboardEl) lightKeyboard();
    const pos = songPosition();
    if (pos >= 0) {
      if (headShown !== true) { headShown = true; playhead.style.opacity = rulerPlay.style.opacity = '1'; lastSync = 0; }
      const x = HEADER_W + pos * ppb();
      const nowMs = performance.now();
      if (nowMs - lastSync > 240 || ppb() !== lastPpb || scrubbing) {
        lastSync = nowMs; lastPpb = ppb();
        const ahead = songPositionAhead(PLAYHEAD_AHEAD), x1 = ahead >= pos ? ahead * ppb() : null;
        if (x1 === null) lastSync = 0; // fin de boucle toute proche : on recale au prochain passage
        heads.sync([[playhead, x, x1 === null ? null : HEADER_W + x1], [rulerPlay, pos * ppb(), x1]]);
      }
      if (!scrubbing) { const txt = fmtPos(pos); if (txt !== posText) { posText = txt; posEl.textContent = txt; } }
      const view = view_.x + view_.w;
      const visible = x <= view - 40 && x >= view_.x + HEADER_W;
      if (followHeld && visible && x > view_.x + HEADER_W + 60) resumeFollow(false);
      if (!followHeld && !scrubbing && !visible && !pianoRollOpen()) { scroller.scrollLeft = Math.max(0, x - HEADER_W - 40); expectLeft = scroller.scrollLeft; view_.x = expectLeft; }
    } else { if (headShown !== false) { headShown = false; heads.stop(); playhead.style.opacity = rulerPlay.style.opacity = '0'; } posText = ''; if (followHeld) resumeFollow(false); }
    // accord sous le curseur : recalculé seulement quand la mesure ou le morceau change
    const ck = keyboardEl ? `${Math.floor((pos >= 0 ? pos : cursor) / BEATS_PER_BAR)}|${state.project.keyId}` : '';
    if (keyboardEl && (ck !== chordKey || chordSong !== state.project.song || chordKb !== keyboardEl)) {
      chordKey = ck; chordSong = state.project.song; chordKb = keyboardEl;
      const ch=chordAt(song(),state.project.keyId,pos>=0?pos:cursor);
      if((ch?.name||'')!==lastKeyboardChord){
        lastKeyboardChord=ch?.name||'';
        const view=scaleView();
        keyboardEl.setHighlight(m=>keyClasses(view,m,ch));
        const ti=trackById(selTrack);keyboardEl.setLabels((m,white)=>{const hl=ti?hitLabel(inst(ti.inst),m):null;return hl!==null?hl:keyText(view,m,white);});
        keyboardEl.setScaleName(scaleTitle(view));
      }
    }
    if (dawDirty && !pianoRollOpen()) { dawDirty = false; dimensions(); if (selClip && !findClip(song(), selClip)) selClip = null; render(); }
    // enregistrement qui atteint la fin du morceau : on l'allonge de 4 mesures pour que la piste suive
    if (armed && transport.playing && !song().loop.on && song().bars < 512 && songPosition() > songLength(song()) - BEATS_PER_BAR) {
      update(pr => { pr.song.bars = Math.min(512, pr.song.bars + 4); });
    }
    if (armed && transport.playing && recLength() && transport.absolutePosition() - recFrom >= recLength()) {
      const n = recLength();
      recBtn.click(); // désarme et range les notes
      if (transport.playing) togglePlay();
      toast(`Enregistrement terminé : ${fmtBeats(n)}`, 'gold');
    }
    schedule();
  };
  let chordSong = null, chordKb = null;
  const view_ = view;
  raf = requestAnimationFrame(loop);
  const syncPlay = () => {
    kickLoop();
    playBtn.innerHTML = '';
    playBtn.append(svg(transport.playing ? ICONS.stop : ICONS.play));
    playBtn.classList.toggle('on', transport.playing);
    const listen=bottom.querySelector('.coach-listen');if(listen)listen.textContent=transport.playing?'Arrêter':'Écouter';
    if (!transport.playing && armed && !starting && !countingIn) { armed = false; recBtn.classList.remove('on'); finishRecording(); }
    if (!transport.playing && !armed && !countingIn) setRecordReach(0);
    keyboardEl?.sync(transport.playing,armed);
    placeCursor();
  };
  document.addEventListener('transport', syncPlay);
  const audioError=e=>toast(e.detail||'Lecture audio impossible');
  document.addEventListener('audio-error',audioError);
  const panic = () => { if (armed) { finishRecording(); armed = false; recBtn.classList.remove('on'); } held.forEach(r => r()); held.clear(); deferred.clear(); sustain.clear(); keyboardEl?.panic(); };
  document.addEventListener('pupitre-pause', panic);
  // Moteur audio recréé (passage au Bluetooth) : on rebranche pistes, effets et modulation
  const audioReset = () => { panic(); syncBuses(song()); keyboardWarmSignature = ''; warmKeyboardTrack(); };
  document.addEventListener('audio-reset', audioReset);
  document.addEventListener('midi-devices', syncKeyboardOutput);
  // Raccourcis d'un clavier d'ordinateur (tablette avec clavier, Chromebook)
  const shortcuts = e => {
    const tg = e.target;
    if (tg && (tg.closest && tg.closest('input, textarea, select, [contenteditable="true"]'))) return;
    if (document.querySelector('.sheet.open') || document.querySelector('.pr.open')) return;
    const mod = e.ctrlKey || e.metaKey, k = e.key;
    let done = true;
    if (k === ' ' && !mod) togglePlay();
    else if (mod && (k === 'z' || k === 'Z') && !e.shiftKey) undo();
    else if (mod && ((k === 'z' || k === 'Z') && e.shiftKey || k === 'y' || k === 'Y')) redo();
    else if (mod && (k === 'd' || k === 'D') && selClip) duplicateClip();
    else if (mod) done = false;
    else if (k === 'Home') seekTo(0, true);
    else if (k === 'End') seekTo(songLength(song()) - BEATS_PER_BAR, true);
    else if (k === 'ArrowLeft') seekTo(Math.ceil(cursor / BEATS_PER_BAR - 1) * BEATS_PER_BAR, true);
    else if (k === 'ArrowRight') seekTo(Math.floor(cursor / BEATS_PER_BAR + 1) * BEATS_PER_BAR, true);
    else if (k === 'r' || k === 'R') recBtn.click();
    else if (k === 'l' || k === 'L') toggleLoop();
    else if ((k === 'Delete' || k === 'Backspace') && selClip) deleteClip();
    else if ((k === 'm' || k === 'M') && selTrack) update(pr => { const x = pr.song.tracks.find(y => y.id === selTrack); if (x) x.mute = !x.mute; });
    else if ((k === 's' || k === 'S') && selTrack) update(pr => { const x = pr.song.tracks.find(y => y.id === selTrack); if (x) x.solo = !x.solo; });
    else if (k === 'Escape' && multi) { multi = null; render(); }
    else if (k === 'Escape' && selSection) { selSection = null; render(); }
    else done = false;
    if (done) e.preventDefault();
  };
  document.addEventListener('keydown', shortcuts);
  // Pendant l'édition dans le piano roll, le studio caché derrière n'est pas redessiné à chaque note :
  // il est mis à jour une seule fois, à la fermeture (gros gain sur les appareils modestes).
  let dawDirty = false;
  const off = onChange(() => {
    if (!state.project.song) ensureSong();
    syncMeter(song());
    if (lightNext) { const f = lightNext; lightNext = null; f(); drawTop(); return; }
    if (pianoRollOpen()) { dawDirty = true; return; }
    dimensions(); if (selClip && !findClip(song(), selClip)) selClip = null; render();
  });
  const resized = () => { dimensions(); measureView(); render(); };
  window.addEventListener('resize', resized);
  render();
  requestAnimationFrame(() => { if (!destroyed) { measureView(); fillLanes(true); } });
  let warmup;const warm=async()=>{
    if(destroyed)return;
    if (starting || transport.playing || isCapturing() || activeVoices() || keyboardLive() || document.hidden) {
      warmup = setTimeout(warm, 3000);
      return;
    }
    const currentSong = song(), bpm = state.project.bpm;
    const from = currentSong.loop.on ? currentSong.loop.start : cursor;
    const to = Math.min(currentSong.loop.on ? currentSong.loop.end : Infinity, from + Math.max(2, bpm / 30));
    const controller = new AbortController();
    openingWarmup = controller;
    try {
      const opening = songEvents(currentSong, {from, to});
      const audio = audioEvents(currentSong, bpm);
      await preload(opening.concat(audio), 0, 0, {signal:controller.signal, pin:false, nativeWarmBytes:64 * 1048576});
      if (!destroyed && !controller.signal.aborted && audio.length) drawTimeline();
    } catch (error) {
      if (!destroyed && !controller.signal.aborted) toast(error.message || 'Préchargement audio impossible');
    } finally {
      if (openingWarmup === controller) openingWarmup = null;
    }
  };warmup=setTimeout(warm,400);

  return {
    destroy() {
      composerClose?.();
      destroyed = true;
      clearTimeout(warmup);
      openingWarmup?.abort();
      window.removeEventListener('resize', resized);
      keyboardEl?.destroy();keyboardEl=null;
      off();
      cancelAnimationFrame(raf); clearTimeout(idleT); heads.stop();
      document.removeEventListener('transport', syncPlay);
      document.removeEventListener('midi-devices', syncKeyboardOutput);
      document.removeEventListener('audio-error',audioError);
      document.removeEventListener('pupitre-pause', panic); document.removeEventListener('audio-reset', audioReset); document.removeEventListener('keydown', shortcuts);
      if (mixerEl) mixerEl.destroy();
      if (armed) finishRecording();
      offMidi();
      held.forEach(r => r());
      closePianoRoll();
      if(window.pupitreBack===keyboardBack)window.pupitreBack=previousBack;
      stopSong();
      cancelKeyboardPreload(); configureOutput({ keyboard:false });
      if(bridge?.keepAwake)bridge.keepAwake(false);
    },
  };
}


