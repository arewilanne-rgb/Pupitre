// Mode économie : sur les appareils modestes, l'interface allège ses animations, ombres et transparences,
// et le moteur audio prend un tampon plus sûr, sans retirer de voix ni de traitement.
// 3.9 : « modeste » se mesure aussi (probeSpeed : rendu audio réel de 48 voix), plus seulement par la mémoire
// et le nombre de cœurs, qui ne disent rien de la vitesse d'un téléphone à 8 cœurs lents.
import { state, updateSettings } from './state.js';
import { setVoiceLimit, setLowPowerAudio, transport, isCapturing } from './audio.js';

// au-delà de ce pourcentage du temps réel pour la mesure, l'appareil est jugé trop juste pour tout faire
export const SLOW_PCT = 16; // ordinateur de développement : environ 4 % ; le morceau de démonstration y prend 18 % du temps réel
const PROBE_V = 1;
export function speedProbe() { const p = state.settings.speedProbe; return p && p.v === PROBE_V ? p : null; }
export function lowPowerAuto() {
  const mem = navigator.deviceMemory || 4, cores = navigator.hardwareConcurrency || 4;
  const p = speedProbe();
  return mem <= 3 || cores <= 4 || !!(p && p.pct > SLOW_PCT);
}
export function isLowPower() {
  const m = state.settings.lowPower || 'auto';
  return m === 'on' || (m === 'auto' && lowPowerAuto());
}
export function applyLowPower() {
  const on = isLowPower();
  document.body.classList.toggle('lowpower', on);
  setVoiceLimit(null); // Qualité et polyphonie conservées.
  setLowPowerAudio(on);
  return on;
}

// Rendu hors ligne (silencieux) d'1 s : 48 voix d'échantillons transposées, filtrées, avec enveloppe,
// comme un tutti d'orchestre. Renvoie le temps de calcul en pourcentage de la durée jouée.
export async function probeSpeed() {
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!OAC) return null;
  const fs = 48000, secs = 1, V = 48;
  const off = new OAC(2, Math.round(fs * secs), fs);
  const buf = off.createBuffer(1, fs, fs), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.sin(i * 0.031) * 0.05 + (Math.random() - 0.5) * 0.01;
  const bus = off.createGain(); bus.gain.value = 0.2; bus.connect(off.destination);
  for (let k = 0; k < V; k++) {
    const s = off.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = 0.8 + k * 0.009;
    const f = off.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2000 + k * 90; f.Q.value = 0.5;
    const g = off.createGain(); const t = k * 0.004;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.4, t + 0.05); g.gain.setTargetAtTime(0.2, t + 0.05, 0.1);
    s.connect(f); f.connect(g); g.connect(bus); s.start(t);
  }
  const t0 = performance.now();
  await off.startRendering();
  return (performance.now() - t0) / (secs * 1000) * 100;
}

// Une fois par version de la mesure, au repos quelques secondes après le démarrage
export function scheduleSpeedProbe(onSlow = () => {}) {
  if (speedProbe()) return;
  const run = async () => {
    // 3.16 : jamais pendant la lecture ou un enregistrement (la mesure partage le fil audio : elle pouvait
    // faire craquer le morceau et se tromper, l'orchestre qui joue la ralentissant). On réessaie plus tard.
    if (transport.playing || isCapturing() || document.hidden) { setTimeout(run, 10000); return; }
    try {
      // deux mesures, la meilleure (la première peut payer le démarrage du moteur)
      const a = await probeSpeed(); if (a == null) return;
      const b = await probeSpeed();
      const pct = Math.round(Math.min(a, b) * 10) / 10;
      const before = isLowPower();
      updateSettings(x => { x.speedProbe = { v: PROBE_V, pct, at: Date.now() }; });
      const after = applyLowPower();
      if (!before && after) onSlow(pct);
    } catch (_) { /* mesure impossible : on garde le réglage habituel */ }
  };
  setTimeout(run, 6000);
}


