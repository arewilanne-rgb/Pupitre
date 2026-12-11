// Vue partition : la partition du morceau (toutes les pistes ou une seule), page par page, sur fond papier.
// Affichage par abcjs (vendor/abcjs-basic-min.js, chargé à la première ouverture) ; export MusicXML.
import { h, svg, ICONS, haptic, toast, seg } from '../ui.js';
import { state } from '../state.js';
import { BEATS_PER_BAR, syncMeter } from './song.js';
import { buildScoreModel } from './score.js';
import { scoreToAbc } from './abcscore.js';
import { scoreToMusicXML } from './musicxml.js';

let abcLoading = null;
function loadAbcjs() {
  if (window.ABCJS) return Promise.resolve(window.ABCJS);
  if (!abcLoading) abcLoading = new Promise((resolve, reject) => {
    const sc = document.createElement('script');
    sc.src = 'vendor/abcjs-basic-min.js';
    sc.onload = () => (window.ABCJS ? resolve(window.ABCJS) : reject(new Error('abcjs')));
    sc.onerror = () => { abcLoading = null; reject(new Error('Affichage de la partition indisponible')); };
    document.head.append(sc);
  });
  return abcLoading;
}

// Dernière mesure qui contient des notes (pour ne pas afficher des pages vides)
export function usedBars(song) {
  syncMeter(song);
  const end = Math.max(0, ...song.tracks.flatMap(t => t.clips.filter(c => !c.audio && c.notes.some(n => n.t < c.len)).map(c => c.start + c.len)));
  return Math.max(1, Math.min(song.bars, Math.ceil(end / BEATS_PER_BAR)));
}

export function musicXmlOf(song, opts = {}) {
  const bars = usedBars(song);
  const model = buildScoreModel(song, state.project.keyId, { bpm: state.project.bpm, title: state.project.name || 'Pupitre', toBar: bars, ...opts });
  model.parts = model.parts.filter(p => !p.empty || (opts.trackIds && opts.trackIds.length === 1));
  if (!model.parts.length) throw new Error('Aucune note à mettre en partition');
  return scoreToMusicXML(model);
}

// opts : { trackId (piste choisie), deliver(bytes, nom, mime), baseName }
export function openScoreView(song, opts = {}) {
  let only = opts.trackId || null;
  let page = 0, zoom = 1, closed = false;
  const overlay = h('div', { class: 'sv', role: 'dialog', 'aria-label': 'Partition' });
  const top = h('div', { class: 'pr-top sv-top' });
  const body = h('div', { class: 'sv-body' });
  const paper = h('div', { class: 'sv-paper' });
  const note = h('p', { class: 'sv-note' }, 'Partition en sons réels (contrebasse, guitare et piccolo écrits à l\'octave, comme d\'habitude), arrondie à la double croche. Pour la peaufiner (nuances, liaisons, instruments transpositeurs), exporte-la en MusicXML vers MuseScore.');
  body.append(paper, note);
  overlay.append(top, body);
  document.body.append(overlay);
  requestAnimationFrame(() => overlay.classList.add('open'));

  const tracksShown = () => song.tracks.filter(t => t.type !== 'audio' && (only ? t.id === only : t.clips.some(c => c.notes.length)));
  const layout = () => {
    const parts = Math.max(1, tracksShown().length);
    const w = paper.clientWidth || window.innerWidth - 32;
    const per = Math.max(2, Math.min(8, Math.floor(w / (190 * zoom * (BEATS_PER_BAR / 4 + 0.25)))));
    const lines = parts <= 2 ? 6 : parts <= 5 ? 3 : parts <= 9 ? 2 : 1;
    return { per, lines, pageBars: per * lines };
  };
  const total = () => usedBars(song);

  function drawTop() {
    const L = layout(), pages = Math.max(1, Math.ceil(total() / L.pageBars));
    page = Math.min(page, pages - 1);
    const from = page * L.pageBars + 1, to = Math.min(total(), (page + 1) * L.pageBars);
    top.innerHTML = '';
    top.append(
      h('button', { class: 'tb-btn school', onclick: () => close() }, svg(ICONS.back), h('span', {}, 'Studio')),
      h('div', { class: 'sv-title' }, h('b', {}, 'Partition'), h('small', {}, `${state.project.name || 'Morceau'} · ${song.meter || '4/4'}`)),
      ...(opts.trackId ? [seg([{ value: 'all', label: 'Toutes les pistes' }, { value: 'one', label: 'Cette piste' }], only ? 'one' : 'all', v => { only = v === 'one' ? opts.trackId : null; page = 0; draw(); }, 'tiny')] : []),
      h('div', { class: 'tb-group' },
        h('button', { class: 'tb-btn small', 'aria-label': 'Page précédente', disabled: page <= 0 ? true : null, onclick: () => { page--; haptic('tap'); draw(); } }, svg(ICONS.back)),
        h('span', { class: 'tb-bpm mono' }, `mes. ${from}–${to}`),
        h('button', { class: 'tb-btn small sv-next', 'aria-label': 'Page suivante', disabled: page >= pages - 1 ? true : null, onclick: () => { page++; haptic('tap'); draw(); } }, svg(ICONS.back))),
      h('div', { class: 'tb-group' },
        h('button', { class: 'tb-btn small', 'aria-label': 'Dézoomer', onclick: () => { zoom = Math.max(0.6, zoom / 1.2); page = 0; draw(); } }, svg(ICONS.minus)),
        h('span', { class: 'tb-bpm mono' }, 'Zoom'),
        h('button', { class: 'tb-btn small', 'aria-label': 'Zoomer', onclick: () => { zoom = Math.min(1.8, zoom * 1.2); page = 0; draw(); } }, svg(ICONS.plus))),
      h('span', { class: 'tb-flex' }),
      h('button', { class: 'tb-btn labeled', onclick: exportXml }, svg(ICONS.export), h('span', {}, 'MusicXML')));
  }

  async function draw() {
    drawTop();
    const L = layout();
    const fromBar = page * L.pageBars, toBar = Math.min(total(), fromBar + L.pageBars);
    const ids = tracksShown().map(t => t.id);
    if (!ids.length) { paper.innerHTML = ''; paper.append(h('p', { class: 'sv-empty' }, 'Aucune note à afficher : écris d\'abord quelques notes dans un clip.')); return; }
    paper.classList.add('loading');
    try {
      const ABCJS = await loadAbcjs();
      if (closed) return;
      const model = buildScoreModel(song, state.project.keyId, { trackIds: ids, fromBar, toBar, bpm: state.project.bpm, title: state.project.name || 'Pupitre' });
      const abc = scoreToAbc(model, { measuresPerLine: L.per });
      paper.innerHTML = '';
      const target = h('div', { class: 'sv-render' });
      paper.append(target);
      ABCJS.renderAbc(target, abc, { add_classes: true, scale: zoom, staffwidth: Math.max(300, (paper.clientWidth - 24) / zoom), paddingtop: 6, paddingbottom: 12, paddingleft: 4, paddingright: 4, foregroundColor: '#2a2230' });
      overlay.dataset.measures = String(toBar - fromBar);
    } catch (e) {
      paper.innerHTML = '';
      paper.append(h('p', { class: 'sv-empty' }, e.message || 'Partition indisponible'));
    } finally { paper.classList.remove('loading'); }
  }

  function exportXml() {
    haptic('tap');
    try {
      const xml = musicXmlOf(song, only ? { trackIds: [only] } : {});
      opts.deliver && opts.deliver(new TextEncoder().encode(xml), (opts.baseName || 'partition') + '.musicxml', 'application/vnd.recordare.musicxml+xml');
    } catch (e) { toast(e.message || 'Export impossible'); }
  }

  const prevBack = window.pupitreBack;
  window.pupitreBack = () => { if (document.querySelector('.sheet.open')) return prevBack ? prevBack() : false; close(); return true; };
  const onResize = () => { if (!closed) draw(); };
  window.addEventListener('resize', onResize);
  function close() {
    if (closed) return;
    closed = true;
    window.pupitreBack = prevBack;
    window.removeEventListener('resize', onResize);
    overlay.classList.remove('open');
    setTimeout(() => overlay.remove(), 180);
  }
  draw();
  return close;
}


