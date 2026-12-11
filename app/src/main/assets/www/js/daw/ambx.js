// 3.19.0 : ambiances « profondes ». Un preset d'ambiance ne règle plus seulement l'égaliseur et le dosage de la salle
// commune : chaque ambiance a une signature (ax) — sa salle, ses effets et son mouvement, la place de l'instrument
// sur la scène, des fins de phrase qui s'envolent dans la salle (swell), une résonance accordée sur la gamme (reso),
// des doublures discrètes (layer), un souffle avant la note (pre) et des bruits de jeu (life). Ce module ne touche
// pas au son : il décrit, adapte à l'instrument, dose (intensité), et prépare le plan d'une piste dans le morceau
// (une ambiance par section) pour le moteur (engine.js, song.js, audio.js).
import { inst } from '../instruments.js';
import { EFFECTS } from '../fxrack.js';
import { SPACES, spaceLabel } from '../spaces.js';

export const TONE_KEYS = {
  low: { nom: 'Graves', min: -12, max: 12, step: 0.5, unit: 'dB', def: 0 },
  mid: { nom: 'Médiums', min: -12, max: 12, step: 0.5, unit: 'dB', def: 0 },
  high: { nom: 'Aigus', min: -12, max: 12, step: 0.5, unit: 'dB', def: 0 },
  cut: { nom: 'Filtre', min: 0, max: 1, step: 0.01, unit: '', def: 1 },
  bright: { nom: 'Brillance du jeu', min: -1, max: 1, step: 0.05, unit: '', def: 0 },
  drive: { nom: 'Saturation', min: 0, max: 1, step: 0.01, unit: '', def: 0 },
  att: { nom: 'Attaque', min: -1, max: 1, step: 0.05, unit: '', def: 0 },
  rel: { nom: 'Relâchement', min: -1, max: 1, step: 0.05, unit: '', def: 0 },
  rev: { nom: 'Réverbération', min: 0, max: 1, step: 0.01, unit: '', def: 0 },
  dly: { nom: 'Écho', min: 0, max: 1, step: 0.01, unit: '', def: 0 },
  gain: { nom: 'Niveau', min: -9, max: 6, step: 0.5, unit: 'dB', def: 0 },
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const F = (type, params) => ({ type, params });

// ---------- Signatures par ambiance ----------
// fx : effets du preset, placés en tête du rack de la piste (tes propres effets restent après) ; stage.d : profondeur
// sur la scène (0 tout devant, 1 au fond) ; layer : [{ inst ('self' = le même instrument), shift (demi-tons), db,
// att (×attaque), variant, long (notes d'au moins une demi-noire), fams (familles concernées) }].
export const AMB_SIG = {
  intime: { space: 'chambre', stage: { d: 0.04 }, life: 0.8 },
  lyrique: { space: 'commune', swell: 0.45, reso: 0.15 },
  epique: { space: 'scene', fx: [F('spread', { width: 0.35, time: 16 })], swell: 0.3, layer: [{ inst: 'self', shift: -12, db: -15, fams: ['cordes', 'cuivres', 'epique', 'voix'] }] },
  heroique: { space: 'scene', fx: [F('spread', { width: 0.25, time: 14 })], swell: 0.3, layer: [{ inst: 'self', shift: -12, db: -14, fams: ['cordes', 'cuivres', 'epique'] }] },
  mystere: { space: 'brume', fx: [F('breathe', { freq: 2400, depth: 0.5, rate: 0.07, amt: 0.55 }), F('echo', { time: 380, fb: 0.35, wow: 0.45, tone: 2600, mix: 0.16 })], pre: 0.5, swell: 0.45, stage: { d: 0.7 } },
  sombre: { space: 'caveau', fx: [F('breathe', { freq: 1600, depth: 0.35, rate: 0.05, amt: 0.4 })], swell: 0.25 },
  tension: { space: 'caveau', fx: [F('tremor', { div: '1/16', rate: 5, depth: 0.14 }), F('breathe', { freq: 3000, depth: 0.3, rate: 0.11, amt: 0.35 })], pre: 0.3 },
  horreur: { space: 'tunnel', fx: [F('ringmod', { freq: 110, mix: 0.05 }), F('echo', { time: 530, fb: 0.45, wow: 0.8, tone: 1800, mix: 0.2 }), F('breathe', { freq: 1400, depth: 0.5, rate: 0.06, amt: 0.5 })], pre: 0.75, swell: 0.5, stage: { d: 0.9 }, layer: [{ inst: 'cin_drone', shift: -24, db: -21, att: 2, long: true }] },
  reve: { space: 'halo', fx: [F('chorus', { rate: 0.25, depth: 0.55, mix: 0.3 }), F('drift', { rate: 0.06, depth: 0.35 })], pre: 0.5, swell: 0.55, reso: 0.35, layer: [{ inst: 'nappe', variant: 'chaude', shift: 0, db: -17, att: 3, long: true }] },
  feerie: { space: 'cristal', fx: [F('chorus', { rate: 0.5, depth: 0.3, mix: 0.18 }), F('delay', { div: '1/4', fb: 0.3, tone: 6000, pingpong: 'oui', mix: 0.12 })], reso: 0.45, swell: 0.4, layer: [{ inst: 'celesta', shift: 12, db: -18, long: true, fams: ['cordes', 'bois', 'voix', 'monde', 'synthe'] }] },
  melancolie: { space: 'chaude', fx: [F('chorus', { rate: 0.2, depth: 0.25, mix: 0.1 })], swell: 0.6, reso: 0.2, life: 0.35 },
  lointain: { space: 'brume', stage: { d: 0.95 }, fx: [F('breathe', { freq: 3200, depth: 0.15, rate: 0.04, amt: 0.3 })], swell: 0.35 },
  lumineux: { space: 'scene', fx: [F('chorus', { rate: 0.45, depth: 0.25, mix: 0.12 })] },
  sacre: { space: 'cathedrale', stage: { d: 0.7 }, reso: 0.35, swell: 0.45, layer: [{ inst: 'choeur', variant: 'mmm', shift: 0, db: -18, att: 2, long: true, fams: ['cordes', 'bois', 'cuivres', 'claviers', 'synthe', 'monde', 'pincees', 'rares'] }] },
  action: { space: 'studio', fx: [F('transient', { attack: 0.45, sustain: -0.15, gain: 0 }), F('spread', { width: 0.2, time: 12 })] },
  western: { space: 'canyon', life: 0.3 },
  exotique: { space: 'cour', reso: 0.4, fx: [F('chorus', { rate: 0.4, depth: 0.2, mix: 0.1 })], life: 0.3 },
  aquatique: { space: 'grotte', fx: [F('phaser', { rate: 0.09, depth: 0.7, fb: 0.3, mix: 0.35 }), F('chorus', { rate: 0.35, depth: 0.6, mix: 0.25 }), F('breathe', { freq: 2000, depth: 0.4, rate: 0.1, amt: 0.4 })], swell: 0.3 },
  scifi: { space: 'plaque', fx: [F('spread', { width: 0.45, time: 18 }), F('delay', { div: '1/8.', fb: 0.38, tone: 5000, pingpong: 'oui', mix: 0.2 }), F('phaser', { rate: 0.12, depth: 0.6, fb: 0.2, mix: 0.25 })], pre: 0.3, swell: 0.4, layer: [{ inst: 'cin_grain', shift: 12, db: -22, att: 2, long: true }] },
  nostalgie: { space: 'cabine', fx: [F('lofi', { bits: 9, tone: 3800, mix: 0.45 }), F('vibrato', { rate: 0.8, depth: 0.25 })] },
};

// ---------- Presets de style (assortis aux modèles de morceau) ----------
export const STYLE_PRESETS = [
  { id: 'sty_neoclassique', nom: 'Néo-classique feutré', ref: 'Max Richter', aide: 'Tout près, chaleureux, la mécanique et l\'archet s\'entendent ; une salle chaude derrière.', tone: { high: -3, low: 1.5, mid: 0.5, rev: 0.4, att: 0.25, rel: 0.4, gain: -1 }, ax: { space: 'chaude', life: 0.6, swell: 0.45, reso: 0.15, stage: { d: 0.08 } } },
  { id: 'sty_zimmer', nom: 'Épopée hybride', ref: 'Hans Zimmer', aide: 'Grave épais, cuivres doublés à l\'octave, grande scène large.', tone: { low: 3, mid: 1, high: 1, rev: 0.42, drive: 0.05, gain: -3 }, ax: { space: 'scene', fx: [F('spread', { width: 0.35, time: 16 })], swell: 0.3, layer: [{ inst: 'self', shift: -12, db: -13, fams: ['cuivres'] }] } },
  { id: 'sty_korb', nom: 'Folk-rock de jeu', ref: 'Darren Korb', aide: 'Studio serré, écho à bande, un peu de grain : proche et vivant.', tone: { mid: 2, high: 1, drive: 0.08, rev: 0.22, gain: -2 }, ax: { space: 'studio', fx: [F('echo', { time: 320, fb: 0.3, wow: 0.35, tone: 2800, mix: 0.14 })], life: 0.4 } },
  { id: 'sty_coker', nom: 'Forêt enchantée', ref: 'Gareth Coker', aide: 'Salle de cristal, scintillement, cordes qui résonnent sur la gamme.', tone: { high: 3, mid: 1, rev: 0.55, rel: 0.35, gain: -3 }, ax: { space: 'cristal', reso: 0.45, swell: 0.45 } },
  { id: 'sty_ghibli', nom: 'Conte animé', ref: 'Joe Hisaishi', aide: 'Salle de concert naturelle, chaleur, jeu vivant : rien de trafiqué.', tone: { mid: 1, high: -0.5, rev: 0.32, gain: -1 }, ax: { space: 'commune', life: 0.3, swell: 0.35, reso: 0.12 } },
  { id: 'sty_desert', nom: 'Voyage contemplatif', ref: 'Austin Wintory', aide: 'Grands espaces : brume lointaine, souffle avant les phrases, résonance douce.', tone: { high: 1.5, rev: 0.6, att: 0.3, rel: 0.6, gain: -3 }, ax: { space: 'brume', reso: 0.35, swell: 0.55, pre: 0.35, fx: [F('drift', { rate: 0.05, depth: 0.25 })] } },
  { id: 'sty_saga', nom: 'Saga sombre', ref: 'Ramin Djawadi', aide: 'Caveau de pierre, grave appuyé, archet qui frotte.', tone: { low: 2, high: -2, mid: 1, rev: 0.45, gain: -2 }, ax: { space: 'caveau', life: 0.35, swell: 0.3 } },
  { id: 'sty_rpg', nom: 'Fantaisie héroïque', ref: 'Jeremy Soule', aide: 'Cathédrale de pierre, longues fins de phrase.', tone: { low: 1.5, high: 1, rev: 0.55, gain: -3 }, ax: { space: 'cathedrale', swell: 0.4 } },
  { id: 'sty_guofeng', nom: 'Palais chinois', ref: 'drames historiques chinois', aide: 'Pavillon de palais lumineux, halo accordé sur la pentatonique, souffle et doigts qui s\'entendent.', tone: { high: 2, mid: 1, rev: 0.45, gain: -2 }, ax: { space: 'pavillon', reso: 0.6, swell: 0.35, life: 0.35 } },
];
export const TEMPLATE_STYLE = { neoclassique: 'sty_neoclassique', epique: 'sty_zimmer', folkrock: 'sty_korb', feerie: 'sty_coker', conte: 'sty_ghibli', desert: 'sty_desert', saga: 'sty_saga', rpg: 'sty_rpg', guofeng: 'sty_guofeng' };

// ---------- Adaptation à l'instrument ----------
const WINDS = new Set(['panflute', 'shakuhachi', 'ocarina', 'cornemuse', 'shehnai', 'harmonica', 'didgeridoo', 'flalt']);
const PLUCK = new Set(['koto', 'sitar', 'shamisen', 'dantranh', 'cymbalum', 'hp', 'guitf', 'guitn', 'mandoline', 'luth', 'banjo', 'ukulele', 'kalimba']);
export const isPercussive = I => !I || !!(I.hits || I.drum || I.kit || I.drumNames || I.fam === 'percu' || I.preview === 'rythme' || I.preview === 'coup');
export function lifeKind(I) {
  if (!I || isPercussive(I)) return null;
  if (I.fam === 'cordes' || I.id === 'epicstrings' || I.id === 'fiddle') return 'bow';
  if (I.fam === 'bois' || WINDS.has(I.id)) return 'breath';
  if (I.fam === 'cuivres' || I.id === 'herobrass') return 'brass';
  if (I.fam === 'voix' || I.id === 'epicchoir') return 'voice';
  if (['piano', 'pianodroit', 'pk_cin_piano'].includes(I.id)) return 'piano';
  if (I.fam === 'pincees' || PLUCK.has(I.id)) return 'pluck';
  return null;
}
// Signature adaptée à un instrument : rien de mélodique (résonance, doublures, souffle) sur les percussions,
// bruits de jeu seulement pour les instruments qui en ont, doublures possibles seulement dans la tessiture
export function adaptAx(ax, I) {
  if (!ax) return null;
  const out = JSON.parse(JSON.stringify(ax));
  const perc = isPercussive(I);
  if (perc) { delete out.reso; delete out.layer; delete out.pre; delete out.life; if (out.swell) out.swell *= 0.5; }
  if (!lifeKind(I)) delete out.life;
  if (I && (I.hybrid || I.fam === 'synthe')) { delete out.life; delete out.pre; }
  if (out.layer) {
    out.layer = out.layer.filter(L => {
      if (L.fams && !(I && L.fams.includes(I.fam))) return false;
      const id = L.inst === 'self' ? I && I.id : L.inst, J = inst(id);
      if (!J || (J.id === (I && I.id) && L.inst !== 'self')) return false;
      if (L.inst !== 'self' && J.fam === (I && I.fam) && J.preset === (I && I.preset)) return false; // doublure du même timbre
      return true;
    });
    if (!out.layer.length) delete out.layer;
  }
  return out;
}
export function signatureFor(amb, I) { return AMB_SIG[amb] ? adaptAx(AMB_SIG[amb], I) : null; }

// ---------- Intensité (0 à 150 %) ----------
// Chaque réglage glisse de sa valeur neutre vers celle du preset ; au-delà de 100 %, il va plus loin dans la même
// direction (bornes respectées). 0 % = le son brut, avec la même structure (pas de clic quand on compare).
export function scaleTone(tone, k) {
  const out = {};
  Object.entries(TONE_KEYS).forEach(([key, m]) => { const v = tone && Number.isFinite(tone[key]) ? tone[key] : m.def; out[key] = clamp(m.def + (v - m.def) * k, m.min, m.max); });
  // au-delà de 100 %, le filtre ne descend pas sous ~630 Hz (sauf si le preset va lui-même plus bas) : plus sombre,
  // pas étouffé
  if (k > 1 && tone && Number.isFinite(tone.cut)) out.cut = Math.max(Math.min(tone.cut, 0.2), out.cut);
  // le niveau du preset (recalage compris) n'est pas extrapolé au-delà de 100 % : il compense la salle et les effets
  // à leur dosage normal, l'intensité pousse le caractère, pas la baisse de volume
  if (k > 1) out.gain = clamp(tone && Number.isFinite(tone.gain) ? tone.gain : 0, TONE_KEYS.gain.min, TONE_KEYS.gain.max);
  return out;
}
const FX_NEUTRAL = { tremor: { depth: 0 }, drift: { depth: 0 }, spread: { width: 0 }, chorus: { mix: 0 }, delay: { mix: 0 }, echo: { mix: 0 }, phaser: { mix: 0 }, flanger: { mix: 0 }, ringmod: { mix: 0 }, lofi: { mix: 0 }, gate: { mix: 0 }, tremolo: { depth: 0 }, autopan: { depth: 0 }, vibrato: { depth: 0 }, widener: { width: 0 }, breathe: { amt: 0 }, transient: { attack: 0, sustain: 0 } };
export function scaleFx(type, params, k) {
  const out = { ...(params || {}) }, N = FX_NEUTRAL[type] || {}, D = (EFFECTS[type] && EFFECTS[type].params) || {};
  Object.entries(N).forEach(([key, n]) => {
    const v = Number.isFinite(out[key]) ? out[key] : n, R = D[key];
    out[key] = clamp(n + (v - n) * k, R && Number.isFinite(R.min) ? R.min : 0, R && Number.isFinite(R.max) ? R.max : 1);
  });
  return out;
}
// Valeurs effectives d'une signature à l'intensité k (d0 = profondeur normale de l'instrument)
export function scaleAx(ax, k, d0) {
  if (!ax) return { space: null };
  const x = { space: ax.space || null };
  if (ax.reso) x.reso = clamp(ax.reso * k, 0, 1.2);
  if (ax.swell) x.swell = clamp(ax.swell * k, 0, 1.5);
  if (ax.pre) x.pre = clamp(ax.pre * k, 0, 1.5);
  if (ax.life) x.life = clamp(ax.life * k, 0, 1.5);
  if (ax.stage && Number.isFinite(ax.stage.d)) x.stageD = clamp(d0 + (ax.stage.d - d0) * k, 0, 1);
  if (ax.layer && k > 0.01) x.layer = ax.layer.map(L => ({ ...L, gain: Math.pow(10, (L.db || -16) / 20) * k }));
  return x;
}

// ---------- Plan d'une piste dans le morceau : une ambiance par section ----------
// Section : sec.amb = { [idPiste]: { preset, presetName, tone, ax } } (preset propre à la section) ; sec.ambK = intensité
// de toutes les ambiances de la section (1 = celle des pistes). Renvoie { shape, segs } : shape = structure commune
// (toutes les salles, effets, zones de scène des sections) ; segs = [{ from, to (temps), tone, x, fx }] (valeurs
// effectives). Une piste sans ambiance ni section propre : un seul segment.
export function trackSegments(song, t, bpb) {
  const base = { tone: t.tone || null, ax: t.ax || null, k: Number.isFinite(t.int) ? t.int : 1, preset: t.preset || null, trim: t.trim || 0 };
  const secs = (song.sections || []).filter(s => s && s.len > 0 && ((s.amb && s.amb[t.id]) || (Number.isFinite(s.ambK) && Math.abs(s.ambK - 1) > 1e-3))).sort((a, b) => a.start - b.start);
  if (!secs.length) return [{ from: -Infinity, to: Infinity, ...base }];
  const segs = [];
  let cur = -Infinity;
  for (const s of secs) {
    const a = s.start * bpb, e = (s.start + s.len) * bpb;
    if (a > cur) segs.push({ from: cur, to: a, ...base });
    const o = s.amb && s.amb[t.id];
    segs.push({ from: Math.max(a, cur), to: e, tone: o ? o.tone || null : base.tone, ax: o ? o.ax || null : base.ax, k: base.k * (Number.isFinite(s.ambK) ? s.ambK : 1), preset: o ? o.preset : base.preset, trim: o ? o.trim || 0 : base.trim, section: s.id, ownAmbiance: !!o });
    cur = Math.max(cur, e);
  }
  segs.push({ from: cur, to: Infinity, ...base });
  return segs.filter(g => g.to > g.from);
}
const needsIns = T => !!T && (Math.abs(T.low || 0) > 0.01 || Math.abs(T.mid || 0) > 0.01 || Math.abs(T.high || 0) > 0.01 || (T.cut ?? 1) < 0.999 || (T.drive || 0) > 0.005);
// fx : emplacements communs (type + rang) dans l'ordre d'apparition ; une section qui n'utilise pas un effet le garde
// au neutre (transparent)
export function ambiancePlan(song, t, { bpb = 4, bypass = false, depth0 = 0, zonesOf = null, sectionTrimOffset = null } = {}) {
  const I = inst(t.inst);
  const raw = trackSegments(song, t, bpb).map(g => ({ ...g, trim: g.trim + (g.ownAmbiance && sectionTrimOffset ? sectionTrimOffset(g.preset) : 0), ax: g.ax ? adaptAx(g.ax, I) : null }));
  const slots = [];
  raw.forEach(g => { const seen = {}; ((g.ax && g.ax.fx) || []).forEach(f => { const n = seen[f.type] = (seen[f.type] || 0) + 1, key = f.type + '#' + n; if (!slots.some(s => s.key === key)) slots.push({ key, type: f.type, params: f.params }); }); });
  const any = raw.some(g => g.ax || (g.tone && Object.keys(g.tone).length) || g.k !== 1 || g.trim);
  if (!any) return { shape: null, segs: raw.map(g => ({ from: g.from, to: g.to, tone: g.tone, x: { space: null }, fx: [] })) };
  const spaces = [...new Set(raw.map(g => g.ax && g.ax.space).filter(id => id && SPACES[id] && SPACES[id].kind !== 'commune'))];
  // zones de la scène : celles de toutes les sections, et la place normale de l'instrument (comparaison A/B sans
  // changer la structure)
  const depths = raw.map(g => g.ax && g.ax.stage && Number.isFinite(g.ax.stage.d) ? clamp(depth0 + (g.ax.stage.d - depth0) * g.k, 0, 1) : depth0).concat(depth0);
  const zones = zonesOf ? [...new Set(depths.flatMap(d => zonesOf(d)))].sort() : [];
  const multi = raw.length > 1;
  const shape = {
    spaces, zones, fxN: slots.length, fx: slots.map(s => s.type),
    reso: raw.some(g => g.ax && g.ax.reso > 0), swell: raw.some(g => g.ax && g.ax.swell > 0),
    ins: multi ? raw.some(g => needsIns(g.tone)) : needsIns(raw[0].tone), drive: raw.some(g => g.tone && g.tone.drive > 0.005),
  };
  const segs = raw.map(g => {
    const k = bypass ? 0 : g.k, seen = {};
    const own = {};
    ((g.ax && g.ax.fx) || []).forEach(f => { const n = seen[f.type] = (seen[f.type] || 0) + 1; own[f.type + '#' + n] = f.params; });
    return {
      from: g.from, to: g.to, preset: g.preset, section: g.section || null,
      tone: scaleTone(g.tone || {}, k),
      // recalage du volume : entier dès 100 %, rien à 0 % (A/B)
      x: { ...scaleAx(g.ax, k, depth0), trim: (g.trim || 0) * Math.min(1, k) },
      fx: slots.map(s => scaleFx(s.type, own[s.key] || s.params, own[s.key] ? k : 0)),
    };
  });
  return { shape, segs };
}
export const segmentAt = (plan, beat) => plan.segs.find(g => beat >= g.from && beat < g.to) || plan.segs[plan.segs.length - 1];

// Doublures d'une note : instrument, transposition et volume, seulement si la note tombe dans la tessiture
export function layersFor(x, I, midi, durBeats, art) {
  if (!x || !x.layer || !I) return null;
  if (['pizz', 'stac', 'spic', 'mute'].includes(art)) return null;
  const out = [];
  x.layer.forEach(L => {
    const J = inst(L.inst === 'self' ? I.id : L.inst);
    if (!J || !J.range) return;
    const m = midi + (L.shift || 0);
    if (m < J.range[0] || m > J.range[1]) return;
    if (L.long && durBeats < 0.5) return;
    out.push({ inst: J.id, shift: L.shift || 0, gain: L.gain, att: L.att || 1, variant: L.variant || undefined });
  });
  return out.length ? out : null;
}

// ---------- Description (aide des presets) ----------
const FX_WORDS = { tremor: 'frisson', drift: 'son qui dérive', spread: 'image élargie', chorus: 'chorus', delay: 'écho rythmé', echo: 'écho à bande', phaser: 'phaser lent', flanger: 'flanger', ringmod: 'grain métallique', lofi: 'son usé', tremolo: 'frisson', autopan: 'son qui dérive', vibrato: 'bande qui ondule', widener: 'image élargie', breathe: 'filtre qui respire', transient: 'attaques renforcées', gate: 'pulsation' };
const LAYER_WORDS = inst => ({ self: 'octave grave', cin_drone: 'bourdon grave', nappe: 'nappe', celesta: 'scintillement du célesta', choeur: 'chœur bouche fermée', cin_grain: 'grains synthétiques' }[inst] || 'doublure');
export function describeAx(ax, tone) {
  if (!ax) return [];
  const out = [];
  if (ax.space && SPACES[ax.space]) out.push('Salle : ' + spaceLabel(ax.space));
  else if (tone && tone.rev > 0.05) out.push('Salle : salle de concert');
  const fx = (ax.fx || []).map(f => FX_WORDS[f.type]).filter(Boolean);
  if (fx.length) out.push('Effets : ' + [...new Set(fx)].join(', '));
  if (ax.stage && Number.isFinite(ax.stage.d)) out.push(ax.stage.d < 0.2 ? 'Scène : tout devant' : ax.stage.d > 0.8 ? 'Scène : au fond' : 'Scène : un peu en retrait');
  if (ax.layer && ax.layer.length) out.push('Doublure : ' + ax.layer.map(L => LAYER_WORDS(L.inst)).join(', '));
  if (ax.reso) out.push('Résonance sur la gamme');
  if (ax.swell) out.push('Fins de phrase dans la salle');
  if (ax.pre) out.push('Souffle avant les phrases');
  if (ax.life) out.push('Bruits de jeu');
  return out;
}


