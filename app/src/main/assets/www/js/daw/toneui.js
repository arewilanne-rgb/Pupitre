// Feuille « Ambiance » d'une piste : presets par instrument, réglages fins, presets perso.
import { h, svg, ICONS, haptic, toast, sheet } from '../ui.js';
import { state, update, updateSettings } from '../state.js';
import { inst, variantsOf, artsOf } from '../instruments.js';
import { ensureAudio, audioCtx, playNote, preload, setTrackTone, transport } from '../audio.js';
import { getKey, chordsOf } from '../theory.js';
import { uid, chordAt } from './song.js';
import { syncBuses, setAmbianceAB, ambianceAB, clearAmbianceAB, liveAmbOpts } from './engine.js';
import { AMBIANCES, TONE_KEYS, presetsFor, neutralPreset, userPresets, normalizeTone, isNeutralTone, axForTrack, trackTrim } from './ambiances.js';
import { describeAx } from './ambx.js';

export function presetLabel(t) {
  if (!t || t.type === 'audio') return '';
  if (t.presetName) return t.presetName + (t.toneEdited ? ' *' : '') + (Number.isFinite(t.int) && Math.abs(t.int - 1) > 1e-3 ? ' · ' + Math.round(t.int * 100) + ' %' : '');
  return isNeutralTone(t.tone) ? '' : 'Son perso';
}

// Applique un preset à une piste (dans l'historique)
export function applyPreset(trackId, p) {
  update(pr => {
    const t = pr.song.tracks.find(x => x.id === trackId);
    if (!t) return;
    const I = inst(t.inst);
    t.tone = isNeutralTone(p.tone) ? null : normalizeTone(p.tone);
    t.preset = p.id === 'neutre' ? null : p.id;
    t.presetName = p.id === 'neutre' ? null : p.nom;
    t.toneEdited = false;
    // 3.19.0 : signature de l'ambiance (salle, effets, scène, gestes) rangée avec la piste
    t.ax = p.id === 'neutre' || !p.ax ? null : JSON.parse(JSON.stringify(p.ax));
    if (p.id === 'neutre') delete t.trim; else t.trim = p.trim || 0;
    if (p.variant && variantsOf(I).some(v => v.id === p.variant)) t.variant = p.variant;
    t.art = p.art && artsOf(t.inst,t.variant).includes(p.art) ? p.art : null;
  });
  syncBuses(state.project.song);
}

// Petite phrase jouée à travers la piste pour entendre le preset
export async function auditionTrack(trackId) {
  const t = state.project.song.tracks.find(x => x.id === trackId);
  if (!t) return;
  ensureAudio();
  syncBuses(state.project.song);
  const I = inst(t.inst);
  const key = getKey(state.project.keyId);
  const ch = chordAt(state.project.song, state.project.keyId, 0) || chordsOf(key)[0];
  let root = Math.round((I.comfort[0] + I.comfort[1]) / 2) - 5;
  while (((root % 12) + 12) % 12 !== ch.rootPc) root--;
  const iv = ch.pcs.map(pc => (pc - ch.rootPc + 12) % 12);
  const notes = I.drum || I.preview === 'coup' ? [root] : [root, root + iv[1], root + iv[2], root + 12, root + iv[2]];
  const opts = { bus: t.id, ...(t.variant ? { variant: t.variant } : {}), ...(t.art === 'pizz' ? { pizz: true } : t.art === 'trem' ? { trem: true } : t.art === 'stac' ? { stac: true } : {}) };
  // 3.19.0 : l'écoute fait entendre toute l'ambiance : doublures, bruits de jeu et, au début, le souffle avant la note
  const song = state.project.song, live = liveAmbOpts(song, t, root), ax = ambianceAB(t.id) ? null : axForTrack(t);
  const pre = ax && ax.pre ? Math.min(1.2, 0.5 + 0.5 * ax.pre) : 0;
  await preload(notes.map(m => ({ inst: t.inst, midi: m, opts: { ...opts, ...liveAmbOpts(song, t, m) } })).concat(pre ? [{ inst: t.inst, midi: notes[0], opts: { ...opts, reverse: true } }] : []), 1200);
  const t0 = audioCtx().currentTime + 0.05 + pre;
  const step = I.preview === 'rythme' ? 0.22 : 0.36;
  if (pre && live) playNote(t.inst, notes[0], t0 - pre, pre, 0.7, { ...opts, reverse: true, revK: 0.3 + 0.5 * Math.min(1.5, ax.pre * (Number.isFinite(t.int) ? t.int : 1)) });
  notes.forEach((m, i) => playNote(t.inst, m, t0 + i * step, i === notes.length - 1 ? 1.4 : step * 0.95, 0.72, { ...opts, ...liveAmbOpts(song, t, m) }));
}

export function openTonePanel(trackId, { onChange = () => {} } = {}) {
  const t0 = state.project.song.tracks.find(x => x.id === trackId);
  if (!t0 || t0.type === 'audio') return;
  let amb = 'tout';
  let fine = false;
  sheet('Ambiance · ' + t0.name, (body, close) => {
    const draw = () => {
      const t = state.project.song.tracks.find(x => x.id === trackId);
      if (!t) { close(); return; }
      const I = inst(t.inst);
      const all = [neutralPreset(), ...userPresets(state.settings, t.inst), ...presetsFor(t.inst)];
      const ambs = ['tout', ...(all.some(p=>p.amb==='rock')?['rock']:[]), ...new Set(all.map(p => p.amb).filter(a=>a!=='rock'))];
      body.innerHTML = '';
      body.append(h('p', { class: 'sheet-text' }, `Des sons prêts pour ${I.nom.toLowerCase()} selon l'ambiance de ta scène. Touche un preset pour l'entendre sur ta piste.`));
      // 3.19.0 : ce que fait le preset en cours, son intensité, et la comparaison avec le son brut (A/B)
      const ax = axForTrack(t), desc = describeAx(ax, t.tone), k = Number.isFinite(t.int) ? t.int : 1, ab = ambianceAB(trackId);
      const kOut = h('output', { class: 'mono tone-val' }, Math.round(k * 100) + ' %');
      const kIn = h('input', { type: 'range', class: 'range', min: '0', max: '1.5', step: '0.05', value: String(k), 'aria-label': 'Intensité de l\'ambiance' });
      const withK = v => ({ ...state.project.song, tracks: state.project.song.tracks.map(x => x.id === trackId ? { ...x, int: v } : x) });
      kIn.addEventListener('input', () => { kOut.textContent = Math.round(+kIn.value * 100) + ' %'; syncBuses(withK(+kIn.value)); });
      kIn.addEventListener('change', () => { const v = +kIn.value; update(pr => { const x = pr.song.tracks.find(y => y.id === trackId); if (x) x.int = Math.abs(v - 1) < 1e-3 ? undefined : v; }); syncBuses(state.project.song); onChange(); });
      body.append(h('div', { class: 'amb-now' + (ab ? ' ab' : '') },
        h('div', { class: 'amb-now-head' }, h('b', {}, t.presetName || 'Neutre'), h('small', {}, desc.length ? desc.join(' · ') : 'Le son brut de l\'instrument.')),
        isNeutralTone(t.tone) && !ax ? null : h('label', { class: 'tone-row' }, h('span', {}, 'Intensité'), kIn, kOut),
        isNeutralTone(t.tone) && !ax ? null : h('div', { class: 'row-gap wrap' },
          h('button', { class: 'btn small' + (ab ? ' primary' : ''), 'aria-pressed': ab ? 'true' : 'false', onclick: () => { setAmbianceAB(trackId, !ab); syncBuses(state.project.song); haptic('select'); draw(); if (!transport.playing) auditionTrack(trackId); } }, ab ? 'B · sans l\'ambiance' : 'A · avec l\'ambiance'),
          h('small', { class: 'amb-ab-help' }, ab ? 'Touche pour réentendre l\'ambiance.' : 'Touche pour entendre le son brut, même pendant la lecture.'))));
      body.append(h('div', { class: 'amb-chips' }, ambs.map(a => h('button', {
        class: 'chip' + (amb === a ? ' on' : ''),
        onclick: () => { amb = a; haptic('select'); draw(); },
      }, a === 'tout' ? 'Toutes' : a === 'perso' ? 'Mes presets' : AMBIANCES[a] || a))));
      const grid = h('div', { class: 'amb-grid' });
      all.filter(p => amb === 'tout' || p.amb === amb).forEach(p => {
        const on = (t.preset || 'neutre') === p.id && !t.toneEdited;
        grid.append(h('div', { class: 'amb-card' + (on ? ' on' : '') + (p.user ? ' user' : '') },
          h('button', { class: 'amb-main', onclick: () => { haptic('select'); setAmbianceAB(trackId, false); applyPreset(trackId, p); onChange(); draw(); auditionTrack(trackId); } },
            h('span', { class: 'amb-tag' }, p.user ? 'Perso' : AMBIANCES[p.amb] || ''),
            h('b', {}, p.nom),
            h('small', {}, p.aide || ''),
            p.desc && p.desc.length ? h('small', { class: 'amb-desc' }, p.desc.join(' · ')) : null),
          p.user ? h('button', { class: 'icon-btn small amb-del', 'aria-label': 'Supprimer le preset ' + p.nom, onclick: () => {
            updateSettings(s => { s.instPresets = s.instPresets || {}; s.instPresets[t.inst] = (s.instPresets[t.inst] || []).filter(x => x.id !== p.id); });
            toast('Preset supprimé'); draw();
          } }, svg(ICONS.trash)) : null));
      });
      body.append(grid);
      // réglages fins
      const tone = normalizeTone(t.tone);
      const fineBox = h('details', { class: 'tone-fine', open: fine ? true : null }, h('summary', {}, 'Réglages fins du son'));
      fineBox.addEventListener('toggle', () => { fine = fineBox.open; });
      const rows = h('div', { class: 'tone-rows' });
      Object.entries(TONE_KEYS).forEach(([k, m]) => {
        const out = h('output', { class: 'mono tone-val' }, fmt(k, tone[k]));
        const input = h('input', { type: 'range', class: 'range', min: String(m.min), max: String(m.max), step: String(m.step), value: String(tone[k]), 'aria-label': m.nom });
        input.addEventListener('input', () => {
          tone[k] = +input.value;
          out.textContent = fmt(k, tone[k]);
          setTrackTone(trackId, tone); // écoute immédiate, sans encombrer l'historique
        });
        input.addEventListener('change', () => {
          update(pr => { const x = pr.song.tracks.find(y => y.id === trackId); if (!x) return; x.tone = isNeutralTone(tone) ? null : { ...tone }; x.toneEdited = !!x.presetName; });
          onChange();
        });
        rows.append(h('label', { class: 'tone-row' }, h('span', {}, m.nom), input, out));
      });
      fineBox.append(rows,
        h('div', { class: 'row-gap wrap top' },
          h('button', { class: 'btn small', onclick: () => auditionTrack(trackId) }, svg(ICONS.play), 'Écouter'),
          h('button', { class: 'btn small primary', onclick: () => saveUserPreset(t, tone, draw) }, svg(ICONS.save), 'Enregistrer comme preset'),
          h('button', { class: 'btn small ghost', onclick: () => { applyPreset(trackId, neutralPreset()); onChange(); draw(); } }, 'Remettre à zéro')));
      body.append(fineBox);
    };
    draw();
  }, { onClose: () => { if (ambianceAB(trackId)) { clearAmbianceAB(); syncBuses(state.project.song); } } });
}

function fmt(k, v) {
  const m = TONE_KEYS[k];
  if (m.unit === 'dB') return (v > 0 ? '+' : '') + v.toFixed(1).replace('.', ',') + ' dB';
  if (k === 'cut') return v >= 0.999 ? 'ouvert' : Math.round(260 * Math.pow(2, v * 6.3)) + ' Hz';
  if (m.min < 0) return (v > 0 ? '+' : '') + Math.round(v * 100);
  return Math.round(v * 100) + ' %';
}

function saveUserPreset(t, tone, redraw) {
  sheet('Nouveau preset', (body, close) => {
    const I = inst(t.inst);
    const input = h('input', { class: 'field', type: 'text', maxlength: '28', value: (t.presetName ? t.presetName + ' perso' : 'Mon ' + I.nom.toLowerCase()), 'aria-label': 'Nom du preset' });
    const ok = () => {
      const nom = input.value.trim() || 'Mon preset';
      updateSettings(s => {
        s.instPresets = s.instPresets || {};
        const list = s.instPresets[t.inst] || [];
        const ax = axForTrack(t);
        list.unshift({ id: uid('u'), nom, aide: `Ton réglage pour ${I.nom.toLowerCase()}.`, tone: { ...tone }, ...(ax ? { ax: JSON.parse(JSON.stringify(ax)) } : {}), trim: trackTrim(t), variant: t.variant || null, art: t.art || null });
        s.instPresets[t.inst] = list.slice(0, 30);
      });
      update(pr => { const x = pr.song.tracks.find(y => y.id === t.id); if (x) { x.presetName = nom; x.toneEdited = false; } });
      toast(`Preset « ${nom} » rangé pour ${I.nom}`, 'gold');
      close(); redraw();
    };
    input.addEventListener('keydown', e => { if (e.key === 'Enter') ok(); });
    body.append(h('p', { class: 'sheet-text' }, `Il sera proposé pour toutes tes pistes de ${I.nom.toLowerCase()}, dans tous tes morceaux.`), input,
      h('div', { class: 'row-end' }, h('button', { class: 'btn primary', onclick: ok }, 'Enregistrer')));
    setTimeout(() => input.focus(), 60);
  });
}


