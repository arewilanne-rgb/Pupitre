// Sauvegarde complète de l'appli dans un seul fichier : morceau en cours, toutes les versions du carnet,
// sons importés (pistes audio) et presets perso. Sert à changer de téléphone ou à passer de l'APK
// installé à la main à la version du Play Store (qui ne peut pas reprendre les données de l'autre).
import { state, importBackup } from './state.js';
import { parseProject } from './daw/projectfile.js';
import { referencedAssets, getAsset, restoreAssets, MAX_FILE } from './daw/assets.js';
import { toBase64 } from './midi.js';

const MAX_AUDIO = 64 * 1024 * 1024;
const songIds = p => (p && p.song && Array.isArray(p.song.tracks) ? referencedAssets(p.song) : []);
const checked = p => parseProject(JSON.stringify({ format: 'pupitre-project', version: 1, project: p }));

export async function backupBytes() {
  const projects = [state.project, ...state.carnet];
  const ids = [...new Set(projects.flatMap(songIds))];
  const assets = []; let total = 0, missing = 0;
  for (const id of ids) {
    const a = await getAsset(id);
    if (!a) { missing++; continue; }
    total += a.bytes.byteLength;
    if (total > MAX_AUDIO) throw new Error('Trop de sons importés pour une seule sauvegarde (64 Mo maximum)');
    assets.push({ id: a.id, name: a.name, mime: a.mime, data: toBase64(new Uint8Array(a.bytes)) });
  }
  const s = state.settings;
  const text = JSON.stringify({ format: 'pupitre-backup', version: 1, created: Date.now(), project: state.project, carnet: state.carnet,
    settings: { userFx: s.userFx || [], instPresets: s.instPresets || {}, fxPresets: s.fxPresets || {} }, assets });
  return { bytes: new TextEncoder().encode(text), count: projects.length, missing };
}

export async function restoreBackup(text, context) {
  if (text.length > 160 * 1024 * 1024) throw new Error('Sauvegarde trop volumineuse');
  let data;
  try { data = JSON.parse(text); } catch (_) { throw new Error('Ce fichier n’est pas une sauvegarde Pupitre'); }
  if (data && data.format === 'pupitre-project') throw new Error('C’est un projet seul : ouvre-le avec « Ouvrir un projet Pupitre » (menu du morceau)');
  if (!data || data.format !== 'pupitre-backup' || data.version !== 1) throw new Error('Ce fichier n’est pas une sauvegarde Pupitre');
  const offered = new Map((Array.isArray(data.assets) ? data.assets : []).filter(a => a && typeof a.id === 'string').map(a => [a.id, a]));
  const list = [];
  if (data.project) list.push({ p: data.project, current: true });
  (Array.isArray(data.carnet) ? data.carnet : []).slice(0, 500).forEach(p => list.push({ p }));
  const ok = []; let skipped = 0;
  for (const { p, current } of list) {
    try {
      if (!p || !p.song) throw new Error('vide');
      const v = checked(p);
      if (songIds(v).some(id => !offered.has(id))) throw new Error('son manquant');
      const day = new Date(data.created || Date.now()).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
      if (current) { v.name = (v.name + ' · en cours le ' + day).slice(0, 40); v.uid = 'b' + Number(data.created || 0).toString(36); v.saved = data.created || Date.now(); }
      else { v.uid = typeof p.uid === 'string' ? p.uid.slice(0, 40) : undefined; v.saved = +p.saved || +p.created || Date.now(); }
      ok.push(v);
    } catch (_) { skipped++; }
  }
  // sons : tout est vérifié avant d'écrire quoi que ce soit
  const need = new Set(ok.flatMap(songIds));
  const records = []; let total = 0;
  for (const id of need) {
    const a = offered.get(id);
    if (typeof a.data !== 'string' || a.data.length > MAX_FILE * 4 / 3 + 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(a.data)) throw new Error('Un son de la sauvegarde est illisible');
    const raw = atob(a.data), bytes = Uint8Array.from(raw, c => c.charCodeAt(0)).buffer;
    total += bytes.byteLength; if (total > MAX_AUDIO) throw new Error('Trop de sons dans la sauvegarde');
    records.push({ id, name: String(a.name || 'Son'), mime: String(a.mime || ''), bytes });
  }
  if (records.length) await restoreAssets(records, context);
  const added = importBackup(ok, data.settings || {});
  return { added, found: ok.length, skipped };
}


