import {performanceOn,strength} from './performance.js';
// 3.19.0 : salles des ambiances. Jusqu'en 3.18, toutes les ambiances envoyaient leur son dans la même salle (3,2 s)
// et le même écho : « Horreur », « Rêve » et « Héroïque » jouaient dans la même pièce, seuls le dosage et
// l'égaliseur changeaient. Chaque ambiance a maintenant sa salle, partagée par toutes les pistes qui l'utilisent
// (une seule convolution par salle, créée au premier envoi). Réponses impulsionnelles calculées (fx.js,
// computeSpaceIR) : durée de réverbération rt (s), clarté tone (0 sombre à 1 brillant), premières réflexions er
// ('room' pièce, 'hall' salle, 'none' plaque ou brume diffuse, 'flutter' écho flottant d'un tunnel, 'slap' échos
// distincts d'un canyon), largeur width (1 = stéréo pleine), pré-délai pre (ms), résonances métalliques metal.
// Toutes les salles ont la même énergie que la salle commune : un même dosage donne le même volume de salle (level :
// correction mesurée sur une note de violons, énergie de la réverbération seule).
export const SPACES = {
  commune: { nom: 'Salle de concert', kind: 'commune', rt: 3.2 },
  chambre: { nom: 'Petite pièce boisée', rt: 0.7, tone: 0.42, er: 'room', pre: 3, level: 1.33 },
  studio: { nom: 'Studio serré', rt: 1.4, tone: 0.85, er: 'room', pre: 6, level: 1.3 },
  cour: { nom: 'Cour intérieure', rt: 1.6, tone: 0.6, er: 'room', pre: 30, level: 1.26 },
  cabine: { nom: 'Vieux cinéma', rt: 1.0, tone: 0.3, er: 'room', pre: 8, width: 0.15, level: 1.15 },
  canyon: { nom: 'Canyon', rt: 1.7, tone: 0.5, er: 'slap', pre: 8, level: 0.85 },
  pavillon: { nom: 'Pavillon de palais', rt: 2.2, tone: 0.74, er: 'hall', pre: 26, level: 1.36 },
  plaque: { nom: 'Plaque métallique', rt: 2.3, tone: 0.82, er: 'none', pre: 0, metal: true, level: 1.43 },
  scene: { nom: 'Grande scène', rt: 2.6, tone: 0.72, er: 'hall', pre: 22, level: 1.27 },
  chaude: { nom: 'Salle chaude', rt: 3.0, tone: 0.32, er: 'hall', pre: 46, level: 1.11 },
  cristal: { nom: 'Salle de cristal', rt: 3.4, tone: 0.92, er: 'none', pre: 16, level: 1.58 },
  grotte: { nom: 'Grotte', rt: 3.6, tone: 0.34, er: 'flutter', pre: 24, flutter: 0.047, level: 1.03 },
  caveau: { nom: 'Caveau', rt: 3.8, tone: 0.2, er: 'room', pre: 18, level: 1.1 },
  brume: { nom: 'Brume lointaine', rt: 4.0, tone: 0.26, er: 'none', pre: 72, level: 1.07 },
  tunnel: { nom: 'Tunnel', rt: 4.6, tone: 0.16, er: 'flutter', pre: 26, flutter: 0.031, level: 0.86 },
  cathedrale: { nom: 'Cathédrale', rt: 6.2, tone: 0.42, er: 'hall', pre: 34, level: 1.01 },
  halo: { nom: 'Halo scintillant', kind: 'shimmer', rt: 6, shimmer: 0.5, pre: 45, level: 0.94 },
};
// Au-delà de ce nombre de salles en même temps, les suivantes passent dans la salle commune (calcul borné)
export const MAX_SPACES = 5;
// En lecture (tablette), chaque salle coûte une convolution en direct (mesuré hors ligne : ~16 % du temps réel par salle sur
// l'ordinateur de test) : trois salles propres au plus ; l'export garde les cinq. Les salles qu'aucune piste n'utilise plus
// sont libérées (audio.js, pruneSpaces) : en essayant les ambiances une à une, elles ne s'accumulent pas.
export const MAX_SPACES_LIVE = 3;
export const spaceOf = id => (id && SPACES[id]) || null;
export function spaceLabel(id) {
  const s = spaceOf(id);
  if (!s) return '';
  return s.nom.toLowerCase() + ' ' + String(s.rt).replace('.', ',') + ' s';
}

// ---------- Scène orchestrale (3.16, déplacé ici en 3.19.0 pour les plans d'ambiance) ----------
// Profondeur de chaque famille (0 tout devant, 1 au fond) et zones de la scène (devant, milieu, fond : audio.js)
export const STAGE_DEPTH = { cordes: 0.12, pincees: 0.3, claviers: 0.3, bois: 0.42, cuivres: 0.68, voix: 0.72, percu: 0.82, epique: 0.5, monde: 0.3, rares: 0.3, synthe: 0 };
export function stageDepthFor(I) {
  if (!I || I.hybrid || (I.pack&&!performanceOn())) return 0;
  let d = STAGE_DEPTH[I.fam] ?? 0;
  if (I.id === 'cor') d = 0.6; // les cors sont devant les autres cuivres
  if (I.id === 'timp') d = 0.86;
  if (I.kit) d = 0.3; // batterie de groupe : devant, comme sur scène
  return performanceOn()?d*(.65+strength('depth')*.65):d;
}
export const STAGE_ZONE_DEPTHS = [0.1, 0.45, 0.85];
// part de chaque zone pour une profondeur (entre deux zones voisines)
export function stageZoneWeights(d) {
  const Z = STAGE_ZONE_DEPTHS;
  if (d <= Z[0]) return [[0, 1]];
  for (let i = 1; i < Z.length; i++) if (d <= Z[i]) { const x = (d - Z[i - 1]) / (Z[i] - Z[i - 1]); return [[i - 1, 1 - x], [i, x]].filter(([, w]) => w > 0.02); }
  return [[Z.length - 1, 1]];
}


