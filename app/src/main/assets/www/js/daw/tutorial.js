// Tutoriel du premier lancement : une visite guidée sur les vrais boutons du studio.
// Il ne s'affiche qu'une fois, pour un nouvel utilisateur ; « Passer » le coupe aussitôt,
// et il se relance depuis Réglages → Revoir le tutoriel.
import { h, haptic } from '../ui.js';
import { updateSettings } from '../state.js';

const STEPS = [
  { t: 'Bienvenue dans Pupitre', x: 'Ton studio de composition orchestrale. En une minute, voici où se trouve l\'essentiel. Tu peux passer cette visite à tout moment.' },
  { target: '.composer-launch', t: 'Composer pas à pas', x: 'Pour démarrer vite : choisis une ambiance, Pupitre propose des accords, une mélodie et un orchestre que tu peux écouter et modifier.' },
  { target: '.tb-btn.play', t: 'Écouter', x: 'Lance et arrête la lecture. Glisse le doigt sur la règle des mesures pour choisir d\'où elle part.' },
  { target: '.sec-row', t: 'Les sections', x: 'Intro, Couplet, Refrain… Touche la ligne pour créer une section, puis touche-la pour l\'écouter en boucle, la dupliquer ou la déplacer.' },
  { target: '.chord-row', t: 'Les accords', x: 'Chaque mesure a son accord. Bleu = repos, vert = préparation, rouge = tension. Touche une mesure pour en choisir un, et « ? » pour tout comprendre.' },
  { target: '.track-row .track-hdr', t: 'Les pistes', x: 'Une piste = un instrument. Touche son nom pour la choisir, « ⋯ » pour ses réglages. Un appui long permet d\'en sélectionner plusieurs.' },
  { target: '.track-row .track-lane', t: 'Les clips', x: 'Un rectangle coloré est une phrase musicale. Double-touche une piste vide pour en créer un, puis « Éditer » pour dessiner les notes.' },
  { target: 'text:.daw-top button:Clavier', t: 'Le clavier', x: 'Joue au doigt ou avec un clavier MIDI. La roue de modulation fait enfler le son.' },
  { target: '.tb-btn.rec', t: 'Enregistrer', x: 'Enregistre ce que tu joues au clavier. Un appui long choisit la durée et le décompte.' },
  { target: '.tb-btn[aria-label="Menu du morceau"]', t: 'Le menu', x: 'Enregistrer une version, exporter en MIDI ou en WAV pour Cubase, ajouter des banques de sons, et les Réglages.' },
  { t: 'À toi de jouer !', x: 'Le Guide (bouton en haut) affiche des conseils pendant que tu composes. Tu peux revoir ce tutoriel dans les Réglages.' },
];

function findTarget(sel) {
  if (!sel) return null;
  if (sel.startsWith('text:')) {
    const [, scope, txt] = sel.match(/^text:(.+):(.+)$/) || [];
    return [...document.querySelectorAll(scope || 'button')].find(b => b.textContent.trim().includes(txt) && b.offsetParent) || null;
  }
  const el = document.querySelector(sel);
  return el && el.getClientRects().length ? el : null;
}

export function startTutorial(manual = false) {
  if (document.querySelector('.tuto')) return;
  let i = 0;
  const ov = h('div', { class: 'tuto', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Tutoriel' });
  const hole = h('div', { class: 'tuto-hole' });
  const bubble = h('div', { class: 'tuto-bubble' });
  ov.append(hole, bubble);
  const finish = () => {
    updateSettings(x => { x.tutorialDone = true; });
    window.removeEventListener('resize', place);
    ov.remove();
  };
  function place() {
    const el = findTarget(STEPS[i].target);
    const vw = window.innerWidth, vh = window.innerHeight;
    if (!el) {
      hole.style.cssText = `left:${vw / 2}px;top:${vh / 2}px;width:0;height:0;`;
      bubble.style.cssText = `left:${Math.max(16, (vw - Math.min(420, vw - 32)) / 2)}px;top:${Math.max(16, vh / 2 - 140)}px;`;
      return;
    }
    const r = el.getBoundingClientRect(), pad = 6;
    const box = { left: Math.max(4, r.left - pad), top: Math.max(4, r.top - pad), width: Math.min(vw - 8, r.width + pad * 2), height: Math.min(vh * 0.6, r.height + pad * 2) };
    hole.style.cssText = `left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px;`;
    const bw = Math.min(380, vw - 32);
    const bh = bubble.offsetHeight || 200;
    let top = box.top + box.height + 12;
    if (top + bh > vh - 12) top = Math.max(12, box.top - bh - 12);
    const left = Math.min(vw - bw - 16, Math.max(16, box.left + box.width / 2 - bw / 2));
    bubble.style.cssText = `left:${left}px;top:${top}px;width:${bw}px;`;
  }
  function draw() {
    const s = STEPS[i], last = i === STEPS.length - 1;
    bubble.innerHTML = '';
    bubble.append(
      h('p', { class: 'tuto-step mono' }, `${i + 1} / ${STEPS.length}`),
      h('h3', {}, s.t),
      h('p', {}, s.x),
      h('div', { class: 'tuto-actions' },
        !last ? h('button', { class: 'btn ghost small tuto-skip', onclick: () => { haptic('tap'); finish(); } }, i === 0 && !manual ? 'Je connais, passer' : 'Passer') : null,
        h('span', { class: 'tb-flex' }),
        i > 0 ? h('button', { class: 'btn small', onclick: () => { i--; draw(); } }, 'Précédent') : null,
        h('button', { class: 'btn primary small', onclick: () => { haptic('tap'); if (last) finish(); else { i++; draw(); } } }, last ? 'C\'est parti' : i === 0 ? 'Commencer la visite' : 'Suivant')));
    place();
    requestAnimationFrame(place); // la bulle connaît sa hauteur après le premier affichage
  }
  window.addEventListener('resize', place);
  document.body.append(ov);
  draw();
}


