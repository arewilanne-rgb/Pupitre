// Small, portable control snapshots. No samples, effects or automation are changed.
import {APP_VERSION} from './version.js';

function ordered(value) {
  if (Array.isArray(value)) return value.map(ordered);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(k => [k, ordered(value[k])]));
  return value;
}
export const controlSignature = I => JSON.stringify(ordered(I.controls || []));
export function controlValues(I, values = {}) {
  return Object.fromEntries((I.controls || []).map(c => {
    const x = values[c.id] ?? c.d;
    if (!Number.isFinite(x) || x < 0 || x > 1) throw Error('Valeur de réglage invalide : ' + c.label);
    return [c.id, x];
  }));
}
export function exportBankSettings(I, values = {}) {
  return {format:'pupitre-bank-settings', version:1, appVersion:APP_VERSION, instrument:I.nom,
    controls:JSON.parse(controlSignature(I)), values:controlValues(I, values)};
}
export function importBankSettings(I, text) {
  if (typeof text !== 'string' || text.length > 128 * 1024) throw Error('Fichier de réglages trop volumineux (128 Kio maximum)');
  let data; try { data = JSON.parse(text); } catch (_) { throw Error('Fichier de réglages JSON invalide'); }
  if (data?.format !== 'pupitre-bank-settings' || data.version !== 1) throw Error('Ce fichier ne contient pas des réglages de banque Pupitre');
  if (data.instrument !== I.nom || JSON.stringify(ordered(data.controls)) !== controlSignature(I)) throw Error('Ces réglages appartiennent à un autre instrument ou à une autre version de ses commandes');
  const ids = (I.controls || []).map(c => c.id), v = data.values;
  if (!v || typeof v !== 'object' || Array.isArray(v) || Object.keys(v).length !== ids.length || Object.keys(v).some(k => !ids.includes(k)) || Object.values(v).some(x => !Number.isFinite(x) || x < 0 || x > 1)) throw Error('Réglages incomplets ou valeurs hors limites');
  return controlValues(I, v);
}
export function copyBankSettings(song, sourceId, I, values) {
  const v = controlValues(I, values); let count = 0;
  for (const t of song.tracks || []) if (t.id !== sourceId && t.inst === I.id && t.type !== 'audio' && !t.freeze) {
    t.instCtl = {inst:I.id, v:{...v}}; count++;
  }
  return count;
}


