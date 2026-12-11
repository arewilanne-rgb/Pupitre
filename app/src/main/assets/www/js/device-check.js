// 3.26.4 : « Pourquoi ma tablette est plus lente ? » — mesures refaites à la demande et comparées à l'historique.
// Pupitre ne peut pas lire la température ni le mode économie d'énergie (pas d'accès natif dans cette version) :
// il mesure la vitesse réelle de calcul (moteur audio et fil de l'interface), la mémoire libre et le stockage des sons,
// puis compare à la première mesure enregistrée sur la tablette.
import { probeSpeed, speedProbe, SLOW_PCT } from './perf.js';
import { state, updateSettings, referencedAssetIds, storageVerified } from './state.js';
import { storedAssets, deleteAssets } from './daw/assets.js';
import { transport } from './audio.js';
import { bridge } from './ui.js';

// calcul fixe sur le fil de l'interface (flottants + tableau), en ms : reflète la vitesse du cœur et sa chauffe
export function cpuBench() {
  const t0 = performance.now(), a = new Float64Array(4096);
  let x = 0.5;
  for (let r = 0; r < 600; r++) for (let i = 0; i < 4096; i++) { x = x * 1.0000001 + Math.sin(i * 0.001 + r); a[i] = a[i] * 0.5 + x; }
  if (!Number.isFinite(a[7])) throw Error('calcul');
  return performance.now() - t0;
}
const MiB = n => (n / 1048576).toFixed(n > 1073741824 ? 0 : 1) + ' Mo';
const when = t => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });

export async function checkDevice() {
  if (transport.playing) throw Error('Arrête la lecture avant la vérification (elle mesure la vitesse de calcul).');
  const out = { at: Date.now() };
  // deux mesures, la meilleure (la première paie le démarrage)
  const p1 = await probeSpeed(), p2 = await probeSpeed();
  out.audioPct = p1 == null ? null : Math.round(Math.min(p1, p2) * 10) / 10;
  const b = [cpuBench(), cpuBench(), cpuBench()].sort((x, y) => x - y);
  out.cpuMs = Math.round(b[0]);
  try { const n = JSON.parse(bridge?.deviceDiagnostics?.() || 'null'); if (n) { out.ramFree = n.systemAvailableBytes; out.ramTotal = n.systemTotalBytes; out.lowMemory = !!n.systemLowMemory; } } catch (_) { /* ancienne appli */ }
  try { const e = await navigator.storage?.estimate?.(); if (e) { out.webUsage = e.usage; out.webQuota = e.quota; } } catch (_) { /* indisponible */ }
  try {
    const all = await storedAssets(), used = referencedAssetIds();
    const orphans = all.filter(a => !used.has(a.id));
    out.media = { files: all.length, bytes: all.reduce((n, a) => n + a.bytes, 0), orphanFiles: orphans.length, orphanBytes: orphans.reduce((n, a) => n + a.bytes, 0) };
    out.orphanIds = orphans.map(a => a.id);
  } catch (e) { out.mediaError = e.message; }
  // historique (20 mesures) ; la toute première mesure de la sonde (au premier lancement) sert de référence
  const hist = (state.settings.deviceChecks || []).slice(-19);
  const first = speedProbe(), ref = hist[0] || null;
  out.reference = { audioPct: first ? first.pct : ref ? ref.audioPct : null, audioAt: first ? first.at : ref ? ref.at : null, cpuMs: ref ? ref.cpuMs : null, cpuAt: ref ? ref.at : null };
  updateSettings(s => { s.deviceChecks = [...hist, { at: out.at, audioPct: out.audioPct, cpuMs: out.cpuMs }]; });
  return out;
}

export function describeCheck(c) {
  const L = [], advice = [];
  const R = c.reference;
  if (c.audioPct != null) {
    let line = `Moteur audio : test de 48 voix calculé en ${c.audioPct} % du temps réel`;
    if (R.audioPct && R.audioAt && R.audioAt < c.at - 60000) {
      const k = c.audioPct / R.audioPct;
      line += ` (${R.audioPct} % le ${when(R.audioAt)})`;
      if (k >= 1.4) { line += ` → environ ${k.toFixed(1)} fois plus lent qu'avant.`; advice.push('slow'); }
      else if (k <= 0.8) line += ' → plus rapide qu\'avant.';
      else line += ' → même vitesse qu\'avant.';
    } else line += '.';
    if (c.audioPct > SLOW_PCT) advice.push('tight');
    L.push(line);
  }
  if (c.cpuMs != null) {
    let line = `Processeur (fil de l'interface) : ${c.cpuMs} ms pour le calcul de référence`;
    if (R.cpuMs && R.cpuAt) { const k = c.cpuMs / R.cpuMs; line += ` (${R.cpuMs} ms le ${when(R.cpuAt)})` + (k >= 1.4 ? ` → ${k.toFixed(1)} fois plus lent.` : ' → stable.'); if (k >= 1.4 && !advice.includes('slow')) advice.push('slow'); }
    else line += ' (première mesure : refais la vérification un autre jour pour comparer).';
    L.push(line);
  }
  if (c.ramFree) {
    L.push(`Mémoire libre : ${MiB(c.ramFree)} sur ${MiB(c.ramTotal)}${c.lowMemory ? ' (Android signale une mémoire faible)' : ''}.`);
    if (c.lowMemory || c.ramFree < 1.2 * 1073741824) advice.push('ram');
  }
  if (c.media) {
    L.push(`Sons enregistrés par Pupitre : ${c.media.files} fichiers, ${MiB(c.media.bytes)}. Inutilisés : ${c.media.orphanFiles} (${MiB(c.media.orphanBytes)}).`);
    if (c.media.orphanBytes > 200 * 1048576) advice.push('orphans');
  }
  if (c.webUsage != null) L.push(`Stockage total de Pupitre (WebView) : ${MiB(c.webUsage)}.`);
  const tips = {
    slow: 'La tablette calcule nettement moins vite qu\'au début : ce n\'est pas Pupitre qui a grossi, c\'est le processeur qui est bridé. Causes fréquentes : chauffe (Snapdragon 8 Gen 1 : la vitesse peut baisser de moitié quand la tablette est chaude ou en charge), mode Économie d\'énergie ou « Protection de la batterie », profil de performances « Léger » (Entretien de l\'appareil › Batterie). Refais la vérification tablette froide, débranchée, après un redémarrage.',
    tight: 'Même à froid, ce test dépasse le seuil d\'un appareil à l\'aise : utilise Préparer pour écouter les morceaux chargés.',
    ram: 'Peu de mémoire libre : ferme les autres applis récentes ou redémarre la tablette. Android ralentit tout quand il manque de mémoire (compression de la RAM, « RAM Plus »).',
    orphans: 'Des sons inutilisés (rendus de Préparer abandonnés, anciens gels) occupent de la place : le bouton ci-dessous les supprime. Les sons de tes projets, du carnet et de l\'historique d\'annulation sont gardés.',
  };
  return { text: L.join('\n'), advice: advice.map(k => tips[k]) };
}

export async function cleanOrphans(c) { return deleteAssets(c.orphanIds || []); }

// 3.26.19 : ménage automatique des sons inutilisés (rendus de Préparer abandonnés, anciens gels, enregistrements retirés).
// Prudent : seulement quand projet, carnet et historique sont chargés ; un son n'est supprimé qu'après avoir été trouvé
// inutilisé à deux passages séparés d'au moins 12 h (un rendu ou un import en cours n'est jamais touché).
const ORPHAN_KEY = 'pupitre-orphans-seen';
export async function autoCleanOrphans({ minAgeMs = 12 * 3600e3, now = Date.now(), storage = localStorage } = {}) {
  if (!storageVerified()) return { skipped: 'storage' };
  const all = await storedAssets(), used = referencedAssetIds(), orphans = all.filter(a => !used.has(a.id));
  let seen = {}; try { seen = JSON.parse(storage.getItem(ORPHAN_KEY) || '{}') || {}; } catch (_) { seen = {}; }
  const next = {}, del = [];
  for (const o of orphans) { const first = Number(seen[o.id]) || now; if (now - first >= minAgeMs) del.push(o); else next[o.id] = first; }
  try { storage.setItem(ORPHAN_KEY, JSON.stringify(next)); } catch (_) { /* stockage plein : on retentera */ }
  if (!del.length) return { deleted: 0, bytes: 0, pending: Object.keys(next).length };
  // vérification juste avant de supprimer : la liste des sons utilisés peut avoir changé pendant la lecture de la base
  const again = referencedAssetIds(), ids = del.filter(o => !again.has(o.id)).map(o => o.id);
  await deleteAssets(ids);
  return { deleted: ids.length, bytes: del.filter(o => ids.includes(o.id)).reduce((n, o) => n + o.bytes, 0), pending: Object.keys(next).length };
}


