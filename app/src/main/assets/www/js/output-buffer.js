// 3.26.2 : taille du tampon de sortie demandée au moteur audio de la WebView.
//
// Sur Android, les trois catégories de latencyHint ne donnent PAS le tampon que leur nom laisse croire
// (Chromium, media/base/audio_latency.cc) :
//   - 'interactive' : la rafale matérielle (souvent 192 à 256 trames, ≈ 4 à 5 ms) ;
//   - 'balanced'    : environ 20 ms (2 × 10 ms) ;
//   - 'playback'    : max(rafale, 1024 trames) ≈ 21 ms à 48 kHz.
// Avant la 3.26.2, le mode « Automatique » de la tablette tournait donc avec 4 à 21 ms de marge pour calculer
// tout l'orchestre, ses salles et le mastering : la moindre pointe (bloc FFT d'une salle, ramasse-miettes du
// fil audio, cœur ralenti par la chauffe) dépassait la marge → trou dans le son (grésillement), horloge qui
// prend du retard puis rattrape d'un coup.
// Une durée en secondes est, elle, respectée jusqu'à 8192 trames (≈ 170 ms à 48 kHz) : c'est ce qu'on demande
// sur Android quand on n'a pas besoin de la latence minimale.
export const ANDROID_BUFFER_S = Object.freeze({ auto: 0.1, stable: 0.17 });
export const KEYBOARD_BUFFER_S = 0.032;

export function isAndroidAgent(ua) { return /Android/i.test(String(ua || '')); }

// mode : 'auto' | 'rapide' | 'stable' ; route : 'speaker' | 'wired' | 'bluetooth' | … ;
// android : WebView Android ; tablet : profil Tab S8 Ultra ; lowPower / heavy : mode économie, mastering chargé.
export function chooseLatencyHint({ mode = 'auto', route = 'speaker', android = false, tablet = false, lowPower = false, heavy = false, keyboard = false } = {}) {
  if (mode === 'rapide') return 'interactive';
  // Jeu direct : même réserve demandée en Bluetooth, sans y ajouter 170 ms dans l'application.
  // Le choix explicite Stable reste prioritaire. Le pilote natif peut augmenter ce tampon après un xrun.
  // 3.29.5 : le clavier ne change plus le tampon (voir wantedHint, audio.js) ; « keyboard » est ignoré.
  if (android) return mode === 'stable' || route === 'bluetooth' ? ANDROID_BUFFER_S.stable : ANDROID_BUFFER_S.auto;
  // ordinateur (tests, navigateur de bureau) : comportement des versions précédentes
  if (mode === 'stable' || route === 'bluetooth' || tablet) return 'playback';
  return lowPower || heavy ? 'balanced' : 'interactive';
}

// Tampon « large » : tout ce qui n'est pas la latence minimale
export const isStableHint = hint => hint === 'playback' || typeof hint === 'number' && hint >= .04;

// Avance de programmation supplémentaire : le moteur calcule le son par paquets de la taille du tampon,
// l'horloge audio avance donc par sauts. Les notes doivent être programmées au moins un paquet à l'avance.
export function bufferLookAhead(hint, baseLatency) {
  if (typeof hint !== 'number') return 0;
  const b = Number.isFinite(baseLatency) && baseLatency > 0 ? baseLatency : hint;
  return Math.min(0.25, Math.max(hint, b));
}
// Départ d'une partition : garder deux paquets d'avance évite que le premier groupe de notes arrive
// pendant un saut de l'horloge d'un gros tampon. Le clavier direct n'utilise jamais cette avance.
export const transportStartLead = (hint, baseLatency) => Math.max(.1, 2 * bufferLookAhead(hint, baseLatency) + .01);


