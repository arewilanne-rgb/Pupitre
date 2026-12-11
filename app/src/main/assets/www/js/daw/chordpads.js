// Accords tout faits : des pavés construits sur la gamme en cours, joués dans un style orchestral.
// Chaque note passe par onDown (comme une touche du clavier) : elle s'entend et s'enregistre avec ●.
// 3.9 : enchaînement doux (chaque voix bouge le moins possible), basse au choix, couleurs ajoutées aux accords
// de la gamme, suite conseillée après chaque accord, banque « ★ Suite », suites célèbres pas à pas.
import { h, haptic } from '../ui.js';
import { FN_LABEL, noteName, tonicPc } from '../theory.js';
import { CHORD_BANKS, bankChords, normChord, colorChord, CHORD_COLORS, rankNext, diverseTop, allBankChords, progressionsFor, progressionChords, chordEntry } from './chordbanks.js';

export const CHORD_STYLES = [
  { id: 'tenu', nom: 'Cordes tenues', aide: 'Accord serré avec sa basse, tenu tant que le doigt reste posé' },
  { id: 'large', nom: 'Tutti large', aide: 'Tout l\'orchestre, du grave à l\'aigu : grand moment' },
  { id: 'choral', nom: 'Choral', aide: 'Quatre voix bien réparties, comme un chœur ou des cuivres' },
  { id: 'arpege', nom: 'Arpège de harpe', aide: 'Les notes montent une à une, en rythme' },
  { id: 'ostinato', nom: 'Ostinato', aide: 'L\'accord répété en croches tant que le doigt reste posé : tension, action' },
  { id: 'accent', nom: 'Accent', aide: 'Un coup bref et fort, toutes les notes ensemble' },
  { id: 'pizz', nom: 'Pincé', aide: 'Accord égrené rapidement et court, comme une harpe ou des pizzicati' },
];
export const BASS_MODES = [
  { id: 'fond', nom: 'Basse : fondamentale', aide: 'La note qui donne son nom à l\'accord, en bas' },
  { id: 'douce', nom: 'Basse : chantante', aide: 'La basse choisit la note la plus proche (renversements) : une ligne qui chante' },
  { id: 'pedale', nom: 'Basse : pédale', aide: 'La tonique tenue en bas sous tous les accords : suspense, musique de film' },
];

const mod = n => ((n % 12) + 12) % 12;

// Importance de chaque note au-dessus de la basse : tierce (ou note suspendue), 7e, altérations, extensions, fondamentale, quinte
function upperPcs(c, max) {
  const iv = [...new Set(c.ivals)];
  const third = iv.some(i => mod(i) === 3 || mod(i) === 4);
  const rank = i => {
    const m = mod(i);
    if (m === 3 || m === 4) return 1;
    if (!third && (m === 2 || m === 5)) return 1;
    if (m === 6 || m === 8) return 1.5;
    if (m === 10 || m === 11 || m === 9) return 2;
    if (m === 0) return 4;
    if (m === 7) return 5;
    return 3;
  };
  const sorted = iv.map(i => ({ pc: mod(c.rootPc + i), r: rank(i) })).sort((a, b) => a.r - b.r);
  const out = [];
  sorted.forEach(x => { if (out.length < max && !out.includes(x.pc)) out.push(x.pc); });
  return out;
}

// Meilleure disposition des voix supérieures : proche de l'accord précédent (enchaînement doux), sinon serrée
// autour du centre, fondamentale en bas. open = voix écartées (choral).
function bestUpper(pcs, prev, lo, hi, open, target, rootPc) {
  const opts = pcs.map(p => { const o = []; for (let m = lo + mod(p - lo); m <= hi; m += 12) o.push(m); return o; });
  const maxSpan = open ? 20 : (pcs.length > 4 ? 15 : 12);
  let best = null, bestS = Infinity;
  const cur = new Array(pcs.length);
  const rec = i => {
    if (i < opts.length) { for (const m of opts[i]) { cur[i] = m; rec(i + 1); } return; }
    const v = cur.slice().sort((a, b) => a - b);
    if (v[v.length - 1] - v[0] > maxSpan) return;
    let s = 0;
    for (let k = 1; k < v.length; k++) {
      const g = v[k] - v[k - 1];
      if (g === 0) return;
      if (g === 1 && k === 1) s += 2; // seconde mineure tout en bas : brouillé
      if (open) { if (g < 3) s += 0.8; if (g > 9) s += 0.6; }
    }
    const mean = v.reduce((a, b) => a + b, 0) / v.length;
    if (prev && prev.length) {
      let mv = 0;
      v.forEach(m => { mv += Math.min(...prev.map(q => Math.abs(q - m))); });
      prev.forEach(q => { mv += Math.min(...v.map(m => Math.abs(q - m))); });
      s += mv / (v.length + prev.length) * 2 + Math.abs(mean - target) * 0.22;
      s += Math.abs(v[v.length - 1] - prev[prev.length - 1]) * 0.15; // la voix du dessus chante
    } else s += Math.abs(mean - target) * 0.6 + (open || mod(v[0] - rootPc) === 0 ? 0 : 1.5);
    if (s < bestS) { bestS = s; best = v; }
  };
  rec(0);
  if (best) return best;
  const r = lo + mod(rootPc - lo);
  return pcs.map(p => r + mod(p - rootPc)).sort((a, b) => a - b);
}

function chooseBass(c, mode, prevBass, center, key) {
  const lo = center - 19;
  const at = pc => lo + mod(pc - lo);
  if (mode === 'pedale' && key) return at(tonicPc(key));
  if (mode === 'douce' && prevBass != null) {
    let best = at(c.rootPc), bestS = Infinity;
    c.ivals.forEach(i => {
      const m12 = mod(i), cost = m12 === 0 ? 0 : (m12 === 3 || m12 === 4) ? 1.2 : (m12 === 10 || m12 === 11) ? 1.6 : m12 === 7 ? 2.2 : 3.5;
      for (let m = at(c.rootPc + i) - 12; m <= center - 6; m += 12) {
        if (m < center - 24) continue;
        const s = Math.abs(m - prevBass) * 0.5 + cost;
        if (s < bestS) { bestS = s; best = m; }
      }
    });
    return best;
  }
  return at(c.rootPc);
}

export function chordPadsView({ chords = () => [], key = () => null, current = () => null, currentChord = () => null, context = () => ({}), scale = () => null, onDown, onWriteChords = null, bpm = () => 90, velocity = () => 0.75, center = () => 60, prefs = {}, onPrefs = () => {} }) {
  let style = CHORD_STYLES.some(s => s.id === prefs.style) ? prefs.style : 'tenu';
  let bank = CHORD_BANKS.some(b => b.id === prefs.bank) ? prefs.bank : 'gamme';
  let bassMode = BASS_MODES.some(b => b.id === prefs.bass) ? prefs.bass : 'fond';
  let color = CHORD_COLORS.some(c => c.id === prefs.color) ? prefs.color : '';
  let smooth = prefs.smooth !== false;
  let prog = prefs.prog || '';
  const root = h('div', { class: 'cp' });
  const styles = h('div', { class: 'cp-styles cp-row', role: 'group', 'aria-label': 'Style de jeu' });
  const banks = h('div', { class: 'cp-banks cp-row', role: 'group', 'aria-label': 'Famille d\'accords' });
  const opts = h('div', { class: 'cp-opts' });
  const help = h('p', { class: 'cp-help' });
  const grid = h('div', { class: 'cp-grid' });
  root.append(banks, styles, opts, help, grid);
  const live = new Map(); // pointerId → { releases, timers }
  // mémoire de l'enchaînement : dernières voix, dernière basse, dernier accord joué, prochaine étape d'une suite
  let prevUpper = null, prevBass = null, lastAt = 0, last = null, step = 0, nextMarks = [];

  const scalePcs = () => { try { return scale(); } catch (_) { return null; } };
  function list() {
    const k = key();
    if (bank === 'gamme') { const g = chords(); return color ? g.map(c => colorChord(c, color, scalePcs(), k)) : g; }
    if (bank === 'suites') return progressionChords(prog, k);
    if (bank === 'suite') {
      if (!k) return [];
      const ctx = safeCtx();
      return diverseTop(rankNext(last || currentChord(), allBankChords(k, chords()), k, ctx).filter(r => r.score > -5), 8)
        .map(r => ({ ...r.chord, tag: (r.why ? shortWhy(r.why) : (r.chord.tag || FN_LABEL[r.chord.fn] || '')) + (r.mel != null && r.mel >= 0.75 && r.why && !/mélodie/.test(r.why) ? ' ♪' : ''), why: r.why + (r.mel != null && r.mel >= 0.75 ? (r.why ? ' · ' : '') + 'va avec la mélodie' : '') }));
    }
    return bankChords(bank, k);
  }
  const shortWhy = w => ({ 'résolution naturelle de la tension': 'Résolution', 'enchaînement par quinte': 'Par quinte', 'surprise douce (cadence rompue)': 'Surprise', 'va avec la mélodie des autres pistes': 'Mélodie', 'installe la tonalité': 'Départ', 'la suspension se pose': 'Se pose', 'la sensible monte vers sa note': 'Sensible', 'tierce descendante, tout en douceur': 'Douceur', 'basse qui monte d\'un ton': 'Monte', 'basse qui descend': 'Descend', 'cadence épique (♭VII → I)': 'Épique', 'cadence épique (VII → i)': 'Épique', 'une note descend dans l\'accord': 'Glisse', 'passe du sombre au lumineux': 'Lumière', 'substitut : glisse d\'un demi-ton vers le repos': 'Substitut', 'la 7e diminuée se résout': 'Résout', 'monte vers ♭VII': 'Élan', 'monte vers VII': 'Élan', 'cadence nostalgique (iv → I)': 'Nostalgie', 'le ♭II retombe sur le repos': 'Retombe' }[w] || 'Conseillé');
  function safeCtx() { let m = null; try { m = (context() || {}).melody || null; } catch (_) { /* morceau en cours de modification */ } return { melody: m, scale: scalePcs() }; }
  function computeMarks(items) {
    const k = key();
    if (!last || !k || bank === 'suites') return [];
    return diverseTop(rankNext(last, items, k, safeCtx()).filter(r => r.score > 0), 3).map(r => r.chord.id);
  }

  function drawStyles() {
    styles.innerHTML = '';
    CHORD_STYLES.forEach(s => styles.append(h('button', { class: 'chip small' + (s.id === style ? ' on' : ''), title: s.aide, onclick: () => { style = s.id; prevUpper = null; haptic('select'); onPrefs({ style }); drawStyles(); } }, s.nom)));
    const sel = opts.querySelector('.cp-style-sel');
    if (sel) sel.value = style;
    drawHelp();
  }
  function drawHelp(text) {
    if (text) { help.textContent = text; return; }
    const st = CHORD_STYLES.find(s => s.id === style) || {}, b = CHORD_BANKS.find(x => x.id === bank) || {};
    help.textContent = (st.aide || '') + (bank !== 'gamme' && b.aide ? ' · ' + b.aide : '');
  }
  function drawBanks() {
    banks.innerHTML = '';
    CHORD_BANKS.forEach(b => banks.append(h('button', { class: 'chip small' + (b.id === bank ? ' on' : '') + (b.id === 'suite' ? ' cp-star' : ''), 'aria-pressed': String(b.id === bank), title: b.aide, onclick: () => { if (b.id === bank) return; bank = b.id; step = 0; haptic('select'); onPrefs({ bank }); root.panic(); drawBanks(); drawOpts(); drawHelp(); drawPads(); } }, b.nom)));
  }
  function drawOpts() {
    opts.innerHTML = '';
    const k = key();
    if (bank === 'gamme') {
      opts.append(h('span', { class: 'cp-lbl' }, 'Couleur'), ...CHORD_COLORS.map(c => h('button', { class: 'chip small' + (c.id === color ? ' on' : ''), 'aria-pressed': String(c.id === color), onclick: () => { color = c.id; haptic('select'); onPrefs({ color }); drawOpts(); drawPads(); } }, c.nom)));
    } else if (bank === 'suites' && k) {
      const ps = progressionsFor(k);
      if (!ps.some(p => p.id === prog)) prog = ps[0].id;
      const cur = ps.find(p => p.id === prog);
      opts.append(...ps.map(p => h('button', { class: 'chip small' + (p.id === prog ? ' on' : ''), title: p.aide, onclick: () => { prog = p.id; step = 0; haptic('select'); onPrefs({ prog }); drawOpts(); drawPads(); drawHelp(p.aide); } }, p.nom)));
      if (onWriteChords) opts.append(h('button', { class: 'btn small cp-write', title: 'Une mesure par accord, à partir de la mesure du curseur', onclick: () => { haptic('success'); onWriteChords(progressionChords(prog, k).map(chordEntry), cur ? cur.nom : ''); } }, 'Écrire sur la piste d\'accords'));
    }
    // écran bas (téléphone en paysage) : le style passe dans un menu sur cette ligne, la rangée de styles est masquée
    const st = h('select', { class: 'kb-select cp-style-sel', 'aria-label': 'Style de jeu' }, CHORD_STYLES.map(x => h('option', { value: x.id, selected: x.id === style ? true : null }, x.nom)));
    st.addEventListener('change', () => { style = st.value; prevUpper = null; onPrefs({ style }); drawStyles(); });
    opts.prepend(st);
    const bass = h('select', { class: 'kb-select cp-bass', 'aria-label': 'Note de basse' }, BASS_MODES.map(b => h('option', { value: b.id, selected: b.id === bassMode ? true : null }, b.nom)));
    bass.addEventListener('change', () => { bassMode = bass.value; prevBass = null; onPrefs({ bass: bassMode }); drawHelp((BASS_MODES.find(b => b.id === bassMode) || {}).aide); });
    const sm = h('button', { class: 'chip small cp-smooth' + (smooth ? ' on' : ''), 'aria-pressed': String(smooth), title: 'Chaque voix bouge le moins possible d\'un accord à l\'autre, comme un vrai arrangeur', onclick: () => { smooth = !smooth; prevUpper = null; onPrefs({ smooth }); drawOpts(); drawHelp(smooth ? 'Enchaînement doux : chaque voix va vers la note la plus proche du nouvel accord' : 'Chaque accord est joué dans sa position de base'); } }, 'Enchaîner en douceur');
    opts.append(h('span', { class: 'cp-spacer' }), bass, sm);
  }

  // Disposition finale des notes selon le style
  function voicing(chord) {
    const c = normChord(chord), ctr = center(), k = key();
    const fresh = performance.now() - lastAt > 6000; // longue pause : on repart d'une position de base
    const prev = smooth && !fresh ? prevUpper : null;
    const bass = chooseBass(c, bassMode, smooth && !fresh ? prevBass : null, ctr, k);
    const n = upperPcs(c, style === 'choral' ? 3 : style === 'large' ? 5 : 4);
    const open = style === 'choral';
    const up = bestUpper(n, prev, Math.max(bass + 3, open ? ctr - 9 : ctr - 6), open ? ctr + 15 : ctr + 13, open, open ? ctr + 3 : ctr + 3, c.rootPc);
    prevUpper = up; prevBass = bass; lastAt = performance.now();
    let notes;
    if (style === 'large') notes = [bass - 12 >= 28 ? bass - 12 : null, bass, ...up, ...up.slice(-2).map(m => m + 12)];
    else if (style === 'arpege') notes = [bass, ...up, ...up.map(m => m + 12)];
    else notes = [bass, ...up];
    notes = [...new Set(notes.filter(m => m != null && m >= 21 && m <= 103))].sort((a, b) => a - b);
    const slash = mod(bass) !== c.rootPc && k ? '/' + noteName(bass, k, false) : '';
    return { notes, name: (chord.name || '') + slash };
  }

  const safeRelease = r => { try { r && r(); } catch (_) { /* note déjà relâchée */ } };
  function stop(id) {
    const l = live.get(id);
    if (!l) return;
    // plus de nouvelles notes (arpège, ostinato) ; les notes déjà parties s'arrêtent toutes
    l.timers.forEach(t => clearTimeout(t)); l.timers.length = 0;
    if (l.interval) clearInterval(l.interval);
    l.releases.forEach(safeRelease);
    // notes courtes en cours (ostinato, accent, pincé) : elles finissent à leur durée prévue, jamais au-delà
    const now = performance.now();
    l.pending.forEach(p => { if (!p.done) setTimeout(() => { p.done = true; safeRelease(p.rel); }, Math.max(0, p.end - now)); });
    live.delete(id);
    // ★ Suite : les pavés se réorganisent une fois le doigt levé
    if (!live.size && bank === 'suite') setTimeout(() => { if (!live.size) drawPads(); }, 120);
  }
  function play(chord, id) {
    const { notes, name } = voicing(chord);
    const v = velocity(), beat = 60 / Math.max(30, bpm());
    const l = { releases: [], timers: [], pending: [], interval: 0 };
    live.set(id, l);
    const hit = (m, vel, holdMs) => {
      if (m < 21 || m > 108) return;
      const rel = onDown(m, Math.max(0.05, Math.min(1, vel)));
      if (holdMs) {
        const p = { rel, end: performance.now() + holdMs, done: false };
        l.pending.push(p);
        if (l.pending.length > 64) l.pending = l.pending.filter(x => !x.done);
        l.timers.push(setTimeout(() => { p.done = true; safeRelease(rel); }, holdMs));
      } else l.releases.push(rel);
    };
    if (style === 'tenu' || style === 'large' || style === 'choral') notes.forEach((m, i) => hit(m, v * (i === 0 ? 0.9 : 0.8)));
    else if (style === 'accent') notes.forEach(m => hit(m, Math.min(1, v * 1.25), 280));
    else if (style === 'pizz') notes.forEach((m, i) => l.timers.push(setTimeout(() => hit(m, v, 380), i * 28)));
    else if (style === 'arpege') {
      hit(notes[0], v * 0.85); // basse tenue
      notes.slice(1).forEach((m, i) => l.timers.push(setTimeout(() => hit(m, v * (0.7 + 0.04 * i)), (i + 1) * beat * 250)));
    } else if (style === 'ostinato') {
      const stepMs = beat * 500; // croches
      const pulse = (k) => { hit(notes[0], v * 0.9, stepMs * 0.85); notes.slice(1).forEach(m => hit(m, v * (k % 2 ? 0.6 : 0.78), stepMs * 0.7)); };
      let k = 0; pulse(k++);
      l.interval = setInterval(() => pulse(k++), stepMs);
    }
    last = normChord(chord);
    if (bank === 'suites' && chord.step != null) step = chord.step + 1;
    // conseils calculés après le départ du son (jamais de retard sur la note)
    setTimeout(() => adviseAfter(name, notes), 0);
  }
  function adviseAfter(name, notes) {
    const k = key();
    if (!k) return;
    const names = notes.slice(1).map(m => noteName(m, k, false));
    const pads = [...grid.querySelectorAll('.cp-pad')];
    pads.forEach(p => { p.classList.remove('cp-next', 'cp-next1', 'step-next'); });
    if (bank === 'suites') {
      const total = pads.length, nx = total ? step % total : 0;
      if (pads[nx]) pads[nx].classList.add('step-next');
      drawHelp(`${name} · ${names.join(' ')} → étape ${nx + 1} : ${pads[nx] ? pads[nx].dataset.name : ''}`);
      return;
    }
    const ranked = diverseTop(rankNext(last, list(), k, safeCtx()).filter(r => r.score > 0), 3);
    nextMarks = ranked.map(r => r.chord.id);
    ranked.forEach((r, i) => { const p = pads.find(x => x.dataset.id === r.chord.id); if (p) p.classList.add('cp-next', ...(i === 0 ? ['cp-next1'] : [])); });
    const tip = ranked.length ? ' → ensuite : ' + ranked.map(r => r.chord.name).join(', ') + (ranked[0].why ? ' (' + ranked[0].chord.name + ' : ' + ranked[0].why + ')' : '') : '';
    drawHelp(`${name} · ${names.join(' ')}${tip}`);
  }
  // Le relâcher est écouté sur toute la fenêtre : même si le doigt glisse hors du pavé, si le pavé est redessiné
  // (changement d'accord pendant la lecture) ou si le navigateur annule le geste, l'accord s'arrête.
  const padOf = new Map(); // pointerId → pavé enfoncé
  function release(e) {
    if (!live.has(e.pointerId) && !padOf.has(e.pointerId)) return;
    const pad = padOf.get(e.pointerId);
    if (pad) pad.classList.remove('down');
    padOf.delete(e.pointerId);
    stop(e.pointerId);
  }
  window.addEventListener('pointerup', release, true);
  window.addEventListener('pointercancel', release, true);
  // sécurité : l'appli passe en arrière-plan, l'écran se verrouille, la fenêtre perd le focus
  const stopAll = () => { [...live.keys()].forEach(stop); padOf.forEach(p => p.classList.remove('down')); padOf.clear(); };
  const onHide = () => { if (document.hidden) stopAll(); };
  document.addEventListener('visibilitychange', onHide);
  document.addEventListener('pupitre-pause', stopAll);
  window.addEventListener('blur', stopAll);

  let lastSig = '';
  function drawPads() {
    const cur = current();
    // un accord est tenu : on ne reconstruit pas les pavés (le doigt perdrait son pavé), on déplace seulement le repère
    if (live.size) { grid.querySelectorAll('.cp-pad').forEach(p => p.classList.toggle('current', !!cur && p.dataset.name === cur)); return; }
    const items = list();
    const sig = bank + '|' + items.map(c => c.id + c.name + (c.tag || '')).join(',');
    if (sig === lastSig) { // mêmes pavés : seulement le repère de la piste d'accords
      grid.querySelectorAll('.cp-pad').forEach(p => p.classList.toggle('current', !!cur && p.dataset.name === cur));
      return;
    }
    lastSig = sig;
    nextMarks = computeMarks(items);
    grid.innerHTML = '';
    const nx = bank === 'suites' && items.length ? step % items.length : -1;
    items.forEach((c, i) => {
      const len = [...c.name].length;
      const cls = 'cp-pad fn-' + c.fn + (cur && cur === c.name ? ' current' : '') + (len > 9 ? ' xlong' : len > 6 ? ' long' : '')
        + (i === nx ? ' step-next' : '') + (bank !== 'suites' && nextMarks.includes(c.id) ? ' cp-next' + (nextMarks[0] === c.id ? ' cp-next1' : '') : '');
      const pad = h('button', { class: cls, 'data-name': c.name, 'data-id': c.id, 'aria-label': `Accord ${c.name}${c.tag ? ', ' + c.tag : ''}`, title: c.why || '' },
        bank === 'suites' ? h('i', { class: 'cp-num' }, String(i + 1)) : null,
        h('b', {}, c.name), h('span', { class: 'mono' }, c.roman), h('small', {}, c.tag || FN_LABEL[c.fn] || ''));
      pad.addEventListener('pointerdown', e => {
        e.preventDefault();
        try { pad.setPointerCapture(e.pointerId); } catch (_) { /* ancien navigateur */ }
        haptic('tap'); pad.classList.add('down');
        stop(e.pointerId); padOf.set(e.pointerId, pad); play(c, e.pointerId);
      });
      pad.addEventListener('lostpointercapture', release);
      pad.addEventListener('contextmenu', e => e.preventDefault());
      grid.append(pad);
    });
  }
  drawStyles(); drawBanks(); drawOpts(); drawPads();
  root.refresh = () => drawPads();
  root.panic = () => stopAll();
  root.destroy = () => {
    stopAll();
    window.removeEventListener('pointerup', release, true);
    window.removeEventListener('pointercancel', release, true);
    document.removeEventListener('visibilitychange', onHide);
    document.removeEventListener('pupitre-pause', stopAll);
    window.removeEventListener('blur', stopAll);
  };
  return root;
}


