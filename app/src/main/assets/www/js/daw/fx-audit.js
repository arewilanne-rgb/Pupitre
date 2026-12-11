// 3.26.25 : vérification des effets : réverbérations ou échos qui s'empilent sur une même piste (salle de l'Ambiance,
// réverbération d'insert, réverbération intégrée à la banque, envoi des réglages fins, salle de Violin Experiments),
// doublons inutiles, ordre qui se contredit (compresseur après une réverbération), limiteurs en trop et charge.
// Une salle suivie d'un léger halo « Espace infini » (dosage ≤ 20 %, recettes de cordes) est voulue : pas signalée.
// Chaque remarque peut proposer une correction sûre, appliquée comme un changement ordinaire du projet (annulable).
import { inst } from '../instruments.js';
import { sampleMeta } from '../samples.js';
import { trackPlan } from './ambiances.js';
import { effectParams } from '../dfx-runtime.js';
import { isMelodyFx } from './melody-focus.js';
import { normalizeFx } from '../fx.js';

const REVERBS = new Set(['reverb', 'spaceverb', 'shimmer', 'abyss']), DELAYS = new Set(['delay', 'echo', 'studiodelay']);
const COMPS = new Set(['comp', 'studiocomp', 'glue', 'mbcomp']), LIMITS = new Set(['limiter', 'mlimit', 'studiolimit']);
const EQS = new Set(['eq', 'peq', 'meq']), HEAVY = new Set(['spaceverb', 'abyss', 'shimmer', 'mbcomp', 'studiocomp', 'peq']);
const NAMES = { reverb: 'Réverbération', spaceverb: 'Réverbération Studio', shimmer: 'Réverbération scintillante', abyss: 'Espace infini', delay: 'Delay', echo: 'Écho à bande', studiodelay: 'Delay Studio', comp: 'Compresseur', studiocomp: 'Compresseur Studio', glue: 'Colle', mbcomp: 'Compresseur multibande', limiter: 'Limiteur', mlimit: 'Limiteur de mastering', studiolimit: 'Limiteur Studio', eq: 'Égaliseur', peq: 'EQ paramétrique', meq: 'Égaliseur de mastering' };
const nm = t => NAMES[t] || t;
const on = f => f && f.on !== false;
const same = (a, b) => a.type === b.type && JSON.stringify(a.params || {}) === JSON.stringify(b.params || {});

function bankFx(t) {
  if (t.type === 'audio' || t.freeze) return null;
  const I = inst(t.inst), meta = sampleMeta(I?.sample);
  if (!meta?.dfx) return null;
  const values = t.instCtl?.inst === t.inst ? t.instCtl.v || {} : {};
  const p = effectParams(meta.dfx.chain, I.controls || [], values);
  const rev = p.some(e => (e.type === 'conv' && e.mix > 0.02) || (e.type === 'reverb' && e.wet > 0.02)), dly = p.some(e => e.type === 'delay' && e.wet > 0.02);
  const knobs = (I.controls || []).filter(c => c.fx && ((meta.dfx.chain[c.fx.i]?.type === 'conv' && c.fx.k === 'mix') || (meta.dfx.chain[c.fx.i]?.type === 'reverb' && c.fx.k === 'wet') || (meta.dfx.chain[c.fx.i]?.type === 'delay' && c.fx.k === 'wet')));
  return { rev, dly, knobs, chain: meta.dfx.chain };
}

export function auditMix(song, project = {}) {
  const issues = [], add = (level, track, text, fix = null) => issues.push({ level, track: track?.id || null, trackName: track?.name || 'Master', text, fix });
  const global = normalizeFx(project.fx || null), globalRev = global.reverb?.on !== false ? (global.reverb?.mix || 0) : 0;
  let heavy = 0, ownRev = 0, playable = 0;
  const pool = [];
  for (const t of song.tracks || []) {
    if (t.prepared) continue; playable++;
    const list = (t.fx || []).filter(on), revs = list.filter(f => REVERBS.has(f.type)), dlys = list.filter(f => DELAYS.has(f.type));
    heavy += list.filter(f => HEAVY.has(f.type)).length;
    const plan = t.type === 'audio' ? null : (() => { try { return trackPlan(song, t); } catch (_) { return null; } })();
    if (!plan?.shape && revs.some(f => f.type === 'spaceverb')) pool.push(t);
    const spaces = plan?.shape?.spaces?.length || 0, toneRev = (t.tone?.rev || 0) > 0.05, toneDly = (t.tone?.dly || 0) > 0.05;
    const bank = bankFx(t), mark = t.external && ((t.external.roomMix ?? 0.25) > 0.05 || (t.external.reverb ?? 0.07) > 0.05) && sampleMeta(inst(t.inst)?.sample)?.mark;
    const sources = [spaces && 'la salle de l’Ambiance', ...revs.map(f => nm(f.type).toLowerCase() + ' (effet)'), bank?.rev && 'la réverbération de la banque', toneRev && 'la réverbération des réglages fins', mark && 'la pièce de Violin Experiments'].filter(Boolean);
    if (sources.length) ownRev++;
    heavy += (bank?.rev ? 1 : 0) + (spaces ? 1 : 0);
    const fixBank = bank?.rev && bank.knobs.some(k => bank.chain[k.fx.i]?.type !== 'delay') ? { kind: 'bank-reverb-off', track: t.id, label: 'Couper la réverbération de la banque' } : null;
    if (sources.length >= 3) add('conflit', t, `${sources.length} réverbérations s’additionnent : ${sources.join(', ')}. Le son devient flou et recule.`, fixBank || (revs.length ? { kind: 'remove-fx', track: t.id, id: revs[revs.length - 1].id, label: 'Retirer ' + nm(revs[revs.length - 1].type).toLowerCase() } : null));
    else if (sources.length === 2 && !(revs.length === 2 && revs.some(f => f.type === 'abyss' && (f.params?.mix ?? 1) <= 0.2))) add('attention', t, `Deux réverbérations : ${sources.join(' et ')}. Garde-les seulement si tu cherches cet effet.`, fixBank);
    const echoes = [...dlys.map(f => nm(f.type).toLowerCase()), bank?.dly && 'l’écho de la banque', toneDly && 'l’écho des réglages fins'].filter(Boolean);
    if (echoes.length >= 2) add('attention', t, `Échos superposés : ${echoes.join(', ')}. Les répétitions se brouillent.`, bank?.dly && bank.knobs.some(k => bank.chain[k.fx.i]?.type === 'delay') ? { kind: 'bank-delay-off', track: t.id, label: 'Couper l’écho de la banque' } : null);
    // doublons exacts et effets du même genre empilés
    list.forEach((f, i) => { const j = list.findIndex((g, k) => k < i && same(g, f)); if (j >= 0) add('doublon', t, `${nm(f.type)} en double, réglé à l’identique : il ne fait que renforcer le premier.`, { kind: 'remove-fx', track: t.id, id: f.id, label: 'Retirer le doublon' }); });
    const comps = list.filter(f => COMPS.has(f.type)); if (comps.length >= 2) add('attention', t, `${comps.length} compresseurs à la suite (${comps.map(f => nm(f.type)).join(', ')}) : le son s’écrase et perd ses nuances.`);
    const eqs = list.filter(f => EQS.has(f.type) && !isMelodyFx(f)); if (eqs.length >= 3) add('info', t, `${eqs.length} égaliseurs : un seul suffit souvent, ils peuvent se contredire.`);
    const lims = list.filter(f => LIMITS.has(f.type)); if (lims.length) add('attention', t, `Limiteur sur la piste : le master a déjà son limiteur ; sur une piste il écrase les attaques.`, { kind: 'remove-fx', track: t.id, id: lims[0].id, label: 'Retirer le limiteur de piste' });
    // ordre : compresseur ou limiteur après une réverbération (la traîne pompe et remonte)
    const firstRev = list.findIndex(f => REVERBS.has(f.type)), compAfter = list.findIndex((f, i) => i > firstRev && firstRev >= 0 && (COMPS.has(f.type) || LIMITS.has(f.type)));
    if (compAfter > 0) add('attention', t, `${nm(list[compAfter].type)} placé après la réverbération : la traîne est écrasée puis remonte (effet de pompage).`, { kind: 'move-before', track: t.id, id: list[compAfter].id, before: list[firstRev].id, label: 'Placer avant la réverbération' });
  }
  // 3.26.26 : plusieurs pistes avec chacune sa réverbération Studio : une salle partagée fait le même travail une fois
  if (pool.length >= 2) add('info', null, `${pool.length} pistes ont chacune leur réverbération Studio (${pool.map(t => t.name).join(', ')}). Une salle partagée ferait le même travail une seule fois : moins de calcul, et des instruments qui sonnent dans la même pièce.`, { kind: 'pool-reverbs', tracks: pool.map(t => t.id), bulk: false, label: song.sendRoom ? 'Envoyer dans la salle partagée' : 'Regrouper dans une salle partagée' });
  // master
  const master = (song.masterFx || []).filter(on);
  const mRev = master.filter(f => REVERBS.has(f.type));
  if (mRev.length && (globalRev > 0.15 || ownRev > 0)) add('conflit', null, `Réverbération sur le master en plus ${globalRev > 0.15 ? 'de la salle du morceau' : ''}${globalRev > 0.15 && ownRev ? ' et ' : ''}${ownRev ? `des réverbérations de ${ownRev} piste${ownRev > 1 ? 's' : ''}` : ''} : tout le mélange baigne dans la salle.`, { kind: 'remove-fx', track: null, id: mRev[0].id, label: 'Retirer la réverbération du master' });
  const mLim = master.filter(f => LIMITS.has(f.type)); if (mLim.length >= 2) add('doublon', null, `${mLim.length} limiteurs sur le master : un seul, en dernier, suffit.`, { kind: 'remove-fx', track: null, id: mLim[0].id, label: 'Retirer le premier limiteur' });
  const lastLim = master.map(f => LIMITS.has(f.type)).lastIndexOf(true); if (lastLim >= 0 && lastLim < master.length - 1) add('attention', null, `Le limiteur du master n’est pas le dernier effet : ce qui suit peut dépasser 0 dB.`, { kind: 'move-last', track: null, id: master[lastLim].id, label: 'Mettre le limiteur en dernier' });
  // 3.26.28 : correction proposée (hors « Tout corriger » : c'est un choix de son). La réverbération de la console est le
  // traitement fixe le plus lourd mesuré (≈ 4 % d'un cœur d'ordinateur, bien plus sur la tablette).
  if (globalRev > 0.3 && playable && ownRev / playable > 0.5) add('attention', null, `La salle du morceau est forte (${Math.round(globalRev * 100)} %) alors que ${ownRev} piste${ownRev > 1 ? 's ont' : ' a'} déjà leur propre réverbération : deux salles l’une sur l’autre brouillent le son et chargent la tablette.`, { kind: 'console-reverb-off', track: null, bulk: false, label: 'Couper la réverbération de la console' });
  if (globalRev > 0) heavy++;
  heavy += master.filter(f => HEAVY.has(f.type)).length;
  if (heavy > 8) add('charge', null, `${heavy} traitements lourds (salles, réverbérations, compresseurs Studio) : la tablette peut ralentir. Partage une même salle entre plusieurs pistes ou utilise Préparer.`);
  return { issues, heavy, tracks: playable };
}

// corrections : une fonction qui modifie le projet (appelée dans update(), donc annulable)
// Envoi équivalent à une réverbération d'insert : l'insert mêle sec cos(m·π/2) et salle sin(m·π/2) ; l'envoi garde
// le sec à 1 et envoie rev × 1,25 dans la salle (100 % mouillée).
export const sendFromMix = mix => Math.min(1, Math.sin(Math.max(0, Math.min(1, mix)) * Math.PI / 2) / 1.25);
export function applyAuditFix(project, fix) {
  if (fix.kind === 'console-reverb-off') { const fx = normalizeFx(project.fx || null); fx.reverb = { ...fx.reverb, on: false }; project.fx = fx; return; }
  if (fix.kind === 'pool-reverbs') {
    const song = project.song;
    for (const id of fix.tracks || []) {
      const t = song.tracks.find(x => x.id === id), f = t && (t.fx || []).find(x => on(x) && x.type === 'spaceverb'); if (!f) continue;
      if (!song.sendRoom) { const { mix, ...params } = f.params || {}; song.sendRoom = { preset: '', name: 'Salle de ' + (t.name || 'piste'), params }; }
      t.fx = t.fx.filter(x => x.id !== f.id);
      t.tone = { ...(t.tone || {}), rev: Math.max(t.tone?.rev || 0, sendFromMix(f.params?.mix ?? 0.3)) };
    }
    return;
  }
  const song = project.song, t = fix.track ? song.tracks.find(x => x.id === fix.track) : null, list = t ? (t.fx || []) : (song.masterFx || []);
  const setList = l => { if (t) t.fx = l; else song.masterFx = l; };
  if (fix.kind === 'remove-fx') setList(list.filter(f => f.id !== fix.id));
  else if (fix.kind === 'move-before') { const f = list.find(x => x.id === fix.id), rest = list.filter(x => x.id !== fix.id), i = rest.findIndex(x => x.id === fix.before); if (f && i >= 0) setList([...rest.slice(0, i), f, ...rest.slice(i)]); }
  else if (fix.kind === 'move-last') { const f = list.find(x => x.id === fix.id); if (f) setList([...list.filter(x => x.id !== fix.id), f]); }
  else if ((fix.kind === 'bank-reverb-off' || fix.kind === 'bank-delay-off') && t) {
    const b = bankFx(t); if (!b) return;
    const v = t.instCtl?.inst === t.inst ? { ...(t.instCtl.v || {}) } : {};
    for (const k of b.knobs) { const ty = b.chain[k.fx.i]?.type; if (fix.kind === 'bank-delay-off' ? ty === 'delay' : ty !== 'delay') v[k.id] = 0; }
    t.instCtl = { inst: t.inst, v };
  }
}


