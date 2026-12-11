// 3.26.30 : articulations des banques importées. Une banque Decent installe chaque articulation (Legato, Staccato,
// Pizzicato…) comme un instrument à part dans la même banque. track.artMap = { mode de jeu Pupitre : id d'instrument }
// relie les modes de jeu des notes (piano roll, presets, générateurs) à ces instruments : une note « staccato » joue
// l'instrument Staccato de la banque, sur la même piste (même bus, mêmes effets, mêmes réglages).
import { inst, INSTRUMENTS, ART_INFO } from '../instruments.js';

export const MAP_ARTS = ['leg', 'stac', 'spic', 'pizz', 'trem', 'marc', 'accent', 'mute', 'trill'].filter(a => ART_INFO[a]);
const GUESS = { stac: /stacc|stac\b|short|court|détach|detach/i, spic: /spicc|spic\b/i, pizz: /pizz/i, trem: /trem/i, leg: /legato|\bleg\b|slur|lié/i, marc: /marcat|marc\b/i, accent: /accent|sfz|sforz/i, mute: /sord|mute|muted/i, trill: /trill|trille/i };

export function bankSiblings(instId) {
  const I = inst(instId); if (!I?.pack) return [];
  return INSTRUMENTS.filter(x => x.pack === I.pack && x.id !== I.id && !x.missing);
}
export function guessArtMap(instId) {
  const out = {}, sib = bankSiblings(instId);
  for (const a of MAP_ARTS) { const hit = sib.find(x => GUESS[a]?.test(x.nom)); if (hit) out[a] = hit.id; }
  return out;
}
// instrument joué pour une note de cette piste
export function artInstrument(t, art) {
  const id = art && t.artMap ? t.artMap[art] : null;
  if (!id) return t.inst;
  const I = inst(id); return I && !I.missing ? id : t.inst;
}
export const mappedArts = t => Object.keys(t?.artMap || {}).filter(a => t.artMap[a]);


