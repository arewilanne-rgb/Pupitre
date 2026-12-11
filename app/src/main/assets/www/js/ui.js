// Petits outils d'interface : création d'éléments, retours haptiques, toasts, feuilles.
import { state } from './state.js';

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.entries(v).forEach(([name, value]) => { if (name.startsWith('--')) el.style.setProperty(name, value); else el.style[name] = value; });
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function svg(markup, cls = '') {
  const wrap = document.createElement('span');
  wrap.className = 'ico ' + cls;
  wrap.innerHTML = markup;
  return wrap;
}

export const bridge = window.AndroidBridge || null;

export function haptic(kind = 'tap') {
  if (!state.settings.haptics) return;
  const ms = { tap: 8, select: 14, success: 30, warn: 22 }[kind] || 10;
  try {
    if (bridge && bridge.vibrate) bridge.vibrate(ms);
    else if (navigator.vibrate) navigator.vibrate(kind === 'success' ? [18, 60, 26] : ms);
  } catch (e) { /* pas de vibreur */ }
}

let toastTimer = null;
export function toast(msg, kind = '') {
  let t = document.getElementById('toast');
  if (!t) { t = h('div', { id: 'toast', role: 'status', 'aria-live': 'polite' }); document.body.append(t); }
  t.className = 'toast show ' + kind;
  t.textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = 'toast ' + kind; }, 2600);
}

// Feuille modale montée depuis le bas
// 3.29.38 : touche Échap (clavier de tablette) : ferme la feuille du dessus ; une feuille ne se ferme qu'une fois
const openSheets = [];
// 3.29.39 : vrai tant qu'une feuille est ouverte (les raccourcis des écrans dessous doivent alors se taire)
export const sheetOpen = () => openSheets.length > 0;
const onSheetKey = e => { if (e.key === 'Escape' && openSheets.length) { e.preventDefault(); openSheets[openSheets.length - 1](); } };
export function sheet(title, build, { onClose } = {}) {
  const prevFocus = document.activeElement;
  const backdrop = h('div', { class: 'sheet-backdrop' });
  const body = h('div', { class: 'sheet-body' });
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    const i = openSheets.indexOf(close);
    if (i >= 0) openSheets.splice(i, 1);
    if (!openSheets.length) document.removeEventListener('keydown', onSheetKey);
    // 3.29.39 : le focus revient où il était avant l'ouverture (clavier, lecteur d'écran)
    try { if (prevFocus && prevFocus.isConnected && typeof prevFocus.focus === 'function') prevFocus.focus({ preventScroll: true }); } catch (_) {}
    panel.classList.remove('open');
    backdrop.classList.remove('open');
    setTimeout(() => { backdrop.remove(); panel.remove(); }, 260);
    if (onClose) onClose();
  };
  const panel = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div', { class: 'sheet-grip' }),
    h('div', { class: 'sheet-head' },
      h('h3', {}, title),
      h('button', { class: 'icon-btn', 'aria-label': 'Fermer', onclick: close }, svg(ICONS.close))),
    body);
  backdrop.addEventListener('click', close);
  document.body.append(backdrop, panel);
  if (!openSheets.length) document.addEventListener('keydown', onSheetKey);
  openSheets.push(close);
  build(body, close);
  requestAnimationFrame(() => { backdrop.classList.add('open'); panel.classList.add('open');
    // focus dans la feuille, sauf si son contenu l'a déjà pris (champ de saisie)
    if (!closed && !panel.contains(document.activeElement)) { panel.tabIndex = -1; try { panel.focus({ preventScroll: true }); } catch (_) {} } });
  return close;
}

export function confirmSheet(title, text, okLabel, onOk) {
  sheet(title, (body, close) => {
    body.append(
      h('p', { class: 'sheet-text' }, text),
      h('div', { class: 'row-end' },
        h('button', { class: 'btn ghost', onclick: close }, 'Annuler'),
        h('button', { class: 'btn primary', onclick: () => { close(); onOk(); } }, okLabel)));
  });
}

export function seg(options, value, onPick, cls = '') {
  const wrap = h('div', { class: 'seg ' + cls, role: 'radiogroup' });
  options.forEach(o => {
    const b = h('button', {
      class: 'seg-btn' + (o.value === value ? ' on' : ''), role: 'radio', 'aria-checked': o.value === value ? 'true' : 'false',
      onclick: () => {
        haptic('select');onPick(o.value);
        [...wrap.children].forEach(x=>{x.classList.toggle('on',x===b);x.setAttribute('aria-checked',String(x===b));});
      },
    }, o.label);
    wrap.append(b);
  });
  return wrap;
}

export function stars(n, max = 3, cls = '') {
  const w = h('span', { class: 'stars ' + cls, 'aria-label': `${n} étoile${n > 1 ? 's' : ''} sur ${max}` });
  for (let i = 0; i < max; i++) w.append(h('span', { class: 'star' + (i < n ? ' on' : '') }, '★'));
  return w;
}

export function feedbackList(items) {
  const ul = h('ul', { class: 'fb-list' });
  items.forEach(it => ul.append(h('li', { class: 'fb ' + it.kind }, h('span', { class: 'fb-dot' }), h('span', {}, it.text))));
  if (!items.length) ul.append(h('li', { class: 'fb info' }, h('span', { class: 'fb-dot' }), h('span', {}, 'Rien à signaler pour l\'instant.')));
  return ul;
}

// Icônes dessinées à la main (trait 1.6, 24×24)
export const ICONS = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg>',
  stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor"/></svg>',
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  gear: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  minus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  baton: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20L17 7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="18.5" cy="5.5" r="2" fill="currentColor"/></svg>',
  book: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4.5h9a3 3 0 013 3V20H8a3 3 0 01-3-3z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M5 17a3 3 0 013-3h9" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
  laurel: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21c-4-1.5-7-5-7-10M12 21c4-1.5 7-5 7-10" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M6 9.5c1.6.2 2.6 1.3 2.8 2.8M5.4 13.4c1.6.2 2.6 1.3 2.8 2.8M18 9.5c-1.6.2-2.6 1.3-2.8 2.8M18.6 13.4c-1.6.2-2.6 1.3-2.8 2.8" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><path d="M12 3.5l1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.2-2.4 1.2.5-2.6-1.9-1.8 2.6-.4z" fill="currentColor"/></svg>',
  wand: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19l10-10M14 5v3M12.5 6.5h3M18 9v2M17 10h2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="10.5" width="12" height="9" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M9 10.5V8a3 3 0 016 0v2.5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
  export: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7.5 8.5L12 4l4.5 4.5M5 15v4h14v-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  undo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7L5 11l4 4M5 11h9a5 5 0 010 10h-3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  bulb: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0012 3z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
  wave: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h2M7 8v8M11 5v14M15 9v6M19 7v10M21 12h0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  fx: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4v16M12 4v16M19 4v16" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="5" cy="14" r="2.3" fill="var(--bg-2, #1b1723)" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="8" r="2.3" fill="var(--bg-2, #1b1723)" stroke="currentColor" stroke-width="1.6"/><circle cx="19" cy="15" r="2.3" fill="var(--bg-2, #1b1723)" stroke="currentColor" stroke-width="1.6"/></svg>',
  piano: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 5v14M13 5v14M18 5v14" stroke="currentColor" stroke-width="1.3"/><path d="M6.5 5h3v8h-3zM11.5 5h3v8h-3zM16.5 5h3v8h-3z" fill="currentColor"/></svg>',
  redo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 7l4 4-4 4M19 11h-9a5 5 0 000 10h3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  save: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h11l3 3v13H5z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M8 4v5h7V4M8 20v-6h8v6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
  rec: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6.5" fill="currentColor"/></svg>',
  harmo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8c3 0 4-3 7-3s4 3 7 3 3-1 4-2M3 15c3 0 4-3 7-3s4 3 7 3 3-1 4-2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="10" cy="5" r="1.6" fill="currentColor"/><circle cx="10" cy="12" r="1.6" fill="currentColor"/></svg>',
  // DAW
  loop: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 4l3 3-3 3M20 7H8a4 4 0 00-4 4v1M7 20l-3-3 3-3M4 17h12a4 4 0 004-4v-1" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  metro: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 3.5h5L18 20H6z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 15l5-9M8 16h8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  mixer: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4v16M12 4v16M18 4v16" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" opacity=".55"/><rect x="3.8" y="12" width="4.4" height="3" rx="1" fill="currentColor"/><rect x="9.8" y="7" width="4.4" height="3" rx="1" fill="currentColor"/><rect x="15.8" y="14" width="4.4" height="3" rx="1" fill="currentColor"/></svg>',
  more: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="18" cy="12" r="1.6" fill="currentColor"/></svg>',
  edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19l1-4L16 5l3 3L9 18zM14 7l3 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  pencil: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19l1-4L16 5l3 3L9 18z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
  select: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4l12 7-5.5 1.5L10 18z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
  copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="11" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5 15V6a2 2 0 012-2h8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  paste: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5" width="14" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M9 5V3.5h6V5M9 11h6M9 15h4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  magnet: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4v8a6 6 0 0012 0V4h-4v8a2 2 0 01-4 0V4z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M6 8h4M14 8h4" stroke="currentColor" stroke-width="1.6"/></svg>',
  // Ateliers
  accords: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="4.5" height="14" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="9.75" y="9" width="4.5" height="10" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="16" y="3" width="4.5" height="16" rx="1.2" fill="currentColor" opacity=".9"/></svg>',
  melodie: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 16c2.5 0 3-6 6-6s3 5 6 5 3.5-8 6-8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="9" cy="10" r="1.8" fill="currentColor"/><circle cx="21" cy="7" r="1.8" fill="currentColor"/></svg>',
  voix: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h5l8 3h5M3 11h5l8-1h5M3 15h5l8 2h5M3 19h5l8-1h5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  couches: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4l9 4.5-9 4.5-9-4.5z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M3 12.5l9 4.5 9-4.5M3 16.5l9 4.5 9-4.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
  arrangeur: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18c3 0 4-3 6-6s3.5-7 6-7 4 5 6 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M3 21h18" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
};


