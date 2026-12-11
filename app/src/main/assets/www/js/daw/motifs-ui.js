// 3.26.30 : feuille « Motifs » : choisir un motif, l'écouter sur l'instrument de la piste, le poser sur N mesures
// 3.26.32 : suggestions pour l'instrument, favoris, filtre par style, réglages (densité, octave, renversement, nuance,
// évolution, fin de phrase, jeu humain, retenus d'une fois sur l'autre), renommer ses motifs
import { h, sheet, haptic, toast, seg } from '../ui.js';
import { state, update, updateSettings } from '../state.js';
import { MOTIFS, MOTIF_STYLES, MOTIF_DEFAULTS, motifNotes, clipToMotif, suggestedFor } from './motifs.js';
import { newClip, BEATS_PER_BAR } from './song.js';
import { ensureAudio, playNote, preload } from '../audio.js';

const userMotifs = () => (Array.isArray(state.settings.userMotifs) ? state.settings.userMotifs : []);
const favs = () => new Set(Array.isArray(state.settings.motifFavs) ? state.settings.motifFavs : []);
const opts = () => ({ ...MOTIF_DEFAULTS, ...(state.settings.motifOpts || {}) });
const ENERGY = ['', 'calme', 'modéré', 'fort'];
async function audition(motif, track, startBar) {
  const p = state.project, bars = Math.max(1, Math.min(2, Math.ceil(motif.len / (opts().density || 1) / BEATS_PER_BAR)));
  const notes = motifNotes(motif, p.song, p.keyId, startBar * BEATS_PER_BAR, bars, track.inst, opts()), spb = 60 / (p.bpm || 90);
  const ctx = ensureAudio(), ev = notes.map(n => ({ inst: track.inst, midi: n.m, beat: n.t, dur: n.d, vel: n.v, opts: { variant: track.variant || undefined } }));
  try { await preload(ev, 1500); } catch (_) { /* écoute avec ce qui est prêt */ }
  const t0 = ctx.currentTime + .08;
  for (const n of notes) playNote(track.inst, n.m, t0 + n.t * spb, n.d * spb, n.v, { variant: track.variant || undefined, bus: track.id });
}
export function openMotifSheet({ trackId, startBar = 0, onDone = () => {} }) {
  let bars = 4, open = null, filter = null, showOpts = false, renaming = null;
  sheet('Motifs', body => {
    const draw = () => {
      body.innerHTML = '';
      const track = state.project.song.tracks.find(t => t.id === trackId); if (!track) return;
      const all = [...MOTIFS, ...userMotifs()], sug = suggestedFor(track.inst, all), fav = favs(), o = opts();
      if (filter === null) filter = sug.length ? 'sug' : 'tous';
      body.append(h('p', { class: 'fine' }, `Pour « ${track.name} », à partir de la mesure ${startBar + 1}. Le motif suit les accords du morceau (sinon l’accord de la tonique) et se place dans la zone où l’instrument sonne le mieux.`));
      body.append(h('div', { class: 'chips-wrap' }, ...[1, 2, 4, 8, 16].map(n => h('button', { class: 'chip' + (bars === n ? ' on' : ''), onclick: () => { bars = n; draw(); } }, `${n} mes.`))));
      // réglages du motif
      const set = (k, v) => { updateSettings(s => { s.motifOpts = { ...opts(), [k]: v }; }); draw(); };
      body.append(h('button', { class: 'btn small ghost', onclick: () => { showOpts = !showOpts; draw(); } }, (showOpts ? '▾ ' : '▸ ') + 'Réglages du motif' + (JSON.stringify(o) !== JSON.stringify({ ...MOTIF_DEFAULTS }) ? ' (modifiés)' : '')));
      if (showOpts) body.append(h('div', { class: 'motif-opts' },
        h('p', { class: 'sheet-label' }, 'Densité'), seg([{ value: .5, label: 'Deux fois plus lent' }, { value: 1, label: 'Normale' }, { value: 2, label: 'Deux fois plus serré' }], o.density, v => set('density', v)),
        h('p', { class: 'sheet-label' }, 'Hauteur'), seg([{ value: -1, label: '−1 octave' }, { value: 0, label: 'Zone idéale' }, { value: 1, label: '+1 octave' }], o.octave, v => set('octave', v)),
        h('p', { class: 'sheet-label' }, 'Renversement'), seg([{ value: 0, label: 'Fondamental' }, { value: 1, label: '1er' }, { value: 2, label: '2e' }], o.inversion, v => set('inversion', v)),
        h('p', { class: 'sheet-label' }, 'Nuance'), seg([{ value: 'douce', label: 'Douce' }, { value: 'moyenne', label: 'Moyenne' }, { value: 'forte', label: 'Forte' }], o.dynamic, v => set('dynamic', v)),
        h('p', { class: 'sheet-label' }, 'Évolution'), seg([{ value: 'stable', label: 'Stable' }, { value: 'crescendo', label: 'Crescendo' }, { value: 'decrescendo', label: 'Decrescendo' }], o.shape, v => set('shape', v)),
        h('p', { class: 'sheet-label' }, 'Dernière mesure'), seg([{ value: 'aucune', label: 'Comme les autres' }, { value: 'tenue', label: 'Accord tenu' }, { value: 'silence', label: 'Respiration' }], o.ending, v => set('ending', v)),
        h('p', { class: 'sheet-label' }, 'Jeu'), seg([{ value: true, label: 'Humain' }, { value: false, label: 'Exact' }], o.human, v => set('human', v)),
        h('button', { class: 'btn small ghost', onclick: () => { updateSettings(s => { delete s.motifOpts; }); draw(); } }, 'Réglages par défaut')));
      // filtres
      const F = [['sug', `Pour ${track.name}`], ['fav', 'Favoris'], ['mine', 'Mes motifs'], ['tous', 'Tous'], ...MOTIF_STYLES.map(s => [s, s])];
      body.append(h('div', { class: 'chips-wrap motif-filters' }, ...F.map(([k, l]) => h('button', { class: 'chip' + (filter === k ? ' on' : ''), onclick: () => { filter = k; draw(); } }, l))));
      const list = filter === 'sug' ? sug : filter === 'fav' ? all.filter(m => fav.has(m.id)) : filter === 'mine' ? userMotifs() : filter === 'tous' ? all : all.filter(m => m.style === filter);
      if (!list.length) body.append(h('p', { class: 'fine' }, filter === 'fav' ? 'Touche ☆ sur un motif pour le garder ici.' : filter === 'mine' ? 'Sélectionne un clip puis « Garder comme motif » pour en ajouter.' : 'Aucun motif ici.'));
      const groups = filter === 'tous' || filter === 'sug' || filter === 'fav' ? [...new Set(list.map(m => m.style))] : [null];
      for (const st of groups) {
        if (st) body.append(h('p', { class: 'sheet-label' }, st));
        for (const m of list.filter(x => !st || x.style === st)) {
          const meta = [m.role, m.e ? ENERGY[m.e] : null].filter(Boolean).join(' · ');
          body.append(h('div', { class: 'motif-row' + (open === m.id ? ' on' : '') },
            h('button', { class: 'icon-btn small motif-star' + (fav.has(m.id) ? ' on' : ''), 'aria-label': fav.has(m.id) ? 'Retirer des favoris' : 'Ajouter aux favoris', onclick: () => { haptic('tap'); updateSettings(s => { const f = favs(); if (f.has(m.id)) f.delete(m.id); else f.add(m.id); s.motifFavs = [...f]; }); draw(); } }, fav.has(m.id) ? '★' : '☆'),
            renaming === m.id ? (() => { const inp = h('input', { class: 'motif-rename', value: m.nom, maxlength: 40 }); setTimeout(() => inp.focus(), 0);
              const ok = () => { const v = inp.value.trim(); if (v) updateSettings(s => { s.userMotifs = userMotifs().map(x => x.id === m.id ? { ...x, nom: v.slice(0, 40) } : x); }); renaming = null; draw(); };
              inp.addEventListener('keydown', e => { if (e.key === 'Enter') ok(); }); return h('span', { class: 'motif-name' }, inp, h('button', { class: 'btn small', onclick: ok }, 'OK')); })()
              : h('button', { class: 'motif-name', onclick: () => { open = m.id; haptic('tap'); void audition(m, track, startBar); draw(); } }, h('b', {}, m.nom), meta ? h('small', {}, meta) : null),
            h('button', { class: 'btn small ghost', 'aria-label': 'Écouter', onclick: () => { haptic('tap'); void audition(m, track, startBar); } }, '▶'),
            h('button', { class: 'btn small', onclick: () => {
              const p = state.project, start = startBar * BEATS_PER_BAR, notes = motifNotes(m, p.song, p.keyId, start, bars, track.inst, opts());
              if (!notes.length) { toast('Rien à poser'); return; }
              update(pr => { const t = pr.song.tracks.find(x => x.id === trackId); t.clips.push(newClip(start, bars * BEATS_PER_BAR, notes, m.nom)); pr.song.bars = Math.max(pr.song.bars, startBar + bars); });
              haptic('select'); toast(`${m.nom} posé sur ${bars} mesure${bars > 1 ? 's' : ''}`); onDone();
            } }, 'Poser'),
            m.user ? h('button', { class: 'btn small ghost', 'aria-label': 'Renommer', onclick: () => { renaming = m.id; draw(); } }, '✎') : null,
            m.user ? h('button', { class: 'btn small ghost', 'aria-label': 'Supprimer', onclick: () => { updateSettings(s => { s.userMotifs = userMotifs().filter(x => x.id !== m.id); s.motifFavs = [...favs()].filter(id => id !== m.id); }); draw(); } }, '✕') : null));
        }
      }
    };
    draw();
  });
}
// clip → « Mes motifs »
export function saveClipAsMotif(trackId, clipId) {
  const p = state.project, t = p.song.tracks.find(x => x.id === trackId), c = t?.clips.find(x => x.id === clipId);
  if (!c || !c.notes?.length) { toast('Ce clip n’a pas de notes'); return; }
  const m = clipToMotif(c, p.song, p.keyId, c.name || `${t.name} ${userMotifs().length + 1}`, t.inst);
  updateSettings(s => { s.userMotifs = [...userMotifs(), m].slice(-60); });
  toast(`« ${m.nom} » rangé dans Mes motifs`);
}


