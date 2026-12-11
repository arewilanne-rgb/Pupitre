// Gamme du studio : surlignage des touches du clavier et des lignes du piano roll.
// La gamme (tonique + type) appartient au morceau ; l'affichage (surlignage, noms, masquage, aimant) à l'appareil.
import { h, svg, ICONS, haptic, sheet } from '../ui.js';
import { state, update, updateSettings } from '../state.js';
import { getKey, tonicPc, noteName, SCALES, SCALE_GROUPS, scaleGroup, scaleById, scalePcs } from '../theory.js';
import { inst } from '../instruments.js';
import { ensureAudio, audioCtx, playNote, preload } from '../audio.js';

const VIEW_DEF = { show: 'both', labels: 'notes', hide: false, snap: false };
const NOTE_PCS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

export function scaleView() {
  const song = state.project.song || {};
  const sc = song.scale || {};
  const v = { ...VIEW_DEF, ...(state.settings.scaleView || {}) };
  const key = getKey(state.project.keyId);
  const id = scaleById(sc.id || 'key').id;
  const root = id === 'key' ? tonicPc(key) : (typeof sc.root === 'number' ? sc.root : tonicPc(key));
  const pcs = new Set(scalePcs(key, id, root, key.mode === 'min'));
  return { ...v, id, root, key, pcs, scale: scaleById(id) };
}

export function scaleTitle(view = scaleView()) {
  if (view.id === 'key') return 'Tonalité · ' + noteName(60 + view.root, view.key, false);
  return noteName(60 + view.root, view.key, false) + ' ' + view.scale.nom.toLowerCase();
}

// Degré d'une note dans la gamme affichée (1 = tonique)
export function degreeOf(view, m) {
  const pc = ((m % 12) + 12) % 12;
  if (!view.pcs.has(pc) || view.scale.id === 'chroma') return '';
  const rel = (pc - view.root + 12) % 12;
  if (view.id === 'key') {
    // degrés de la gamme naturelle ; la sensible du mineur s'écrit ♯7
    const nat = scalePcs(view.key, 'majeur', view.root).map(p => (p - view.root + 12) % 12);
    const natural = view.key.mode === 'min' ? [0, 2, 3, 5, 7, 8, 10] : nat;
    const i = natural.indexOf(rel);
    if (i >= 0) return String(i + 1);
    const below = natural.indexOf((rel + 11) % 12);
    return below >= 0 ? '♯' + (below + 1) : '';
  }
  const list = [...view.pcs].map(p => (p - view.root + 12) % 12).sort((a, b) => a - b);
  return String(list.indexOf(rel) + 1);
}

// Classes CSS d'une touche : in (dans la gamme), sroot (tonique), out (hors gamme), tone/root (accord), hide
export function keyClasses(view, m, chord) {
  const pc = ((m % 12) + 12) % 12;
  const inScale = view.pcs.has(pc);
  const c = [];
  if (view.show === 'scale' || view.show === 'both') { c.push(inScale ? 'in' : 'out'); if (pc === view.root) c.push('sroot'); }
  else if (!inScale) c.push('out-soft');
  if (chord && (view.show === 'chord' || view.show === 'both')) {
    if (chord.pcs.includes(pc)) c.push('tone');
    if (chord.rootPc === pc) c.push('root');
  }
  if (view.hide && !inScale) c.push('hide');
  return c.join(' ');
}

// Texte affiché sur une touche (null = affichage par défaut du clavier)
export function keyText(view, m, white) {
  if (view.labels === 'none') return '';
  if (view.labels === 'degrees') return degreeOf(view, m);
  return null;
}

// Hauteur ramenée à la note de la gamme la plus proche (aimant du piano roll)
export function snapPitch(view, m, dir = 0) {
  if (!view.snap || view.pcs.has(((m % 12) + 12) % 12)) return m;
  for (let d = 1; d < 12; d++) {
    const order = dir > 0 ? [m + d, m - d] : [m - d, m + d];
    for (const x of order) if (view.pcs.has(((x % 12) + 12) % 12)) return x;
  }
  return m;
}

async function playScale(view) {
  ensureAudio();
  const t = state.project.song?.tracks?.[0];
  const instId = t && t.type !== 'audio' ? t.inst : 'piano';
  const I = inst(instId);
  let base = 60 + view.root;
  while (base > I.comfort[0] + 12) base -= 12;
  while (base < I.comfort[0]) base += 12;
  const notes = [];
  for (let m = base; m <= base + 12; m++) if (view.pcs.has(m % 12)) notes.push(m);
  await preload(notes.map(m => ({ inst: instId, midi: m })), 1000);
  const t0 = audioCtx().currentTime + 0.05;
  notes.forEach((m, i) => playNote(instId, m, t0 + i * 0.22, 0.25, 0.7));
}

export function openScaleSheet(onChange = () => {}) {
  sheet('Gamme du clavier', (body, close) => {
    const draw = () => {
      const view = scaleView();
      body.innerHTML = '';
      body.append(h('p', { class: 'sheet-text' }, 'Les touches de la gamme s\'allument sur le clavier et dans le piano roll. La tonique est la note la plus marquée.'));
      // tonique
      body.append(h('p', { class: 'sheet-label' }, 'Tonique'), h('div', { class: 'root-grid' }, NOTE_PCS.map(pc => h('button', {
        class: 'chip root-chip' + (view.root === pc ? ' on' : ''), disabled: view.id === 'key' ? true : null,
        onclick: () => { haptic('select'); update(pr => { pr.song.scale = { ...(pr.song.scale || {}), id: view.id, root: pc }; }); onChange(); draw(); },
      }, noteName(60 + pc, view.key, false)))));
      if (view.id === 'key') body.append(h('p', { class: 'fine' }, 'Avec « Tonalité du projet », la tonique suit la tonalité du morceau. Choisis une autre gamme pour changer de tonique.'));
      // gammes par groupe
      Object.entries(SCALE_GROUPS).forEach(([g, nom]) => {
        const list = SCALES.filter(sc => scaleGroup(sc) === g);
        if (!list.length) return;
        body.append(h('p', { class: 'sheet-label' }, nom), h('div', { class: 'scale-grid' }, list.map(sc => h('div', { class: 'scale-card' + (view.id === sc.id ? ' on' : '') },
          h('button', { class: 'scale-main', onclick: () => {
            haptic('select');
            update(pr => { pr.song.scale = { id: sc.id, root: sc.id === 'key' ? null : view.root }; });
            onChange(); draw(); playScale(scaleView());
          } }, h('b', {}, sc.nom), h('small', {}, sc.aide)),
        ))));
      });
      // affichage
      const setV = patch => { updateSettings(s => { s.scaleView = { ...VIEW_DEF, ...(s.scaleView || {}), ...patch }; }); onChange(); draw(); };
      const segBtns = (opts, cur, prop) => h('div', { class: 'seg small' }, opts.map(([v, l]) => h('button', { class: 'seg-btn' + (cur === v ? ' on' : ''), onclick: () => { haptic('select'); setV({ [prop]: v }); } }, l)));
      body.append(
        h('p', { class: 'sheet-label' }, 'Surligner'),
        segBtns([['both', 'Gamme + accord'], ['scale', 'Gamme'], ['chord', 'Accord'], ['off', 'Rien']], view.show, 'show'),
        h('p', { class: 'sheet-label' }, 'Sur les touches'),
        segBtns([['notes', 'Noms des notes'], ['degrees', 'Degrés 1 à 7'], ['none', 'Rien']], view.labels, 'labels'),
        h('label', { class: 'check-row' }, h('input', { type: 'checkbox', checked: view.hide ? true : null, onchange: e => setV({ hide: e.target.checked }) }), h('span', {}, h('b', {}, 'Cacher les notes hors gamme'), h('small', {}, 'Elles deviennent sombres et ne jouent plus : impossible de faire une fausse note.'))),
        h('label', { class: 'check-row' }, h('input', { type: 'checkbox', checked: view.snap ? true : null, onchange: e => setV({ snap: e.target.checked }) }), h('span', {}, h('b', {}, 'Aimanter le piano roll sur la gamme'), h('small', {}, 'Une note dessinée ou déplacée se pose sur la note de la gamme la plus proche.'))),
        h('div', { class: 'row-end' }, h('button', { class: 'btn', onclick: () => playScale(scaleView()) }, svg(ICONS.play), 'Écouter la gamme'), h('button', { class: 'btn primary', onclick: close }, 'Terminé')));
    };
    draw();
  });
}


