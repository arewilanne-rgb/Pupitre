// Feuille « Rythmes » (3.7.1) : grille pas à pas personnalisable, styles, écoute en boucle, écriture sur la piste.
import { h, svg, ICONS, haptic, toast, sheet, seg } from '../ui.js';
import { state, update, updateSettings } from '../state.js';
import { ensureAudio, playNote, audioCtx, preloadInstrument, outputDelay } from '../audio.js';
import { inst } from '../instruments.js';
import { noteName } from '../theory.js';
import { BEATS_PER_BAR, currentMeter } from './song.js';
import {
  LEVELS, RESOLUTIONS, instrumentKind, soundChoices, srcLabel, resolutionsForMeter, stepsPerBar, groupSize, totalSteps, meterKind,
  newLine, emptyPattern, patternNotes, stylesForMeter, applyStyle, packPattern, unpackPattern, setBars, setResolution, copyFirstBar,
  shiftLine, fillLine, setEuclid, lineCount, vary, withFill, surprise, harmonyAt, audible, lineNotesAt, fineSwing, writeRhythm, patternFromClip, lid,
} from './rhythm.js';

const MODES = [
  { value: 'coups', label: 'Coups', aide: 'Touche une case : normal → fort → léger → vide' },
  { value: 'force', label: 'Force', aide: 'Glisse le doigt dans les cases : haut = fort, bas = doux (tout en bas = vide)' },
  { value: 'chance', label: 'Chance', aide: 'Touche un coup : il joue toujours → 3 fois sur 4 → 1 sur 2 → 1 sur 4. Le rythme change à chaque passage' },
  { value: 'repet', label: 'Répétitions', aide: 'Touche un coup pour le doubler, tripler, quadrupler dans son pas : roulés et flas' },
];
const level = v => (!v ? 0 : v >= 0.85 ? 2 : v < 0.55 ? 3 : 1);
const pct = x => Math.round(x * 100);

function defaultStyle(I, list) {
  const pref = I.fam === 'rock' ? ['rock', 'valse', 'ballade68'] : ['epique', 'percu'].includes(I.fam) ? ['bataille', 'epique3', 'chevauchee']
    : I.fam === 'monde' ? ['maqsoum', 'valse', 'afro68'] : ['pop', 'valse', 'ballade68'];
  return pref.map(id => list.find(s => s.id === id)).find(Boolean) || list[0];
}

// trackId : piste visée ; startBar / bars : où écrire ; clipId : rouvrir un rythme déjà écrit
export function openRhythmSheet({ trackId, startBar = 0, bars = 4, clipId = null } = {}) {
  const song = () => state.project.song;
  const track = () => song().tracks.find(t => t.id === trackId);
  const t0 = track(); if (!t0) return;
  const instId = t0.inst, I = inst(instId), kindInst = instrumentKind(instId), pitched = kindInst === 'pitched';
  const mk = meterKind();
  const styles = stylesForMeter(mk);
  const userList = () => (state.settings.userRhythms || []).filter(r => r.meter === mk || (mk === '2' || mk === '5') && r.meter === 'bin');
  let pattern = null, styleId = null, selLine = null, mode = 'coups', writeBars = bars, live = false, adding = false, saving = false;
  let opts = { swing: 0, human: 0.35, vary: 0, fill: 4, fillLen: 1, crash: true };
  const hist = [];

  // point de départ : le clip demandé, sinon le dernier rythme écrit sur cette piste, sinon un style
  const fromClip = c => { const r = patternFromClip(c, instId); if (r) { pattern = r.pattern; opts = { ...opts, ...r.opts }; } return r; };
  const clip = clipId && t0.clips.find(c => c.id === clipId);
  if (clip) {
    const r = fromClip(clip);
    startBar = Math.floor(clip.start / BEATS_PER_BAR); writeBars = Math.max(1, Math.round(clip.len / BEATS_PER_BAR));
    if (r && !r.exact) setTimeout(() => toast('Ce clip a été retouché à la main : la grille est relue d\'après ses notes'), 400);
  } else {
    const prev = t0.clips.filter(c => c.rhythm).sort((a, b) => Math.abs(a.start / BEATS_PER_BAR - startBar) - Math.abs(b.start / BEATS_PER_BAR - startBar))[0];
    if (prev) fromClip(prev);
  }
  if (pattern && pattern.res && !resolutionsForMeter().some(r => r.res === pattern.res)) pattern = null;
  if (!pattern || !patternNotes(pattern)) {
    const st = defaultStyle(I, styles);
    pattern = st ? applyStyle(emptyPattern(instId), st, instId) : emptyPattern(instId);
    styleId = st && st.id; if (st && st.swing) opts.swing = st.swing;
  }

  // ---------- écoute en boucle (pas à pas : chance, polyrythmie et arpèges changent à chaque passage) ----------
  let timer = null, raf = 0, playing = false, startT = 0, abs = 0, pctx = null;
  const bpm = () => state.project.bpm || 100;
  const vopts = () => ({ bus: trackId, variant: track()?.variant || undefined });
  const hcache = new Map();
  const harm = beat => {
    const bar = (Math.floor(beat / BEATS_PER_BAR) % pattern.bars + pattern.bars) % pattern.bars;
    if (!hcache.has(bar)) hcache.set(bar, harmonyAt(song(), state.project.keyId, (startBar + bar) * BEATS_PER_BAR, instId));
    return hcache.get(bar);
  };
  const makeCtx = () => ({ R: Math.random, swing: opts.swing, fine: fineSwing(pattern), human: opts.human, bpm: bpm(), harm });
  const tick = () => {
    const ctx = audioCtx(); if (!ctx) return;
    const spbSec = 60 / bpm(), stepSec = spbSec / pattern.res, horizon = ctx.currentTime + 0.22;
    pctx.swing = opts.swing; pctx.human = opts.human; pctx.fine = fineSwing(pattern); pctx.bpm = bpm();
    for (let guard = 0; guard < 256 && startT + abs * stepSec < horizon; guard++) {
      pattern.lines.forEach(l => {
        if (!audible(pattern, l)) return;
        lineNotesAt(pattern, l, abs, pctx).forEach(n => {
          const at = startT + n.t * spbSec;
          if (at >= ctx.currentTime - 0.04) playNote(instId, n.m, at, Math.max(0.05, n.d * spbSec), n.v, vopts());
        });
      });
      abs++;
    }
  };
  const restartClock = () => {
    const ctx = audioCtx(); if (!ctx) return;
    // reprend au même endroit du motif, à la nouvelle résolution
    startT = ctx.currentTime + 0.06; abs = 0; pctx = makeCtx();
  };
  const light = () => {
    const ctx = audioCtx();
    if (!playing || !ctx) return;
    const pos = (ctx.currentTime - outputDelay() - startT) / (60 / bpm());
    const s = Math.floor(pos * pattern.res), n = totalSteps(pattern);
    if (s >= 0) rowEls.forEach(r => {
      const l = pattern.lines.find(x => x.id === r.id); if (!l) return;
      const i = l.len ? s % l.len : s % n;
      if (r.now !== i) { if (r.cells[r.now]) r.cells[r.now].classList.remove('now'); if (r.cells[i]) r.cells[i].classList.add('now'); r.now = i; }
    });
    raf = requestAnimationFrame(light);
  };
  const start = () => {
    ensureAudio();
    if (!audioCtx()) return;
    preloadInstrument(instId, track()?.variant || null).catch(() => {});
    playing = true; restartClock();
    clearInterval(timer); timer = setInterval(tick, 40); tick();
    cancelAnimationFrame(raf); raf = requestAnimationFrame(light);
    drawTools();
  };
  const stop = () => {
    playing = false; live = false; clearInterval(timer); timer = null; cancelAnimationFrame(raf);
    rowEls.forEach(r => { if (r.cells[r.now]) r.cells[r.now].classList.remove('now'); r.now = -1; });
    drawTools(); drawGrid();
  };

  // ---------- modifications (annulables dans la feuille) ----------
  const snapshot = () => { hist.push(JSON.stringify(pattern)); if (hist.length > 60) hist.shift(); };
  const edit = (fn, { keepStyle = false } = {}) => { snapshot(); fn(); if (!keepStyle) styleId = null; refresh(); };
  const refresh = () => { hcache.clear(); drawStyles(); drawGridBar(); drawGrid(); drawLine(); drawTools(); };
  const undoLocal = () => { if (!hist.length) return; pattern = JSON.parse(hist.pop()); haptic('select'); refresh(); };
  const lineById = id => pattern.lines.find(l => l.id === id);

  const playOne = (l, v = LEVELS.fort) => {
    ensureAudio();
    const ctx = { R: () => 0, swing: 0, human: 0, bpm: bpm(), harm, arp: {} };
    const tmp = { ...pattern, lines: [{ ...l, len: 0, vel: [v], prob: null, rat: null }], bars: 1 };
    lineNotesAt({ ...tmp, res: pattern.res }, tmp.lines[0], 0, ctx).forEach(n => playNote(instId, n.m, 0, pitched ? 0.6 : 0.4, Math.min(1, v * (l.vol ?? 1)), vopts()));
  };

  let stylesEl, gridBarEl, grid, lineEl, toolsEl, feelEl, writeEl, rowEls = [];

  // ---------- styles et Mes rythmes ----------
  const loadStyle = st => {
    snapshot();
    pattern = st.user ? unpackPattern(st, instId) : applyStyle(pattern, st, instId);
    styleId = st.id; selLine = null;
    if (st.swing !== undefined) opts.swing = st.swing; else if (!st.user) opts.swing = 0;
    if (st.user && st.opts) opts = { ...opts, ...st.opts };
    haptic('select'); refresh(); drawFeel();
    if (playing) restartClock(); else start();
  };
  const drawStyles = () => {
    stylesEl.replaceChildren();
    const chip = st => h('button', { class: 'rg-style' + (styleId === st.id ? ' on' : '') + (st.user ? ' mine' : ''), title: st.aide || '', onclick: () => loadStyle(st) }, st.nom);
    const mine = userList().map(u => ({ ...u, user: true }));
    if (mine.length) {
      stylesEl.append(h('span', { class: 'rg-group' }, 'Mes rythmes'));
      mine.forEach(st => stylesEl.append(chip(st)));
      stylesEl.append(h('button', { class: 'rg-style ghost', onclick: manageUser }, 'Gérer…'));
    }
    let g = null;
    styles.forEach(st => { if (st.groupe !== g) { g = st.groupe; stylesEl.append(h('span', { class: 'rg-group' }, g)); } stylesEl.append(chip(st)); });
  };
  const manageUser = () => sheet('Mes rythmes', (b, close) => {
    const draw = () => {
      b.replaceChildren(h('p', { class: 'sheet-text' }, 'Renomme, remplace par la grille actuelle ou supprime tes rythmes. Ils marchent sur toutes les pistes : chaque ligne prend le son le plus proche.'));
      const list = state.settings.userRhythms || [];
      if (!list.length) b.append(h('p', { class: 'rg-hint' }, 'Aucun rythme gardé.'));
      list.forEach(r => {
        const input = h('input', { class: 'rg-name', type: 'text', value: r.nom, maxlength: 32, onchange: e => { const v = e.target.value.trim().slice(0, 32) || r.nom; updateSettings(s => { const x = (s.userRhythms || []).find(y => y.id === r.id); if (x) x.nom = v; }); drawStyles(); } });
        b.append(h('div', { class: 'rg-manage' }, input, h('span', { class: 'rg-lab' }, r.meter === 'ter' ? '6/8' : r.meter === '3' ? '3/4' : '4/4'),
          h('button', { class: 'btn small', onclick: () => { updateSettings(s => { const i = (s.userRhythms || []).findIndex(y => y.id === r.id); if (i >= 0) s.userRhythms[i] = { ...s.userRhythms[i], ...packPattern(pattern, { opts: { ...opts } }), meter: mk }; }); toast(`« ${r.nom} » remplacé par la grille actuelle`); } }, 'Remplacer'),
          h('button', { class: 'icon-btn small', 'aria-label': 'Supprimer ' + r.nom, onclick: () => { updateSettings(s => { s.userRhythms = (s.userRhythms || []).filter(y => y.id !== r.id); }); if (styleId === r.id) styleId = null; draw(); drawStyles(); } }, svg(ICONS.trash))));
      });
      b.append(h('div', { class: 'row-end' }, h('button', { class: 'btn primary', onclick: close }, 'Terminé')));
    };
    draw();
  });

  // ---------- réglages de la grille : longueur, résolution, mode de toucher ----------
  const drawGridBar = () => {
    const resList = resolutionsForMeter();
    const curRes = RESOLUTIONS.find(r => r.res === pattern.res);
    gridBarEl.replaceChildren(
      seg([{ value: 1, label: '1 mes.' }, { value: 2, label: '2 mes.' }, { value: 4, label: '4 mes.' }], pattern.bars, v => edit(() => { pattern = setBars(pattern, v); }, { keepStyle: true }), 'small'),
      h('div', { class: 'rg-res', role: 'radiogroup', 'aria-label': 'Valeur d\'un pas' }, resList.map(r => h('button', {
        class: 'rg-resbtn' + (r.res === pattern.res ? ' on' : ''), title: r.nom, 'aria-label': r.nom,
        onclick: () => { if (r.res === pattern.res) return; edit(() => { pattern = setResolution(pattern, r.res); }, { keepStyle: true }); if (playing) restartClock(); },
      }, r.court))),
      h('span', { class: 'rg-lab' }, curRes ? curRes.nom : ''),
      h('div', { class: 'rg-modes' }, seg(MODES.map(m => ({ value: m.value, label: m.label })), mode, v => { mode = v; drawGrid(); drawHint(); }, 'small')));
  };
  let hintEl;
  const drawHint = () => { if (hintEl) hintEl.textContent = MODES.find(m => m.value === mode).aide; };

  // ---------- grille ----------
  const cellClass = (l, i) => {
    const spb = stepsPerBar(pattern.res), g = groupSize(pattern.res), v = l.vel[i];
    const out = l.len && i >= l.len;
    return `rg-cell lv${level(v)}` + (i % g === 0 ? ' beat' : '') + (i % spb === 0 ? ' bar' : '') + (Math.floor(i / g) % 2 ? ' alt' : '') + (out ? ' out' : '')
      + (v && l.prob && l.prob[i] < 1 ? ' maybe' : '') + (v && l.rat && l.rat[i] > 1 ? ' rat' : '');
  };
  const paintCell = (el, l, i) => {
    el.className = cellClass(l, i);
    const v = l.vel[i];
    el.style.setProperty('--v', v ? (0.25 + 0.75 * v).toFixed(2) : 0);
    el.style.setProperty('--h', pct(v) + '%');
    let txt = '';
    if (v && mode === 'chance') txt = l.prob && l.prob[i] < 1 ? pct(l.prob[i]) : '';
    else if (v && mode === 'repet') txt = l.rat && l.rat[i] > 1 ? '×' + l.rat[i] : '';
    else if (v && mode === 'force') txt = '';
    el.dataset.txt = txt;
  };
  const drawGrid = () => {
    const total = totalSteps(pattern);
    grid.replaceChildren(); rowEls = [];
    grid.style.setProperty('--steps', total);
    grid.classList.toggle('wide', total > 16);
    grid.className = grid.className.replace(/\bmode-\w+/g, '').trim() + ' mode-' + mode;
    pattern.lines.forEach(l => {
      const line = h('div', { class: 'rg-row' + (selLine === l.id ? ' sel' : '') + (audible(pattern, l) ? '' : ' muted') });
      const badges = [l.mute ? 'M' : '', l.solo ? 'S' : '', l.len ? `↻${l.len}` : '', l.vol !== 1 ? pct(l.vol) + '%' : '', l.nudge ? (l.nudge > 0 ? '+' : '') + l.nudge + 'ms' : ''].filter(Boolean).join(' ');
      line.append(h('button', {
        class: 'rg-label' + (live ? ' pad' : ''), title: live ? 'Touche en rythme pour enregistrer' : 'Régler cette ligne',
        onpointerdown: live ? e => { e.preventDefault(); recordHit(l); } : null,
        onclick: live ? null : () => { playOne(l); selLine = selLine === l.id ? null : l.id; adding = false; drawGrid(); drawLine(); },
      }, h('span', { class: 'rg-lname' }, l.label), badges ? h('small', {}, badges) : null));
      const strip = h('div', { class: 'rg-cells' });
      const cells = [];
      for (let i = 0; i < total; i++) {
        const b = h('button', { 'data-i': i, 'aria-label': `${l.label}, pas ${i + 1}` });
        paintCell(b, l, i);
        cells.push(b); strip.append(b);
      }
      strip.addEventListener('pointerdown', e => cellDown(e, l, cells));
      line.append(strip); grid.append(line);
      rowEls.push({ id: l.id, cells, now: -1 });
    });
  };
  let warnedChance = false;
  const cellDown = (e, l, cells) => {
    const el = e.target.closest('button[data-i]'); if (!el) return;
    const i = +el.dataset.i;
    if (l.len && i >= l.len) { toast(`Cette ligne boucle sur ${l.len} pas : allonge-la pour écrire plus loin`); return; }
    if (mode === 'force') { e.preventDefault(); return forceDrag(e, l, cells); }
    snapshot(); styleId = null;
    if (mode === 'coups') {
      const nv = [LEVELS.normal, LEVELS.fort, LEVELS.leger, 0][[0, 1, 2, 3].indexOf(level(l.vel[i]))];
      l.vel[i] = nv;
      if (!nv) { if (l.prob) l.prob[i] = 1; if (l.rat) l.rat[i] = 1; }
      if (nv && !playing) playOne(l, nv);
    } else if (!l.vel[i]) {
      hist.pop(); if (!warnedChance) { toast('Place d\'abord un coup (mode Coups)'); warnedChance = true; } return;
    } else if (mode === 'chance') {
      if (!l.prob) l.prob = new Array(l.vel.length).fill(1);
      const c = [1, 0.75, 0.5, 0.25], k = c.findIndex(x => Math.abs(x - l.prob[i]) < 0.01);
      l.prob[i] = c[(k + 1) % c.length];
    } else if (mode === 'repet') {
      if (!l.rat) l.rat = new Array(l.vel.length).fill(1);
      l.rat[i] = (l.rat[i] % 4) + 1;
      if (!playing) playOne(l, l.vel[i]);
    }
    haptic('tap'); paintCell(el, l, i); drawStyles(); drawLine(true);
  };
  // mode Force : glisser le doigt peint la force (haut = fort) ; tout en bas efface
  const forceDrag = (e, l, cells) => {
    snapshot(); styleId = null;
    const strip = e.currentTarget;
    try { strip.setPointerCapture(e.pointerId); } catch (_) {}
    const paint = ev => {
      const r = strip.getBoundingClientRect();
      const i = Math.max(0, Math.min(cells.length - 1, Math.floor((ev.clientX - r.left) / (r.width / cells.length))));
      if (l.len && i >= l.len) return;
      const c = cells[i].getBoundingClientRect();
      let v = 1 - (ev.clientY - c.top) / c.height;
      v = v < 0.08 ? 0 : Math.max(0.12, Math.min(1, v));
      l.vel[i] = Math.round(v * 100) / 100;
      paintCell(cells[i], l, i);
    };
    paint(e);
    const move = ev => paint(ev);
    const up = () => { strip.removeEventListener('pointermove', move); strip.removeEventListener('pointerup', up); strip.removeEventListener('pointercancel', up); drawStyles(); drawLine(true); };
    strip.addEventListener('pointermove', move); strip.addEventListener('pointerup', up); strip.addEventListener('pointercancel', up);
  };
  // jouer en direct : la frappe est placée sur le pas le plus proche de ce que tu entends
  const recordHit = l => {
    playOne(l, LEVELS.normal);
    const ctx = audioCtx(); if (!playing || !ctx) return;
    const pos = (ctx.currentTime - outputDelay() - startT) / (60 / bpm());
    const s = Math.round(pos * pattern.res), n = totalSteps(pattern), i = ((l.len ? s % l.len : s % n) + n) % n;
    if (!l.vel[i]) { snapshot(); styleId = null; l.vel[i] = LEVELS.normal; const r = rowEls.find(x => x.id === l.id); if (r) paintCell(r.cells[i], l, i); haptic('tap'); }
  };

  // ---------- panneau d'une ligne ----------
  const drawLine = (light = false) => {
    if (light && lineEl.dataset.sel === String(selLine)) { const c = lineEl.querySelector('.rg-num.k'); const l = lineById(selLine); if (c && l) c.textContent = String(lineCount(l, pattern)); return; }
    lineEl.replaceChildren(); lineEl.dataset.sel = String(selLine);
    const addBtn = h('button', { class: 'btn small rg-add' + (adding ? ' on' : ''), onclick: () => { adding = !adding; selLine = null; drawGrid(); drawLine(); } }, svg(ICONS.plus), 'Ajouter un son');
    if (adding) {
      const used = new Set(pattern.lines.map(l => JSON.stringify(l.src)));
      const ch = soundChoices(instId).filter(c => pitched || !used.has(JSON.stringify(c.src)));
      lineEl.append(h('div', { class: 'rg-panel' }, h('div', { class: 'rg-panel-head' }, h('b', {}, 'Quel son ajouter ?'), addBtn),
        ch.length ? h('div', { class: 'chips-wrap' }, ch.map(c => h('button', { class: 'snd-var', title: c.aide || '', onclick: () => {
          edit(() => { const l = newLine(c, totalSteps(pattern)); pattern.lines.unshift(l); selLine = l.id; adding = false; });
          playOne(lineById(selLine));
        } }, c.label))) : h('p', { class: 'rg-hint' }, 'Tous les sons de cet instrument sont déjà dans la grille.')));
      return;
    }
    const l = lineById(selLine);
    if (!l) {
      hintEl = h('p', { class: 'rg-hint' });
      lineEl.append(h('div', { class: 'rg-panel-head' }, hintEl, addBtn));
      drawHint();
      return;
    }
    const n = totalSteps(pattern), spb = stepsPerBar(pattern.res);
    const setL = (fn, opt) => edit(() => fn(l), opt);
    const row = (label, ...kids) => h('div', { class: 'rg-prow' }, h('span', { class: 'rg-lab' }, label), ...kids);
    // son de la ligne
    const choices = soundChoices(instId);
    const soundRow = pitched
      ? row('Joue', h('div', { class: 'snd-vars compact' }, choices.map(c => h('button', { class: 'snd-var' + (l.src.kind === c.src.kind ? ' on' : ''), title: c.aide || '', onclick: () => setL(x => { x.src = { ...c.src }; x.role = c.roles[0]; x.roles = c.roles.slice(); x.label = srcLabel(instId, x.src); }) }, c.label))),
          l.src.kind === 'note'
            ? h('span', { class: 'rg-step' }, h('button', { class: 'icon-btn small', 'aria-label': 'Un demi-ton plus bas', onclick: () => setL(x => { x.src.midi = Math.max(0, x.src.midi - 1); x.label = srcLabel(instId, x.src); }) }, svg(ICONS.minus)), h('span', { class: 'rg-num' }, noteName(l.src.midi)), h('button', { class: 'icon-btn small', 'aria-label': 'Un demi-ton plus haut', onclick: () => setL(x => { x.src.midi = Math.min(127, x.src.midi + 1); x.label = srcLabel(instId, x.src); }) }, svg(ICONS.plus)))
            : h('span', { class: 'rg-step' }, h('span', { class: 'rg-lab' }, 'Octave'), h('button', { class: 'icon-btn small', 'aria-label': 'Une octave plus bas', onclick: () => setL(x => { x.src.oct = Math.max(-2, (x.src.oct || 0) - 1); x.label = srcLabel(instId, x.src); }) }, svg(ICONS.minus)), h('span', { class: 'rg-num' }, String(l.src.oct || 0)), h('button', { class: 'icon-btn small', 'aria-label': 'Une octave plus haut', onclick: () => setL(x => { x.src.oct = Math.min(2, (x.src.oct || 0) + 1); x.label = srcLabel(instId, x.src); }) }, svg(ICONS.plus))))
      : choices.length > 1 ? row('Son', h('div', { class: 'snd-vars compact rg-sounds' }, choices.map(c => h('button', { class: 'snd-var' + (c.src.midi === l.src.midi ? ' on' : ''), onclick: () => { setL(x => { x.src = { ...c.src }; x.label = c.label; x.role = c.roles[0]; x.roles = c.roles.slice(); }); playOne(lineById(selLine)); } }, c.label)))) : null;
    const volOut = h('span', { class: 'rg-num' }, pct(l.vol) + ' %');
    const nudgeTxt = v => (v === 0 ? 'pile' : v < 0 ? `${-v} ms en avance` : `${v} ms en retard`);
    const nudgeOut = h('span', { class: 'rg-num wide' }, nudgeTxt(l.nudge || 0));
    let slid = false;
    const slider = (min, max, stepv, val, onInput, out, fmt) => h('input', { type: 'range', min, max, step: stepv, value: val,
      oninput: e => { if (!slid) { snapshot(); slid = true; } onInput(+e.target.value); out.textContent = fmt(+e.target.value); },
      onchange: () => { slid = false; styleId = null; drawGrid(); drawStyles(); } });
    lineEl.append(h('div', { class: 'rg-panel' },
      h('div', { class: 'rg-panel-head' },
        h('b', {}, l.label),
        h('button', { class: 'btn small', onclick: () => playOne(l) }, svg(ICONS.play), 'Écouter'),
        h('button', { class: 'btn small' + (l.mute ? ' on' : ''), 'aria-pressed': String(!!l.mute), onclick: () => setL(x => { x.mute = !x.mute; }, { keepStyle: true }) }, 'Muet'),
        h('button', { class: 'btn small' + (l.solo ? ' on' : ''), 'aria-pressed': String(!!l.solo), onclick: () => setL(x => { x.solo = !x.solo; }, { keepStyle: true }) }, 'Solo'),
        h('button', { class: 'btn small', onclick: () => edit(() => { const c = JSON.parse(JSON.stringify(l)); c.id = lid(); /* 3.29.39 : identifiant unique même sur deux clics rapides */ const i = pattern.lines.indexOf(l); pattern.lines.splice(i + 1, 0, c); selLine = c.id; }) }, 'Dupliquer'),
        pattern.lines.length > 1 ? h('button', { class: 'icon-btn small', 'aria-label': 'Retirer cette ligne', onclick: () => edit(() => { pattern.lines = pattern.lines.filter(x => x !== l); selLine = null; }) }, svg(ICONS.trash)) : null,
        h('button', { class: 'icon-btn small', 'aria-label': 'Monter la ligne', onclick: () => edit(() => { const i = pattern.lines.indexOf(l); if (i > 0) { pattern.lines.splice(i, 1); pattern.lines.splice(i - 1, 0, l); } }, { keepStyle: true }) }, '▲'),
        h('button', { class: 'icon-btn small', 'aria-label': 'Descendre la ligne', onclick: () => edit(() => { const i = pattern.lines.indexOf(l); if (i < pattern.lines.length - 1) { pattern.lines.splice(i, 1); pattern.lines.splice(i + 1, 0, l); } }, { keepStyle: true }) }, '▼'),
        addBtn),
      soundRow,
      row('Volume', slider(0, 150, 5, pct(l.vol), v => { l.vol = v / 100; }, volOut, v => v + ' %'), volOut),
      row('Placement', slider(-40, 40, 2, l.nudge || 0, v => { l.nudge = v; }, nudgeOut, nudgeTxt), nudgeOut),
      row('Remplir', h('div', { class: 'snd-vars compact' },
        [['temps', 'Sur les temps'], ['contre', 'Contretemps'], ['tous', 'Chaque pas'], ['hasard', 'Au hasard'], ['vide', 'Vider']]
          .map(([k, t]) => h('button', { class: 'snd-var', onclick: () => setL(x => { fillLine(x, k, pattern, Date.now() & 0xffff); delete x.prob; delete x.rat; }) }, t)))),
      row('Coups répartis',
        h('button', { class: 'icon-btn small', 'aria-label': 'Un coup de moins', onclick: () => setL(x => setEuclid(x, pattern, lineCount(x, pattern) - 1, x._rot || 0)) }, svg(ICONS.minus)),
        h('span', { class: 'rg-num k' }, String(lineCount(l, pattern))),
        h('button', { class: 'icon-btn small', 'aria-label': 'Un coup de plus', onclick: () => setL(x => setEuclid(x, pattern, lineCount(x, pattern) + 1, x._rot || 0)) }, svg(ICONS.plus)),
        h('span', { class: 'rg-lab' }, 'Décaler'),
        h('button', { class: 'btn small', 'aria-label': 'Décaler vers la gauche', onclick: () => setL(x => shiftLine(x, -1)) }, '◀'),
        h('button', { class: 'btn small', 'aria-label': 'Décaler vers la droite', onclick: () => setL(x => shiftLine(x, 1)) }, '▶')),
      row('Boucle de la ligne',
        h('button', { class: 'btn small' + (!l.len ? ' on' : ''), onclick: () => setL(x => { x.len = 0; }) }, 'Comme la grille'),
        h('button', { class: 'icon-btn small', 'aria-label': 'Boucle plus courte', onclick: () => setL(x => { x.len = Math.max(2, (x.len || spb) - 1); }) }, svg(ICONS.minus)),
        h('span', { class: 'rg-num' }, l.len ? `${l.len} pas` : `${n} pas`),
        h('button', { class: 'icon-btn small', 'aria-label': 'Boucle plus longue', onclick: () => setL(x => { x.len = Math.min(n, (x.len || spb) + 1); if (x.len === n) x.len = 0; }) }, svg(ICONS.plus)),
        h('span', { class: 'rg-hint inline' }, 'plus courte que la grille : elle se décale à chaque tour (polyrythme)')),
      pitched ? row('Durée des notes', seg([{ value: 0.35, label: 'Courtes' }, { value: 0.88, label: 'Normales' }, { value: 1.02, label: 'Liées' }], [0.35, 0.88, 1.02].reduce((a, b) => (Math.abs(b - l.gate) < Math.abs(a - l.gate) ? b : a)), v => setL(x => { x.gate = v; }, { keepStyle: true }), 'small')) : null));
  };

  // ---------- outils ----------
  const drawTools = () => {
    if (!toolsEl) return;
    toolsEl.replaceChildren(...[
      h('button', { class: 'btn small ' + (playing ? '' : 'primary'), onclick: () => (playing ? stop() : start()) }, svg(playing ? ICONS.stop : ICONS.play), playing ? 'Arrêter' : 'Écouter'),
      h('button', { class: 'btn small rg-live' + (live ? ' on' : ''), title: 'Pendant l\'écoute, touche le nom d\'un son en rythme : la frappe s\'ajoute à la grille', onclick: () => { live = !live; if (live && !playing) start(); toast(live ? 'Touche le nom des sons en rythme pour enregistrer' : 'Enregistrement arrêté'); drawTools(); drawGrid(); } }, h('span', { class: 'rg-dot' }), 'En direct'),
      h('button', { class: 'icon-btn small', 'aria-label': 'Annuler la dernière modification de la grille', disabled: hist.length ? null : true, onclick: undoLocal }, svg(ICONS.undo)),
      h('button', { class: 'btn small', title: 'Un rythme neuf au hasard sur tes lignes, adapté à la mesure', onclick: () => { edit(() => { pattern = surprise(pattern, Date.now() & 0xffffff, 0.5); selLine = null; }); haptic('success'); if (!playing) start(); } }, svg(ICONS.wand), 'Surprends-moi'),
      h('button', { class: 'btn small', title: 'Quelques notes changent, l\'esprit reste', onclick: () => edit(() => { pattern = vary(pattern, Date.now() & 0xffff); }) }, 'Varier'),
      h('button', { class: 'btn small', title: 'Un roulement sur la fin de la dernière mesure de la grille', onclick: () => edit(() => { pattern = withFill(pattern, pattern.bars - 1, Date.now() & 0xffff, opts.fillLen); }) }, 'Roulement'),
      pattern.bars > 1 ? h('button', { class: 'btn small', title: 'Les mesures suivantes reprennent la première', onclick: () => edit(() => { pattern = copyFirstBar(pattern); }) }, 'Copier la 1re mesure') : null,
      h('button', { class: 'btn small ghost', onclick: () => edit(() => { pattern.lines.forEach(l => { l.vel.fill(0); delete l.prob; delete l.rat; }); }) }, 'Effacer')].filter(Boolean));
  };

  // ---------- jeu : swing, jeu humain, variations, roulements ----------
  const drawFeel = () => {
    feelEl.replaceChildren();
    const sl = (label, val, set, help) => {
      const out = h('span', { class: 'rg-num' }, val + ' %');
      return h('label', { class: 'rg-swing', title: help }, h('span', { class: 'rg-lab' }, label),
        h('input', { type: 'range', min: 0, max: 100, step: 5, value: val, oninput: e => { set(+e.target.value / 100); out.textContent = e.target.value + ' %'; } }), out);
    };
    if (!currentMeter().pulse || currentMeter().pulse !== 1.5) feelEl.append(sl('Swing', pct(opts.swing), v => { opts.swing = v; }, 'Contretemps retardés jusqu\'au balancé ternaire'));
    feelEl.append(sl('Jeu humain', pct(opts.human), v => { opts.human = v; }, 'Petits écarts de place et de force, comme un vrai musicien (à l\'écriture)'));
    feelEl.append(
      h('div', { class: 'rg-prow' }, h('span', { class: 'rg-lab' }, 'Variations'), seg([{ value: 0, label: 'Non' }, { value: 2, label: '1 mes. sur 2' }, { value: 4, label: '1 sur 4' }], opts.vary, v => { opts.vary = v; }, 'small')),
      h('div', { class: 'rg-prow' }, h('span', { class: 'rg-lab' }, 'Roulements'), seg([{ value: 0, label: 'Non' }, { value: 2, label: 'Toutes les 2 mes.' }, { value: 4, label: '4' }, { value: 8, label: '8' }], opts.fill, v => { opts.fill = v; drawFeel(); }, 'small'),
        opts.fill ? seg([{ value: 1, label: '1 temps' }, { value: 2, label: '2 temps' }], opts.fillLen, v => { opts.fillLen = v; }, 'small') : null,
        opts.fill ? h('button', { class: 'rg-toggle' + (opts.crash ? ' on' : ''), 'aria-pressed': String(opts.crash), onclick: () => { opts.crash = !opts.crash; drawFeel(); } }, h('span', { class: 'rg-box' }), 'Crash après') : null));
  };

  // ---------- écrire ----------
  const drawWrite = () => {
    const max = Math.max(1, song().bars);
    const left = Math.max(1, max - startBar);
    const choices = [1, 2, 4, 8, 16];
    if (!choices.includes(writeBars)) choices.push(writeBars);
    choices.sort((a, b) => a - b);
    writeEl.replaceChildren(
      h('div', { class: 'rg-prow' }, h('span', { class: 'sheet-label' }, 'Écrire à partir de la mesure'),
        h('button', { class: 'icon-btn small', 'aria-label': 'Mesure précédente', onclick: () => { startBar = Math.max(0, startBar - 1); hcache.clear(); drawWrite(); } }, svg(ICONS.minus)),
        h('span', { class: 'rg-num' }, String(startBar + 1)),
        h('button', { class: 'icon-btn small', 'aria-label': 'Mesure suivante', onclick: () => { startBar = Math.min(max - 1, startBar + 1); hcache.clear(); drawWrite(); } }, svg(ICONS.plus))),
      h('div', { class: 'rg-write' },
        h('div', { class: 'snd-vars compact' }, [...choices.map(v => h('button', { class: 'snd-var' + (writeBars === v ? ' on' : ''), onclick: () => { writeBars = v; drawWrite(); } }, `${v} mes.`)),
          left > 1 && !choices.includes(left) ? h('button', { class: 'snd-var' + (writeBars === left ? ' on' : ''), onclick: () => { writeBars = left; drawWrite(); } }, 'Jusqu\'à la fin') : null].filter(Boolean)),
        saving ? saveForm() : h('div', { class: 'row-gap wrap' },
          h('button', { class: 'btn small', onclick: () => { saving = true; drawWrite(); } }, 'Garder dans Mes rythmes'),
          h('button', { class: 'btn primary', onclick: write }, `Écrire ${writeBars} mesure${writeBars > 1 ? 's' : ''}`))));
  };
  const saveForm = () => {
    const def = `Mon rythme ${userList().length + 1}`;
    const input = h('input', { class: 'rg-name', type: 'text', value: def, maxlength: 32, 'aria-label': 'Nom du rythme' });
    const doSave = () => {
      if (!patternNotes(pattern)) { toast('La grille est vide'); return; }
      const nom = input.value.trim().slice(0, 32) || def;
      const entry = { id: 'u' + Date.now().toString(36), nom, meter: mk, ...packPattern(pattern, { opts: { ...opts } }) };
      updateSettings(s => { s.userRhythms = [...(s.userRhythms || []), entry].slice(-40); });
      styleId = entry.id; saving = false; haptic('success'); drawStyles(); drawWrite();
      toast(`« ${nom} » gardé : il marche aussi sur les autres percussions`);
    };
    setTimeout(() => { try { input.focus(); input.select(); } catch (_) {} }, 50);
    input.addEventListener('keydown', e => { if (e.key === 'Enter') doSave(); });
    return h('div', { class: 'row-gap wrap rg-saveform' }, input,
      h('button', { class: 'btn small ghost', onclick: () => { saving = false; drawWrite(); } }, 'Annuler'),
      h('button', { class: 'btn small primary', onclick: doSave }, 'Garder'));
  };
  let closeSheet = null;
  const write = () => {
    if (!patternNotes(pattern)) { toast('La grille est vide : choisis un style ou touche des cases'); return; }
    const st = [...styles, ...userList()].find(s => s.id === styleId);
    const nb = writeBars;
    update(pr => {
      const t = pr.song.tracks.find(x => x.id === trackId);
      writeRhythm(pr.song, pr.keyId, t, pattern, { startBar, bars: nb, ...opts, seed: Date.now() & 0xffff, bpm: pr.bpm, name: st ? st.nom : 'Rythme' });
    });
    haptic('success'); stop(); if (closeSheet) closeSheet();
    toast(`Rythme écrit sur ${nb} mesure${nb > 1 ? 's' : ''} : « Grille rythmique » sur le clip le rouvre tel quel`, 'gold');
  };

  closeSheet = sheet(`Rythmes · ${t0.name}`, (b, close) => {
    b.classList.add('rg-sheet');
    if (b.parentElement) b.parentElement.classList.add('sheet-wide');
    stylesEl = h('div', { class: 'chips-scroll rg-styles' });
    gridBarEl = h('div', { class: 'rg-gridbar' });
    grid = h('div', { class: 'rg-grid' + (pitched ? ' pitched' : '') });
    lineEl = h('div', { class: 'rg-lineedit' });
    toolsEl = h('div', { class: 'rg-tools row-gap wrap' });
    feelEl = h('div', { class: 'rg-feel' });
    writeEl = h('div', {});
    b.append(
      h('p', { class: 'sheet-text rg-intro' }, pitched
        ? `Basse, accord, aigu, arpège ou note choisie : touche le nom d'une ligne pour la régler. Mesure ${currentMeter().id}.`
        : `Choisis un style, puis touche le nom d'une ligne pour la régler. Mesure ${currentMeter().id}.`),
      stylesEl, gridBarEl, h('div', { class: 'rg-scroll' }, grid), lineEl, toolsEl,
      h('details', { class: 'rg-more' }, h('summary', {}, 'Jeu : swing, jeu humain, variations, roulements'), feelEl),
      writeEl);
    drawStyles(); drawGridBar(); drawGrid(); drawLine(); drawTools(); drawFeel(); drawWrite();
  }, { onClose: () => { playing = false; clearInterval(timer); cancelAnimationFrame(raf); } });
}


