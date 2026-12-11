// 3.26.22 : « Faire ressortir la mélodie ». La piste choisie garde sa place : les autres pistes sont creusées dans sa
// zone de présence et autour de sa fondamentale, celles qui n'ont pas besoin de grave reçoivent un coupe-bas, et les
// accompagnements qui jouent dans son registre baissent un peu quand elle joue (compresseur déclenché par la mélodie).
// Tout est ajouté comme effets ordinaires, marqués par leur identifiant (« mf_… ») : réglables, et retirables d'un coup.
import { inst } from '../instruments.js';
import { isPercussive } from './ambx.js';
import { uid } from './song.js';
import { defaultParams } from '../fxrack.js';

export const isMelodyFx = f => typeof f?.id === 'string' && f.id.startsWith('mf_');
const median = a => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
export function trackPitch(t) { const ms = []; for (const c of t.clips || []) if (!c.audio) for (const n of c.notes || []) if (n.t < c.len) ms.push(n.m); return median(ms); }
const hz = m => 440 * Math.pow(2, (m - 69) / 12);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const fx = (type, params) => ({ id: uid('mf_'), type, on: true, params: { ...defaultParams(type), ...params } });

export function melodyFocusPlan(song, melodyId, { strength = 1 } = {}) {
  const tracks = song.tracks || [], mel = tracks.find(t => t.id === melodyId);
  if (!mel) throw Error('Piste de mélodie introuvable');
  const m0 = trackPitch(mel) ?? 72, f0 = hz(m0), presence = clamp(Math.round(f0 * 4 / 50) * 50, 1600, 4500), k = clamp(strength, 0.3, 1.5);
  const plan = new Map();
  // la mélodie : présence douce et coupe-bas sous sa note la plus grave utile
  plan.set(mel.id, [fx('peq', { f3: presence, g3: +(1.5 * k).toFixed(1), q3: 0.8, lowcut: m0 >= 55 ? clamp(Math.round(f0 * 0.5 / 5) * 5, 60, 180) : 0 })]);
  const others = tracks.filter(t => t.id !== mel.id && !t.prepared);
  const scored = [];
  for (const t of others) {
    const I = t.type === 'audio' ? null : inst(t.inst), perc = t.type !== 'audio' && isPercussive(I), m = t.type === 'audio' ? null : trackPitch(t);
    if (perc) { plan.set(t.id, [fx('peq', { f3: presence, g3: -(1 * k).toFixed(1), q3: 1.2 })]); continue; }
    const overlap = m == null ? 0.5 : clamp(1 - Math.abs(m - m0) / 18, 0, 1), bass = m != null && m < 48;
    const p = { f3: presence, g3: -+((1.5 + 2 * overlap) * k).toFixed(1), q3: 1 };
    if (overlap > 0.35) Object.assign(p, { f2: clamp(Math.round(f0 * 1.5 / 5) * 5, 150, 2000), g2: -+((1 + 2 * overlap) * k).toFixed(1), q2: 1.2 });
    if (!bass) p.lowcut = m != null && m >= 62 ? 150 : 100;
    // nettoyage de la zone « boueuse » pour les accompagnements graves et médiums qui ne portent pas la basse
    if (!bass && (m == null || m < 70)) Object.assign(p, { f1: 350, g1: -+(1.5 * k).toFixed(1), q1: 1 });
    plan.set(t.id, [fx('peq', p)]);
    scored.push({ t, overlap });
  }
  // compresseur déclenché par la mélodie : au plus quatre pistes, celles qui occupent le plus son registre
  scored.filter(x => x.overlap >= 0.4).sort((a, b) => b.overlap - a.overlap).slice(0, 4).forEach(({ t, overlap }) => {
    plan.get(t.id).push(fx('studiocomp', { source: mel.id, threshold: -32, ratio: +(1.6 + overlap * 1.2 * k).toFixed(1), attack: 25, release: 300, makeup: 0, mix: 1, scHP: 200, knee: 10 }));
  });
  return { melody: mel.id, pitch: m0, presence, plan };
}
// applique le plan : retire d'abord les effets « mf_ » d'un précédent passage, puis ajoute les nouveaux en tête de chaîne
// (le reste des effets de l'utilisateur est gardé tel quel, à sa place)
export function applyMelodyFocus(song, melodyId, opts) {
  const r = melodyFocusPlan(song, melodyId, opts);
  for (const t of song.tracks) { const keep = (t.fx || []).filter(f => !isMelodyFx(f)), add = r.plan.get(t.id) || []; t.fx = [...add, ...keep].slice(0, 32); }
  return r;
}
export function removeMelodyFocus(song) { let n = 0; for (const t of song.tracks) { const before = (t.fx || []).length; t.fx = (t.fx || []).filter(f => !isMelodyFx(f)); n += before - t.fx.length; } return n; }
export const melodyFocusActive = song => (song.tracks || []).some(t => (t.fx || []).some(isMelodyFx));


