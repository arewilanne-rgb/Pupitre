// Génération musicale : transforme le projet en événements jouables
// (boucle d'accords, mélodie, choral, couches, arrangement complet).
import {
  getKey, progressionChords, voiceProgression, chordById, scaleMidis, isChordTone, tonicPc,
} from './theory.js';
import { inst, dyn, gmOf, variantOf } from './instruments.js';
import { partProject, partOf } from './parts.js';

export const STEPS_PER_BAR = 8; // croches

export function ctxOf(p) {
  const key = getKey(p.keyId);
  const chords = progressionChords(key, p.prog);
  return { key, chords };
}

export function progSig(p) { return p.keyId + ':' + p.prog.join(','); }

export function getVoicings(p) {
  const { chords } = ctxOf(p);
  if (p.voicings && p.voicingsSig === progSig(p) && p.voicings.length === chords.length) return p.voicings;
  return voiceProgression(chords);
}

export function totalSteps(p) { return p.prog.length * STEPS_PER_BAR; }

// ---------- Mélodie générée (démonstration, suggestions, contraste) ----------

function nearest(cands, target) {
  return cands.reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a));
}

export function chordTonesIn(chord, lo, hi) {
  const out = [];
  for (let m = lo; m <= hi; m++) if (isChordTone(chord, m)) out.push(m);
  return out;
}

const RHYTHMS = [
  [[0, 2], [2, 1], [3, 1], [4, 4]],
  [[0, 3], [3, 1], [4, 2], [6, 2]],
  [[0, 2], [2, 2], [4, 2], [6, 2]],
  [[0, 1], [1, 1], [2, 2], [4, 4]],
];

export function genMelody(key, chords, { seed = 1, lo = 64, hi = 81, bars = null } = {}) {
  const nBars = bars || chords.length;
  const rnd = mulberry(seed);
  const rhythm = RHYTHMS[Math.floor(rnd() * RHYTHMS.length)];
  const scale = scaleMidis(key, lo - 2, hi + 2, true);
  const notes = [];
  let prev = nearest(chordTonesIn(chords[0], lo, hi), 69);
  let motif = null;
  for (let b = 0; b < nBars; b++) {
    const chord = chords[b % chords.length];
    const tones = chordTonesIn(chord, lo, hi);
    const last = b === nBars - 1;
    if (last) {
      const tonicTones = tones.filter(m => ((m - tonicPc(key)) % 12 + 12) % 12 === 0);
      const target = tonicTones.length && chord.deg === 0 ? nearest(tonicTones, prev) : nearest(tones, prev);
      notes.push({ s: b * 8, l: 8, m: target });
      prev = target;
      continue;
    }
    const climax = b === Math.floor(nBars * 0.6);
    if (!motif) {
      motif = rhythm.map(([s, l], i) => {
        let m;
        if (i === 0 || s === 4) m = nearest(tones, prev + (i === 0 ? 0 : 3));
        else m = nearest(scale, prev + (rnd() < 0.5 ? 2 : -1));
        prev = m;
        return { s, l, m };
      });
      motif.forEach(n => notes.push({ s: b * 8 + n.s, l: n.l, m: n.m }));
    } else {
      const shift = climax ? 4 : (rnd() < 0.5 ? 2 : -2);
      motif.forEach((n, i) => {
        let m = nearest(scale, n.m + shift + (b % 2 ? 1 : 0));
        if (n.s === 0 || n.s === 4) m = nearest(tones, m);
        m = Math.max(lo - 2, Math.min(hi + 2, m));
        notes.push({ s: b * 8 + n.s, l: n.l, m });
        prev = m;
      });
    }
  }
  return notes;
}

function mulberry(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function melodyOrDemo(p) {
  if (p.melody && p.melody.length) return { notes: p.melody, demo: false };
  const { key, chords } = ctxOf(p);
  if (!chords.length) return { notes: [], demo: true };
  return { notes: genMelody(key, chords, { seed: 7 }), demo: true };
}

// ---------- Boucle d'accords (atelier Accords) ----------

const PAD_VOICES = {
  strings: ['vc', 'vla', 'vln2', 'vln1'],
  bois: ['bn', 'cl', 'cl', 'hb'],
  cuivres: ['tb', 'cor', 'cor', 'cor'],
  harpe: ['hp', 'hp', 'hp', 'hp'],
  piano: ['piano', 'piano', 'piano', 'piano'],
  choeur: ['choeur', 'choeur', 'choeur', 'choeur'],
  nappe: ['nappe', 'nappe', 'nappe', 'nappe'],
};
export const PAD_LABELS = { strings: 'Cordes', bois: 'Bois', cuivres: 'Cuivres', harpe: 'Harpe', piano: 'Piano', choeur: 'Chœur', nappe: 'Nappe' };
export const STYLE_LABELS = { tenu: 'Tenu', pulse: 'Pulsé', arpege: 'Arpège' };

export function chordLoopEvents(p, { vel = 0.6 } = {}) {
  const voicings = getVoicings(p);
  const insts = PAD_VOICES[p.padInst] || PAD_VOICES.strings;
  const ev = [];
  voicings.forEach((v, bar) => {
    const b0 = bar * 4;
    const style = p.padInst === 'harpe' ? 'arpege' : p.style;
    if (style === 'tenu') {
      v.forEach((m, i) => ev.push({ beat: b0, dur: 3.95, midi: m, inst: insts[i], vel: vel * (i === 0 ? 1 : 0.85) }));
      if (p.padInst === 'strings') ev.push({ beat: b0, dur: 3.95, midi: v[0] - 12, inst: 'cb', vel: vel * 0.8 });
    } else if (style === 'pulse') {
      ev.push({ beat: b0, dur: 3.95, midi: v[0], inst: insts[0], vel });
      for (let e = 0; e < 8; e++) {
        const accent = e % 2 === 0 ? 1 : 0.78;
        v.slice(1).forEach((m, i) => ev.push({ beat: b0 + e * 0.5, dur: 0.42, midi: m, inst: insts[i + 1], vel: vel * 0.8 * accent }));
      }
    } else {
      const top = v[1] + 12 > v[3] ? v[1] + 12 : v[2] + 12;
      const pattern = [v[0] + 12, v[1], v[2], v[3], top, v[3], v[2], v[1]];
      const arpInst = p.padInst === 'piano' ? 'piano' : 'hp';
      pattern.forEach((m, e) => ev.push({ beat: b0 + e * 0.5, dur: arpInst === 'piano' ? 0.9 : 1.2, midi: m, inst: arpInst, vel: vel * (e === 0 ? 1 : 0.8) }));
      if (p.padInst !== 'harpe' && p.padInst !== 'piano') v.slice(1).forEach((m, i) => ev.push({ beat: b0, dur: 3.95, midi: m, inst: insts[i + 1], vel: vel * 0.45 }));
      ev.push({ beat: b0, dur: 3.95, midi: p.padInst === 'piano' ? v[0] - 12 : v[0], inst: p.padInst === 'harpe' ? 'vc' : insts[0], vel: vel * 0.7 });
    }
  });
  return ev;
}

export function melodyEvents(notes, instId, vel = 0.72) {
  return notes.map(n => ({ beat: n.s / 2, dur: n.l / 2 - 0.02, midi: n.m, inst: instId, vel }));
}

// ---------- Pistes superposées ----------
// Piste 1 = la mélodie principale (analysée par les défis) ; les pistes 2 à 4 s'ajoutent par-dessus.
// Chaque piste peut empiler d'autres instruments qui jouent les mêmes notes (« superposer »).
export const MAX_TRACKS = 4;

export function trackList(p) {
  const main = {
    idx: 0, inst: p.melodyInst || 'vln1', oct: p.melodyOct || 0, dyn: p.melodyDyn || 'mf',
    stack: p.melodyStack || [], mute: !!p.melodyMute, notes: p.melody || [],
  };
  return [main, ...(p.tracks || []).map((t, i) => ({
    idx: i + 1, inst: t.inst || 'vc', oct: t.oct || 0, dyn: t.dyn || 'mp',
    stack: t.stack || [], mute: !!t.mute, notes: t.notes || [],
  }))];
}

export function setTrack(p, idx, patch) {
  if (idx === 0) {
    const map = { inst: 'melodyInst', oct: 'melodyOct', dyn: 'melodyDyn', stack: 'melodyStack', mute: 'melodyMute', notes: 'melody' };
    Object.entries(patch).forEach(([k, v]) => { p[map[k]] = v; });
  } else {
    p.tracks[idx - 1] = { ...p.tracks[idx - 1], ...patch };
  }
}

// Tous les instruments d'une piste : le principal puis ceux superposés, chacun avec son octave
export function trackVoices(t) {
  return [{ inst: t.inst, oct: 0 }, ...t.stack];
}

export function tracksEvents(p, { velScale = 1, only = null } = {}) {
  const ev = [];
  trackList(p).forEach(t => {
    if (t.mute || (only && !only.includes(t.idx))) return;
    const vel = dyn(t.dyn).vel * velScale;
    trackVoices(t).forEach((v, k) => {
      t.notes.forEach(n => ev.push({ beat: n.s / 2, dur: n.l / 2 - 0.02, midi: n.m + (t.oct + (v.oct || 0)) * 12, inst: v.inst, vel: vel * (k ? 0.82 : 1) }));
    });
  });
  return ev;
}

export function choraleEvents(voicings, vel = 0.6) {
  const insts = ['vc', 'vla', 'vln2', 'vln1'];
  const ev = [];
  voicings.forEach((v, bar) => v.forEach((m, i) => ev.push({ beat: bar * 2, dur: 1.95, midi: m, inst: insts[i], vel })));
  return ev;
}

// ---------- Couches (atelier Couches) ----------

export function counterLine(p, melNotes) {
  const { chords } = ctxOf(p);
  const out = [];
  let prev = 62;
  chords.forEach((c, bar) => {
    for (let half = 0; half < 2; half++) {
      const s0 = bar * 8 + half * 4;
      const inHalf = melNotes.filter(n => n.s >= s0 && n.s < s0 + 4);
      const before = melNotes.filter(n => n.s < s0).slice(-1)[0];
      let dir = 0;
      if (inHalf.length && before) dir = Math.sign(inHalf[inHalf.length - 1].m - before.m);
      const tones = chordTonesIn(c, 55, 72);
      let cands = tones;
      if (dir > 0) cands = tones.filter(m => m <= prev);
      if (dir < 0) cands = tones.filter(m => m >= prev);
      if (!cands.length) cands = tones;
      const m = nearest(cands, prev + (dir === 0 ? (half ? 2 : -1) : -dir * 2));
      out.push({ s: s0, l: 4, m });
      prev = m;
    }
  });
  return out;
}

export function layerParts(p) {
  const voicings = getVoicings(p);
  const mel = melodyOrDemo(p);
  const harm = [];
  const bass = [];
  voicings.forEach((v, bar) => {
    [v[1], v[2], v[3]].forEach(m => harm.push({ s: bar * 8, l: 8, m }));
    bass.push({ s: bar * 8, l: 8, m: v[0] });
  });
  return {
    mel: mel.notes,
    melDemo: mel.demo,
    cc: counterLine(p, mel.notes),
    harm,
    bass,
  };
}

export const LAYER_META = {
  mel: { nom: 'Mélodie', aide: 'Ce que l\'on fredonne' },
  cc: { nom: 'Contrechant', aide: 'Répond quand la mélodie tient' },
  harm: { nom: 'Harmonie', aide: 'Notes tenues de l\'accord' },
  bass: { nom: 'Basse', aide: 'Fondation de l\'accord' },
};

// Notes réelles d'une couche (avec octave et doublure)
export function layerNotes(p, layerId, parts = null) {
  const L = p.layers[layerId];
  const pr = parts || layerParts(p);
  if (!L || !L.on) return [];
  const base = pr[layerId].map(n => ({ ...n, m: n.m + L.oct * 12, inst: L.inst }));
  const out = base.slice();
  if (L.dbl) base.forEach(n => out.push({ ...n, m: n.m + (L.dblOct || 0) * 12, inst: L.dbl, dbl: true }));
  (L.extra || []).forEach(x => base.forEach(n => out.push({ ...n, m: n.m + (x.oct || 0) * 12, inst: x.inst, dbl: true })));
  return out;
}

export function layerEvents(p) {
  const parts = layerParts(p);
  const ev = [];
  for (const id of ['mel', 'cc', 'harm', 'bass']) {
    const L = p.layers[id];
    const vel = dyn(L.dyn).vel;
    layerNotes(p, id, parts).forEach(n => ev.push({ beat: n.s / 2, dur: n.l / 2 - 0.02, midi: n.m, inst: n.inst, vel: vel * (n.dbl ? 0.85 : 1) }));
  }
  return ev;
}

// ---------- Arrangement (atelier Arrangeur) ----------

export const SECTION_META = {
  intro: { nom: 'Intro', court: 'Intro' },
  A: { nom: 'Thème A', court: 'A' },
  B: { nom: 'Contraste B', court: 'B' },
  C: { nom: 'Pont C', court: 'C' },
  A2: { nom: 'Retour A\'', court: 'A\'' },
  coda: { nom: 'Coda', court: 'Coda' },
};
export const TEXTURES = {
  tenu: { nom: 'Tenu', aide: 'Accords longs, calme' },
  ostinato: { nom: 'Ostinato', aide: 'Cordes en croches répétées' },
  arpege: { nom: 'Arpèges', aide: 'Harpe en mouvement' },
  marche: { nom: 'Marche', aide: 'Pulsation sur les temps' },
  pizz: { nom: 'Pizzicato', aide: 'Cordes pincées, léger et espiègle' },
  tremolo: { nom: 'Trémolo', aide: 'Archet frémissant, tension et mystère' },
};
export const INTENSITY = [
  null,
  { nom: 'Murmure', desc: 'Cordes seules, piano', vel: 0.42, cc1: 38 },
  { nom: 'Éveil', desc: '+ clarinette, contrebasses', vel: 0.55, cc1: 58 },
  { nom: 'Élan', desc: '+ cors, flûte à l\'octave', vel: 0.68, cc1: 80 },
  { nom: 'Ampleur', desc: 'Registre élargi, bois et cors', vel: 0.82, cc1: 100 },
  { nom: 'Tutti', desc: 'Trompettes, trombones, timbales', vel: 0.97, cc1: 122 },
];

const ORCH = {
  1: { mel: [[0, 0]], harm: [['vla', 'vln2', 'vln2']], bass: [['vc', 0]] },
  2: { mel: [[0, 0]], harm: [['vla', 'vln2', 'vln2'], ['cl', 'cl', null]], bass: [['vc', 0], ['cb', -12]] },
  3: { mel: [[0, 0], ['fl', 12]], harm: [['vla', 'vln2', 'vln2'], ['cl', 'cl', null], ['cor', 'cor', null]], bass: [['vc', 0], ['cb', -12], ['bn', 0]] },
  4: { mel: [[0, 0], ['fl', 12], ['vln2', -12]], harm: [['vla', 'vla', 'vln2'], ['cl', 'hb', null], ['cor', 'cor', 'cor']], bass: [['vc', 0], ['cb', -12], ['bn', 0], ['tb', 0]] },
  5: { mel: [[0, 0], ['fl', 12], ['vln2', -12], ['tp', 0]], harm: [['vla', 'vla', 'vln2'], ['cor', 'cor', 'cor'], ['tb', 'tb', null], ['cl', 'cl', 'hb']], bass: [['vc', 0], ['cb', -12], ['tu', -12], ['bn', 0]], timp: true },
};

function fitRange(instId, m) {
  const I = inst(instId);
  if (!I) return m;
  let x = m;
  while (x < I.range[0]) x += 12;
  while (x > I.range[1]) x -= 12;
  return x;
}

export function contrastIds(key) {
  return key.mode === 'min' ? ['III', 'VII', 'VI', 'V'] : ['vi', 'iii', 'IV', 'V'];
}

function sectionChords(p, s, key, chords) {
  if (s.id === 'intro') return [chords[0], chords[1] || chords[0]];
  if (s.id === 'coda') return [chordById(key, 'V'), chords[0].deg === 0 ? chords[0] : chordById(key, key.mode === 'min' ? 'i' : 'I')];
  return chords;
}

export function arrangement(p) {
  const key = getKey(p.keyId);
  const pA = partProject(p, 'A') || p;
  const chords = progressionChords(key, pA.prog);
  const secs = p.arr.sections.filter(s => s.on);
  const timeline = [];
  const events = [];
  if (!chords.length) return { timeline, events, length: 0 };
  let beat = 0;

  secs.forEach((s, si) => {
    // une section joue une partie écrite (A, B, C) ou l'harmonie de contraste générée
    const edge = s.id === 'intro' || s.id === 'coda';
    const pid = edge ? null : partOf(s.src);
    const pp = pid ? partProject(p, pid) : null;
    const sc = edge ? sectionChords(p, s, key, chords) : pp ? progressionChords(key, pp.prog) : contrastIds(key).map(id => chordById(key, id));
    const bars = sc.length;
    const voicings = pp ? getVoicings(pp) : voiceProgression(sc);
    const next = secs[si + 1];
    const I = INTENSITY[s.int];
    const nextVel = next ? INTENSITY[next.int].vel : I.vel * 0.6;
    const orch = ORCH[s.int];
    const start = beat;
    const velAt = b => {
      const lastBarStart = start + (bars - 1) * 4;
      if (b < lastBarStart) return I.vel;
      const t = (b - lastBarStart) / 4;
      return I.vel + (nextVel - I.vel) * t * 0.7;
    };
    const push = (b, dur, midi, instId, v, opts) => events.push({ beat: b, dur, midi, inst: instId, vel: Math.max(0.2, Math.min(1, v)), opts, sec: s.id });

    // Thème
    if (s.theme) {
      let notes;
      if (pp && pp.melody && pp.melody.length) notes = pp.melody.filter(n => n.s < bars * 8);
      else if (pp && pid === 'A') notes = melodyOrDemo(pp).notes.filter(n => n.s < bars * 8);
      else notes = genMelody(key, sc, { seed: s.id.length * 13 + bars });
      orch.mel.forEach(([instId, oct]) => {
        const id = instId === 0 ? s.theme : instId;
        if (instId !== 0 && id === s.theme) return;
        notes.forEach(n => {
          const b = start + n.s / 2;
          const midi = instId === 0 ? n.m : fitRange(id, n.m + oct);
          push(b, n.l / 2 - 0.02, midi, id, velAt(b) * (instId === 0 ? 1.05 : 0.8));
        });
      });
    }

    // Harmonie et basse
    voicings.forEach((v, bi) => {
      const b0 = start + bi * 4;
      const upper = [v[1], v[2], v[3]];
      const finalBar = s.id === 'coda' && bi === bars - 1;
      orch.harm.forEach(row => {
        row.forEach((instId, vi) => {
          if (!instId) return;
          const I2 = inst(instId);
          const m = fitRange(instId, upper[vi]);
          const isString = I2.fam === 'cordes';
          const vv = velAt(b0) * (isString ? 0.78 : 0.62);
          if (finalBar) { push(b0, 5.5, m, instId, vv); return; }
          if (s.tex === 'ostinato' && isString) {
            for (let e = 0; e < 8; e++) push(b0 + e * 0.5, 0.4, m, instId, velAt(b0 + e * 0.5) * 0.7 * (e % 2 ? 0.8 : 1));
          } else if (s.tex === 'marche' && isString) {
            [1, 3].forEach(q => push(b0 + q, 0.6, m, instId, velAt(b0 + q) * 0.72));
          } else if (s.tex === 'pizz' && isString) {
            [0, 1, 2, 3].forEach(q => push(b0 + q, 0.5, m, instId, velAt(b0 + q) * (q % 2 ? 0.7 : 0.85), { pizz: true }));
          } else if (s.tex === 'tremolo' && isString) {
            push(b0, 3.95, m, instId, vv * 0.95, { trem: true });
          } else {
            push(b0, 3.95, m, instId, vv);
          }
        });
      });
      if (s.tex === 'arpege') {
        const pat = [v[0] + 12, v[1], v[2], v[3], v[3] + 5 <= 91 ? v[2] + 12 : v[3], v[3], v[2], v[1]];
        pat.forEach((m, e) => push(b0 + e * 0.5, 1.1, fitRange('hp', m), 'hp', velAt(b0) * 0.75));
      }
      orch.bass.forEach(([instId, oct]) => {
        const m = fitRange(instId, v[0] + oct);
        if (finalBar) { push(b0, 5.5, m, instId, velAt(b0) * 0.9); return; }
        const bassString = inst(instId).fam === 'cordes';
        if (s.tex === 'ostinato' || s.tex === 'marche') {
          const qs = s.tex === 'marche' ? [0, 2] : [0, 1, 2, 3];
          qs.forEach(q => push(b0 + q, s.tex === 'marche' ? 1.2 : 0.85, m, instId, velAt(b0 + q) * 0.85));
        } else if (s.tex === 'pizz') {
          if (bassString) [0, 2].forEach(q => push(b0 + q, 0.8, m, instId, velAt(b0 + q) * 0.9, { pizz: true }));
          else push(b0, 1.5, m, instId, velAt(b0) * 0.7);
        } else if (s.tex === 'tremolo' && bassString) {
          push(b0, 3.95, m, instId, velAt(b0) * 0.88, { trem: true });
        } else push(b0, 3.95, m, instId, velAt(b0) * 0.88);
      });
      // Timbales
      const timpOn = orch.timp || (s.tex === 'marche' && s.int >= 3);
      if (timpOn) {
        const tm = fitRange('timp', v[0]);
        if (finalBar) push(b0, 0.5, tm, 'timp', 0.95);
        else if (s.tex === 'marche') [0, 2].forEach(q => push(b0 + q, 0.5, tm, 'timp', velAt(b0 + q) * 0.8));
        else push(b0, 0.5, tm, 'timp', velAt(b0) * 0.85);
      }
      // Roulement de timbales avant une montée d'intensité
      if (bi === bars - 1 && next && next.int > s.int && next.int >= 4) {
        push(b0 + 2, 2, fitRange('timp', voicings[bi][0]), 'timp', 0.7, { roll: true, cresc: true });
      }
    });

    // Pistes superposées : la piste 1 garde l'orchestration du thème, ses instruments empilés s'y ajoutent,
    // et les pistes 2 à 4 jouent leur propre ligne
    if (pp) {
      trackList(pp).forEach(t => {
        if (t.mute) return;
        if (t.idx === 0 && !s.theme) return;
        const voices = t.idx === 0 ? t.stack : trackVoices(t);
        const scale = dyn(t.dyn).vel / 0.68;
        voices.forEach(vc => t.notes.filter(n => n.s < bars * 8).forEach(n => {
          const b = start + n.s / 2;
          push(b, n.l / 2 - 0.02, fitRange(vc.inst, n.m + (t.oct + (vc.oct || 0)) * 12), vc.inst, velAt(b) * 0.85 * scale);
        }));
      });
    }

    // Couleurs cinéma ajoutées par-dessus l'orchestre
    const extras = s.extras || [];
    if (extras.length) {
      const ev0 = INTENSITY[s.int].vel;
      voicings.forEach((v, bi) => {
        const b0 = start + bi * 4;
        const lastBar = s.id === 'coda' && bi === bars - 1;
        if (extras.includes('piano')) {
          if (lastBar) [v[0] - 12, v[1], v[2], v[3]].forEach(m => push(b0, 5, fitRange('piano', m), 'piano', ev0 * 0.8));
          else {
            const top = v[1] + 12 > v[3] ? v[1] + 12 : v[2] + 12;
            [v[0], v[1] + 12, v[2] + 12, v[3] + 12, top + 12, v[3] + 12, v[2] + 12, v[1] + 12]
              .forEach((m, e) => push(b0 + e * 0.5, 0.9, fitRange('piano', m), 'piano', velAt(b0) * (e === 0 ? 0.85 : 0.65)));
          }
        }
        if (extras.includes('choeur')) [v[1], v[2], v[3]].forEach(m => push(b0, lastBar ? 5.5 : 3.95, fitRange('choeur', m), 'choeur', velAt(b0) * 0.75));
        if (extras.includes('nappe')) [v[0], v[1] + 12, v[2] + 12].forEach(m => push(b0, lastBar ? 6 : 3.98, fitRange('nappe', m), 'nappe', velAt(b0) * 0.7));
        if (extras.includes('celesta') && !lastBar) {
          [v[3] + 12, v[2] + 12, v[3] + 12, v[1] + 24].forEach((m, e) => push(b0 + e, 0.9, fitRange('celesta', m), 'celesta', velAt(b0) * 0.7));
        }
        if (extras.includes('taiko')) {
          if (lastBar) push(b0, 1, 40, 'taiko', 1);
          else [[0, 1], [0.75, 0.55], [1.5, 0.7], [2, 0.95], [3, 0.7], [3.5, 0.8]].forEach(([q, a]) => push(b0 + q, 0.5, 40, 'taiko', Math.min(1, velAt(b0 + q) * a + 0.15)));
        }
      });
      if (extras.includes('impact')) push(start, 2, 28, 'impact', Math.min(1, ev0 + 0.2));
      if (extras.includes('cymb')) {
        push(start, 1, 60, 'cymb', Math.min(1, ev0 + 0.15), { variant: 'crash' });
        if (next && next.int > s.int) push(start + (bars - 1) * 4 + 1, 3, 60, 'cymb', 0.85, { variant: 'roll' });
      }
      if (extras.includes('cc')) {
        voicings.forEach((v, bi) => {
          const b0 = start + bi * 4;
          if (bi === bars - 1 && next) push(b0 + 2, 2, 60, 'cc', 0.8);
          else [[0, 1], [1, 0.6], [1.5, 0.5], [2, 0.85], [3, 0.6], [3.25, 0.45], [3.5, 0.55]].forEach(([q, a]) => push(b0 + q, 0.1, 60, 'cc', Math.min(1, velAt(b0 + q) * a + 0.1)));
        });
      }
    }

    timeline.push({ id: s.id, start, bars, int: s.int, tex: s.tex, chords: sc.map(c => c.id) });
    beat += bars * 4;
  });
  return { timeline, events, length: beat };
}

// Un roulement de timbales devient une suite de triples croches dans le fichier MIDI
function rollNotes(e) {
  const out = [];
  for (let x = 0; x < e.dur - 0.01; x += 0.125) out.push({ beat: e.beat + x, dur: 0.11, midi: e.midi, vel: e.vel * (e.opts.cresc ? 0.5 + 0.5 * x / e.dur : 0.8) });
  return out;
}

function variantOfDefault(I) { const v = variantOf(I, {}); return v ? v.id : null; }

export function midiSong(p) {
  const arr = arrangement(p);
  // Pizzicato et trémolo sur des pistes séparées, comme dans un template Cubase
  const byInst = {};
  arr.events.forEach(e => {
    const art = e.opts && e.opts.pizz ? ':pizz' : e.opts && e.opts.trem ? ':trem' : '';
    if (e.opts && e.opts.roll) return void (byInst.timp = byInst.timp || []).push(...rollNotes(e));
    (byInst[e.inst + art] = byInst[e.inst + art] || []).push({ beat: e.beat, dur: e.dur, midi: e.midi, vel: e.vel });
  });
  const base = ['picc', 'fl', 'hb', 'ca', 'cl', 'clb', 'bn', 'cbn', 'cor', 'tp', 'tb', 'tu', 'timp', 'taiko', 'impact', 'cymb', 'cc', 'vibra', 'marimba', 'cloches', 'hp', 'guit', 'piano', 'celesta', 'orgue', 'choeur', 'nappe', 'vln1', 'vln2', 'vla', 'vc', 'cb'];
  const order = base.flatMap(id => [id, id + ':trem', id + ':pizz']);
  const mixOf = id => (p.mix && p.mix[id]) || {};
  const tracks = order.filter(id => byInst[id] && !mixOf(id.split(':')[0]).mute).map(key => {
    const [id, art] = key.split(':');
    const I = inst(id);
    const cc = [];
    arr.timeline.forEach(t => {
      const val = INTENSITY[t.int].cc1;
      cc.push({ beat: t.start, cc: 1, val });
      cc.push({ beat: t.start, cc: 11, val: 110 });
    });
    const vol = typeof mixOf(id).vol === 'number' ? mixOf(id).vol : 1;
    cc.unshift({ beat: 0, cc: 7, val: Math.min(127, Math.round(100 * vol)) });
    const va = variantOf(I, p.variants);
    const name = I.nom + (va && va !== null && va.id !== variantOfDefault(I) ? ' ' + va.nom.toLowerCase() : '') + (art === 'pizz' ? ' pizz.' : art === 'trem' ? ' trémolo' : '');
    const program = art === 'pizz' ? 45 : art === 'trem' ? 44 : gmOf(I, p.variants);
    // percussions sans hauteur : canal batterie General MIDI, note fixe
    if (I.drum) return { name, program: 0, drum: true, notes: byInst[key].map(n => ({ ...n, midi: I.drum })), cc };
    return { name, program, notes: byInst[key], cc };
  });
  return { bpm: p.bpm, name: p.name || 'Pupitre', tracks, length: arr.length };
}


