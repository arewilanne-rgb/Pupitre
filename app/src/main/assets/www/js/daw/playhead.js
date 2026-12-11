// Tête de lecture animée par le compositeur (Web Animations) : un trajet linéaire de ~0,6 s vers la position
// à venir, recalé quelques fois par seconde sur l'horloge audio. Le fil principal n'intervient plus à chaque image,
// ce qui soulage beaucoup les téléphones modestes. Sans Web Animations : simple déplacement à chaque recalage.
const AHEAD = 0.6; // secondes

export function playheadAnimator(els) {
  let anims = [];
  const tr = x => `translate3d(${x}px,0,0)`;
  return {
    // x0 : position maintenant (px), x1 : position dans AHEAD secondes (px, ou null si inconnue)
    sync(list) {
      const next = [];
      list.forEach(([el, x0, x1]) => {
        if (x1 === null || x1 < x0 || !el.animate) { el.style.transform = tr(x0); return; }
        try { next.push(el.animate([{ transform: tr(x0) }, { transform: tr(x1) }], { duration: AHEAD * 1000, easing: 'linear', fill: 'forwards' })); }
        catch (_) { el.style.transform = tr(x0); }
        el.style.transform = tr(x0);
      });
      anims.forEach(a => { try { a.cancel(); } catch (_) { /* déjà fini */ } });
      anims = next;
    },
    stop() { anims.forEach(a => { try { a.cancel(); } catch (_) { /* déjà fini */ } }); anims = []; },
  };
}
export const PLAYHEAD_AHEAD = AHEAD;


