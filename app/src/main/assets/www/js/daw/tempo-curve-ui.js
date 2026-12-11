// 3.26.30 : section « Courbe de tempo » de la feuille Tempo : dessiner le tempo sur tout le morceau, respiration
import { h, haptic, toast } from '../ui.js';
import { state, update } from '../state.js';
import { BEATS_PER_BAR } from './song.js';
import { tempoPoints, tempoAt } from './tempo.js';
import { drawnTempo, breathTempo, withTempo, phraseStarts } from './tempo-curve.js';

const SVGNS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs) => { const e = document.createElementNS(SVGNS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
const DEPTHS = [{ v: 0, label: 'Aucune' }, { v: .04, label: 'Légère' }, { v: .08, label: 'Marquée' }, { v: .12, label: 'Romantique' }];

export function tempoCurveSection(redraw) {
  const p = state.project, s = p.song, beats = Math.max(BEATS_PER_BAR, s.bars * BEATS_PER_BAR), W = 640, H = 150;
  const pts = tempoPoints(s, p.bpm), hasDrawn = (s.tempo || []).some(x => x.drawn), breath = (s.tempo || []).filter(x => x.breath).length / 3;
  const all = []; for (let b = 0; b <= beats; b += beats / 160) all.push(tempoAt(pts, b));
  const mid = p.bpm, lo = Math.max(30, Math.min(mid * .6, ...all) - 5), hi = Math.min(240, Math.max(mid * 1.4, ...all) + 5);
  const X = b => b / beats * W, Y = v => H - (v - lo) / (hi - lo) * H, B = x => x / W * beats, V = y => lo + (H - y) / H * (hi - lo);
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'tempo-draw', 'aria-label': 'Dessine la courbe de tempo' });
  for (let bar = 0; bar <= s.bars; bar += Math.max(1, Math.round(s.bars / 16))) { svg.append(el('line', { x1: X(bar * BEATS_PER_BAR), x2: X(bar * BEATS_PER_BAR), y1: 0, y2: H, class: 'orch-grid' })); const t = el('text', { x: X(bar * BEATS_PER_BAR) + 2, y: H - 3, class: 'orch-oct', 'text-anchor': 'start' }); t.textContent = String(bar + 1); svg.append(t); }
  for (const v of [Math.round(lo / 10) * 10 + 10, Math.round(mid), Math.round(hi / 10) * 10 - 10]) { const t = el('text', { x: 3, y: Y(v) - 2, class: 'orch-oct', 'text-anchor': 'start' }); t.textContent = '♩' + v; svg.append(t); svg.append(el('line', { x1: 0, x2: W, y1: Y(v), y2: Y(v), class: 'orch-grid', 'stroke-dasharray': '3 4' })); }
  svg.append(el('polyline', { points: all.map((v, i) => `${X(i * beats / 160)},${Y(v)}`).join(' '), class: 'tempo-line' }));
  const live = el('polyline', { points: '', class: 'tempo-pen' }); svg.append(live);
  let drawing = null;
  const at = e => { const r = svg.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; };
  svg.addEventListener('pointerdown', e => { svg.setPointerCapture(e.pointerId); drawing = [at(e)]; e.preventDefault(); });
  svg.addEventListener('pointermove', e => { if (!drawing) return; drawing.push(at(e)); live.setAttribute('points', drawing.map(p => `${p.x},${p.y}`).join(' ')); });
  const finish = () => {
    if (!drawing) return; const pts2 = drawing; drawing = null;
    if (pts2.length < 4) { live.setAttribute('points', ''); return; }
    // le tracé remplace le tempo sur la portion dessinée ; avant et après, la courbe actuelle est gardée
    const b0 = Math.max(0, B(Math.min(...pts2.map(p => p.x)))), b1 = Math.min(beats, B(Math.max(...pts2.map(p => p.x))));
    const keep = []; for (let b = 0; b <= beats; b += .25) if (b < b0 - .25 || b > b1 + .25) keep.push({ beat: b, bpm: tempoAt(pts, b) });
    const samples = keep.concat(pts2.map(p => ({ beat: B(p.x), bpm: V(p.y) })));
    const res = drawnTempo(samples, s.bars); if (!res) return;
    update(pr => { pr.bpm = Math.max(40, Math.min(200, res.bpm)); pr.song.tempo = withTempo(pr.song, res.tempo); });
    haptic('select'); toast('Courbe de tempo enregistrée'); redraw();
  };
  svg.addEventListener('pointerup', finish); svg.addEventListener('pointercancel', finish);
  const curDepth = (() => { const b = (s.tempo || []).filter(x => x.breath); if (!b.length) return 0; const k = b[1] && b[0] ? 1 - b[1].bpm / b[0].bpm : 0; return DEPTHS.reduce((a, d) => Math.abs(d.v - k) < Math.abs(a.v - k) ? d : a, DEPTHS[0]).v; })();
  return [
    h('p', { class: 'sheet-label' }, 'Courbe de tempo (rubato)'),
    h('p', { class: 'fine' }, 'Dessine au doigt ou au stylet sur la portion à changer : le tempo suit ton tracé, en douceur. ' + (hasDrawn ? 'Les changements écrits sont remplacés par la courbe.' : '')),
    svg,
    hasDrawn ? h('button', { class: 'btn small ghost', onclick: () => { update(pr => { pr.song.tempo = (pr.song.tempo || []).filter(x => !x.drawn); }); toast('Courbe effacée'); redraw(); } }, 'Effacer la courbe dessinée') : null,
    h('p', { class: 'sheet-label' }, 'Respiration en fin de phrase'),
    h('p', { class: 'fine' }, hasDrawn ? 'Indisponible avec une courbe dessinée : efface-la d’abord.' : `Un léger ralenti sur les 2 derniers temps de chaque phrase, puis « a tempo » sur la suivante (${phraseStarts(s).length} phrases trouvées dans la mélodie).` + (breath ? ` Active sur ${Math.round(breath)} phrases.` : '')),
    hasDrawn ? null : h('div', { class: 'chips-wrap' }, DEPTHS.map(d => h('button', { class: 'chip' + (curDepth === d.v ? ' on' : ''), onclick: () => {
      update(pr => { const rest = (pr.song.tempo || []).filter(x => !x.breath); pr.song.tempo = withTempo(pr.song, d.v ? rest.concat(breathTempo({ ...pr.song, tempo: rest }, pr.bpm, d.v)) : rest); });
      haptic('select'); redraw();
    } }, d.label))),
  ];
}


