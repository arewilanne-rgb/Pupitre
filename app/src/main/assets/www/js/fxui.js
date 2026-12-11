// Console d'effets : presets d'ambiance, réglages fins de chaque effet, presets personnels,
// et écoute comparée avec / sans effets pour apprendre ce que fait chaque traitement.
import { h, svg, ICONS, haptic, sheet, toast } from './ui.js';
import { state, update, updateSettings, save } from './state.js';
import { FX_PRESETS, DELAY_SYNC, presetFx, normalizeFx, BYPASS } from './fx.js';
import { applyFx, ensureAudio, transport } from './audio.js';
import { openFxAudit } from './daw/fx-audit-ui.js';

export function fxName(fx) {
  if (!fx || !fx.preset || fx.preset === 'perso') return 'Personnalisé';
  if (fx.preset.startsWith('u:')) return fx.preset.slice(2);
  const p = FX_PRESETS.find(x => x.id === fx.preset);
  return p ? p.nom : 'Personnalisé';
}

const LOG_MIN = 300, LOG_MAX = 20000;
const toLog = v => Math.round(LOG_MIN * Math.pow(LOG_MAX / LOG_MIN, v / 1000));
const fromLog = f => Math.round(1000 * Math.log(f / LOG_MIN) / Math.log(LOG_MAX / LOG_MIN));
const pct = v => Math.round(v * 100) + ' %';
const db = v => (v > 0 ? '+' : '') + v.toFixed(1).replace('.0', '') + ' dB';
const hz = f => (f >= 1000 ? (f / 1000).toFixed(1).replace('.0', '') + ' kHz' : f + ' Hz');

// Description des effets : ce qu'ils font, et comment on s'en sert à l'orchestre
const UNITS = [
  { key: 'reverb', nom: 'Réverbération', aide: 'La salle autour de l\'orchestre. Plus la salle est grande, plus les notes se prolongent et se fondent.', params: [
    { k: 'size', nom: 'Taille', min: 0.4, max: 9, step: 0.1, fmt: v => v.toFixed(1) + ' s' },
    { k: 'mix', nom: 'Mélange', min: 0, max: 0.8, step: 0.01, fmt: pct },
    { k: 'predelay', nom: 'Pré-délai', min: 0, max: 150, step: 1, fmt: v => Math.round(v) + ' ms', tip: 'Un pré-délai garde l\'attaque nette malgré une grande salle.' },
    { k: 'tone', nom: 'Couleur', min: 0, max: 1, step: 0.01, fmt: v => (v < 0.35 ? 'Sombre' : v > 0.65 ? 'Brillante' : 'Neutre') },
  ] },
  { key: 'delay', nom: 'Delay', aide: 'Des échos réguliers, calés sur le tempo, qui rebondissent de gauche à droite. Utile pour la tension et les ambiances.', params: [
    { k: 'sync', nom: 'Valeur', type: 'sync' },
    { k: 'feedback', nom: 'Répétitions', min: 0, max: 0.85, step: 0.01, fmt: pct },
    { k: 'mix', nom: 'Mélange', min: 0, max: 0.6, step: 0.01, fmt: pct },
    { k: 'tone', nom: 'Couleur', min: 0, max: 1, step: 0.01, fmt: v => (v < 0.35 ? 'Sombre' : v > 0.65 ? 'Brillante' : 'Neutre') },
  ] },
  { key: 'chorus', nom: 'Ensemble', aide: 'Double légèrement le son avec de petites variations : les pupitres semblent plus nombreux et plus larges.', params: [
    { k: 'mix', nom: 'Mélange', min: 0, max: 0.7, step: 0.01, fmt: pct },
    { k: 'depth', nom: 'Profondeur', min: 0, max: 1, step: 0.01, fmt: pct },
  ] },
  { key: 'eq', nom: 'Égaliseur', aide: 'Sculpte le spectre : graves pour la puissance, présence pour la clarté, air pour l\'éclat.', params: [
    { k: 'low', nom: 'Graves', min: -12, max: 12, step: 0.5, fmt: db },
    { k: 'mid', nom: 'Présence', min: -12, max: 12, step: 0.5, fmt: db },
    { k: 'high', nom: 'Air', min: -12, max: 12, step: 0.5, fmt: db },
  ] },
  { key: 'drive', nom: 'Chaleur', aide: 'Une saturation douce, comme une bande magnétique : le son devient plus dense et plus rond.', params: [
    { k: 'amount', nom: 'Intensité', min: 0, max: 1, step: 0.01, fmt: pct },
  ] },
  { key: 'filter', nom: 'Filtre sombre', aide: 'Coupe les aigus. Baisse-le pour un son étouffé, lointain, inquiétant : la base des ambiances dark.', params: [
    { k: 'cutoff', nom: 'Fréquence', type: 'log', fmt: hz },
  ] },
  { key: 'comp', nom: 'Compresseur', aide: 'Resserre l\'écart entre les passages doux et forts : la musique paraît plus soudée et plus proche, comme au cinéma.', params: [
    { k: 'amount', nom: 'Intensité', min: 0, max: 1, step: 0.01, fmt: pct },
  ] },
];

function syncPlay(btn) {
  if (!btn) return;
  btn.innerHTML = '';
  btn.append(svg(transport.playing ? ICONS.stop : ICONS.play), transport.playing ? 'Arrêter' : 'Écouter');
}

export function openFxConsole() {
  ensureAudio();
  const onTransport = () => syncPlay(document.querySelector('.fx-play'));
  document.addEventListener('transport', onTransport);
  let bypass = false;
  let saving = false;

  const live = () => state.project.fx;
  // Mise à jour pendant un geste : son immédiat, sauvegarde discrète, pas de redessin
  const tweak = fn => {
    fn(live());
    live().preset = 'perso';
    if (!bypass) applyFx(live());
    save();
  };
  const commit = () => update(() => {});

  sheet('Effets', (body, close) => {
    const draw = () => {
      const fx = normalizeFx(live());
      const keepScroll = body.parentElement ? body.parentElement.scrollTop : 0;
      body.innerHTML = '';

      const playBtn = h('button', { class: 'btn small fx-play', onclick: () => { haptic('tap'); if (window.pupitreTogglePlay) window.pupitreTogglePlay(); } });
      syncPlay(playBtn);
      const abBtn = h('button', {
        class: 'btn small ab' + (bypass ? ' on' : ''), 'aria-pressed': bypass ? 'true' : 'false',
        onclick: () => { haptic('select'); bypass = !bypass; applyFx(bypass ? BYPASS : live()); draw(); },
      }, bypass ? 'Sans effets' : 'Avec effets');

      body.append(
        h('p', { class: 'sheet-text' }, 'Les effets habillent tout le projet : écoute, ateliers et export WAV. Le fichier MIDI reste sans effets, à toi de les recréer dans Cubase.'),
        h('div', { class: 'fx-top' }, playBtn, abBtn, h('span', { class: 'fx-current' }, fxName(live()))),
        h('p', { class: 'sheet-label' }, 'Ambiances'),
        h('div', { class: 'fx-presets' },
          FX_PRESETS.map(p => h('button', {
            class: 'fx-preset' + (live().preset === p.id ? ' on' : ''),
            onclick: () => { haptic('select'); bypass = false; update(pr => { pr.fx = presetFx(p.id); }); applyFx(live()); draw(); },
          }, h('b', {}, p.nom), h('span', {}, p.aide))),
          state.settings.userFx.map(u => h('div', { class: 'fx-preset user' + (live().preset === 'u:' + u.name ? ' on' : '') },
            h('button', {
              class: 'fx-user-pick',
              onclick: () => { haptic('select'); bypass = false; update(pr => { pr.fx = { ...normalizeFx(u.fx), preset: 'u:' + u.name }; }); applyFx(live()); draw(); },
            }, h('b', {}, u.name), h('span', {}, 'Mon preset')),
            h('button', {
              class: 'fx-user-del', 'aria-label': 'Supprimer le preset ' + u.name,
              onclick: () => { haptic('tap'); updateSettings(st => { st.userFx = st.userFx.filter(x => x.name !== u.name); }); draw(); },
            }, svg(ICONS.close))))),
      );

      // Enregistrer le réglage actuel comme preset personnel
      if (saving) {
        const input = h('input', { id: 'fx-name', class: 'field', type: 'text', maxlength: '24', placeholder: 'Nom du preset', 'aria-label': 'Nom du preset' });
        const ok = () => {
          const name = input.value.trim();
          if (!name) { toast('Donne un nom à ton preset'); return; }
          const fxCopy = JSON.parse(JSON.stringify(normalizeFx(live())));
          delete fxCopy.preset;
          updateSettings(st => { st.userFx = [{ name, fx: fxCopy }, ...st.userFx.filter(x => x.name !== name)].slice(0, 12); });
          update(pr => { pr.fx.preset = 'u:' + name; });
          saving = false; haptic('success'); toast('Preset « ' + name + ' » enregistré', 'gold'); draw();
        };
        input.addEventListener('keydown', e => { if (e.key === 'Enter') ok(); });
        body.append(h('div', { class: 'row-gap wrap' }, input, h('button', { class: 'btn primary small', onclick: ok }, 'Enregistrer'), h('button', { class: 'btn ghost small', onclick: () => { saving = false; draw(); } }, 'Annuler')));
        setTimeout(() => input.focus(), 50);
      } else {
        body.append(h('button', { class: 'btn ghost small fx-save', onclick: () => { saving = true; draw(); } }, svg(ICONS.plus), 'Enregistrer ce réglage comme preset'));
      }

      body.append(h('button', { class: 'btn small ghost', onclick: () => { close(); openFxAudit(); } }, 'Vérifier les conflits d’effets'));
      body.append(h('p', { class: 'sheet-label' }, 'Réglages'));
      UNITS.forEach(U => {
        const e = fx[U.key];
        const card = h('section', { class: 'fx-unit' + (e.on ? '' : ' off') },
          h('header', { class: 'lc-head' },
            h('div', {}, h('h4', {}, U.nom), h('p', {}, U.aide)),
            h('button', {
              class: 'toggle' + (e.on ? ' on' : ''), role: 'switch', 'aria-checked': e.on ? 'true' : 'false', 'aria-label': 'Activer ' + U.nom,
              onclick: () => { haptic('select'); tweak(f => { f[U.key].on = !f[U.key].on; }); commit(); draw(); },
            }, h('span', {}))));
        U.params.forEach(P => {
          if (P.type === 'sync') {
            card.append(h('div', { class: 'fx-param' },
              h('span', { class: 'fx-label' }, P.nom),
              h('div', { class: 'fx-sync' }, Object.entries(DELAY_SYNC).map(([id, S]) => h('button', {
                class: 'fx-sync-btn' + (e.sync === id ? ' on' : ''),
                onclick: () => { haptic('select'); tweak(f => { f.delay.sync = id; }); commit(); draw(); },
              }, id)))));
            return;
          }
          const isLog = P.type === 'log';
          const id = `fx-${U.key}-${P.k}`;
          const val = h('span', { class: 'fx-val mono' }, P.fmt(e[P.k]));
          const input = h('input', {
            id, type: 'range', class: 'range',
            min: isLog ? 0 : P.min, max: isLog ? 1000 : P.max, step: isLog ? 1 : P.step,
            value: isLog ? fromLog(e[P.k]) : e[P.k], 'aria-label': `${U.nom} : ${P.nom}`,
          });
          input.addEventListener('input', () => {
            const v = isLog ? toLog(+input.value) : +input.value;
            val.textContent = P.fmt(v);
            tweak(f => { f[U.key][P.k] = v; if (!f[U.key].on) { f[U.key].on = true; card.classList.remove('off'); } });
          });
          input.addEventListener('change', commit);
          card.append(h('label', { class: 'fx-param', for: id }, h('span', { class: 'fx-label' }, P.nom), val), input);
          if (P.tip) card.append(h('p', { class: 'fx-tip' }, P.tip));
        });
        body.append(card);
      });
      if (body.parentElement) body.parentElement.scrollTop = keepScroll;
    };
    draw();
  }, {
    onClose: () => { if (bypass) applyFx(live()); document.removeEventListener('transport', onTransport); },
  });
}


