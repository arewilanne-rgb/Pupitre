import {projectIdentity} from './project-library.js';
import {markDuration} from './runtime-metrics.js';
// État de l'application : projet en cours, réglages, progression et carnet d'idées.
// Tout est conservé localement sur l'appareil (localStorage de la WebView).

import { EFFECTS, defaultParams } from './fxrack.js';
import { presetFx, normalizeFx } from './fx.js';
import { readSavedState, writeSavedState, writeCarnet, snapshots, validState, loadCarnet, mirrorProject, loadMirror } from './recovery.js';
import * as recovery from './recovery.js';

const loadedState=readSavedState();
export const recoveryStatus=loadedState;
export const recoveryCopies=()=>snapshots().map(x=>({key:x.key,at:x.at,name:x.data.project?.name||'Morceau'}));
export function restoreRecovery(key) {
  const snapshot=snapshots().find(x=>x.key===key);
  if(!snapshot?.data.project)return false;
  update(pr=>{Object.keys(pr).forEach(k=>delete pr[k]);Object.assign(pr,{...newProject(),...snapshot.data.project});});
  return true;
}

export function defaultLayers() {
  return {
    mel: { inst: 'vln1', dbl: null, dblOct: 0, oct: 0, dyn: 'mf', on: true },
    cc: { inst: 'vla', dbl: null, dblOct: 0, oct: 0, dyn: 'mp', on: true },
    harm: { inst: 'vln2', dbl: null, dblOct: 0, oct: 0, dyn: 'p', on: true },
    bass: { inst: 'vc', dbl: 'cb', dblOct: 0, oct: 0, dyn: 'mf', on: true },
  };
}

export function defaultArrangement() {
  return {
    sections: [
      { id: 'intro', on: true, src: 'main', tex: 'tenu', int: 1, theme: null },
      { id: 'A', on: true, src: 'main', tex: 'tenu', int: 2, theme: 'vln1' },
      { id: 'B', on: true, src: 'contrast', tex: 'arpege', int: 3, theme: 'hb' },
      { id: 'C', on: false, src: 'C', tex: 'pizz', int: 3, theme: 'cl' },
      { id: 'A2', on: true, src: 'main', tex: 'ostinato', int: 5, theme: 'vln1' },
      { id: 'coda', on: true, src: 'main', tex: 'tenu', int: 2, theme: null },
    ],
  };
}

export function newProject(name = 'Première idée') {
  return {
    v: 1,
    projectId:'project-'+(globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)),
    name,
    created: Date.now(),
    keyId: 'Am',
    bpm: 80,
    prog: ['i', 'VI', 'III', 'VII'],
    style: 'tenu',
    padInst: 'strings',
    melody: [],
    melodyInst: 'vln1',
    melodyOct: 0,
    melodyDyn: 'mf',
    melodyStack: [],
    melodyMute: false,
    melodyScale: 'key',
    tracks: [],
    parts: {},
    editPart: 'A',
    voicings: null,
    voicingsSig: '',
    layers: defaultLayers(),
    arr: defaultArrangement(),
    fx: presetFx('concert'),
    variants: {},
    mix: {},
  };
}

function defaults() {
  return {
    project: newProject(),
    settings: { hall: 'salle', notation: 'fr', haptics: true, volume: 0.9, userFx: [] },
    progress: { done: {}, visited: {}, exported: 0, onboarded: false },
    carnet: [],
  };
}

let data = load();

function load() {
  try {
    const d=loadedState.data;
    if (!d) return defaults();
    const base = defaults();
    const merged = {
      project: { ...base.project, ...(d.project || {}),...(d.project?{projectId:projectIdentity(d.project)}:{}) },
      settings: { ...base.settings, ...(d.settings || {}) },
      progress: { ...base.progress, ...(d.progress || {}) },
      carnet: Array.isArray(d.carnet) ? d.carnet : [],
    };
    merged.project.layers = { ...defaultLayers(), ...(merged.project.layers || {}) };
    if (!merged.project.arr || !Array.isArray(merged.project.arr.sections)) merged.project.arr = defaultArrangement();
    // anciens projets : l'acoustique choisie dans les réglages devient le preset d'effets
    if (!d.project || !d.project.fx) merged.project.fx = presetFx({ studio: 'studio', cathedrale: 'cathedrale' }[merged.settings.hall] || 'concert');
    else merged.project.fx = { ...normalizeFx(merged.project.fx), preset: merged.project.fx.preset || 'perso' };
    if (!Array.isArray(merged.settings.userFx)) merged.settings.userFx = [];
    if (!merged.project.variants || typeof merged.project.variants !== 'object') merged.project.variants = {};
    if (!Array.isArray(merged.project.tracks)) merged.project.tracks = [];
    if (!merged.project.mix || typeof merged.project.mix !== 'object') merged.project.mix = {};
    if (!merged.project.parts || typeof merged.project.parts !== 'object') merged.project.parts = {};
    if (!merged.project.arr.sections.some(x => x.id === 'C')) {
      const i = merged.project.arr.sections.findIndex(x => x.id === 'B');
      merged.project.arr.sections.splice(i + 1, 0, { id: 'C', on: false, src: 'C', tex: 'pizz', int: 3, theme: 'cl' });
    }
    if (!Array.isArray(merged.project.melodyStack)) merged.project.melodyStack = [];
    return merged;
  } catch (e) {
    return defaults();
  }
}

// Le projet sérialisé est gardé en cache : une modification ne coûte qu'une copie et une sérialisation,
// et la sauvegarde réutilise ce texte au lieu de tout reconvertir.
let projCache = null;
let carnetDirty = true; // première sauvegarde : le carnet passe dans sa propre clé
function projectJson() { if (projCache === null) projCache = JSON.stringify(data.project); return projCache; }
let saveTimer = null;
export function flushSave() {
  clearTimeout(saveTimer);
  if (!storeReady) return; // avant la lecture de la base : ne rien écraser saveTimer = null;
  const now = Date.now();
  if (carnetDirty && carnetLoaded) { carnetDirty = false; writeCarnet(data.carnet).catch(() => { carnetDirty = true; document.dispatchEvent(new CustomEvent('save-error')); }); }
  const serializationStarted=performance.now();const raw = '{"project":' + projectJson() + ',"settings":' + JSON.stringify(data.settings) + ',"progress":' + JSON.stringify(data.progress) + ',"savedAt":' + now + '}';
  markDuration('save.serialize',serializationStarted);const storageStarted=performance.now();let ok = true;
  try { writeSavedState({ project: data.project, settings: data.settings, progress: data.progress }, localStorage, now, raw); }
  catch (e) { ok = false; }
  markDuration('save.localStorage',storageStarted);
  // copie dans la base à chaque sauvegarde ; si localStorage est plein, c'est elle qui sera relue au démarrage
  if (raw !== lastMirror) mirrorProject(raw, now).then(() => { lastMirror = raw; }, () => { if (!ok) document.dispatchEvent(new CustomEvent('save-error')); });
  else if (!ok) { /* déjà copié dans la base */ }
}
let lastMirror = null;
// Démarrage : carnet lu dans la base (et migré depuis localStorage), projet repris de la base s'il y est plus récent
let storeReady = false;
let carnetLoaded = false;
function mergeCarnet(fromDb) {
  // versions ajoutées pendant que la base répondait : gardées en plus de celles de la base
  const extra = data.carnet.filter(x => !fromDb.some(y => y.uid === x.uid));
  data.carnet = fromDb.concat(extra);
  if (extra.length) carnetDirty = true;
  carnetLoaded = true;
}
export async function initStore() {
  try {
    const carnetP = loadCarnet(), mirrorP = loadMirror();
    // une base qui tarde ne doit pas bloquer l'ouverture de l'appli (2,5 s au plus)
    const late = new Promise(r => setTimeout(() => r('late'), 2500));
    const res = await Promise.race([Promise.all([carnetP, mirrorP]), late]);
    if (res === 'late') { carnetP.then(c => { if (c) mergeCarnet(c); else carnetLoaded = true; scheduleSave(); }); storeReady = true; return; }
    const [carnet, mirror] = res;
    if (carnet) mergeCarnet(carnet);
    else { carnetLoaded = true; if (data.carnet.length) carnetDirty = true; } // ancien carnet de localStorage : passera dans la base
    const lsAt = (loadedState.data && loadedState.data.savedAt) || 0;
    if (mirror && mirror.at > lsAt) { // même instant = même sauvegarde réussie des deux côtés
      const d = JSON.parse(mirror.raw);
      if (validState(d) && d.project) {
        data.project = { ...newProject(), ...d.project };
        if (d.settings) data.settings = { ...data.settings, ...d.settings };
        if (d.progress) data.progress = { ...data.progress, ...d.progress };
        projCache = null; recoveryStatus.fromDb = true;
      }
    }
  } catch (_) { carnetLoaded = true; /* la base est un complément : localStorage suffit */ }
  storeReady = true;
  scheduleSave();
}
// Sauvegarde différée : regroupe les gestes rapides, écrit quand l'appareil est libre
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { if (window.requestIdleCallback) requestIdleCallback(() => flushSave(), { timeout: 1500 }); else flushSave(); }, 700);
}
// Appelée par les modules qui modifient le projet directement : le cache est invalidé
export function save() { projCache = null; scheduleSave(); }
window.pupitreFlushSave = flushSave;
window.addEventListener('pagehide', flushSave);
document.addEventListener('visibilitychange', () => { if (document.hidden) flushSave(); });

export const state = {
  get project() { return data.project; },
  set project(p) { data.project = p; projCache = null; clearHistory(); scheduleSave(); emit(); },
  get settings() { return data.settings; },
  get progress() { return data.progress; },
  get carnet() { return data.carnet; },
};

const listeners = new Set();
export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit() { listeners.forEach(fn => { try { fn(); } catch (e) { console.error(e); } }); }

// ---- Historique : annuler / rétablir ----
// Chaque modification du projet garde l'état précédent. Les gestes rapprochés (moins de 450 ms)
// forment une seule étape, pour qu'un glissé ou une rafale de notes s'annule d'un coup.
const past = [];
const future = [];
// 3.26.30 : heure de chaque étape (alignée sur past / future) pour l'historique visible
const pastAt = [], futureAt = [];
let lastPush = 0;
function clearHistory() { past.length = 0; future.length = 0; pastAt.length = 0; futureAt.length = 0; lastPush = 0; }
// Mémoire bornée : 80 étapes au plus, et pas plus d'environ 30 Mo de copies (un gros projet de 1,6 Mo garde
// encore une quinzaine d'étapes) ; sinon un long travail sur un gros morceau remplissait la mémoire du téléphone
// et tout ralentissait (ramasse-miettes de plus en plus fréquent).
const HISTORY_CHARS = 30e6;
function remember(before) {
  const now = Date.now();
  if (now - lastPush > 450 || !past.length) {
    past.push(before); pastAt.push(now);
    if (past.length > 80) { past.shift(); pastAt.shift(); }
    let total = 0; for (const x of past) total += x.length;
    while (past.length > 10 && total > HISTORY_CHARS) { total -= past.shift().length; pastAt.shift(); }
  }
  lastPush = now;
  future.length = 0; futureAt.length = 0;
}
// 3.26.4 : sons (médias importés ou rendus) encore utilisés quelque part : projet, carnet, annuler/rétablir, copies de
// secours. Tout le reste du stockage des sons est orphelin (rendus abandonnés, anciennes préparations).
// 3.26.19 : le projet, le carnet (lu depuis la base) et l'historique sont chargés : la liste des sons utilisés est complète
export const storageVerified = () => storeReady && carnetLoaded && recovery.carnetReadOk;
export function referencedAssetIds() {
  const ids = new Set(), re = /"assetId":"(a[0-9a-f]{64})"/g;
  const scan = t => { if (typeof t !== 'string') t = JSON.stringify(t); if (!t) return; let m; re.lastIndex = 0; while ((m = re.exec(t))) ids.add(m[1]); };
  scan(data.project); scan(data.carnet); past.forEach(scan); future.forEach(scan);
  try { snapshots().forEach(x => scan(x.data)); } catch (_) { /* copies de secours illisibles */ }
  return ids;
}
export const canUndo = () => past.length > 0;
export const canRedo = () => future.length > 0;
export function undo() {
  if (!past.length) return false;
  future.push(projectJson()); futureAt.push(pastAt.pop() ?? Date.now());
  projCache = past.pop();
  data.project = JSON.parse(projCache);
  lastPush = 0;
  scheduleSave(); emit();
  return true;
}
export function redo() {
  if (!future.length) return false;
  past.push(projectJson()); pastAt.push(futureAt.pop() ?? Date.now());
  projCache = future.pop();
  data.project = JSON.parse(projCache);
  lastPush = 0;
  scheduleSave(); emit();
  return true;
}

// Historique visible : étapes du plus récent au plus ancien. Chaque étape = { before, after, at } (textes JSON) ;
// `undone` : étapes annulées (rétablissables), de la prochaine à rétablir à la plus lointaine.
export function historySteps(max = 30) {
  const done = [], undone = [], cur = projectJson();
  for (let i = past.length - 1, after = cur; i >= 0 && done.length < max; i--) { done.push({ before: past[i], after, at: pastAt[i] }); after = past[i]; }
  for (let i = future.length - 1, before = cur; i >= 0 && undone.length < max; i--) { undone.push({ before, after: future[i], at: futureAt[i] }); before = future[i]; }
  return { done, undone };
}
// revenir de n étapes en arrière (n > 0) ou en avant (n < 0), en une seule mise à jour de l'écran
export function travel(n) {
  let moved = 0;
  const step = n > 0 ? () => { if (!past.length) return false; future.push(projectJson()); futureAt.push(pastAt.pop() ?? Date.now()); projCache = past.pop(); return true; }
    : () => { if (!future.length) return false; past.push(projectJson()); pastAt.push(futureAt.pop() ?? Date.now()); projCache = future.pop(); return true; };
  for (let k = 0; k < Math.abs(n) && step(); k++) moved++;
  if (!moved) return 0;
  data.project = JSON.parse(projCache); lastPush = 0; scheduleSave(); emit();
  return moved;
}
export function update(mutator) {
  const before = projectJson();
  const draft=JSON.parse(before);
  mutator(draft); // transaction : une exception ne laisse jamais un projet partiellement modifié
  const after = JSON.stringify(draft);
  if (after !== before) {remember(before);data.project=draft;projCache=after;}
  scheduleSave();
  emit();
}

// Modification automatique (création du morceau au premier lancement…) : pas d'étape d'annulation,
// sinon « Annuler » ramènerait à un projet sans morceau et le recréerait en effaçant « Rétablir »
export function updateQuiet(mutator) {
  const draft = JSON.parse(projectJson());
  mutator(draft);
  data.project = draft; projCache = null;
  scheduleSave(); emit();
}
export function updateSettings(mutator) { mutator(data.settings); scheduleSave(); emit(); }
export function updateProgress(mutator) { mutator(data.progress); scheduleSave(); emit(); }

// ---- Carnet ----
export function saveToCarnet(name) {
  data.project.projectId=projectIdentity(data.project);
  const copy = JSON.parse(JSON.stringify(data.project));
  copy.name = name || copy.name;
  copy.saved = Math.max(Date.now(),data.carnet.reduce((n,v)=>Number.isFinite(v.saved)?Math.max(n,v.saved+1):n,0));
  copy.uid = 'i' + Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9);
  data.carnet.unshift(copy);
  data.project.name = copy.name;
  projCache = null; carnetDirty = true;
  scheduleSave(); emit();
  return copy;
}

export function loadFromCarnet(uid) {
  const it = data.carnet.find(x => x.uid === uid);
  if (!it) return;
  const p = JSON.parse(JSON.stringify(it));
  remember(projectJson());
  data.project = { ...newProject(), ...p,projectId:projectIdentity(p) };
  projCache = null;
  scheduleSave(); emit();
}

// ---------- Noms des projets (3.16.2) ----------
// Beaucoup d'anciens projets portent le même nom (« Première idée », « Morceau »…) : impossible de les
// distinguer dans le carnet ou après un scan. Nom daté pour les nouveaux projets, renommage, et un bouton
// qui rend uniques les noms en double (date et heure d'enregistrement ajoutées).
export const GENERIC_NAMES = ['Première idée', 'Nouvelle idée', 'Morceau', 'Sans titre', 'Idée', 'Nouveau morceau'];
const shortDate = t => new Date(t || Date.now()).toLocaleString('fr-FR', { day: 'numeric', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', '');
export function datedName(base = 'Idée', t = Date.now()) { return (base + ' du ' + shortDate(t)).slice(0, 40); }
// Générateur de noms (3.17) : « La Forge oubliée », « Le Phare des marées », « Brume d'automne »…
// Plusieurs milliers de combinaisons ; jamais un nom déjà pris dans le carnet ou par le morceau ouvert.
const NOUNS = [['Forge', 'f'], ['Phare', 'm'], ['Brume', 'f'], ['Citadelle', 'f'], ['Rivage', 'm'], ['Comète', 'f'], ['Sentier', 'm'], ['Horizon', 'm'], ['Lanterne', 'f'], ['Royaume', 'm'],
  ['Clairière', 'f'], ['Orage', 'm'], ['Étoile', 'f'], ['Jardin', 'm'], ['Tempête', 'f'], ['Voyage', 'm'], ['Aurore', 'f'], ['Labyrinthe', 'm'], ['Cathédrale', 'f'], ['Désert', 'm'],
  ['Marée', 'f'], ['Glacier', 'm'], ['Plaine', 'f'], ['Volcan', 'm'], ['Mémoire', 'f'], ['Rêve', 'm'], ['Ballade', 'f'], ['Chant', 'm'], ['Île', 'f'], ['Sanctuaire', 'm'],
  ['Valse', 'f'], ['Nocturne', 'm'], ['Odyssée', 'f'], ['Refuge', 'm'], ['Cascade', 'f'], ['Écho', 'm'], ['Flamme', 'f'], ['Rivière', 'f'], ['Tour', 'f'], ['Navire', 'm'],
  ['Prairie', 'f'], ['Silence', 'm'], ['Danse', 'f'], ['Feu', 'm'], ['Lune', 'f'], ['Soleil', 'm'], ['Forêt', 'f'], ['Rempart', 'm'], ['Source', 'f'], ['Ciel', 'm']];
const ADJ = [['oublié', 'oubliée'], ['silencieux', 'silencieuse'], ['lointain', 'lointaine'], ['perdu', 'perdue'], ['secret', 'secrète'], ['éternel', 'éternelle'], ['sauvage', 'sauvage'],
  ['brisé', 'brisée'], ['endormi', 'endormie'], ['doré', 'dorée'], ['écarlate', 'écarlate'], ['ancien', 'ancienne'], ['fragile', 'fragile'], ['immense', 'immense'], ['nocturne', 'nocturne'],
  ['caché', 'cachée'], ['enchanté', 'enchantée'], ['voilé', 'voilée'], ['glacé', 'glacée'], ['lumineux', 'lumineuse'], ['sombre', 'sombre'], ['infini', 'infinie'], ['suspendu', 'suspendue'],
  ['vagabond', 'vagabonde'], ['solitaire', 'solitaire'], ['brûlant', 'brûlante'], ['argenté', 'argentée'], ['englouti', 'engloutie'], ['furtif', 'furtive'], ['paisible', 'paisible']];
const OF = ['des marées', 'du nord', 'des cendres', 'de l\'aube', 'des anciens', 'd\'automne', 'des étoiles', 'du crépuscule', 'des géants', 'd\'hiver', 'des brumes', 'du vent', 'des rois', 'de verre', 'd\'ambre', 'des songes', 'de pierre', 'des abysses', 'du matin', 'des oubliés'];
const elide = (art, w) => /^[aeiouyéèêâîôûh]/i.test(w) ? 'L\'' + w : art + ' ' + w;
export function randomName(base = '') {
  const taken = new Set([...data.carnet.map(x => x.name), data.project && data.project.name]);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  for (let i = 0; i < 60; i++) {
    const [n, g] = pick(NOUNS), [am, af] = pick(ADJ), adj = g === 'f' ? af : am, r = Math.random();
    let name = r < 0.4 ? elide(g === 'f' ? 'La' : 'Le', n) + ' ' + adj : r < 0.8 ? elide(g === 'f' ? 'La' : 'Le', n) + ' ' + pick(OF) : n + ' ' + adj;
    name = (base ? base + ' — ' + name : name).slice(0, 40);
    if (!taken.has(name)) return name;
  }
  return datedName(base || 'Idée');
}
export function renameInCarnet(uid, name) {
  const it = data.carnet.find(x => x.uid === uid);
  const clean = String(name || '').trim().slice(0, 40);
  if (!it || !clean) return false;
  it.name = clean; carnetDirty = true; scheduleSave(); emit();
  return true;
}
export function duplicateNameCount() {
  const n = new Map(); data.carnet.forEach(x => n.set(x.name, (n.get(x.name) || 0) + 1));
  return [...n.values()].filter(c => c > 1).reduce((a, c) => a + c, 0);
}
export function distinguishCarnetNames() {
  // noms en double : un nom générique (« Première idée »…) est remplacé par un nom tiré au hasard, un vrai nom
  // garde son début et reçoit un nom au hasard en suffixe. Rien n'est supprimé ni fusionné.
  const groups = new Map(); data.carnet.forEach(x => { if (!groups.has(x.name)) groups.set(x.name, []); groups.get(x.name).push(x); });
  let changed = 0;
  groups.forEach((list, name) => {
    if (list.length < 2) return;
    list.forEach(x => { x.name = GENERIC_NAMES.includes(name) || !name ? randomName() : randomName(String(name).slice(0, 16)); changed++; });
  });
  if (changed) { carnetDirty = true; scheduleSave(); emit(); }
  return changed;
}

export async function deleteCarnetVersions(uids){
 if(!carnetLoaded)throw Error('Attends la fin du chargement des versions.');
 const ids=new Set(uids.filter(x=>typeof x==='string'&&x)),removed=data.carnet.filter(v=>ids.has(v.uid));if(!removed.length)return 0;
 data.carnet=data.carnet.filter(v=>!ids.has(v.uid));const next=data.carnet;carnetDirty=true;projCache=null;scheduleSave();emit();
 try{await writeCarnet(next);if(data.carnet===next)carnetDirty=false;return removed.length;}
 catch(e){const have=new Set(data.carnet.map(v=>v.uid));data.carnet=data.carnet.concat(removed.filter(v=>!have.has(v.uid)));carnetDirty=true;scheduleSave();emit();throw Error('Suppression non enregistrée : versions conservées.');}
}
export function deleteFromCarnet(uid) {
  data.carnet = data.carnet.filter(x => x.uid !== uid);
  carnetDirty = true;
  scheduleSave(); emit();
}

// Restauration d'une sauvegarde complète : les morceaux s'ajoutent au carnet, rien n'est écrasé.
export function importBackup(projects, extra = {}) {
  const have = new Set(data.carnet.map(x => x.uid));
  let added = 0;
  projects.forEach(p => {
    const copy = JSON.parse(JSON.stringify(p));
    if (copy.uid && have.has(copy.uid)) return; // déjà dans le carnet
    if (!copy.uid) copy.uid = 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    copy.saved = copy.saved || Date.now();
    data.carnet.push(copy); have.add(copy.uid); added++;
  });
  data.carnet.sort((a, b) => (b.saved || b.created || 0) - (a.saved || a.created || 0));
  if (Array.isArray(extra.userFx)) {
    const names = new Set(data.settings.userFx.map(u => u.name));
    data.settings.userFx = [...data.settings.userFx, ...extra.userFx.filter(u => u && typeof u.name === 'string' && !names.has(u.name))].slice(0, 12);
  }
  if (extra.instPresets && typeof extra.instPresets === 'object') {
    const mine = data.settings.instPresets = data.settings.instPresets || {};
    Object.entries(extra.instPresets).forEach(([inst, list]) => {
      if (!Array.isArray(list)) return;
      const ids = new Set((mine[inst] || []).map(x => x.id));
      mine[inst] = [...(mine[inst] || []), ...list.filter(x => x && !ids.has(x.id))].slice(0, 30);
    });
  }
  if (extra.fxPresets && typeof extra.fxPresets === 'object') {
    const mine = data.settings.fxPresets = data.settings.fxPresets || {};
    for(const [type,list] of Object.entries(extra.fxPresets)) {
      const effect=EFFECTS[type];if(!effect||!Array.isArray(list))continue;
      const ids=new Set((mine[type]||[]).map(p=>p.id));const add=[];
      for(const item of list.slice(0,64)) {
        if(!item||typeof item.id!=='string'||typeof item.name!=='string'||ids.has(item.id))continue;
        const params=defaultParams(type);
        for(const [k,m]of Object.entries(effect.params)) {const v=item.params?.[k];
          if(m.options){if(m.options.includes(v)||(k==='source'&&typeof v==='string'&&v.length<=80))params[k]=v;}
          else if(typeof v==='number'&&Number.isFinite(v))params[k]=Math.max(m.min,Math.min(m.max,v));
        }
        const id=item.id.slice(0,80);if(ids.has(id))continue;ids.add(id);add.push({id,name:item.name.slice(0,60),params});
      }
      mine[type]=[...(mine[type]||[]),...add].slice(0,64);
    }
  }
  carnetDirty = true;
  scheduleSave(); emit();
  return added;
}

export function resetProject() {
  remember(projectJson());
  lastPush = 0;
  data.project = newProject(randomName());
  projCache = null;
  scheduleSave(); emit();
}


