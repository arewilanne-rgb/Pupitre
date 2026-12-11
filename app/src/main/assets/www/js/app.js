import {projectLibraryPanel} from './project-library-ui.js';
import {bankImportPanel} from './bank-import-panel.js';
import {APP_VERSION} from './version.js';
import {bankManagerSection} from './bank-manager-ui.js';
import {initBankConfig} from './bank-config-ui.js';
import {configureSampleCache} from './samples.js';
import {openPerformance} from './performance-ui.js';
import {configurePerformance} from './performance.js';
import {sf2PresetList} from './sf2.js';
import {setRecordedLegatoMode} from './recorded-legato.js';
import {openDiagnostics} from './diagnostics.js';
import { autoPrepState, autoPrepRefresh } from './daw/autoprep.js';
import {openExternalInstruments} from './external-ui.js';
import { scanControls, scheduleFolderScan, openFolderScan } from './folder-scan.js';
// Pupitre : studio de composition (écran unique), réglages, banques de sons, carnet de versions, tutoriel.
import { state, update, updateSettings, updateProgress, onChange, saveToCarnet, loadFromCarnet, deleteFromCarnet, resetProject, newProject, flushSave, initStore, renameInCarnet, duplicateNameCount, distinguishCarnetNames, randomName } from './state.js';
import { h, svg, ICONS, haptic, toast, sheet, confirmSheet, seg, bridge } from './ui.js';
import { ensureAudio, audioSuspend, audioResume, transport, applyFx, setVolume, setVariants, setMix, setEngine, configureOutput, outputInfo, setSpeakerMonitor,speakerMonitorInfo,setSpeakerMode, speakerActive, setFinish, setPlaybackFidelity, audioStats, setVariation, setStage, setStageMode, setLightPlayback, lightPlayback, setNativeDsp, setNativeGraph, nativeGraphInfo, setAutoHeadroom, setHfComp } from './audio.js';
import { openSoundsSheet } from './sons.js';
import { openFxConsole, fxName } from './fxui.js';
import { KEYS, getKey, keyLabel, keyShort, setNotation, mapProgression, transposeDiatonic } from './theory.js';
import { INSTRUMENTS, inst as instOf } from './instruments.js';
import { thawTrack } from './daw/freeze.js';
import { meterOf } from './daw/song.js';
import { renderDaw } from './daw/daw.js';
import { templateSong, TEMPLATES } from './daw/templates.js';
import { loadPacks, installedPacks } from './packs.js';
import { forEachPart } from './parts.js';
import { startTutorial } from './daw/tutorial.js';
import { applyLowPower, isLowPower, scheduleSpeedProbe, speedProbe, SLOW_PCT } from './perf.js';
import { backupBytes, restoreBackup } from './backup.js';
import { isAndroidAgent } from './output-buffer.js';
import { toBase64 } from './midi.js';


// « Nouveau projet » : feuille vierge ou modèle (pistes réglées, aucune note) ; nom unique tiré au hasard (3.17)
window.pupitreNewProject = () => openNewProject();
function openNewProject() {
  sheet('Nouveau projet', (body, close) => {
    body.append(h('p', { class: 'sheet-text' }, 'Le morceau en cours sera remplacé. Enregistre-le d\'abord dans « Mes versions » si tu veux le garder. Chaque modèle installe des pistes réglées, sans aucune note.'),
      h('button', { class: 'gen-opt', onclick: () => { close(); resetProject(); toast('Nouveau projet : ' + state.project.name); render(); } }, h('b', {}, 'Feuille vierge'), h('span', {}, '4 pistes vides, aucune note, aucun accord')),
      h('p', { class: 'sheet-label' }, 'Modèles'),
      ...TEMPLATES.map(T => h('button', { class: 'gen-opt', onclick: () => {
        close(); resetProject(); const S = templateSong(T.id), name = state.project.name;
        update(pr => { pr.name = name; pr.song = S.song; pr.bpm = S.bpm; pr.keyId = S.keyId; pr.fx = S.fx; });
        toast(`${T.nom} : ${S.song.tracks.length} pistes, aucune note · « ${name} »`, 'gold'); render();
      } }, h('b', {}, T.nom), h('span', {}, T.aide), h('small', { class: 'gen-ref' }, 'Dans l\'esprit de ' + T.ref))));
  });
}
const root = document.getElementById('app');
let current = null; // écran courant { destroy }

configurePerformance(state.settings.performance||{});
configureSampleCache(state.settings.sampleCacheMiB);
setNotation(state.settings.notation);
setVolume(state.settings.volume);
setEngine(state.settings.engine || 'hd');
setRecordedLegatoMode(state.settings.recordedLegatoMode||'native');
let lastSampleToast=0;document.addEventListener('sample-load-error',e=>{if(Date.now()-lastSampleToast<4000)return;lastSampleToast=Date.now();toast('Échantillon illisible : '+e.detail);});
document.addEventListener('sample-note-unmapped',e=>{if(Date.now()-lastSampleToast<2500)return;lastSampleToast=Date.now();toast(e.detail);});
// Sortie audio : l'appli Android signale le casque Bluetooth, on passe alors en tampon stable
const ROUTE_NAMES = { bluetooth: 'casque Bluetooth', wired: 'casque filaire', speaker: 'haut-parleur', unknown: 'sortie de l\'appareil' };
// hors de l'appli Android (navigateur), la sortie est inconnue : pas de traitement « haut-parleur » automatique
let initialRoute = 'unknown';
try { initialRoute = bridge && bridge.audioRoute ? (bridge.audioRoute() || 'speaker') : 'unknown'; } catch (_) { /* ancienne appli */ }
setPlaybackFidelity(state.settings.playbackFidelity !== false);
setSpeakerMode('auto');
setSpeakerMonitor(state.settings.speakerMonitor||{profile:'source',amount:.5});
setFinish(state.settings.finish !== false);
setAutoHeadroom(state.settings.autoHeadroom !== false); setHfComp(state.settings.hfComp !== false);
setVariation(state.settings.variation !== false);
setStageMode(state.settings.stageMode || (state.settings.stage === false ? 'off' : 'measured'));
setLightPlayback(state.settings.lightPlay || 'auto');
// 3.26.9 : fil natif par défaut sur Android (AudioWorklet ralenti par la WebView sur la Tab S8 Ultra)
const defaultDsp = () => isAndroidAgent(navigator.userAgent) ? 'native' : 'worklet';
setNativeDsp((state.settings.dspEngine || defaultDsp()) === 'native');
setNativeGraph(state.settings.nativeGraph!==false&&nativeGraphInfo().available);
document.addEventListener('native-engine-fallback',e=>toast((e.detail?.capture?'Flux natif interrompu. Arrête l’enregistrement pour conserver la prise. ':'Retour à WebAudio : ')+(e.detail?.error||'Le flux natif a été interrompu.')));
let deviceModel;
try{deviceModel=JSON.parse(bridge?.deviceDiagnostics?.()||'{}').model;}catch{}
configureOutput({ mode: state.settings.audioOut || 'auto', route: initialRoute, deviceModel, autoStable: !!state.settings.autoStable });
document.addEventListener('audio-output-resynchronised',()=>toast('Sortie audio resynchronisée après une courte pause.'));
document.addEventListener('audio-output-recovery-failed',()=>toast('Sortie instable : utilise « Réinitialiser la sortie audio » dans le diagnostic.'));
window.pupitreAudioRoute = route => {
  const before = outputInfo().stable;
  configureOutput({ route });
  const after = outputInfo().stable;
  if (after !== before) toast(after ? `Son passé en mode stable pour le ${ROUTE_NAMES[route] || 'casque'}` : `Son en faible latence (${ROUTE_NAMES[route] || 'sortie'})`, 'gold');
};
// Les effets suivent le projet en cours (changement de preset, ouverture d'une idée du carnet…)
let fxSig = '';
function syncFx() {
  const sig = JSON.stringify(state.project.fx);
  if (sig !== fxSig) { fxSig = sig; applyFx(state.project.fx); }
  setVariants(state.project.variants);
  setMix(state.project.mix);
}
syncFx();
onChange(syncFx);


// ---------- Écran unique : le studio ----------
export function go() { haptic('tap'); render(); }
// Ancienne version : un défi de l'École en cours garde une copie du projet d'avant → on la remet
if (state.progress && state.progress.active) {
  const a = state.progress.active;
  updateProgress(pr => { pr.active = null; });
  if (a.backup) update(pr => { Object.assign(pr, { ...newProject(), ...a.backup }); });
}

// Bouton retour Android
window.pupitreBack = () => {
  if (document.querySelector('.tuto')) { document.querySelector('.tuto .tuto-skip')?.click(); return true; }
  if (document.querySelector('.sheet.open')) { document.querySelector('.sheet-backdrop')?.click(); return true; }
  return false;
};

function render() {
  transport.stop();
  if (current && current.destroy) current.destroy();
  current = null;
  root.innerHTML = '';
  if (location.hash && location.hash !== '#/') history.replaceState(null, '', '#/');
  document.body.classList.add('in-daw');
  current = renderDaw(root, { go });
}

export function openKeySheet() {
  sheet('Tonalité', (body, close) => {
    const p = state.project;
    const mk = mode => h('div', { class: 'key-grid' }, KEYS.filter(k => k.mode === mode).map(k => h('button', {
      class: 'key-btn' + (k.id === p.keyId ? ' on' : ''),
      onclick: () => {
        haptic('select');
        let thawed = 0;
        update(pr => {
          const from = getKey(pr.keyId);
          const tr = n => ({ ...n, m: transposeDiatonic(n.m, from, k) });
          thawed = 0;
          // toutes les parties et toutes les pistes changent de tonalité ensemble
          forEachPart(pr, d => {
            d.prog = mapProgression(d.prog || [], from, k);
            d.melody = (d.melody || []).map(tr);
            d.tracks = (d.tracks || []).map(t => ({ ...t, notes: (t.notes || []).map(tr) }));
            d.voicings = null;
          });
          // le morceau du studio suit aussi (sauf les percussions sans hauteur)
          if (pr.song) {
            const ids = mapProgression(pr.song.chords.map(c => c.id), from, k);
            pr.song.chords.forEach((c, i) => { c.id = ids[i]; });
            // 3.29.39 : instruments de banques compris (instOf), kits de banque (drumNames, kit) épargnés, pistes audio
            // ignorées, et une piste gelée transpose sa version MIDI d'origine (sinon le dégel la ramènerait dans l'ancienne tonalité).
            const unpitched = t => { const I = instOf(t.inst); return !!(I && (I.drum || I.hits || I.drumNames || I.kit)); };
            const move = t => { if (!unpitched(t)) (t.clips || []).forEach(c => { if (Array.isArray(c.notes)) c.notes = c.notes.map(tr); }); };
            pr.song.tracks = pr.song.tracks.map(t => {
              if (t.freeze?.original) {
                if (unpitched(t.freeze.original)) return t;
                // le son gelé est dans l'ancienne tonalité : la piste redevient MIDI, transposée
                move(t.freeze.original); thawed++; return thawTrack(t);
              }
              if (t.type !== 'audio') move(t);
              return t;
            });
          }
          pr.keyId = k.id;
        });
        if (thawed) toast(`${thawed} piste${thawed > 1 ? 's' : ''} gelée${thawed > 1 ? 's' : ''} redevenue${thawed > 1 ? 's' : ''} MIDI pour suivre la tonalité`);
        close();
      },
    }, h('b', {}, keyShort(k)), h('small', {}, keyLabel(k)))));
    body.append(h('p', { class: 'sheet-label' }, 'Majeur : lumineux'), mk('maj'), h('p', { class: 'sheet-label' }, 'Mineur : sombre, épique'), mk('min'));
  });
}

// ---------- Carnet : versions enregistrées du morceau ----------
window.pupitreOpenCarnet = () => openCarnetSheet();
let carnetQuery = '';
function renameVersion(it, after) {
  sheet('Renommer la version', (body, close) => {
    const input = h('input', { class: 'field', type: 'text', maxlength: '40', value: it.name, 'aria-label': 'Nouveau nom' });
    const ok = () => { if (renameInCarnet(it.uid, input.value)) { haptic('success'); close(); after(); } };
    input.addEventListener('keydown', e => { if (e.key === 'Enter') ok(); });
    body.append(input, h('div', { class: 'row-gap top' }, h('button', { class: 'btn', onclick: () => { input.value = randomName(); haptic('select'); } }, '🎲 Nom au hasard'), h('button', { class: 'btn primary', onclick: ok }, 'Renommer')));
    setTimeout(() => { input.focus(); input.select(); }, 50);
  });
}
function openCarnetSheet() {
  sheet('Mes versions', (body, close) => {
    const draw = () => {
      body.innerHTML = '';
      body.append(h('button',{class:'btn primary',onclick:()=>openExternalInstruments(()=>{draw();render();})},'Instruments externes — gratuits et payants'));
      body.append(scanControls());
      const input = h('input', { id: 'idea-name', class: 'field', type: 'text', maxlength: '40', value: state.project.name, 'aria-label': 'Nom de la version' });
      body.append(
        h('p', { class: 'sheet-text' }, 'Garde des versions de ton morceau pour y revenir plus tard. Ouvrir une version remplace le morceau en cours (tu peux annuler).'),
        h('div', { class: 'row-gap wrap' }, input,
          h('button', { class: 'btn', title: 'Tirer un nom au hasard', onclick: () => { input.value = randomName(); haptic('select'); } }, '🎲 Nom au hasard'),
          h('button', { class: 'btn primary', onclick: () => { saveToCarnet(input.value.trim() || 'Sans titre'); haptic('success'); toast('Version enregistrée', 'gold'); draw(); } }, 'Enregistrer cette version')));
      body.append(projectLibraryPanel(uid=>{loadFromCarnet(uid);close();render();},()=>{draw();const manager=body.querySelector('.project-library');if(manager)manager.open=true;}));
      if (!state.carnet.length) body.append(h('p', { class: 'fine' }, 'Aucune version pour l\'instant.'));
      // 3.16.2 : recherche, contenu de chaque version, renommage, noms en double rendus uniques
      const dups = duplicateNameCount();
      if (dups) body.append(h('div', { class: 'carnet-dups' },
        h('p', { class: 'fine' }, `${dups} versions portent un nom déjà pris par une autre. Leur date, leur heure et leur contenu sont affichés ci-dessous ; le bouton leur donne à chacune un nom unique tiré au hasard (« La Forge oubliée »…).`),
        h('button', { class: 'btn small primary', onclick: () => { const n = distinguishCarnetNames(); haptic('success'); toast(`${n} versions renommées`, 'gold'); draw(); } }, '🎲 Donner un nom unique à chacune')));
      if (state.carnet.length > 5) {
        const q = h('input', { class: 'field carnet-search', type: 'search', placeholder: 'Chercher : nom, instrument, tonalité…', value: carnetQuery, 'aria-label': 'Chercher une version' });
        q.addEventListener('input', () => { carnetQuery = q.value; list.replaceChildren(...rows()); });
        body.append(q);
      }
      const summary = it => {
        const tr = (it.song && it.song.tracks) || [], notes = tr.reduce((a, t) => a + (t.clips || []).reduce((b, c) => b + ((c.notes || []).length), 0), 0);
        const end = Math.max(0, ...tr.flatMap(t => (t.clips || []).map(c => c.start + c.len)));
        const names = [...new Set(tr.filter(t => (t.clips || []).length).map(t => (instOf(t.inst) || {}).nom || t.name))];
        return { text: `${tr.length} piste${tr.length > 1 ? 's' : ''} · ${notes} notes · ${Math.ceil(end / meterOf(it.song).beats)} mes.`, inst: names.slice(0, 4).join(', ') + (names.length > 4 ? '…' : ''), all: names.join(' ') };
      };
      const rows = () => state.carnet.filter(it => { if (!carnetQuery.trim()) return true; const sm = summary(it), key = getKey(it.keyId); return (it.name + ' ' + sm.all + ' ' + keyLabel(key)).toLowerCase().includes(carnetQuery.trim().toLowerCase()); }).map(it => {
        const key = getKey(it.keyId), sm = summary(it), when = new Date(it.saved || it.created);
        const same = state.carnet.filter(x => x.name === it.name).length;
        return h('article', { class: 'idea' },
          h('div', { class: 'idea-main' },
            h('h3', {}, it.name, same > 1 ? h('small', { class: 'idea-dup' }, ` · ${same} du même nom`) : null),
            h('p', { class: 'idea-meta' }, `${when.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })} à ${when.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} · ${keyLabel(key)} · ♩ = ${it.bpm}`),
            h('p', { class: 'idea-meta' }, sm.text + (sm.inst ? ' · ' + sm.inst : ''))),
          h('div', { class: 'idea-actions' },
            h('button', { class: 'btn small', onclick: () => { loadFromCarnet(it.uid); toast('Version ouverte'); close(); render(); } }, 'Ouvrir'),
            h('button', { class: 'btn small ghost', onclick: () => renameVersion(it, draw) }, 'Renommer'),
            h('button', { class: 'icon-btn', 'aria-label': 'Supprimer ' + it.name, onclick: () => confirmSheet('Supprimer', `Supprimer « ${it.name} » ?`, 'Supprimer', () => { deleteFromCarnet(it.uid); openCarnetSheet(); }) }, svg(ICONS.trash))));
      });
      const list = h('div', { class: 'carnet-list' }, rows());
      body.append(list);
      body.append(
        h('p', { class: 'sheet-label' }, 'Sauvegarde complète'),
        h('p', { class: 'fine' }, 'Un seul fichier avec le morceau en cours, toutes tes versions et tes sons importés. Garde-le pour changer de téléphone ou réinstaller l\'appli.'),
        h('div', { class: 'row-gap wrap' },
          h('button', { class: 'btn', onclick: () => exportBackup() }, svg(ICONS.save), 'Tout sauvegarder'),
          h('button', { class: 'btn ghost', onclick: () => pickBackup(draw) }, svg(ICONS.book), 'Restaurer une sauvegarde')));
      body.append(h('div', { class: 'row-end' }, h('button', { class: 'btn ghost', onclick: () => { close(); openNewProject(); } }, svg(ICONS.plus), 'Nouveau projet')));
    };
    draw();
  });
}

async function exportBackup() {
  try {
    flushSave();
    toast('Préparation de la sauvegarde…');
    const { bytes, count, missing } = await backupBytes();
    const d = new Date(), pad = n => String(n).padStart(2, '0');
    const name = `Pupitre-sauvegarde-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
    if (bridge && bridge.saveFile) {
      const res = bridge.saveFile(toBase64(bytes), name, 'application/json');
      toast(res === 'ok' ? `Sauvegarde enregistrée (${count} morceau${count > 1 ? 'x' : ''}) dans Téléchargements › Pupitre` : 'L\'enregistrement a échoué', 'gold');
    } else {
      const a = document.createElement('a'), url = URL.createObjectURL(new Blob([bytes], { type: 'application/json' }));
      a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      toast('Sauvegarde prête : ' + name, 'gold');
    }
    if (missing) setTimeout(() => toast(`${missing} son${missing > 1 ? 's' : ''} importé${missing > 1 ? 's' : ''} introuvable${missing > 1 ? 's' : ''} : les morceaux concernés seront incomplets`), 2600);
  } catch (e) { toast(e.message || 'Sauvegarde impossible'); }
}

function pickBackup(redraw) {
  const input = h('input', { type: 'file', accept: '.json,application/json,text/plain,application/octet-stream', style: { display: 'none' } });
  const clean = () => input.remove();
  input.addEventListener('cancel', clean);
  input.addEventListener('change', async () => {
    const f = input.files && input.files[0]; clean(); if (!f) return;
    try {
      toast('Lecture de la sauvegarde…');
      const { added, found, skipped } = await restoreBackup(await f.text(), ensureAudio());
      haptic('success');
      toast(added ? `${added} morceau${added > 1 ? 'x' : ''} ajouté${added > 1 ? 's' : ''} à Mes versions${skipped ? ` · ${skipped} illisible${skipped > 1 ? 's' : ''}` : ''}` : (found ? 'Tout était déjà dans Mes versions' : 'Aucun morceau lisible dans ce fichier'), 'gold');
      if (redraw) redraw();
    } catch (e) { toast(e.message || 'Sauvegarde illisible'); }
  });
  document.body.append(input); input.click();
}

// ---------- Réglages ----------
window.pupitreOpenSettings = () => openSettings();
let scanRefreshPending=false;
function refreshAfterScan(){
  if(!scanRefreshPending || transport.playing)return;
  scanRefreshPending=false;
  render();
}
document.addEventListener('library-scan-complete',()=>{
  scanRefreshPending=true;
  refreshAfterScan();
});
document.addEventListener('transport',event=>{
  if(scanRefreshPending && !event.detail?.playing)setTimeout(refreshAfterScan,0);
});

// ---------- Banques de sons supplémentaires ----------
async function chooseSf2Program(file){
 const list=await sf2PresetList(file);if(list.length<=1)return undefined;
 return new Promise(resolve=>{let chosen=false;sheet('Programme du SoundFont',(body,close)=>{
  const select=h('select',{class:'field','aria-label':'Programme SF2'},...list.map(p=>h('option',{value:String(p.index)},`${p.bank}:${p.program} · ${p.name}`)),h('option',{value:'all'},'Toute la banque — vérification stricte'));
  body.append(h('p',{class:'sheet-text'},'Choisis le programme à installer. Le lecteur vérifie les paramètres SF2 et signale ceux qui dépassent ses capacités. Un seul programme demande moins de stockage et de mémoire.'),select,h('button',{class:'btn primary',onclick:()=>{chosen=true;const value=select.value;close();resolve(value==='all'?undefined:[+value]);}},'Importer ce choix'));
 },{onClose:()=>{if(!chosen)resolve(null);}});});
}
function openPacksSheet() {
  let importPanel=null;
  sheet('Banques de sons', (body, close) => {
    const draw = () => {
      body.innerHTML = '';
      body.append(h('button',{class:'btn primary',onclick:()=>openExternalInstruments(()=>{draw();render();})},'Instruments externes — gratuits et payants'));
      body.append(scanControls());
      body.append(h('p', { class: 'sheet-text' }, 'Importe une banque Pupitre, SFZ, SF2 ou Decent Sampler statique compatible (ZIP ou DSLibrary). Pour un DSPRESET seul, choisis son dossier avec les échantillons. Télécharge-la sur ta tablette, puis choisis-la ici : elle est copiée dans l\'appli et fonctionne ensuite sans connexion.'));
      importPanel?.dispose();importPanel=bankImportPanel({chooseSf2:chooseSf2Program,onInstalled:()=>{draw();render();}});body.append(importPanel);
      body.append(bankManagerSection());
      body.append(h('button',{class:'btn',onclick:()=>openFolderScan(true)},'Importer un dossier SFZ ou Decent Sampler'));
    };
    draw();
  },{onClose:()=>importPanel?.dispose()});
}
function openSettings() {
  sheet('Réglages', body => {
    const s = state.settings;
    const drawInner = () => {
      body.innerHTML = '';
      const vol = h('input', { id: 'vol', type: 'range', min: '0.2', max: '1', step: '0.05', value: s.volume, class: 'range', 'aria-label': 'Volume' });
      vol.addEventListener('input', () => { updateSettings(x => { x.volume = +vol.value; }); setVolume(+vol.value); });
      body.append(
        h('button',{class:'btn wide',onclick:openPerformance},'Réalisme & émotion · Présence'),
        h('p', { class: 'sheet-label' }, 'Qualité du son'),
        seg([{ value: 'hd', label: 'Instruments réels (HD)' }, { value: 'synth', label: 'Synthèse légère' }], s.engine || 'hd', v => { setEngine(v); updateSettings(x => { x.engine = v; }); drawInner(); }),
        h('p', { class: 'fine' }, (s.engine || 'hd') === 'hd' ? 'Échantillons d\'instruments enregistrés : bien plus réaliste. Chargés au fur et à mesure.' : 'Sons générés par le téléphone : plus léger en mémoire, moins réaliste.'),
        h('p', { class: 'sheet-label' }, 'Sortie audio'),
        seg([{ value: 'auto', label: 'Automatique' }, { value: 'rapide', label: 'Faible latence' }, { value: 'stable', label: 'Stable (Bluetooth)' }], s.audioOut || 'auto', v => { updateSettings(x => { x.audioOut = v; if (v === 'auto') x.autoStable = false; }); configureOutput({ mode: v, ...(v === 'auto' ? { autoStable: false } : {}) }); drawInner(); }),
        (() => { const o = outputInfo(); return h('p', { class: 'fine' },
          (s.audioOut || 'auto') === 'auto' ? 'Réserve de 100 ms sur Android (170 ms en Bluetooth ou après des coupures), clavier ouvert ou non : changer de réserve oblige à recréer tout le moteur audio, ce qui figeait l’appli à chaque ouverture du clavier. Pour jouer au clavier avec le moins de retard, choisis Faible latence. Le moteur peut augmenter sa réserve si des coupures sont mesurées. ' : (s.audioOut === 'stable' ? 'Réserve de 170 ms sur Android : plus de marge contre les grésillements, avec davantage de retard au clavier. ' : 'Réserve minimale du pilote : moins de marge pour un morceau chargé. '),
          `Sortie actuelle : ${ROUTE_NAMES[o.route] || o.route}${o.requestedBufferMs ? ` · réserve demandée ${o.requestedBufferMs} ms` : ''}${o.latency ? ` · estimation moteur ${o.latency} ms` : ''}${o.renderLoad?.peak ? ` · charge jusqu’à ${Math.round(o.renderLoad.peak * 100)} %` : ''}. `,
          o.keyboard?.pending ? 'Le changement sera appliqué après l’arrêt des notes et de la lecture. ' : '',
          o.route === 'bluetooth' ? 'Le délai du codec et des écouteurs n’est pas mesuré par cette estimation. Pupitre réduit sa propre réserve, mais ne peut pas supprimer ce délai. Pour le jeu le plus précis, utilise les haut-parleurs ou une sortie USB/filaire.' : 'La réserve demandée ne mesure pas le délai complet entre la touche et le son.'); })(),
        h('p', { class: 'sheet-label' }, 'Lecture légère (écoute seulement)'),
        seg([{ value: 'auto', label: 'Automatique' }, { value: 'on', label: 'Activée' }, { value: 'off', label: 'Désactivée' }], s.lightPlay || 'auto', v => { updateSettings(x => { x.lightPlay = v; }); setLightPlayback(v); drawInner(); }),
        h('p', { class: 'fine' }, 'Pour soulager la tablette pendant l\'écoute : 24 notes simultanées au plus (les fins de notes les plus faibles s\'arrêtent plus tôt), piano sans résonances sympathiques, vibrato réservé aux solistes. L\'export WAV et Préparer gardent toujours la qualité complète. Automatique : s\'active quand le moteur dépasse 80 % pendant la lecture.' + (lightPlayback().active ? ' Active en ce moment.' : '')),
        h('p', { class: 'sheet-label' }, 'Ménage automatique des sons'),
        seg([{ value: 'on', label: 'Activé' }, { value: 'off', label: 'Désactivé' }], state.settings.autoClean === false ? 'off' : 'on', v => { updateSettings(x => { x.autoClean = v === 'on'; }); drawInner(); }),
        h('p', { class: 'fine' }, 'Supprime les sons que plus rien n\'utilise (anciens rendus de Préparer, gels, enregistrements retirés) : un son doit avoir été trouvé inutilisé deux fois, à 12 h d\'écart. Les sons du projet, du carnet et de l\'historique d\'annulation sont toujours gardés.'),
        h('p', { class: 'sheet-label' }, 'Moteur natif (test)'),
        seg([{value:false,label:'WebAudio'},{value:true,label:'Natif Android'}],s.nativeGraph!==false&&nativeGraphInfo().available,v=>{
          if(transport.playing){toast('Arrête la lecture avant de changer de moteur.');return;}
          if(v&&!nativeGraphInfo().available){toast('Le moteur natif est absent de cette installation.');return;}
          updateSettings(x=>{x.nativeGraph=v;});setNativeGraph(v);drawInner();
        }),
        h('p',{class:'fine'},'Le moteur natif calcule les voix, les salles et les effets dans Android. Les exports utilisent le moteur habituel. '+(nativeGraphInfo().active?'Natif actif. ':nativeGraphInfo().failed?'Repli WebAudio : '+nativeGraphInfo().error:nativeGraphInfo().requested?'Le moteur natif démarrera à la prochaine lecture.':'WebAudio actif.')),
        h('p', { class: 'sheet-label' }, 'Fil de calcul du son'),
        seg([{ value: 'worklet', label: 'Standard' }, { value: 'native', label: 'Natif (tablette)' }], s.dspEngine || defaultDsp(), v => { if (transport.playing) { toast('Arrête la lecture avant de changer le fil de calcul.'); return; } updateSettings(x => { x.dspEngine = v; }); setNativeDsp(v === 'native'); drawInner(); }),
        h('p', { class: 'fine' }, 'Natif : le son est calculé dans le fil audio d\'Android au lieu du fil des traitements maison (AudioWorklet), qui peut être ralenti sur certaines tablettes. Le limiteur de sécurité et le niveleur passent à des versions plus simples et la résonance accordée est absente pendant l\'écoute ; l\'export WAV et Préparer gardent tout. La mesure de charge n\'est alors plus disponible : le Diagnostic donne la vitesse de l\'horloge audio.'),
        h('p', { class: 'sheet-label' }, 'Écoute fidèle des instruments'),
        seg([{value:true,label:'Activée'},{value:false,label:'Désactivée'}],s.playbackFidelity!==false,v=>{if(transport.playing){toast('Arrête la lecture avant de changer ce réglage.');return;}updateSettings(x=>{x.playbackFidelity=v;});setPlaybackFidelity(v);autoPrepRefresh();drawInner();}),
        h('p', { class: 'fine' }, 'Conserve les effets des banques et ceux que tu as choisis. Retire les graves artificiels du haut-parleur, la finition automatique, le nivellement interne des notes liées et les variations automatiques de hauteur, de gain et de vibrato. La compensation globale des aigus et les résonances ajoutées du piano, le chorus automatique des pupitres et leur placement automatique en salle sont contournés. Les ambiances de piste choisies restent actives. Les articulations et le vibrato demandés explicitement restent disponibles. Les échantillons ne subissent plus d’égalisation irréversible au chargement. Les cordes, vents, cuivres et voix sans transitions enregistrées sont reliés sans glissement synthétique, même en Portamento. Les transitions enregistrées restent actives. Le limiteur de sécurité reste actif. S’applique aussi aux exports. Le mode léger automatique reste inactif pour préserver les couches et les effets : en cas de surcharge, préparer le morceau ou choisir explicitement le mode léger.'),
        h('p', { class: 'sheet-label' }, 'Finition automatique du son'),
        seg([{ value: true, label: 'Activée' }, { value: false, label: 'Désactivée' }], s.finish !== false, v => { updateSettings(x => { x.finish = v; }); setFinish(v); if(v&&state.settings.playbackFidelity!==false)toast('La finition reste contournée tant que l’écoute fidèle est activée.'); drawInner(); }),
        h('p', { class: 'fine' }, 'Contournée en écoute fidèle. Sinon, quand le mastering est éteint, le morceau passe par un égaliseur doux, une légère colle et un réglage de volume (vers −14 LUFS), puis un limiteur propre : un son plus plein et plus fort sur toutes les enceintes. Les nuances sont gardées : à l\'export, le volume est mesuré sur tout le morceau et corrigé d\'un seul gain ; à l\'écoute, il suit les passages les plus forts (un p reste p). Les pistes séparées restent brutes.'),
        h('p', { class: 'sheet-label' }, 'Accompagnement préparé automatiquement'),
        seg([{ value: true, label: 'Activé' }, { value: false, label: 'Désactivé' }], s.autoPrep !== false, v => { updateSettings(x => { x.autoPrep = v; }); autoPrepRefresh(); drawInner(); }),
        (() => { const a = autoPrepState(); return h('p', { class: 'fine' }, 'Quand tu ne touches plus au morceau pendant 5 s, toutes les pistes sauf celle que tu modifies sont calculées en fond : à l\'écoute, la tablette ne calcule en direct que cette piste. Console, master et mastering s\'appliquent comme avant ; rien n\'est enregistré. Pas avec un tempo variable, une piste en solo, ni au-delà de 4 min. ' + (a.running ? 'Calcul en cours…' : a.ready ? `Prêt : ${a.tracks} pistes préparées.` : 'Rien de préparé pour l\'instant.')); })(),
        h('p', { class: 'sheet-label' }, 'Réserve de volume automatique'),
        seg([{ value: true, label: 'Activée' }, { value: false, label: 'Désactivée' }], s.autoHeadroom !== false, v => { updateSettings(x => { x.autoHeadroom = v; }); setAutoHeadroom(v); drawInner(); }),
        h('p', { class: 'fine' }, 'Contournée en écoute fidèle (l’export n’a pas cette baisse). Sinon, si le limiteur de sécurité doit sans cesse écraser les crêtes (son « compressé »), le niveau qui lui arrive baisse un peu (−6 dB au plus), puis remonte quand le morceau se calme. Écoute seulement ; aucun calcul en plus.'),
        h('p', { class: 'sheet-label' }, 'Compensation des aigus'),
        seg([{ value: true, label: 'Activée' }, { value: false, label: 'Désactivée' }], s.hfComp !== false, v => { updateSettings(x => { x.hfComp = v; }); setHfComp(v); drawInner(); }),
        h('p', { class: 'fine' }, 'Le navigateur lit les sons transposés ou à une autre fréquence en perdant des aigus (−1,5 dB à 10 kHz, −5 dB à 18 kHz ; sur la tablette, c\'est le cas de toutes les notes). Un seul filtre sur le master rend cet air perdu.'),
        h('p', { class: 'sheet-label' }, 'Jeu naturel des instruments'),
        seg([{ value: true, label: 'Activé' }, { value: false, label: 'Désactivé' }], s.variation !== false, v => { updateSettings(x => { x.variation = v; }); setVariation(v); drawInner(); }),
        h('p', { class: 'fine' }, 'Aucune note n\'est jouée deux fois exactement pareil : une note répétée alterne avec l\'enregistrement voisin, chaque note varie de quelques centièmes de ton et de quelques dixièmes de décibel, et les notes douces du piano ou de la harpe sont plus rondes. Fini l\'effet « mitraillette ». Le résultat reste identique d\'un export à l\'autre.'),
        h('p', { class: 'sheet-label' }, 'Scène orchestrale'),
        seg([{ value: 'measured', label: 'Salle mesurée' }, { value: 'computed', label: 'Calculée' }, { value: 'off', label: 'Désactivée' }], s.stageMode || (s.stage === false ? 'off' : 'measured'), v => { updateSettings(x => { x.stageMode = v; x.stage = v !== 'off'; }); setStageMode(v); drawInner(); }),
        h('p', { class: 'fine' }, 'Les cordes sonnent devant, les bois au milieu, les cuivres, le chœur et les percussions au fond. Salle mesurée : chaque pupitre reçoit les premières réflexions réellement mesurées à sa place sur la scène de St Paul\'s Hall (Huddersfield, temps de réverbération 2,1 s), et la salle partagée des envois de réverbération est cette même salle ; active aussi en écoute fidèle, sans toucher aux échantillons. Calculée : la scène des versions précédentes (contournée en écoute fidèle). Réponses de salle : bibliothèque MAIR, H. Lee et C. Millns, Applied Psychoacoustics Lab, University of Huddersfield (CC BY 4.0).'),
        h('p', { class: 'sheet-label' }, 'Écoute sur les haut-parleurs'),
        seg([{value:'source',label:'Source'},{value:'clarity',label:'Clarté légère'}],s.speakerMonitor?.profile||'source',v=>{updateSettings(x=>{x.speakerMonitor={profile:v,amount:x.speakerMonitor?.amount??.5};});setSpeakerMonitor(state.settings.speakerMonitor);drawInner();}),
        (()=>{const input=h('input',{type:'range',min:0,max:1,step:.05,value:s.speakerMonitor?.amount??.5,'aria-label':'Intensité de clarté haut-parleurs'}),out=h('output',{},Math.round((s.speakerMonitor?.amount??.5)*100)+' %');input.addEventListener('input',()=>{out.textContent=Math.round(+input.value*100)+' %';setSpeakerMonitor({profile:state.settings.speakerMonitor?.profile||'source',amount:+input.value});});input.addEventListener('change',()=>{updateSettings(x=>{x.speakerMonitor={profile:x.speakerMonitor?.profile||'source',amount:+input.value};});});return h('label',{class:'check-row'},'Dégager le bas-médium',input,out);})(),
        h('p',{class:'fine'},'Source conserve le signal. Clarté légère atténue doucement la zone autour de 330 Hz (jusqu’à −4 dB), sans ajouter de basses, d’harmoniques, de compression ou de réverbération. Compare pendant la même phrase : le son plus fort n’est pas forcément meilleur. Adaptation manuelle non calibrée, à apprécier sur la tablette. Active seulement sur les haut-parleurs ; casque, Bluetooth, exports et projets conservés.'),
        h('p', { class: 'sheet-label' }, 'Mode économie'),
        seg([{ value: 'auto', label: 'Automatique' }, { value: 'on', label: 'Activé' }, { value: 'off', label: 'Désactivé' }], s.lowPower || 'auto', v => { updateSettings(x => { x.lowPower = v; }); applyLowPower(); drawInner(); }),
        h('p', { class: 'fine' }, (isLowPower() ? 'Actif : animations et transparences coupées, tampon audio plus sûr ; son et polyphonie conservés. ' : 'Inactif : tous les effets visuels. ') + 'En automatique, il s\'active sur les appareils modestes : peu de mémoire ou de cœurs, ou calcul du son trop lent'
          + (speedProbe() ? ` (mesuré : un tutti de 48 notes demande ${String(speedProbe().pct).replace('.', ',')} % du temps de lecture${speedProbe().pct > SLOW_PCT ? ', c\'est juste' : ', c\'est confortable'}).` : ' (mesure faite peu après le démarrage).')),
        h('button',{class:'btn wide',onclick:openDiagnostics},'Diagnostic audio et mémoire de la tablette'),
        h('p', { class: 'sheet-label' }, 'Banques de sons'),
        h('button', { class: 'btn wide', onclick: () => openPacksSheet() }, svg(ICONS.piano), installedPacks().length ? `Banques ajoutées : ${installedPacks().length} · gérer` : 'Ajouter une banque de sons (.zip)'),
        h('p', { class: 'sheet-label' }, 'Effets du projet'),
        h('button', { class: 'btn wide', onclick: () => openFxConsole() }, svg(ICONS.fx), `Console d'effets · ${fxName(state.project.fx)}`),
        h('button', { class: 'btn wide', onclick: () => openSoundsSheet() }, svg(ICONS.piano), 'Sons des instruments'),
        h('p', { class: 'sheet-label' }, 'Nom des notes'),
        seg([{ value: 'fr', label: 'Do Ré Mi' }, { value: 'en', label: 'C D E (Cubase)' }], s.notation, v => { updateSettings(x => { x.notation = v; }); setNotation(v); drawInner(); }),
        h('p', { class: 'sheet-label' }, 'Volume'), vol,
        h('p', { class: 'sheet-label' }, 'Décompte avant d\'enregistrer'),
        seg([{ value: 0, label: 'Aucun' }, { value: 1, label: '1 mesure' }, { value: 2, label: '2 mesures' }], s.countIn === false ? 0 : (s.countBars || 1), v => { updateSettings(x => { x.countIn = v > 0; x.countBars = v || 1; }); drawInner(); }),
        h('p', { class: 'fine' }, (s.recBeats ? `Durée d'enregistrement : ${s.recBeats} temps, puis arrêt automatique.` : 'Durée d\'enregistrement : libre.') + ' Pour la changer, fais un appui long sur ● dans le studio.'),
        h('p', { class: 'sheet-label' }, 'Vibrations'),
        seg([{ value: true, label: 'Activées' }, { value: false, label: 'Désactivées' }], s.haptics, v => { updateSettings(x => { x.haptics = v; }); drawInner(); }),
        h('div', { class: 'col-gap top' },
          h('button', { class: 'btn ghost', onclick: () => {  document.querySelector('.sheet-backdrop')?.click(); setTimeout(() => startTutorial(true), 350); } }, 'Revoir le tutoriel')),

        h('p', { class: 'sheet-label' }, 'Confidentialité'),
        h('p', { class: 'fine' }, 'Pupitre ne collecte aucune donnée et n\'utilise pas Internet : pas de compte, pas de publicité, pas de statistiques. Tes morceaux, tes réglages et tes banques de sons restent sur cet appareil. Les fichiers que tu exportes ou partages ne vont que là où tu les envoies.'),
        h('p', { class: 'fine' }, `Pupitre ${APP_VERSION}`),
        h('p', { class: 'fine' }, 'Convention : Do4 = do central (MIDI 60). Dans Cubase, le do central s\'affiche C3 par défaut.'),
        h('p', { class: 'fine' }, 'Crédits : échantillons d\'instruments issus de la soundfont Musyng Kite (via midi-js-soundfonts, licence Creative Commons BY-SA 3.0) et des bibliothèques VSCO 2 Community Edition et VCSL de Versilian Studios (CC0, domaine public), convertis en mono et normalisés. Polices Instrument Serif, Figtree et IBM Plex Mono sous licence SIL OFL 1.1. Partition affichée avec abcjs (licence MIT).'));
    };
    drawInner();
  });
}

// Appelé par Android quand l'appli passe en arrière-plan
window.pupitrePause = () => { document.dispatchEvent(new Event('pupitre-pause')); transport.stop(); flushSave(); audioSuspend(); };
// 3.18.4 : retour dans l'appli : moteur audio recréé (voir audioResume)
window.pupitreResume = () => audioResume();
document.addEventListener('visibilitychange', () => { if (document.hidden) { transport.stop(); audioSuspend(); } else audioResume(); });
document.addEventListener('save-error', () => toast('Sauvegarde indisponible : exporte une copie de ton projet.'));

// ---------- Démarrage ----------
applyLowPower();
scheduleSpeedProbe(() => toast('Ton appareil calcule le son lentement : mode économie activé pour éviter les ralentissements (Réglages pour le changer).'));
document.addEventListener('pointerdown', () => ensureAudio(), { once: true });
if (bridge && bridge.ready) bridge.ready();
// les banques de sons ajoutées sont chargées avant le premier écran ; puis le tutoriel pour un nouvel utilisateur
// tutoriel : seulement pour un nouvel utilisateur (les utilisateurs des versions précédentes ne le voient pas)
if (state.settings.tutorialDone === undefined && (state.progress.onboarded || (state.project.song && state.project.song.tracks.some(t => t.clips.length)))) updateSettings(x => { x.tutorialDone = true; });
// 3.26.19 : ménage automatique des sons inutilisés, au calme (45 s après l'ouverture puis toutes les 6 h, jamais pendant la lecture)
function scheduleAutoClean() {
  const run = async () => {
    if (state.settings.autoClean === false) return;
    if (transport.playing || document.hidden) { setTimeout(run, 60e3); return; }
    try { const { autoCleanOrphans } = await import('./device-check.js'); const r = await autoCleanOrphans(); if (r?.bytes > 50 * 1048576) toast('Ménage : ' + (r.bytes / 1073741824 >= 1 ? (r.bytes / 1073741824).toFixed(1).replace('.', ',') + ' Go' : Math.round(r.bytes / 1048576) + ' Mo') + ' de sons inutilisés supprimés.'); } catch (_) { /* nouvel essai au prochain passage */ }
  };
  setTimeout(run, 45e3); setInterval(run, 6 * 3600e3);
}
Promise.all([loadPacks().catch(() => {}), initStore()]).finally(() => { initBankConfig(); render(); scheduleFolderScan(); scheduleAutoClean(); if (!state.settings.tutorialDone) setTimeout(() => startTutorial(false), 700); });

document.addEventListener('transport', () => { if (bridge?.keepAwake) bridge.keepAwake(transport.playing||!!document.querySelector('.kb-panel')); });

document.addEventListener('audio-output-drift',()=>{const L=outputInfo().renderLoad,pct=L&&L.now!=null?Math.round(Math.max(L.now,L.avg||0)*100):null;toast('Sortie audio instable'+(pct!=null?` (moteur chargé à ${pct} %)`:'')+'. Utilise Préparer pour alléger la lecture du morceau.');});
// 3.26.27 : garde de stabilité (audio.js) : tampon agrandi à l'arrêt de la lecture, retenu pour les prochaines séances
document.addEventListener('audio-stable',()=>{updateSettings(x=>{x.autoStable=true;});toast('Coupures du son mesurées : à l’arrêt de la lecture, le tampon de sortie passe de 100 à 170 ms (plus de marge pour la tablette). Réglages › Sortie audio › Automatique pour revenir.');});
document.addEventListener('audio-light',e=>toast(`Lecture légère activée (moteur à ${Math.round((e.detail?.load||.8)*100)} %) : écoute allégée, export intact. Réglages › Lecture légère pour la désactiver.`));
// 3.26.2 : la tablette ne calcule plus le son assez vite (charge mesurée dans le moteur audio)
document.addEventListener('audio-overload',e=>toast(`Moteur audio chargé à ${Math.round((e.detail?.load||1)*100)} % : le son peut grésiller. Touche Préparer (à côté de Lecture) pour écouter ce morceau sans surcharge.`));


