// Mixage automatique (3.8) : rôle de chaque piste, mesure de son volume réel (rendu court, hors ligne),
// puis volumes, panoramiques et espace proposés pour que la mélodie passe devant et que l'orchestre reste lisible.
import { inst } from '../instruments.js';
import { renderOffline, setBusParams } from '../audio.js';
import { songTimeMap } from './engine.js';
import { uid } from './song.js';
import { defaultParams } from '../fxrack.js';
import { STAGE_DEPTH } from '../spaces.js';
import { songEvents, BEATS_PER_BAR } from './song.js';
import { analyzeBuffer } from './automaster.js';
import { instrumentKind } from './rhythm.js';

// écart de volume visé par rapport à la mélodie principale (LU)
export const ROLES = [
  { id: 'lead', nom: 'Mélodie', aide: 'La ligne principale : devant tout le reste', offset: 0, rev: 0.16 },
  { id: 'counter', nom: 'Contrechant', aide: 'Une deuxième ligne qui répond : juste derrière', offset: -3, rev: 0.22 },
  { id: 'harmony', nom: 'Harmonie', aide: 'Accords, nappes, tenues : le fond', offset: -6, rev: 0.3 },
  { id: 'bass', nom: 'Basse', aide: 'Le grave : présent mais sans masquer', offset: -4, rev: 0.1 },
  { id: 'rhythm', nom: 'Rythme', aide: 'Percussions : nettes, un peu en retrait', offset: -4, rev: 0.16 },
  { id: 'fx', nom: 'Couleur', aide: 'Effets, sons rares, impacts ponctuels', offset: -7, rev: 0.3 },
];
const LEAD_LUFS = -20; // la mélodie autour de −20 LUFS : de la place pour l'orchestre, la finition monte le tout
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function trackStats(t) {
  const ns = t.clips.flatMap(c => (c.audio ? [] : c.notes.filter(n => n.t < c.len).map(n => ({ ...n, at: c.start + n.t }))));
  if (!ns.length) return null;
  ns.sort((a, b) => a.at - b.at);
  let over = 0, pitch = 0, dur = 0;
  ns.forEach((n, i) => { pitch += n.m; dur += n.d; if (i && ns[i - 1].at + ns[i - 1].d > n.at + 0.05) over++; });
  return { count: ns.length, pitch: pitch / ns.length, dur: dur / ns.length, poly: over / ns.length };
}

// Rôle proposé pour chaque piste (l'utilisateur peut le changer)
export function guessRoles(song) {
  const roles = {}, melodic = [];
  song.tracks.forEach(t => {
    if (t.type === 'audio') { roles[t.id] = t.clips.length ? 'harmony' : null; return; }
    const st = trackStats(t), I = inst(t.inst);
    if (!st) { roles[t.id] = null; return; }
    const kind = instrumentKind(t.inst);
    if (kind !== 'pitched' || I.fam === 'percu' && st.pitch < 60 && !/celesta|glock|vibra|marimba|xylo|cloches/.test(t.inst)) roles[t.id] = 'rhythm';
    else if (['rares', 'synthe'].includes(I.fam) && st.count < 12) roles[t.id] = 'fx';
    else if (st.pitch < 50 && st.poly < 0.3) roles[t.id] = 'bass';
    else if (st.poly > 0.45 || st.dur > 2.5) roles[t.id] = 'harmony';
    else { roles[t.id] = 'counter'; melodic.push({ id: t.id, score: st.count * Math.max(1, st.pitch - 48) * (1 - st.poly) }); }
  });
  melodic.sort((a, b) => b.score - a.score);
  if (melodic.length) roles[melodic[0].id] = 'lead';
  else { // pas de ligne mélodique claire : l'harmonie la plus aiguë mène
    const h = song.tracks.filter(t => roles[t.id] === 'harmony').map(t => ({ id: t.id, p: trackStats(t)?.pitch ?? 60 })).sort((a, b) => b.p - a.p)[0];
    if (h) roles[h.id] = 'lead';
  }
  return roles;
}

// Les 4 mesures où la piste joue le plus (son volume réel quand elle joue vraiment)
// ---------- 3.29.34 : analyse de tout le morceau (point 11) ----------
// Chaque piste est rendue seule sur tout le morceau (11 kHz, sans mastering), puis découpée en fenêtres d'une mesure :
// énergie par bande d'octave (63 Hz → 4 kHz), sonie approchée (pondération K par bande, calée sur la mesure BS.1770
// de la piste entière). Rien n'est gardé en mémoire que ces chiffres (7 bandes × fenêtres).
export const BANDS = [63, 125, 250, 500, 1000, 2000, 4000];
const KW = [-3, -1, 0, 0, 0, 2, 4].map(db => 10 ** (db / 10));
// 3.29.38 : 22 050 Hz (avant 11 025) : à 11 025 Hz la bande de 4 kHz (2,8–5,7 kHz) touchait la limite de Nyquist
// (5,5 kHz) et recevait le repli de tout ce que les instruments ont entre 5,5 et 11 kHz ; ses mesures de masquage
// étaient faussées. Analyse environ deux fois plus longue.
const SR = 22050;
function biquadBand(f0, sr) { const w = 2 * Math.PI * f0 / sr, a = Math.sin(w) / (2 * 0.7071 * 1.0), c = Math.cos(w), a0 = 1 + a; return [a / a0, 0, -a / a0, -2 * c / a0, (1 - a) / a0]; }
function bandEnergies(buf, winSec) {
  const sr = buf.sampleRate, n = buf.length, ch = Math.min(2, buf.numberOfChannels), L = buf.getChannelData(0), R = ch > 1 ? buf.getChannelData(1) : L;
  const per = Math.max(1, Math.round(winSec * sr)), W = Math.ceil(n / per), out = Array.from({ length: W }, () => new Float64Array(BANDS.length));
  BANDS.forEach((f, k) => { const [b0, b1, b2, a1, a2] = biquadBand(f, sr); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < n; i++) { const x = (L[i] + R[i]) * 0.5, y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; out[(i / per) | 0][k] += y * y; } });
  for (const w of out) for (let k = 0; k < w.length; k++) w[k] /= per;
  return out;
}
const loudOf = (bands, cal = 0) => { let e = 0; for (let k = 0; k < bands.length; k++) e += KW[k] * bands[k]; return e > 1e-14 ? 10 * Math.log10(e) + cal : -120; };
function activeWindows(song, t, winBeats, W) {
  const on = new Array(W).fill(false);
  for (const c of t.clips) if (!c.audio) for (const n of c.notes || []) { if (n.t >= c.len) continue; const a = c.start + n.t, b = Math.min(c.start + c.len, a + n.d); for (let w = Math.floor(a / winBeats); w <= Math.floor((b - 1e-6) / winBeats) && w < W; w++) if (w >= 0) on[w] = true; }
  return on;
}
// meas = { winBeats, W, tracks: { id: { lufs, peak, win: [{ bands, loud }], active: bool[] } } }
export async function analyzeSong(song, bpm, { onStep = () => {}, shouldStop = () => false } = {}) {
  const winBeats = BEATS_PER_BAR, list = song.tracks.filter(t => t.type !== 'audio' && t.clips.some(c => (c.notes || []).length));
  const end = Math.max(winBeats, ...song.tracks.flatMap(t => t.clips.filter(c => !c.audio).flatMap(c => (c.notes || []).filter(n => n.t < c.len).map(n => c.start + Math.min(n.t + n.d, c.len)))));
  const W = Math.ceil(end / winBeats), map = songTimeMap(song, bpm), sec = b => map ? map.bt(b) : b * 60 / bpm;
  const out = { winBeats, W, tracks: {} };
  for (let i = 0; i < list.length; i++) {
    if (shouldStop()) { out.stopped = true; break; }
    const t = list[i]; onStep({ text: `Écoute de ${t.name}`, p: i / list.length, i, n: list.length });
    const ev = songEvents({ ...song, tracks: [t] });
    if (!ev.length) continue;
    setBusParams(t.id, { gain: 1, pan: 0 });
    try {
      const buf = await renderOffline(ev, bpm, W * winBeats, SR, map, { mastering: [], raw: true, tailSeconds: .3 });
      const a = analyzeBuffer(buf), active = activeWindows(song, t, winBeats, W);
      // fenêtres : découpe en temps réel (tempo variable compris)
      const bandsAll = bandEnergies(buf, sec(winBeats) - sec(0)), win = [];
      let tot = new Float64Array(BANDS.length);for (const b of bandsAll) for (let k = 0; k < b.length; k++) tot[k] += b[k] / bandsAll.length;
      const cal = Number.isFinite(a.lufs) ? a.lufs - loudOf(tot) : 0;
      for (let w = 0; w < W; w++) { const bands = bandsAll[w] || new Float64Array(BANDS.length); win.push({ bands: Array.from(bands, x => x * 10 ** (cal / 10)), loud: loudOf(bands, cal) }); }
      // sonie de la piste : moyenne d'énergie sur les mesures où elle joue (et pas sur le seul passage le plus chargé)
      let e = 0, k = 0; win.forEach((x, w) => { if (active[w] && x.loud > -90) { e += 10 ** (x.loud / 10); k++; } });
      out.tracks[t.id] = { lufs: k ? 10 * Math.log10(e / k) : a.lufs, peak: a.truePeak, win, active };
    } catch (e) { /* piste illisible : ignorée */ }
    await new Promise(r => setTimeout(r, 0));
  }
  onStep({ text: out.stopped ? 'Analyse arrêtée' : 'Analyse terminée', p: 1, i: list.length, n: list.length });
  return out;
}

// ---------- placement sur la scène (point 8) ----------
// Plans d'orchestre : panoramique par instrument (−1 gauche … +1 droite) ; la profondeur suit la famille
export const SEATINGS = [
  { id: 'americaine', nom: 'Américaine', aide: 'Violons 1 et 2 à gauche, altos et violoncelles à droite, contrebasses au fond à droite : le plan le plus courant au cinéma' },
  { id: 'europeenne', nom: 'Européenne', aide: 'Violons 1 à gauche et 2 à droite qui se répondent, violoncelles au centre gauche, contrebasses derrière à gauche' },
  { id: 'cinema', nom: 'Cinéma large', aide: 'Plan américain élargi : sections très écartées, mélodie et basses au centre, chœur sur toute la largeur' },
];
const SEAT = {
  americaine: { vln1: -0.6, vln2: -0.3, vla: 0.2, vc: 0.45, cb: 0.6, fl: -0.12, picc: -0.18, hb: 0.1, ca: 0.14, cl: -0.08, clb: -0.06, bn: 0.12, cbn: 0.16, cor: -0.32, tp: 0.15, tb: 0.32, tu: 0.42, timp: -0.15, hp: -0.55, piano: -0.4, celesta: -0.45, choeur: 0, epicchoir: 0 },
  europeenne: { vln1: -0.6, vln2: 0.6, vla: 0.25, vc: -0.2, cb: -0.45, fl: -0.12, picc: -0.18, hb: 0.1, ca: 0.14, cl: -0.08, clb: -0.06, bn: 0.12, cbn: 0.16, cor: -0.32, tp: 0.15, tb: 0.32, tu: 0.42, timp: 0.15, hp: -0.55, piano: -0.4, celesta: -0.45, choeur: 0, epicchoir: 0 },
};
SEAT.cinema = Object.fromEntries(Object.entries(SEAT.americaine).map(([k, v]) => [k, Math.max(-0.9, Math.min(0.9, v * 1.4))]));
const FAM_PAN = { cordes: null, bois: 0, cuivres: 0.25, percu: 0.1, voix: 0, claviers: -0.35, pincees: -0.4, monde: -0.2, rares: 0.25, synthe: 0, epique: 0 };
function seatPan(t, I, seating, st) {
  const S = SEAT[seating] || SEAT.americaine, base = t.inst in S ? S[t.inst] : null;
  if (base !== null && base !== undefined) return base;
  // instrument importé ou rare : d'après sa famille, et pour une corde, d'après son registre (aigu à gauche)
  if (I?.fam === 'cordes') { const m = st?.pitch ?? 60, x = Math.max(0, Math.min(1, (m - 36) / 48)); return seating === 'europeenne' ? (m < 50 ? -0.3 : x > 0.5 ? -0.55 : 0.25) : (0.6 - 1.2 * x) * (seating === 'cinema' ? 1.3 : 1); }
  const f = FAM_PAN[I?.fam]; return f == null ? (I?.pan || 0) : f;
}
function depthOf(I, role) {
  let d = STAGE_DEPTH[I?.fam] ?? 0.3;
  if (I?.id === 'cor') d = 0.6; if (I?.id === 'timp') d = 0.86;
  if (role === 'lead') d = Math.min(d, 0.12); else if (role === 'counter') d = Math.min(d, 0.35);
  return Math.round(d * 100) / 100;
}

// ---------- masquages (point 7) ----------
// Deux pistes se masquent dans une bande quand elles y jouent en même temps, toutes deux à moins de 6 dB de leur
// bande la plus forte, et à moins de 4 dB l'une de l'autre, sur au moins 40 % des mesures communes.
const PRIORITY = { lead: 5, counter: 4, bass: 3, rhythm: 2, harmony: 1, fx: 0 };
const BAND_NAMES = ['63 Hz', '125 Hz', '250 Hz', '500 Hz', '1 kHz', '2 kHz', '4 kHz'];
export function findMasking(song, roles, meas, gainsDb = {}) {
  const ids = Object.keys(meas.tracks).filter(id => roles[id]), out = [];
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const A = meas.tracks[ids[i]], B = meas.tracks[ids[j]], ga = gainsDb[ids[i]] || 0, gb = gainsDb[ids[j]] || 0;
    const both = []; for (let w = 0; w < meas.W; w++) if (A.active[w] && B.active[w]) both.push(w);
    if (both.length < 2) continue;
    const hits = new Array(BANDS.length).fill(0);
    for (const w of both) {
      const a = A.win[w].bands.map(x => 10 * Math.log10(x + 1e-14) + ga), b = B.win[w].bands.map(x => 10 * Math.log10(x + 1e-14) + gb), ma = Math.max(...a), mb = Math.max(...b);
      for (let k = 0; k < BANDS.length; k++) if (a[k] > ma - 6 && b[k] > mb - 6 && Math.abs(a[k] - b[k]) < 4 && a[k] > -70) hits[k]++;
    }
    const bands = hits.map((h, k) => ({ k, share: h / both.length })).filter(x => x.share >= 0.4).sort((x, y) => y.share - x.share).slice(0, 2);
    if (!bands.length) continue;
    const ra = roles[ids[i]], rb = roles[ids[j]], keepA = (PRIORITY[ra] ?? 0) >= (PRIORITY[rb] ?? 0);
    const victim = keepA ? ids[j] : ids[i], keeper = keepA ? ids[i] : ids[j];
    out.push({ id: victim + ':' + keeper, victim, keeper, bands: bands.map(x => x.k), share: Math.max(...bands.map(x => x.share)), bars: both.length });
  }
  return out.sort((a, b) => b.share - a.share);
}

// ---------- suivi par passage (point 5) ----------
// Mesure par mesure : là où la mélodie joue, les pistes qui couvrent ses bandes principales reculent juste ce qu'il faut
// (jusqu'à 6 dB) pour qu'elle garde l'avance voulue ; ailleurs rien ne bouge (tes nuances restent entières).
function rides(song, roles, meas, gainsDb, { lead = 2, maxCut = 6 } = {}) {
  const leads = Object.keys(meas.tracks).filter(id => roles[id] === 'lead'), others = Object.keys(meas.tracks).filter(id => roles[id] && roles[id] !== 'lead');
  const cut = Object.fromEntries(others.map(id => [id, new Array(meas.W).fill(0)]));
  if (!leads.length) return cut;
  const dB = x => 10 * Math.log10(x + 1e-14);
  for (let w = 0; w < meas.W; w++) {
    const L = leads.filter(id => meas.tracks[id].active[w]); if (!L.length) continue;
    const lb = BANDS.map((_, k) => L.reduce((s, id) => s + meas.tracks[id].win[w].bands[k] * 10 ** ((gainsDb[id] || 0) / 10), 0));
    const lmax = Math.max(...lb.map(dB)), core = lb.map((x, k) => dB(x) > lmax - 6 ? k : -1).filter(k => k >= 0);
    const leadCore = core.reduce((s, k) => s + KW[k] * lb[k], 0);
    const contrib = others.filter(id => meas.tracks[id].active[w]).map(id => ({ id, e: core.reduce((s, k) => s + KW[k] * meas.tracks[id].win[w].bands[k] * 10 ** ((gainsDb[id] || 0) / 10), 0) }));
    const comp = contrib.reduce((s, x) => s + x.e, 0); if (comp <= 0) continue;
    const gap = dB(leadCore) - dB(comp); if (gap >= lead) continue;
    const need = Math.min(maxCut, lead - gap);
    for (const x of contrib) if (x.e / comp >= 0.12) cut[x.id][w] = Math.max(cut[x.id][w], need);
  }
  // lissage : on recule un peu avant et on revient doucement (pas de pompage d'une mesure à l'autre)
  // (les rampes entre mesures font la transition ; là où la mélodie se tait, l'accompagnement retrouve tout son volume)
  const leadOn = w => leads.some(id => meas.tracks[id].active[w]);
  for (const id of others) { const c = cut[id], s = c.map((v, w) => v === 0 && leadOn(w) && c[w - 1] > 0 && c[w + 1] > 0 ? Math.min(c[w - 1], c[w + 1]) : v); cut[id] = s.map(v => v < 1 ? 0 : Math.round(v * 2) / 2); }
  return cut;
}
function ridePoints(cuts, winBeats) {
  if (!cuts.some(v => v > 0)) return null;
  const pts = [{ b: 0, v: 10 ** (-cuts[0] / 20) }];
  for (let w = 1; w < cuts.length; w++) if (cuts[w] !== cuts[w - 1]) { const b = w * winBeats; pts.push({ b: Math.max(0, b - 0.75), v: +(10 ** (-cuts[w - 1] / 20)).toFixed(4) }, { b: b + 0.25, v: +(10 ** (-cuts[w] / 20)).toFixed(4) }); }
  return pts.filter((p, i) => !i || p.b > pts[i - 1].b - 1e-9);
}

// ---------- proposition ----------
// Proposition : { per: { [trackId]: { vol, pan, rev, depth, ride, rideMax, eq, bank } }, masks, tips }
export function proposeMix(song, roles, meas, { pans = true, space = true, seating = 'americaine', depth = true, follow = true, masking = true, bankLevel = true, bankOf = () => null } = {}) {
  const per = {}, tips = [], groups = {}, byInst = {}, gains = {};
  song.tracks.forEach(t => { const r = roles[t.id]; if (r) groups[r] = (groups[r] || 0) + 1; });
  song.tracks.forEach(t => {
    const r = roles[t.id], m = meas.tracks[t.id];
    if (!r || !m || !Number.isFinite(m.lufs)) return;
    const R = ROLES.find(x => x.id === r), I = inst(t.inst), st = trackStats(t);
    const share = r === 'lead' ? 0 : 10 * Math.log10(Math.max(1, groups[r]));
    const target = LEAD_LUFS + R.offset - share * 0.7;
    // point 1 : au-delà du fader (+2 dB), le volume de la banque monte (avec le renfort si besoin)
    let needDb = target - m.lufs, bank = null;
    const faderMax = 20 * Math.log10(1.25);
    if (needDb > faderMax + 0.5 && bankLevel) { const b = bankOf(t.inst); if (b) { const extra = Math.min(36 - (b.db || 0), needDb - faderMax + 1); if (extra >= 1) { bank = { db: Math.round(((b.db || 0) + extra) * 2) / 2, boost: (b.db || 0) + extra > 12 || !!b.boost }; needDb -= extra; } } }
    const vol = clamp(Math.pow(10, needDb / 20), 0.05, 1.25);
    gains[t.id] = 20 * Math.log10(vol) + (bank ? bank.db - (bankOf(t.inst)?.db || 0) : 0);
    let pan = t.pan || 0;
    if (pans) {
      pan = r === 'lead' ? clamp(seatPan(t, I, seating, st) * 0.3, -0.2, 0.2) : r === 'bass' ? clamp(seatPan(t, I, seating, st) * 0.5, -0.3, 0.3) : seatPan(t, I, seating, st);
      byInst[t.inst] = (byInst[t.inst] || 0) + 1;
      if (byInst[t.inst] > 1 && r !== 'bass') pan = clamp(pan + (byInst[t.inst] % 2 ? 0.2 : -0.2) * Math.ceil((byInst[t.inst] - 1) / 2), -0.9, 0.9);
    }
    const rev = space ? R.rev : ((t.tone && t.tone.rev) || 0);
    per[t.id] = { vol: Math.round(vol * 100) / 100, pan: Math.round(pan * 100) / 100, rev, target, lufs: m.lufs, capped: vol >= 1.25 && !bank, bank,
      depth: depth && t.type !== 'audio' ? depthOf(I, r) : undefined, ride: null, rideMax: 0, rideBars: 0, eq: [] };
  });
  if (follow) { const cut = rides(song, roles, meas, gains); for (const [id, c] of Object.entries(cut)) if (per[id]) { per[id].ride = ridePoints(c, meas.winBeats); per[id].rideMax = Math.max(0, ...c); per[id].rideBars = c.filter(v => v > 0).length; } }
  const masks = masking ? findMasking(song, roles, meas, gains) : [];
  for (const mk of masks.slice(0, 12)) { const p = per[mk.victim]; if (!p || p.eq.length >= 3) continue; for (const k of mk.bands) if (p.eq.length < 3 && !p.eq.some(e => e.k === k)) p.eq.push({ k, f: BANDS[k], g: -(mk.share > 0.7 ? 4 : 3), q: 1.1, keeper: mk.keeper }); }
  // conseils
  const lead = song.tracks.find(t => roles[t.id] === 'lead');
  if (!lead) tips.push('Aucune mélodie repérée : choisis la piste qui doit passer devant (rôle « Mélodie »). Le suivi par passage en a besoin.');
  Object.entries(per).forEach(([id, p]) => { const t = song.tracks.find(x => x.id === id); if (p.capped) tips.push(`${t.name} reste faible même au maximum : écris des nuances plus fortes (vélocités) ou double la ligne avec un autre instrument.`); });
  for (const mk of masks) { const a = song.tracks.find(t => t.id === mk.victim), b = song.tracks.find(t => t.id === mk.keeper), sa = a && trackStats(a), sb = b && trackStats(b);
    if (sa && sb && Math.abs(sa.pitch - sb.pitch) < 5 && roles[a.id] === 'harmony' && roles[b.id] !== 'bass') { tips.push(`${a.name} et ${b.name} jouent dans le même registre (${BAND_NAMES[mk.bands[0]]}) : une octave plus haut ou plus bas pour ${a.name} les séparerait mieux qu'un égaliseur.`); break; } }
  const peaks = Object.entries(meas.tracks).filter(([, m]) => m.peak > -1);
  if (peaks.length) tips.push('Certaines pistes saturent presque seules : baisse leurs vélocités les plus fortes, le limiteur aura moins de travail.');
  return { per, masks, tips, bandNames: BAND_NAMES };
}

export const isAutoMixFx = f => typeof f?.id === 'string' && f.id.startsWith('am_');
export function applyMix(song, per, { eq = true } = {}) {
  song.tracks.forEach(t => {
    const p = per[t.id]; if (!p) return;
    t.vol = p.vol; t.pan = p.pan;
    t.tone = { ...(t.tone || {}), rev: p.rev };
    if (p.depth !== undefined) t.stageDepth = p.depth; else delete t.stageDepth;
    if (p.ride?.length) t.mixRide = p.ride; else delete t.mixRide;
    // égaliseur du mixage automatique : remplacé à chaque passage, tes effets restent à leur place
    const keep = (t.fx || []).filter(f => !isAutoMixFx(f));
    if (eq && p.eq?.length) { const prm = { ...defaultParams('peq') }; p.eq.slice(0, 3).forEach((e, i) => { prm['f' + (i + 1)] = e.f; prm['g' + (i + 1)] = e.g; prm['q' + (i + 1)] = e.q; }); t.fx = [{ id: uid('am_'), type: 'peq', on: true, params: prm }, ...keep].slice(0, 32); }
    else t.fx = keep;
  });
}


