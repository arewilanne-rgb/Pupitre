// Feuille « Mastering » : chaîne de fin de morceau (après la console d'effets), mesure du volume en direct,
// presets, mastering automatique et comparaison avec / sans à volume égal.
import { h, svg, ICONS, haptic, toast, sheet, seg } from '../ui.js';
import { state, update, updateSettings } from '../state.js';
import { EFFECTS, defaultParams, MASTER_ORDER } from '../fxrack.js';
import { setMastering, loudnessMeter, transport, setVolume, setFinish } from '../audio.js';
import { uid } from './song.js';
import { rackCard } from './fxrackui.js';
import { TARGETS, MASTER_PRESETS, autoMaster, fmtLufs } from './automaster.js';

let lastReport = null; // résultat du dernier mastering automatique (avant / après), pour la comparaison à volume égal

export function masteringOf(song) { return song.mastering || { on: true, preset: '', target: -14, fx: [] }; }
export function masteringCount(song) { const m = song.mastering; return m && m.on !== false ? (m.fx || []).filter(f => f.on !== false).length : 0; }

// opts : { renderRaw() → Promise<AudioBuffer> (morceau avant mastering), process(buffer, chaîne) → Promise<AudioBuffer>, togglePlay() }
export function openMasteringSheet(opts = {}) {
  let adding = false, busy = false, status = '', equal = false;
  const baseVol = () => (state.settings.volume ?? 0.9);
  const read = () => masteringOf(state.project.song);
  const write = (patch, history = true) => {
    const next = { ...read(), ...patch };
    next.fx = JSON.parse(JSON.stringify(next.fx || []));
    if (!history) { setMastering(next); return; }
    update(pr => { pr.song.mastering = next; });
  };
  const writeFx = (list, history = true) => write({ fx: list }, history);
  // à volume égal : la version masterisée est baissée de l'écart mesuré, pour juger le son et non le volume
  const applyEqual = () => {
    const m = read(), diff = lastReport && Number.isFinite(lastReport.after.lufs - lastReport.before.lufs) ? lastReport.after.lufs - lastReport.before.lufs : 0;
    setVolume(equal && m.on !== false && diff > 0 ? baseVol() * Math.pow(10, -diff / 20) : baseVol());
  };

  let timer = 0, meterEls = null;
  const onTransport = e => {
    if (e.detail && e.detail.playing) loudnessMeter()?.reset();
    if (meterEls) { meterEls.play.innerHTML = ''; meterEls.play.append(svg(transport.playing ? ICONS.stop : ICONS.play), h('span', {}, transport.playing ? 'Arrêter' : 'Écouter')); }
  };
  document.addEventListener('transport', onTransport);

  sheet('Mastering', (body, close) => {
    const meter = () => {
      const val = k => h('div', { class: 'lm-val' }, h('small', {}, k[0]), h('b', { class: 'mono', 'data-k': k[1] }, '–'), h('span', {}, k[2]));
      const gauge = h('div', { class: 'lm-gauge' }, h('span', { class: 'lm-fill' }), h('span', { class: 'lm-target' }));
      const play = h('button', { class: 'btn small', onclick: () => { haptic('tap'); opts.togglePlay && opts.togglePlay(); } }, svg(transport.playing ? ICONS.stop : ICONS.play), h('span', {}, transport.playing ? 'Arrêter' : 'Écouter'));
      const box = h('div', { class: 'lm' },
        h('div', { class: 'lm-row' }, val(['Momentané', 'm', 'LUFS']), val(['Court terme', 's', 'LUFS']), val(['Intégré', 'i', 'LUFS']), val(['Crête', 'p', 'dB'])),
        gauge,
        h('div', { class: 'lm-foot' }, play, h('span', { class: 'fine lm-hint' }, 'Mesure avant adaptation des haut-parleurs ; le mastering est repris dans l’export.')));
      meterEls = { box, gauge, play };
      return box;
    };
    const tick = () => {
      const L = loudnessMeter();
      if (!L || !meterEls || !meterEls.box.isConnected) return;
      const r = L.read(), t = read().target ?? -14;
      const set = (k, v, bad) => { const el = meterEls.box.querySelector(`[data-k="${k}"]`); if (el) { el.textContent = fmtLufs(v); el.classList.toggle('bad', !!bad); } };
      set('m', r.momentary); set('s', r.short); set('i', r.integrated); set('p', r.peak > -100 ? r.peak : -Infinity, r.peak > -0.9);
      const pos = v => Math.max(0, Math.min(100, (v + 36) / 30 * 100)); // échelle −36 … −6 LUFS
      meterEls.gauge.firstChild.style.width = (Number.isFinite(r.short) ? pos(r.short) : 0) + '%';
      meterEls.gauge.firstChild.classList.toggle('over', Number.isFinite(r.short) && r.short > t + 1);
      meterEls.gauge.lastChild.style.left = pos(t) + '%';
    };
    timer = setInterval(tick, 150);

    const draw = () => {
      body.innerHTML = '';
      const m = read(), list = m.fx || [];
      body.append(...[
        h('p', { class: 'sheet-text' }, 'Le mastering est la dernière étape : il donne au morceau entier son volume final, sa couleur et sa largeur. L’équilibre perçu dépend aussi des enceintes et de la pièce ; augmenter le mastering ne garantit pas plus de détail sur la tablette.'),
        !list.some(f => f.on !== false) || m.on === false ? h('div', { class: 'mst-finish' },
          h('button', { class: 'rg-toggle' + (state.settings.finish !== false ? ' on' : ''), 'aria-pressed': String(state.settings.finish !== false), onclick: () => { const v = state.settings.finish === false; updateSettings(x => { x.finish = v; }); setFinish(v); draw(); } }, h('span', { class: 'rg-box' }), 'Finition automatique'),
          h('span', { class: 'fine' }, state.settings.playbackFidelity!==false?'Contournée tant que l’écoute fidèle est activée.':state.settings.finish !== false ? 'Active tant que le mastering est vide : égaliseur doux, légère colle, volume amené vers −14 LUFS, limiteur propre.' : 'Désactivée : le morceau sort tel quel.')) : null,
        meter(),
        h('div', { class: 'row-gap mst-ab' },
          seg([{ value: true, label: 'Avec mastering' }, { value: false, label: 'Sans' }], m.on !== false, v => { write({ on: v }); applyEqual(); draw(); }, 'tiny'),
          lastReport ? h('label', { class: 'check-row' }, h('input', { type: 'checkbox', checked: equal ? true : null, onchange: e => { equal = e.target.checked; applyEqual(); } }), h('span', {}, 'À volume égal')) : null),
        h('p', { class: 'sheet-label' }, 'Volume visé'),
        seg(TARGETS.map(t => ({ value: t.value, label: t.label })), m.target ?? -14, v => { write({ target: v }); draw(); }),
        h('p', { class: 'fine' }, (TARGETS.find(t => t.value === (m.target ?? -14)) || TARGETS[0]).aide),
        h('button', { class: 'btn primary mst-auto' + (busy ? ' loading' : ''), disabled: busy ? true : null, onclick: runAuto }, svg(ICONS.wand), busy ? (status || 'Analyse…') : 'Mastering automatique'),
        lastReport ? report(lastReport) : null,
        h('p', { class: 'sheet-label' }, 'Presets'),
        h('div', { class: 'fx-add-grid' }, MASTER_PRESETS.map(p => h('button', {
          class: 'fx-add recipe' + (m.preset === p.id ? ' on' : ''),
          onclick: () => { haptic('select'); write({ on: true, preset: p.id, fx: p.chain() }); lastReport = null; equal = false; applyEqual(); toast(`Preset « ${p.nom} »`, 'gold'); draw(); },
        }, h('b', {}, p.nom), h('small', {}, p.aide)))),
        h('p', { class: 'sheet-label' }, list.length ? `Chaîne de mastering (${list.length} module${list.length > 1 ? 's' : ''})` : 'Chaîne de mastering')].filter(Boolean));
      if (!list.length && !adding) body.append(h('p', { class: 'fine' }, 'Aucun module : choisis un preset, lance le mastering automatique ou ajoute des modules un par un.'));
      list.forEach((fx, i) => body.append(rackCard(list, fx, i, (l, hist = true) => writeFx(l, hist), draw)));
      if (adding) {
        const add = type => { haptic('select'); adding = false; const l = list.concat([{ id: uid('fx'), type, on: true, params: defaultParams(type) }]); writeFx(sortMaster(l, type)); draw(); };
        body.append(h('p', { class: 'mini-label' }, 'Modules de mastering'),
          h('div', { class: 'fx-add-grid' }, MASTER_ORDER.map(t => h('button', { class: 'fx-add', onclick: () => add(t) }, h('b', {}, EFFECTS[t].nom), h('small', {}, EFFECTS[t].aide)))),
          h('p', { class: 'mini-label' }, 'Autres effets'),
          h('div', { class: 'fx-add-grid' }, Object.keys(EFFECTS).filter(t => !EFFECTS[t].master).map(t => h('button', { class: 'fx-add', onclick: () => add(t) }, h('b', {}, EFFECTS[t].nom), h('small', {}, EFFECTS[t].aide)))),
          h('div', { class: 'row-end' }, h('button', { class: 'btn ghost', onclick: () => { adding = false; draw(); } }, 'Annuler')));
      } else {
        body.append(h('div', { class: 'row-end' },
          list.length ? h('button', { class: 'btn ghost', onclick: () => { write({ fx: [], preset: '' }); lastReport = null; equal = false; applyEqual(); draw(); toast('Mastering retiré'); } }, 'Tout retirer') : null,
          h('button', { class: 'btn', onclick: () => { adding = true; draw(); } }, svg(ICONS.plus), 'Ajouter un module')));
      }
      body.append(h('p', { class: 'fine' }, 'L\'export WAV du morceau passe par le mastering. L\'export piste par piste (pour Cubase) ne le passe pas : tu masteriseras là-bas.'));
    };

    const report = r => h('div', { class: 'mst-report' },
      h('div', {}, h('small', {}, 'Avant'), h('b', { class: 'mono' }, fmtLufs(r.before.lufs) + ' LUFS'), h('span', { class: 'mono' }, 'crête ' + fmtLufs(r.before.truePeak) + ' dB')),
      h('span', { class: 'mst-arrow' }, '→'),
      h('div', {}, h('small', {}, 'Après'), h('b', { class: 'mono' }, fmtLufs(r.after.lufs) + ' LUFS'), h('span', { class: 'mono' }, 'crête ' + fmtLufs(r.after.truePeak) + ' dB')),
      r.note ? h('p', { class: 'fine' }, r.note) : null);

    async function runAuto() {
      if (busy || !opts.renderRaw) return;
      busy = true; status = 'Analyse…'; draw();
      try {
        const target = read().target ?? -14;
        const res = await autoMaster(opts.renderRaw, opts.process, target, s => { status = s; const b = body.querySelector('.mst-auto'); if (b) b.lastChild.textContent = s; });
        const lim = res.chain.find(f => f.type === 'mlimit');
        res.note = res.capped ? `Pour rester propre (sans grésillement ni son écrasé), le volume s'arrête à ${fmtLufs(res.after.lufs)} LUFS : ton morceau a de grands écarts de nuances. Monte le volume du téléphone, ou rapproche les nuances dans le mixage pour aller plus fort.`
          : lim && lim.params.gain >= 12 ? 'Le limiteur travaille beaucoup pour atteindre ce volume : si tu entends le son « pomper » ou s\'écraser, choisis « Nuancé ».'
          : res.before.lufs > target + 1 ? 'Ton morceau était déjà plus fort que la cible : le mastering l\'a un peu baissé et a surtout soigné l\'équilibre.' : '';
        lastReport = res;
        write({ on: true, preset: 'auto', target, fx: res.chain });
        haptic('success');
        toast(`Mastering appliqué : ${fmtLufs(res.after.lufs)} LUFS`, 'gold');
      } catch (e) { toast(e.message || 'Analyse impossible sur cet appareil'); }
      busy = false; status = ''; draw();
    }
    draw();
  }, { onClose: () => { clearInterval(timer); document.removeEventListener('transport', onTransport); equal = false; setVolume(baseVol()); } });
}

// Range un module ajouté à sa place conseillée (le limiteur reste en dernier)
function sortMaster(list, added) {
  if (!MASTER_ORDER.includes(added)) return list;
  const rank = f => { const i = MASTER_ORDER.indexOf(f.type); return i < 0 ? 3.5 : i; };
  const last = list[list.length - 1];
  const rest = list.slice(0, -1);
  let at = rest.findIndex(f => rank(f) > rank(last));
  if (at < 0) at = rest.length;
  rest.splice(at, 0, last);
  return rest;
}


