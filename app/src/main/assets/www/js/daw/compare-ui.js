// 3.28.3 : « Banque seule ou dans le morceau ? » : la piste est rendue deux fois sur ses 4 mesures les plus chargées,
//  A = l'instrument tel que la banque le joue (notes, nuances, boutons et réverbération de la banque ; sans ambiance,
//      effets de piste, réglages fins, scène, console ni mastering) ;
//  B = la même piste avec tout son traitement, comme à l'export.
// Les deux rendus sont mis au même volume (BS.1770) : sinon le plus fort paraît toujours le meilleur. Ils jouent
// ensemble, on bascule de l'un à l'autre sans coupure. Rien n'est modifié dans le projet.
import { h, sheet, toast, haptic } from '../ui.js';
import { state } from '../state.js';
import { inst } from '../instruments.js';
import { sampleMeta } from '../samples.js';
import { renderOffline, setBusParams, setTrackControls, setTrackExternal, ensureAudio, transport } from '../audio.js';
import { songEvents, BEATS_PER_BAR } from './song.js';
import { analyzeBuffer } from './automaster.js';
import { trackPlan } from './ambiances.js';
import { normalizeFx } from '../fx.js';
import { syncBuses } from './engine.js';

const RAW = 'ab_raw';
const NAMES = { reverb: 'réverbération', spaceverb: 'réverbération Studio', shimmer: 'réverbération scintillante', abyss: 'espace infini', delay: 'delay', echo: 'écho à bande', studiodelay: 'delay Studio', comp: 'compresseur', studiocomp: 'compresseur Studio', glue: 'colle', mbcomp: 'compresseur multibande', eq: 'égaliseur', peq: 'égaliseur', meq: 'égaliseur', exciter: 'exciteur', imager: 'largeur stéréo', mlimit: 'limiteur', limiter: 'limiteur', tape: 'bande', drive: 'saturation', chorus: 'chorus', gate: 'découpe rythmique' };

// 4 mesures où la piste joue le plus
function busiest(song, t) {
  const B = BEATS_PER_BAR, bars = Math.max(1, song.bars || 1), count = new Array(bars).fill(0);
  for (const c of t.clips || []) for (const n of c.notes || []) { if (n.t >= c.len) continue; const b = Math.floor((c.start + n.t) / B); if (b >= 0 && b < bars) count[b] += 1 + Math.min(2, n.d); }
  const w = Math.min(4, bars); let best = 0, sum = 0, top = -1;
  for (let b = 0; b < bars; b++) { sum += count[b]; if (b >= w) sum -= count[b - w]; if (b >= w - 1 && sum > top) { top = sum; best = b - w + 1; } }
  return { from: best * B, to: (best + w) * B, empty: top <= 0 };
}
// Ce que le traitement ajoute à cette piste, en mots
export function processingOf(song, t, project = state.project) {
  const out = [], plan = trackPlan(song, t, BEATS_PER_BAR);
  if (plan.shape) out.push('ambiance « ' + (t.presetName || t.preset || 'de la piste') + ' »' + (plan.shape.spaces?.length ? ' avec sa salle' : ''));
  const tone = t.tone || {};
  if ((tone.rev || 0) > 0.01) out.push('envoi de réverbération des réglages fins (' + Math.round(tone.rev * 100) + ' %)');
  if ((tone.dly || 0) > 0.01) out.push('envoi d’écho (' + Math.round(tone.dly * 100) + ' %)');
  if (['low', 'mid', 'high'].some(k => Math.abs(tone[k] || 0) > 0.5) || (tone.drive || 0) > 0.01) out.push('égalisation ou saturation des réglages fins');
  const fx = (t.fx || []).filter(f => f.on !== false);
  if (fx.length) out.push('effets de piste : ' + fx.map(f => NAMES[f.type] || f.type).join(', '));
  const c = normalizeFx(project.fx || null), parts = [];
  if (c.reverb?.on !== false && (c.reverb?.mix || 0) > 0.02) parts.push('salle ' + Math.round(c.reverb.mix * 100) + ' %');
  if (c.chorus?.on && (c.chorus.mix || 0) > 0.02) parts.push('chorus ' + Math.round(c.chorus.mix * 100) + ' %');
  if (c.drive?.on && (c.drive.amount || 0) > 0.02) parts.push('saturation ' + Math.round(c.drive.amount * 100) + ' %');
  if (c.comp?.on && (c.comp.amount || 0) > 0.05) parts.push('compression ' + Math.round(c.comp.amount * 100) + ' %');
  if (c.delay?.on && (c.delay.mix || 0) > 0.02) parts.push('écho ' + Math.round(c.delay.mix * 100) + ' %');
  if (c.eq?.on && ['low', 'mid', 'high'].some(k => Math.abs(c.eq[k] || 0) > 0.5)) parts.push('égaliseur');
  if (parts.length) out.push('console du morceau : ' + parts.join(', '));
  const m = song.mastering, mf = m && m.on !== false ? (m.fx || []).filter(f => f.on !== false) : [];
  if (mf.length) out.push('mastering : ' + mf.map(f => NAMES[f.type] || f.type).join(', '));
  return out;
}
// Les deux rendus (Float32), mis au même volume intégré
export async function renderComparison(song, trackId, bpm) {
  const t = song.tracks.find(x => x.id === trackId); if (!t) throw Error('Piste introuvable');
  const win = busiest(song, t); if (win.empty) throw Error('Cette piste n’a pas encore de notes');
  const shift = e => ({ ...e, beat: e.beat - win.from });
  // B : la piste seule, avec tout son traitement (son bus et ses réglages sont ceux du studio)
  const evB = songEvents({ ...song, tracks: [t] }, win).map(shift);
  setBusParams(t.id, { gain: 1, pan: t.pan || 0 });
  let B; try { B = await renderOffline(evB, bpm, win.to - win.from, 44100, null, { tailSeconds: 2.5 }); } finally { syncBuses(song); } // fader de la piste rétabli
  // A : copie sans ambiance, effets ni réglages fins, sur un bus vierge ; les boutons de l'instrument restent
  const copy = { ...t, id: RAW, fx: [], tone: null, preset: null, presetName: null, ax: null, int: 1, trim: 0, auto: Object.fromEntries(Object.entries(t.auto || {}).filter(([k]) => ['vol', 'mod', 'expr'].includes(k))) };
  const evA = songEvents({ ...song, sections: (song.sections || []).map(s => ({ ...s, amb: undefined })), tracks: [copy] }, win).map(shift);
  setBusParams(RAW, { gain: 1, pan: t.pan || 0 });
  setTrackControls(RAW, t.instCtl?.inst === t.inst ? t.instCtl.v || null : null);
  setTrackExternal(RAW, t.inst, t.external || {});
  // 3.29.38 : réglages du bus temporaire retirés après le rendu (ils restaient en mémoire jusqu'au prochain essai)
  let A; try { A = await renderOffline(evA, bpm, win.to - win.from, 44100, null, { mastering: [], raw: true, console: false, tailSeconds: 2.5 }); } finally { setTrackControls(RAW, null); setTrackExternal(RAW, null, null); }
  const la = analyzeBuffer(A).lufs, lb = analyzeBuffer(B).lufs;
  if (!Number.isFinite(la) || !Number.isFinite(lb) || la < -70 || lb < -70) throw Error('Rendu silencieux : vérifie que la piste n’est pas muette');
  // au même volume : le plus fort est baissé (jamais monté : pas de saturation ajoutée)
  const ga = la > lb ? 10 ** ((lb - la) / 20) : 1, gb = lb > la ? 10 ** ((la - lb) / 20) : 1;
  return { A, B, ga, gb, louder: +(lb - la).toFixed(1), from: win.from, to: win.to, eventsA: evA.length, eventsB: evB.length };
}

export function openCompare(trackId) {
  const song = state.project.song, t = song.tracks.find(x => x.id === trackId);
  if (!t || t.type === 'audio') { toast('Choisis une piste d’instrument'); return; }
  const I = inst(t.inst);
  let player = null, which = 'A', result = null, closed = false;
  const stop = () => { if (!player) return; for (const s of player.srcs) try { s.stop(); } catch (_) {} player = null; };
  sheet('Banque seule ou dans le morceau ?', (body) => {
    const status = h('p', { class: 'fine', role: 'status' }, 'Calcul des deux versions…'), pick = h('div', { class: 'row-gap wrap' }), info = h('div');
    const mark = () => { for (const b of pick.querySelectorAll('button[data-k]')) b.classList.toggle('on', b.dataset.k === which); };
    const choose = k => {
      haptic('select'); which = k; mark(); if (!player) return;
      const c = ensureAudio(), now = c.currentTime;
      player.ga.gain.setTargetAtTime(k === 'A' ? result.ga : 0, now, 0.015); player.gb.gain.setTargetAtTime(k === 'B' ? result.gb : 0, now, 0.015);
    };
    const play = () => {
      if (!result) return; if (transport.playing) { toast('Arrête la lecture du morceau'); return; }
      stop(); const c = ensureAudio(); c.resume?.();
      const mk = (buf, g0) => { const s = c.createBufferSource(), g = c.createGain(); s.buffer = buf; s.loop = true; g.gain.value = g0; s.connect(g); g.connect(c.destination); return { s, g }; };
      const a = mk(result.A, which === 'A' ? result.ga : 0), b = mk(result.B, which === 'B' ? result.gb : 0), at = c.currentTime + 0.08;
      a.s.start(at); b.s.start(at); player = { srcs: [a.s, b.s], ga: a.g, gb: b.g };
    };
    pick.append(
      h('button', { class: 'btn', 'data-k': 'A', onclick: () => choose('A') }, 'A · Banque seule'),
      h('button', { class: 'btn', 'data-k': 'B', onclick: () => choose('B') }, 'B · Dans le morceau'),
      h('button', { class: 'btn primary', onclick: play }, 'Écouter en boucle'),
      h('button', { class: 'btn ghost', onclick: stop }, 'Arrêter'));
    mark();
    body.append(h('p', { class: 'sheet-text' }, h('b', {}, t.name), ' · ', I?.nom || ''),
      h('p', { class: 'fine' }, 'A : l’instrument tel que la banque le joue (tes notes, nuances et boutons, sa propre réverbération). B : la même piste avec tout ce que le morceau lui ajoute. Les deux sont au même volume : seule la couleur change. Bascule pendant l’écoute.'),
      status, pick, info);
    const go = async () => {
      try {
        if (transport.playing) throw Error('Arrête la lecture du morceau, puis rouvre la comparaison');
        result = await renderComparison(song, trackId, state.project.bpm); if (closed) return;
        status.textContent = `Mesures ${Math.floor(result.from / BEATS_PER_BAR) + 1} à ${Math.round(result.to / BEATS_PER_BAR)} · B était ${Math.abs(result.louder).toFixed(1).replace('.', ',')} dB ${result.louder >= 0 ? 'plus fort' : 'moins fort'} que A avant égalisation.`;
        const proc = processingOf(song, t), meta = sampleMeta(I?.sample);
        info.append(h('p', { class: 'sheet-label' }, 'Ce que le morceau ajoute à cette piste'),
          proc.length ? h('ul', { class: 'fine' }, ...proc.map(x => h('li', {}, x))) : h('p', { class: 'fine' }, 'Rien : la piste joue déjà la banque presque telle quelle.'),
          h('p', { class: 'sheet-label' }, 'Comment lire le résultat'),
          h('p', { class: 'fine' }, 'Si A te plaît et B déçoit : c’est le traitement qui abîme le son. Retire ce qui est listé, une chose à la fois (la console du morceau et le mastering touchent toutes les pistes). Si A déçoit déjà : la banque elle-même est en cause ; sa fiche technique (Banques › Régler) dit pourquoi.' + (meta?.mapped ? '' : ' Cet instrument est un son fourni par Pupitre.')));
        play();
      } catch (e) { if (!closed) status.textContent = e.message || 'Comparaison impossible'; }
    };
    go();
  }, { onClose: () => { closed = true; stop(); } });
}


