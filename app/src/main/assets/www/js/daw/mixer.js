// Table de mixage du DAW : une tranche par piste (fader, panoramique, mute, solo, vu-mètre) et le master.
import { h, svg, ICONS, haptic } from '../ui.js';
import { busLevel, masterLevel, setVolume, transport } from '../audio.js';
import { state, update, updateSettings, save } from '../state.js';
import { inst } from '../instruments.js';
import { syncBuses } from './engine.js';
import { openFxConsole } from '../fxui.js';
import { openFxAudit } from './fx-audit-ui.js';
import { openSendRoom, sendRoomLabel } from './send-room-ui.js';
import { openOrchestraCheck } from './orchestra-ui.js';
import { openTonePanel, presetLabel } from './toneui.js';
import { openFxRackSheet, fxCount } from './fxrackui.js';
import { openAutoMix } from './automixui.js';

const dB = v => (v <= 0.001 ? '−∞' : (20 * Math.log10(v)).toFixed(1).replace('-', '−') + ' dB');

// Fader vertical tactile (0 à 1,25)
function fader(value, onInput, onCommit, label) {
  const MAX = 1.25;
  const track = h('div', { class: 'fader', role: 'slider', tabindex: '0', 'aria-label': label, 'aria-valuemin': '0', 'aria-valuemax': String(MAX), 'aria-valuenow': String(value) });
  const thumb = h('div', { class: 'fader-thumb' });
  const fill = h('div', { class: 'fader-fill' });
  const unity = h('div', { class: 'fader-unity' });
  track.append(fill, unity, thumb);
  const place = v => {
    const p = Math.max(0, Math.min(1, v / MAX));
    thumb.style.bottom = `calc(${p * 100}% - 11px)`;
    fill.style.height = (p * 100) + '%';
    unity.style.bottom = (1 / MAX * 100) + '%';
    track.setAttribute('aria-valuenow', v.toFixed(2));
  };
  place(value);
  let v = value;
  const fromY = e => {
    const r = track.getBoundingClientRect();
    return Math.max(0, Math.min(MAX, (1 - (e.clientY - r.top) / r.height) * MAX));
  };
  track.addEventListener('pointerdown', e => {
    e.preventDefault();
    try { track.setPointerCapture(e.pointerId); } catch (_) { /* ok */ }
    v = fromY(e); place(v); onInput(v);
    const move = ev => { v = fromY(ev); if (Math.abs(v - 1) < 0.03) v = 1; place(v); onInput(v); };
    const up = () => { track.removeEventListener('pointermove', move); track.removeEventListener('pointerup', up); track.removeEventListener('pointercancel', up); onCommit(v); };
    track.addEventListener('pointermove', move);
    track.addEventListener('pointerup', up);
    track.addEventListener('pointercancel', up);
  });
  track.addEventListener('keydown', e => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { v = Math.max(0, Math.min(MAX, v + (e.key === 'ArrowUp' ? 0.05 : -0.05))); place(v); onInput(v); onCommit(v); }
  });
  track.set = place;
  return track;
}

export function mixerPanel({ onSelect } = {}) {
  const el = h('div', { class: 'mixer' });
  const meters = [];
  let raf = 0;
  const draw = () => {
    const song = state.project.song;
    el.innerHTML = '';
    meters.length = 0;
    song.tracks.forEach(t => {
      const I = inst(t.inst);
      const val = h('span', { class: 'mx-db mono' }, dB(t.vol));
      const meter = h('div', { class: 'mx-meter' }, h('span'));
      meters.push({ id: t.id, el: meter.firstChild });
      const live = t;
      el.append(h('section', { class: 'strip' + (t.mute ? ' muted' : '') + (t.solo ? ' solo' : ''), style: { '--tc': t.color } },
        h('button', { class: 'mx-name', onclick: () => onSelect && onSelect(t.id) }, h('b', {}, t.name), h('small', {}, t.type==='audio'?'Audio':I ? I.nom : '')),
        t.type !== 'audio' ? h('button', { class: 'mx-amb' + (presetLabel(t) ? ' on' : ''), title: 'Ambiance du son', onclick: () => openTonePanel(t.id, { onChange: () => draw() }) }, presetLabel(t) || 'Ambiance') : h('span', { class: 'mx-amb off' }, ''),
        h('button', { class: 'mx-amb mx-fxb' + (fxCount(t) ? ' on' : ''), title: 'Effets de la piste', onclick: () => openFxRackSheet({ trackId: t.id }) }, fxCount(t) ? `FX ${fxCount(t)}` : '+ FX'),
        h('div', { class: 'mx-pan' },
          h('input', {
            type: 'range', min: '-1', max: '1', step: '0.05', value: t.pan || 0, class: 'range', id: 'pan-' + t.id, 'aria-label': 'Panoramique ' + t.name,
            oninput: e => { e.target.nextSibling.textContent = panLabel(+e.target.value); syncBuses({ ...state.project.song, tracks: state.project.song.tracks.map(x => x.id === t.id ? { ...x, pan: +e.target.value } : x) }); },
            onchange: e => { const v = +e.target.value; update(pr => { const x = pr.song.tracks.find(y => y.id === t.id); if (x) x.pan = v; }); },
          }),
          h('span', { class: 'mx-panval mono' }, panLabel(t.pan || 0))),
        h('div', { class: 'mx-body' },
          fader(t.vol, v => { val.textContent = dB(v); syncBuses({ ...state.project.song, tracks: state.project.song.tracks.map(x => x.id === t.id ? { ...x, vol: v } : x) }); }, v => update(pr => { const x = pr.song.tracks.find(y => y.id === t.id); if (x) x.vol = Math.round(v * 100) / 100; }), 'Volume ' + t.name),
          meter),
        val,
        h('div', { class: 'mx-ms' },
          h('button', { class: 'mix-btn' + (t.mute ? ' on' : ''), 'aria-pressed': t.mute ? 'true' : 'false', 'aria-label': 'Couper ' + t.name, onclick: () => { haptic('tap'); update(pr => { const x = pr.song.tracks.find(y => y.id === t.id); x.mute = !x.mute; }); } }, 'M'),
          h('button', { class: 'mix-btn' + (t.solo ? ' on solo' : ''), 'aria-pressed': t.solo ? 'true' : 'false', 'aria-label': 'Solo ' + t.name, onclick: () => { haptic('tap'); update(pr => { const x = pr.song.tracks.find(y => y.id === t.id); x.solo = !x.solo; }); } }, 'S'))));
    });
    // tranche master
    const mval = h('span', { class: 'mx-db mono' }, dB(state.settings.volume));
    const mmeter = h('div', { class: 'mx-meter' }, h('span'));
    meters.push({ id: '__master', el: mmeter.firstChild });
    el.append(h('section', { class: 'strip master' },
      h('div', { class: 'mx-name' }, h('b', {}, 'Master'), h('small', {}, 'Sortie')),
      h('button', { class: 'btn small mx-fx mx-auto', title: 'Volumes, panoramiques et espace réglés d\'après le rôle de chaque piste', onclick: () => openAutoMix({ onApplied: () => draw() }) }, svg(ICONS.wand), 'Mixage auto'),
      h('button', { class: 'btn small mx-fx', onclick: () => openFxConsole() }, svg(ICONS.fx), 'Effets'),
      h('button', { class: 'btn small', onclick: () => openFxAudit() }, 'Vérifier les effets'),
      h('button', { class: 'btn small', title: 'Registres, bas-médium encombré, mélodie couverte, tessitures', onclick: () => openOrchestraCheck() }, 'Orchestration'),
      h('button', { class: 'btn small' + (state.project.song.sendRoom ? ' on' : ''), title: 'Salle de réverbération partagée par toutes les pistes', onclick: () => openSendRoom(() => draw()) }, 'Salle : ' + sendRoomLabel(state.project.song)),
      h('button', { class: 'mx-amb mx-fxb' + (((state.project.song.masterFx || []).filter(f => f.on !== false).length) ? ' on' : ''), onclick: () => openFxRackSheet({}) }, (state.project.song.masterFx || []).length ? `Inserts (${(state.project.song.masterFx || []).length})` : '+ Inserts'),
      h('button', { class: 'mx-amb mx-fxb mx-mst' + (((state.project.song.mastering || {}).fx || []).length && (state.project.song.mastering || {}).on !== false ? ' on' : ''), title: 'Mastering : volume final, couleur et largeur du morceau', onclick: () => window.pupitreOpenMastering && window.pupitreOpenMastering() }, ((state.project.song.mastering || {}).fx || []).length ? 'Mastering ✓' : '+ Mastering'),
      h('div', { class: 'mx-body' },
        fader(state.settings.volume, v => { setVolume(v); mval.textContent = dB(v); }, v => updateSettings(x => { x.volume = Math.round(v * 100) / 100; }), 'Volume général'),
        mmeter),
      mval));
  };
  // vu-mètres : échelle verticale (transform, sans recalcul de mise en page), 30 images/s en lecture,
  // remis à zéro puis en veille à l'arrêt
  let last = 0, idle = false, idleT = 0;
  const tick = now => {
    const playing = transport.playing;
    if (playing || !idle) {
      if (playing && now - last < 33) { raf = requestAnimationFrame(tick); return; }
      last = now;
      meters.forEach(m => {
        const lv = playing ? (m.id === '__master' ? masterLevel() : busLevel(m.id)) : 0;
        const k = Math.min(1, Math.max(0, (20 * Math.log10(Math.max(lv, 1e-4)) + 48) / 48));
        const key = Math.round(k * 200);
        if (m.k !== key) { m.k = key; m.el.style.transform = `scaleY(${key / 200})`; }
        const hot = lv > 0.9;
        if (m.hot !== hot) { m.hot = hot; m.el.classList.toggle('hot', hot); }
      });
      idle = !playing;
    }
    if (playing) raf = requestAnimationFrame(tick);
    else idleT = setTimeout(() => { raf = requestAnimationFrame(tick); }, 250);
  };
  const wake = () => { idle = false; clearTimeout(idleT); cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); };
  document.addEventListener('transport', wake);
  draw();
  raf = requestAnimationFrame(tick);
  el.refresh = () => { draw(); wake(); };
  el.destroy = () => { cancelAnimationFrame(raf); clearTimeout(idleT); document.removeEventListener('transport', wake); };
  return el;
}

function panLabel(p) {
  if (Math.abs(p) < 0.04) return 'C';
  return (p < 0 ? 'G ' : 'D ') + Math.round(Math.abs(p) * 100);
}


