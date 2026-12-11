// 3.29.31 : panneau des boutons d'une banque, rangé et lisible (remplace par défaut le plan de l'auteur).
// Les boutons sont regroupés : une carte par couche de l'auteur (son interrupteur et les boutons de sa ligne sur
// l'interface d'origine), puis Son, Enveloppe, Expression, Salle et effets. Molettes rondes de taille fixe, valeur et nom
// toujours lisibles ; couleurs de l'auteur en accent seulement. Mêmes réglages de piste que la liste.
import { h } from '../ui.js';

const NS = 'http://www.w3.org/2000/svg';
const clamp = x => Math.min(1, Math.max(0, x));
const el = (tag, attrs = {}) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
const START = 135, SWEEP = 270, R = 19, C = 24;
const pt = deg => { const a = deg * Math.PI / 180; return [C + R * Math.cos(a), C + R * Math.sin(a)]; };
const arc = (from, to) => { if (to - from < 0.01) return ''; const [x0, y0] = pt(from), [x1, y1] = pt(to); return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${R} ${R} 0 ${to - from > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`; };
const isSwitch = c => c.options?.length === 2 && c.options[0] === 'Coupée';
// couleur de l'auteur gardée seulement si elle reste lisible sur le fond sombre
const accentOf = (I, c) => { const fg = I.ui?.controls?.find(q => q.id === c.id)?.fg; const m = /rgba\((\d+),(\d+),(\d+)/.exec(fg || ''); if (!m) return null; const [r, g, b] = m.slice(1).map(Number), lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; return lum >= 0.28 ? `rgb(${r},${g},${b})` : null; };

// Molette : glisser vers le haut (ou la droite) pour monter, double appui pour la valeur du preset, flèches au clavier
function knob(c, x, label, accent, { live, done, show }) {
  let v = clamp(x);
  const track = el('path', { class: 'ip-track', d: arc(START, START + SWEEP) }), val = el('path', { class: 'ip-arc' }), dot = el('circle', { class: 'ip-dot', r: '2.6' });
  const s = el('svg', { viewBox: '0 0 48 48', 'aria-hidden': 'true' }); s.append(track, val, el('circle', { class: 'ip-cap', cx: C, cy: C, r: '13' }), dot);
  if (accent) val.style.stroke = accent;
  const out = h('span', { class: 'ip-val' }), box = h('div', { class: 'ip-knob', role: 'slider', tabindex: '0', 'aria-label': c.label, 'aria-valuemin': '0', 'aria-valuemax': '100' }, s, out, h('span', { class: 'ip-lab', title: c.label }, label));
  const paint = () => { const a = START + SWEEP * v; val.setAttribute('d', arc(START, a)); const [px, py] = (() => { const r = (a * Math.PI) / 180; return [C + 9 * Math.cos(r), C + 9 * Math.sin(r)]; })(); dot.setAttribute('cx', px.toFixed(2)); dot.setAttribute('cy', py.toFixed(2)); out.textContent = show(c, v); box.setAttribute('aria-valuenow', String(Math.round(v * 100))); box.classList.toggle('changed', Math.abs(v - c.d) > 0.005); };
  paint();
  let start = null;
  box.addEventListener('pointerdown', e => { e.preventDefault(); box.setPointerCapture(e.pointerId); start = { x: e.clientX, y: e.clientY, v }; box.classList.add('drag'); });
  box.addEventListener('pointermove', e => { if (!start) return; v = clamp(start.v + ((start.y - e.clientY) + (e.clientX - start.x) * 0.5) / 160); paint(); live(c, v); });
  const end = () => { if (!start) return; const moved = Math.abs(start.v - v) > 1e-4; start = null; box.classList.remove('drag'); if (moved) done(c, v); };
  box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
  box.addEventListener('dblclick', () => { v = c.d; paint(); live(c, v); done(c, v); });
  box.addEventListener('keydown', e => { const step = { ArrowUp: .02, ArrowRight: .02, ArrowDown: -.02, ArrowLeft: -.02, PageUp: .1, PageDown: -.1 }[e.key]; if (!step) return; e.preventDefault(); v = clamp(v + step); paint(); live(c, v); done(c, v); });
  return box;
}
function toggle(c, x, label, { live, done }) {
  const on = Math.round(x) === 1, b = h('button', { class: 'ip-switch' + (on ? ' on' : ''), role: 'switch', 'aria-checked': String(on), 'aria-label': c.label }, h('span', { class: 'ip-switch-knob' }));
  b.onclick = () => { const next = on ? 0 : 1; live(c, next); done(c, next); };
  return label ? h('label', { class: 'ip-toggle-row' }, b, h('span', {}, label)) : b;
}
function choice(c, x, label, { live, done }) {
  const n = c.options.length, i = Math.round(x * (n - 1)), short = n <= 4 && c.options.join('').length <= 32;
  const pickAt = k => { const v = k / Math.max(1, n - 1); live(c, v); done(c, v); };
  const body = short ? h('div', { class: 'ip-seg' }, ...c.options.map((o, k) => h('button', { class: 'ip-seg-b' + (k === i ? ' on' : ''), onclick: () => pickAt(k) }, o)))
    : (() => { const sel = h('select', { class: 'field small ip-select', 'aria-label': c.label }, ...c.options.map((o, k) => h('option', { value: String(k), selected: k === i }, o))); sel.addEventListener('change', () => pickAt(Number(sel.value))); return sel; })();
  return h('div', { class: 'ip-choice' }, h('span', { class: 'ip-lab' }, label), body);
}

// Ligne de l'interface de l'auteur à laquelle appartient un bouton (centre vertical), pour le rattacher à sa couche
function layerGroups(I, list) {
  const pos = new Map((I.ui?.controls || []).map(q => [q.id, q])), switches = list.filter(c => isSwitch(c) && pos.has(c.id));
  const groups = switches.map(c => ({ sw: c, name: c.label.replace(/^Couche\s*·\s*/, ''), cy: pos.get(c.id).y + pos.get(c.id).h / 2, tab: pos.get(c.id).tab || 0, items: [] }));
  if (!groups.length) return { groups, rest: list.slice() };
  const ys = groups.map(g => g.cy).sort((a, b) => a - b), gaps = ys.slice(1).map((y, i) => y - ys[i]).filter(d => d > 0.005).sort((a, b) => a - b);
  const band = (gaps.length ? gaps[Math.floor(gaps.length / 2)] : 0.12) * 0.5;
  const rest = [];
  for (const c of list) {
    if (isSwitch(c)) { if (!groups.some(g => g.sw === c)) rest.push(c); continue; }
    // effets et salles de l'instrument entier (et menus) : jamais rangés dans une couche, même s'ils sont sur sa ligne
    if (c.fx || c.kind === 'fx' || c.options) { rest.push(c); continue; }
    const q = pos.get(c.id); if (!q) { rest.push(c); continue; }
    const cy = q.y + q.h / 2; let best = null;
    for (const g of groups) if ((g.tab === (q.tab || 0)) && Math.abs(g.cy - cy) <= band && (!best || Math.abs(g.cy - cy) < Math.abs(best.cy - cy))) best = g;
    if (best) best.items.push(c); else rest.push(c);
  }
  for (const g of groups) g.items.sort((a, b) => pos.get(a.id).x - pos.get(b.id).x);
  return { groups, rest };
}
const SECTIONS = [
  ['Salle et effets', c => c.fx || c.kind === 'fx' || /salle|espace|reverb|rév|room|delay|dly|écho|echo|chorus|send|feedback|time/i.test(c.label)],
  ['Enveloppe', c => ['attack', 'decay', 'sustain', 'release'].includes(c.kind) || /attack|attaque|decay|déclin|sustain|maintien|release|relâch/i.test(c.label)],
  ['Expression', c => ['filter', 'fvel'].includes(c.kind) || /vibrato|glisse|glide|filtre|filter|cut|tone|brill|bright|expression|dynam/i.test(c.label)],
  ['Son', () => true],
];
const SHORT = { 'Relâchement': 'Relâche', 'Niveau de la salle': 'Niveau salle', 'Niveau de l’écho': 'Niveau écho', 'Glissement entre notes': 'Glissement', 'Vitesse du vibrato': 'Vit. vibrato' };
const shortLabel = (label, layer) => { let s = SHORT[label] || label.replace(/^Couche\s*·\s*/, ''); if (layer) { const parts = s.split(' · '); if (parts.length > 1 && parts.slice(1).join(' · ').toLowerCase().includes(layer.toLowerCase().slice(0, 6))) s = parts[0]; s = s.replace(new RegExp('\\b' + layer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i'), '').trim() || s; } return SHORT[s] || s; };

export function instrumentPanel(I, list, values, handlers) {
  if (!list.length) return null;
  const v = values(), xOf = c => Number(v[c.id] ?? c.d), widget = (c, label) => c.options ? (isSwitch(c) ? toggle(c, xOf(c), label, handlers) : choice(c, xOf(c), label, handlers)) : knob(c, xOf(c), label, accentOf(I, c), handlers);
  const cover = I.ui?.cover, tint = I.ui?.controls?.find(q => q.fg)?.fg;
  const head = h('div', { class: 'ip-head' + (cover ? ' has-cover' : '') }, h('div', { class: 'ip-head-text' }, h('b', {}, I.nom), h('small', {}, list.length + ' bouton' + (list.length > 1 ? 's' : '') + ' de l’auteur')));
  if (cover) head.style.backgroundImage = `linear-gradient(90deg, rgba(19,16,26,.92) 0%, rgba(19,16,26,.55) 55%, rgba(19,16,26,.15) 100%), url("${cover}")`;
  else if (tint) head.style.background = `linear-gradient(120deg, ${tint.replace(/,[\d.]+\)$/, ',.35)')} 0%, var(--bg-3) 70%)`;
  const { groups, rest } = layerGroups(I, list), cards = [];
  if (groups.length) {
    const layers = h('div', { class: 'ip-layers' });
    for (const g of groups) {
      const on = Math.round(xOf(g.sw)) === 1;
      layers.append(h('section', { class: 'ip-card ip-layer' + (on ? '' : ' off') },
        h('header', { class: 'ip-card-head' }, toggle(g.sw, xOf(g.sw), null, handlers), h('b', {}, g.name), h('small', {}, on ? 'allumée' : 'coupée')),
        g.items.length ? h('div', { class: 'ip-knobs' }, ...g.items.map(c => widget(c, shortLabel(c.label, g.name)))) : null));
    }
    cards.push(h('div', { class: 'ip-section' }, h('p', { class: 'sheet-label' }, 'Couches'), layers));
  }
  const buckets = SECTIONS.map(([name]) => ({ name, items: [] }));
  for (const c of rest) buckets[SECTIONS.findIndex(([, test]) => test(c))].items.push(c);
  const grid = h('div', { class: 'ip-grid' });
  const shown = ['Son', 'Enveloppe', 'Expression', 'Salle et effets'].map(n => buckets.find(b => b.name === n));
  for (const b of shown) if (b.items.length) {
    const knobs = b.items.filter(c => !c.options), others = b.items.filter(c => c.options);
    grid.append(h('section', { class: 'ip-card' }, h('header', { class: 'ip-card-head' }, h('b', {}, b.name)),
      others.length ? h('div', { class: 'ip-choices' }, ...others.map(c => widget(c, shortLabel(c.label)))) : null,
      knobs.length ? h('div', { class: 'ip-knobs' }, ...knobs.map(c => widget(c, shortLabel(c.label)))) : null));
  }
  if (grid.children.length) cards.push(grid);
  return { el: h('div', { class: 'ip-panel' }, head, ...cards), placed: new Set(list.map(c => c.id)) };
}


