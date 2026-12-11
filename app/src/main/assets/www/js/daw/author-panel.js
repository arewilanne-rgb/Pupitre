// 3.29.27 : interface de l'auteur d'une banque Decent Sampler : chaque bouton à la place, à la taille et aux couleurs
// que l'auteur a dessinées, sur sa couverture. Les valeurs passent par les mêmes réglages de piste que la liste.
import { h } from '../ui.js';

const clamp = x => Math.min(1, Math.max(0, x));
const pct = x => (x * 100).toFixed(3) + '%';

// Molette ronde : glisser vers le haut ou la droite pour monter, double appui pour la valeur du preset
function knob(c, q, x, { live, done, show }, shape = 'knob') {
  const fg = q.fg || 'var(--brass)', bg = q.bg || 'rgba(255,255,255,.18)';
  const dial = h('span', { class: 'author-knob-dial' }), val = h('span', { class: 'author-knob-val' });
  const el = h('span', { class: shape === 'knob' ? 'author-knob' : 'author-bar ' + shape, role: 'slider', tabindex: '0', 'aria-label': c.label, 'aria-valuemin': '0', 'aria-valuemax': '100' }, dial, val);
  let v = x;
  const paint = () => {
    dial.style.background = shape === 'knob' ? `conic-gradient(from 225deg, ${fg} 0 ${v * 270}deg, ${bg} ${v * 270}deg 270deg, transparent 270deg)` : `linear-gradient(to ${shape === 'h' ? 'right' : 'top'}, ${fg} 0 ${v * 100}%, ${bg} ${v * 100}% 100%)`;
    val.textContent = show(c, v); el.setAttribute('aria-valuenow', String(Math.round(v * 100))); el.title = c.label + ' : ' + show(c, v);
  };
  paint();
  let start = null;
  el.addEventListener('pointerdown', e => { e.preventDefault(); el.setPointerCapture(e.pointerId); start = { x: e.clientX, y: e.clientY, v }; el.classList.add('drag'); });
  el.addEventListener('pointermove', e => { if (!start) return; const r = el.getBoundingClientRect(), span = shape === 'h' ? Math.max(60, r.width) : shape === 'v' ? Math.max(60, r.height) : 220; v = clamp(start.v + ((start.y - e.clientY) + (e.clientX - start.x)) / span); paint(); live(c, v); });
  const end = () => { if (!start) return; const moved = start.v !== v; start = null; el.classList.remove('drag'); if (moved) done(c, v); };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('dblclick', () => { v = c.d; paint(); live(c, v); done(c, v); });
  el.addEventListener('keydown', e => { const step = { ArrowUp: .02, ArrowRight: .02, ArrowDown: -.02, ArrowLeft: -.02 }[e.key]; if (!step) return; e.preventDefault(); v = clamp(v + step); paint(); live(c, v); done(c, v); });
  return el;
}

function choice(c, q, x, { live, done }) {
  const n = c.options.length, i = Math.round(x * (n - 1));
  if (n === 2 && /^(button|image)$/.test(q.style || '') || c.options[0] === 'Coupée') {
    const on = i === 1, b = h('button', { class: 'author-toggle' + (on ? ' on' : ''), 'aria-pressed': String(on), 'aria-label': c.label, title: c.label + ' : ' + c.options[i] });
    if (q.fg) b.style.setProperty('--author-on', q.fg);
    b.onclick = () => { const next = on ? 0 : 1; live(c, next); done(c, next); };
    return b;
  }
  const sel = h('select', { class: 'author-menu', 'aria-label': c.label }, ...c.options.map((label, k) => h('option', { value: String(k / Math.max(1, n - 1)), selected: k === i }, label)));
  sel.addEventListener('change', () => { const v = Number(sel.value); live(c, v); done(c, v); });
  return sel;
}

// Renvoie null si la banque n'a pas d'interface ; sinon le panneau et l'ensemble des boutons placés
export function authorPanel(I, list, values, handlers, tabState = { tab: 0 }) {
  const ui = I?.ui;
  if (!ui?.controls?.length) return null;
  const byId = new Map(list.map(c => [c.id, c])), placedIds = new Set(), kept = [];
  // Boutons empilés au même endroit (l'auteur en montre un à la fois) : seul le premier est placé, les autres vont à la liste
  const overlap = (a, b) => { const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), hh = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y); return w > 0 && hh > 0 ? w * hh / Math.min(a.w * a.h, b.w * b.h) : 0; };
  for (const q of ui.controls) { if (!byId.has(q.id) || kept.some(k => (k.tab || 0) === (q.tab || 0) && overlap(k, q) > .6)) continue; kept.push(q); placedIds.add(q.id); }
  if (!placedIds.size) return null;
  const usedTabs = [...new Set(kept.map(q => q.tab || 0))].sort((a, b) => a - b);
  if (!usedTabs.includes(tabState.tab)) tabState.tab = usedTabs[0];
  const ratio = ui.width / ui.height;
  const stage = h('div', { class: 'author-panel', style: `aspect-ratio:${ratio.toFixed(4)};` + (ui.bgColor ? `background-color:${ui.bgColor};` : '') });
  if (ui.cover) stage.style.backgroundImage = `url("${ui.cover}")`;
  const v = values();
  for (const l of ui.labels || []) {
    if ((l.tab || 0) !== tabState.tab) continue;
    const t = h('span', { class: 'author-label', style: `left:${pct(l.x)};top:${pct(l.y)};width:${pct(l.w)};height:${pct(l.h)};` + (l.color ? `color:${l.color};` : '') + (l.size ? `font-size:${(l.size * 100 / ratio).toFixed(3)}cqw;` : '') + (l.align ? `justify-content:${l.align === 'left' ? 'flex-start' : l.align === 'right' ? 'flex-end' : 'center'};` : '') }, l.text);
    stage.append(t);
  }
  for (const q of ui.controls) {
    const c = byId.get(q.id);
    if (!c || (q.tab || 0) !== tabState.tab || !placedIds.has(q.id)) continue;
    const x = Number(v[c.id] ?? c.d), aspect = (q.w * ui.width) / (q.h * ui.height);
    const shape = /slider|bar/i.test(q.style || '') || aspect > 1.6 || aspect < .6 ? (aspect >= 1 ? 'h' : 'v') : 'knob';
    const widget = c.options ? choice(c, q, x, handlers) : knob(c, q, x, handlers, shape);
    const cell = h('div', { class: 'author-cell' + (c.options ? ' is-choice' : ''), style: `left:${pct(q.x)};top:${pct(q.y)};width:${pct(q.w)};height:${pct(q.h)};` + (q.text ? `color:${q.text};` : '') }, widget);
    if (q.label && !c.options) cell.append(h('span', { class: 'author-cap' }, q.label));
    stage.append(cell);
  }
  const tabs = usedTabs.length > 1 ? h('div', { class: 'inst-presets' }, ...usedTabs.map(t => h('button', { class: 'chip' + (t === tabState.tab ? ' on' : ''), onclick: () => { tabState.tab = t; handlers.redraw(); } }, ui.tabs?.[t] || 'Page ' + (t + 1)))) : null;
  return { el: h('div', { class: 'author-wrap' }, tabs, stage), placed: placedIds };
}


