// 3.26.30 : feuille « Orchestration » : carte des registres + remarques anti-boue avec corrections annulables
import { h, sheet, haptic, toast } from '../ui.js';
import { state, update } from '../state.js';
import { orchestraCheck, applyOrchestraFix, MUD } from './orchestra-check.js';
import { noteName } from '../theory.js';

const LEVEL = { conflit: 'Impossible', boue: 'Boue', attention: 'À vérifier', info: 'Conseil' };
const FAM = ['cordes', 'bois', 'cuivres', 'percu', 'pincees', 'claviers', 'voix', 'synthe', 'monde', 'rares', 'epique', 'rock'];
const SVGNS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs) => { const e = document.createElementNS(SVGNS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };

function registerMap(map) {
  const LO = 24, HI = 108, W = 640, row = 22, top = 18, H = top + map.length * row + 6, x = m => 120 + (m - LO) / (HI - LO) * (W - 130);
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'orch-map', role: 'img', 'aria-label': 'Registres des pistes' });
  svg.append(el('rect', { x: x(MUD[0]), y: 0, width: x(MUD[1]) - x(MUD[0]), height: H, class: 'orch-mud' }));
  for (const m of [36, 48, 60, 72, 84, 96]) { svg.append(el('line', { x1: x(m), x2: x(m), y1: 12, y2: H, class: 'orch-grid' })); const t = el('text', { x: x(m), y: 10, class: 'orch-oct' }); t.textContent = noteName(m, null, true); svg.append(t); }
  map.forEach((r, i) => {
    const y = top + i * row, name = el('text', { x: 4, y: y + 14, class: 'orch-name' }); name.textContent = r.name.length > 16 ? r.name.slice(0, 15) + '…' : r.name; svg.append(name);
    const color = FAM.includes(r.fam) ? `var(--${r.fam})` : 'var(--muted)';
    svg.append(el('rect', { x: x(r.min), y: y + 8, width: Math.max(2, x(r.max) - x(r.min)), height: 2, fill: color, opacity: .5 }));
    svg.append(el('rect', { x: x(r.low), y: y + 3, width: Math.max(3, x(r.high) - x(r.low)), height: 12, rx: 4, fill: color }));
    svg.append(el('circle', { cx: x(r.med), cy: y + 9, r: 3, class: 'orch-med' }));
  });
  return svg;
}

export function openOrchestraCheck() {
  sheet('Orchestration', body => {
    const draw = () => {
      body.innerHTML = '';
      const r = orchestraCheck(state.project.song);
      if (!r.map.length) { body.append(h('p', { class: 'sheet-text' }, 'Aucune piste avec des notes à analyser.')); return; }
      body.append(h('p', { class: 'fine' }, 'Registre de chaque piste (barre pleine : 90 % des notes, trait : extrêmes, point : note médiane). La bande claire est le bas-médium, où les tenues s’empilent et brouillent le son.'), registerMap(r.map));
      if (!r.issues.length) { body.append(h('p', { class: 'sheet-text' }, 'Rien à signaler : registres bien répartis, mélodie dégagée, grave aéré.')); return; }
      body.append(h('p', { class: 'fine' }, `${r.issues.length} remarque${r.issues.length > 1 ? 's' : ''}. Chaque correction est annulable.`));
      for (const i of r.issues) body.append(h('div', { class: 'fx-audit ' + (i.level === 'boue' ? 'conflit' : i.level) },
        h('p', { class: 'sheet-label' }, `${LEVEL[i.level] || i.level} · ${i.trackName}`), h('p', { class: 'sheet-text' }, i.text),
        i.fix ? h('button', { class: 'btn small ghost', onclick: () => { haptic('tap'); let n = 0; update(pr => { n = applyOrchestraFix(pr, i.fix); }); toast(`${n} note${n > 1 ? 's' : ''} déplacée${n > 1 ? 's' : ''}`); draw(); } }, i.fix.label) : null));
    };
    draw();
  });
}


