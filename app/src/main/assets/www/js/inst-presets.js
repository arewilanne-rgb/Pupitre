// 3.26.15 : préréglages des boutons d'instruments importés (Decent Sampler). Un préréglage fixe la position (0…1)
// de chaque bouton, repérés par leur nom dans le preset d'origine : ils restent valables après une réinstallation.
// Les préréglages enregistrés par l'utilisateur sont gardés dans les réglages, par jeu de boutons.
import { bowedPresetEntries } from './bowed-presets.js';
const sec = s => (s - 0.05) / 9.95; // Spellsinger : Attack/Release de 0,05 à 10 s
const LIBRARY = [
  { match: ['Drones', 'Sustains', 'One Shots', 'Attack', 'Release', 'Wicked · CC1'], presets: [
    { name: 'Voix claire', text: 'Sans la couche Wicked, attaque nette, extinction de 3 s.', v: { 'Wicked · CC1': 0, Attack: sec(0.25), Release: sec(3) } },
    { name: 'Clair-obscur', text: 'Wicked à moitié : la voix garde un voile sombre.', v: { 'Wicked · CC1': 0.45 } },
    { name: 'Nappe lente', text: 'Montée de 3 s, extinction de 8,5 s, aigus frappés en retrait : un tapis pour les accords tenus.', v: { Attack: sec(3), Release: sec(8.5), 'One Shots': 0.5 } },
    { name: 'Incantation détachée', text: 'Attaque immédiate, extinction d’1 s : pour des phrases rythmées.', v: { Attack: 0, Release: sec(1), Drones: 0.6 } },
    { name: 'Bourdon profond', text: 'Graves en avant, médium et aigus en retrait, longue extinction.', v: { Drones: 1, Sustains: 0.55, 'One Shots': 0.4, Release: sec(8) } },
    { name: 'Murmure lointain', text: 'Tout plus doux, un peu de Wicked, entrée progressive.', v: { Drones: 0.5, Sustains: 0.5, 'One Shots': 0.4, 'Wicked · CC1': 0.25, Attack: sec(1.25), Release: sec(7) } },
    // 3.28.1 : préréglages « scène » (✦) : les boutons de la banque et des effets de piste, pour des caractères
    // vraiment différents. Les effets ajoutés portent un identifiant « ip_ » : ils sont remplacés d'un préréglage à
    // l'autre et retirés par « Origine » ; les effets que tu as posés toi-même ne sont jamais touchés.
    { name: 'Cathédrale', text: 'La voix pure sous une voûte immense : entrée en 0,8 s, extinction de 9 s, réverbération infinie. Pour un moment sacré.', v: { 'Wicked · CC1': 0, Attack: sec(0.8), Release: sec(9) }, fx: [['abyss', 'cathedrale', { mix: 0.32 }]] },
    { name: 'Chœur fantôme', text: 'Wicked presque à fond, montée de 2 s, halo scintillant une octave au-dessus : une présence qui n’est pas tout à fait humaine.', v: { 'Wicked · CC1': 0.85, Attack: sec(2), Release: sec(7), 'One Shots': 0.5 }, fx: [['shimmer', 'sky', { mix: 0.34 }]] },
    { name: 'Sous la crypte', text: 'Bourdons en avant, tout est assourdi et noyé dans une abysse : le rituel entendu à travers la pierre.', v: { Drones: 1, Sustains: 0.45, 'One Shots': 0.25, 'Wicked · CC1': 0.6, Attack: sec(1.5), Release: sec(8) }, fx: [['eq', null, { high: -9, himid: -4, low: 2 }], ['abyss', 'abysse', { mix: 0.4 }]] },
    { name: 'Écho de cérémonie', text: 'Notes nettes et courtes que l’écho répète en s’éloignant : appels et réponses dans une grande salle.', v: { 'Wicked · CC1': 0.15, Attack: 0, Release: sec(1.2), Drones: 0.55 }, fx: [['studiodelay', 'choir-halo', {}]] },
    { name: 'Litanie pulsée', text: 'La voix tenue est hachée en croches au tempo du morceau : un ostinato vocal de bande-annonce.', v: { 'Wicked · CC1': 0.35, Attack: 0, Release: sec(0.6), Sustains: 1, 'One Shots': 0.3 }, fx: [['gate', 'pulse', { depth: 0.85 }], ['studiodelay', 'epic-ostinato', { mix: 0.14 }]] },
    { name: 'Galop des sorcières', text: 'Même principe en rythme de galop, Wicked bien présent : tension et poursuite.', v: { 'Wicked · CC1': 0.7, Attack: 0, Release: sec(0.5) }, fx: [['gate', 'gallop', {}]] },
    { name: 'Vieil enregistrement', text: 'Bande usée, pleurage et écho de bande : une incantation retrouvée sur une cassette.', v: { 'Wicked · CC1': 0.3, Attack: sec(0.3), Release: sec(4) }, fx: [['tape', 'vintage', {}], ['echo', 'nostalgia', { mix: 0.22 }], ['eq', null, { cut: 140, high: -5 }]] },
    { name: 'Voix qui tourne', text: 'La voix se déplace lentement d’un côté à l’autre et son timbre respire : hypnotique, pour une transe.', v: { 'Wicked · CC1': 0.45, Attack: sec(1), Release: sec(6) }, fx: [['autopan', 'slow', { depth: 0.55 }], ['autofilter', 'slow', {}], ['abyss', 'brume', { mix: 0.22 }]] },
    { name: 'Trou noir', text: 'Extinction interminable dans un espace sans fond : chaque note laisse une traîne d’une minute. À jouer très lentement.', v: { 'Wicked · CC1': 0.5, Attack: sec(3), Release: sec(10), 'One Shots': 0.35 }, fx: [['abyss', 'trounoir', { mix: 0.5 }]] },
    { name: 'Chant de près', text: 'Sec, immédiat, sans Wicked ni aucun effet : la chanteuse à un mètre. À placer dans ta propre salle.', v: { 'Wicked · CC1': 0, Attack: 0, Release: sec(0.8), Drones: 0.7 }, fx: [] },
    { name: 'Appel dans la brume', text: 'Les aigus frappés seuls en avant, lointains, avec un écho de cor : un cri porté par le vent.', v: { Drones: 0.25, Sustains: 0.4, 'One Shots': 1, 'Wicked · CC1': 0.2, Release: sec(5) }, fx: [['studiodelay', 'horn-call', {}], ['abyss', 'brume', { mix: 0.3 }]] },
    { name: 'Possession', text: 'Wicked à fond, saturé et élargi, attaque immédiate : la voix déformée du climax d’horreur.', v: { 'Wicked · CC1': 1, Attack: 0, Release: sec(2.5), Drones: 1 }, fx: [['drive', 'grit', { mix: 0.45 }], ['chorus', 'wide', { mix: 0.25 }], ['abyss', 'tunnel', { mix: 0.25 }]] },
  ] },
  // Epharus (Venus Theory × Neutral Labs) : positions des boutons, 0…1 sur leur course
  { match: ['Mélange des couches · CC1', 'Filtre · CC2', 'Ouverture du filtre'], presets: [
    { name: 'Brume lente', text: 'Le son s’ouvre très lentement, comme un brouillard qui se lève.', v: { 'Filtre · CC2': 0.4, 'Ouverture du filtre': 0.5, 'Attaque du filtre': 8 / 15, Attaque: 0.6 } },
    { name: 'Ouverture totale', text: 'Le filtre s’ouvre en grand en 3 s : montée lumineuse.', v: { 'Filtre · CC2': 0.6, 'Ouverture du filtre': 1, 'Attaque du filtre': 0.2 } },
    { name: 'Sombre fermé', text: 'Filtre presque fermé, très peu d’ouverture : grondement sourd.', v: { 'Filtre · CC2': 0.35, 'Ouverture du filtre': 0.15, Résonance: 0.1 } },
    { name: 'Résonant', text: 'Résonance marquée : le filtre « chante » en s’ouvrant.', v: { 'Filtre · CC2': 0.45, 'Ouverture du filtre': 0.6, Résonance: 0.6 } },
    { name: 'Pulsation courte', text: 'Attaque immédiate, notes courtes qui claquent puis s’éteignent : pour des motifs rythmés.', v: { Attaque: 0.005, Déclin: 0.1, Maintien: 0.2, Relâchement: 0.05, 'Attaque du filtre': 0.003, 'Déclin du filtre': 0.064, 'Maintien du filtre': 0.1, 'Ouverture du filtre': 0.8 } },
    { name: 'Seconde couche', text: 'Fait entendre la deuxième couche du preset (molette à fond).', v: { 'Mélange des couches · CC1': 1 } },
  ] },
  // Strands (Venus Theory) : Attaque 0,2…10 s, Relâchement 0,1…3 s
  { match: ['Filtre selon la vélocité', 'Filtre', 'Attaque du filtre'], presets: [
    { name: 'Crescendo lent', text: 'Le violoncelle entre en 6 s et s’éteint en 2,5 s : nappe émotive.', v: { Attaque: (6 - 0.2) / 9.8, Relâchement: (2.5 - 0.1) / 2.9 } },
    { name: 'Jeu immédiat', text: 'Attaque la plus courte, extinction de 0,6 s : pour jouer des lignes.', v: { Attaque: 0, Relâchement: (0.6 - 0.1) / 2.9 } },
    { name: 'Feutré, sombre', text: 'Filtre vers 3 kHz : un violoncelle lointain, voilé.', v: { Filtre: 0.62, Résonance: 0 } },
    { name: 'Souffle qui s’ouvre', text: 'Le timbre part sourd et s’éclaircit en 4 s.', v: { Filtre: 0.5, 'Ouverture du filtre': 0.5, 'Attaque du filtre': 4 / 15, 'Maintien du filtre': 0.6 } },
    { name: 'Timbre égal', text: 'Le toucher ne change plus que le volume, pas la brillance.', v: { 'Filtre selon la vélocité': 0 } },
    // 3.26.31 : l'écho calé sur le tempo de la banque est rejoué (réinstaller Strands pour en profiter)
    { name: 'Écho de film', text: 'Entrée d’1 s, écho à la noire bien présent : le son des démos de Strands.', v: { Attaque: (1 - 0.2) / 9.8, Relâchement: (1.5 - 0.1) / 2.9, Écho: 0.6 } },
    { name: 'Sec et proche', text: 'Sans écho, attaque courte : à mélanger avec tes propres salles.', v: { Attaque: 0.02, Écho: 0 } },
  ] },
  // Fragile Violins (LØ) : la « lune » est la nuance (CC1) : volume et brillance ensemble
  { match: ['Nuance (lune) · CC1'], presets: [
    { name: 'Pianissimo', text: 'Très doux et voilé.', v: { 'Nuance (lune) · CC1': 0.3 } },
    { name: 'Mezzo', text: 'Nuance moyenne.', v: { 'Nuance (lune) · CC1': 0.55 } },
    { name: 'Forte', text: 'Plein et brillant.', v: { 'Nuance (lune) · CC1': 0.95 } },
  ] },
  // 12 String Acoustic (Pianobook) : couches de jeu à doser
  { match: ['Finger Style', 'Tremolo', 'E-bow', 'Sub V-Bow'], presets: [
    { name: 'Aux doigts', text: 'La guitare 12 cordes jouée aux doigts, seule.', v: { 'Finger Style': 1, Tremolo: 0, 'E-bow': 0 } },
    { name: 'Trémolo', text: 'Cordes frottées en trémolo, pour une tension.', v: { 'Finger Style': 0, Tremolo: 0.9 } },
    { name: 'Nappe E-bow', text: 'Son tenu à l’E-bow, entrée en 2 s : nappe de film.', v: { 'Finger Style': 0, 'E-bow': 1, Attaque: 0.2 } },
    { name: 'Archet et doigts', text: 'Attaque aux doigts, archet aigu qui prolonge.', v: { 'Finger Style': 0.7, 'High V-Bow': 0.5, 'Low V-Bow': 0.4 } },
    { name: 'Ambient', text: 'Doigts, E-bow et archet aigu mêlés, grande salle.', v: { 'Finger Style': 0.5, 'E-bow': 0.5, 'High V-Bow': 0.4, Réverbération: 0.45 } },
  ] },
  { match: ['Close Mic', 'Mid-Room Mic', 'Far-Room Mic'], presets: [
    { name: 'Proche, intime', text: 'Micro proche seul ou presque : souffle et détails.', v: { 'Close Mic': 1, 'Mid-Room Mic': 0.35, 'Far-Room Mic': 0 } },
    { name: 'Club de jazz', text: 'Proche et salle, une pointe de lointain.', v: { 'Close Mic': 0.8, 'Mid-Room Mic': 1, 'Far-Room Mic': 0.35 } },
    { name: 'Film noir', text: 'Le sax au fond de la ruelle : salle et lointain devant.', v: { 'Close Mic': 0.45, 'Mid-Room Mic': 0.8, 'Far-Room Mic': 1 } },
    { name: 'Sans plungers', text: 'Coupe les sons de sourdine (plungers) des graves.', v: { Plungers: 0 } },
  ] },
];
export const controlsKey = controls => controls.map(c => c.label).join('|');
export function presetsFor(controls, settings = {}, instrument = {}) {
  const byLabel = new Map(controls.map(c => [c.label, c.id])), out = [];
  for (const entry of [...LIBRARY, ...bowedPresetEntries(controls, instrument)]) {
    if (!entry.match.every(l => byLabel.has(l))) continue;
    for (const p of entry.presets) {
      if (!Object.keys(p.v).every(l => byLabel.has(l))) continue;
      out.push({ name: p.name, text: p.text, values: Object.fromEntries(Object.entries(p.v).map(([l, x]) => [byLabel.get(l), Math.max(0, Math.min(1, +x.toFixed(4)))])), ...(p.fx ? { fx: p.fx } : {}) });
    }
  }
  const mine = settings.ctlPresets?.[controlsKey(controls)] || [];
  for (const p of mine) out.push({ name: p.name, mine: true, values: Object.fromEntries(Object.entries(p.v || {}).map(([l, x]) => [byLabel.get(l), x]).filter(([id, x]) => id && Number.isFinite(x))) });
  return out;
}
// Valeurs complètes d'un préréglage : les boutons non cités reprennent la position du preset d'origine.
export const presetValues = (controls, values) => Object.fromEntries(controls.filter(c => values[c.id] !== undefined && Math.abs(values[c.id] - c.d) >= 0.005).map(c => [c.id, values[c.id]]));
export const sameValues = (controls, a, b) => controls.every(c => Math.abs((a[c.id] ?? c.d) - (b[c.id] ?? c.d)) < 0.005);
export function savePreset(settings, controls, name, values) {
  const key = controlsKey(controls), all = { ...(settings.ctlPresets || {}) }, list = (all[key] || []).filter(p => p.name !== name);
  list.push({ name: name.slice(0, 32), v: Object.fromEntries(controls.map(c => [c.label, +(values[c.id] ?? c.d).toFixed(4)])) });
  all[key] = list.slice(-24); settings.ctlPresets = all;
}
export function deletePreset(settings, controls, name) {
  const key = controlsKey(controls), all = { ...(settings.ctlPresets || {}) };
  all[key] = (all[key] || []).filter(p => p.name !== name); if (!all[key].length) delete all[key]; settings.ctlPresets = all;
}
// Violin Experiments (Mark « Nowa » Taylor) : préréglages de son réglages Experimental / pièce / réverbération / filtre.
export const MARK_PRESETS = [
  { name: 'Naturel sec', text: 'Couche naturelle seule, très peu de pièce : pour mixer avec tes propres salles.', v: { mix: 0, roomMix: 0.1, reverb: 0.03, filterHz: 22000 } },
  { name: 'Intime, feutré', text: 'Naturel, pièce discrète, aigus adoucis.', v: { mix: 0, roomMix: 0.15, reverb: 0.05, filterHz: 9000 } },
  { name: 'Mi-expérimental', text: 'Moitié naturel, moitié expérimental.', v: { mix: 0.5, roomMix: 0.25, reverb: 0.07, filterHz: 22000 } },
  { name: 'Expérimental', text: 'Couche expérimentale pleine, un peu plus d’espace.', v: { mix: 1, roomMix: 0.3, reverb: 0.1, filterHz: 22000 } },
  { name: 'Sombre, cinéma', text: 'Surtout expérimental, filtré et ample : tension, suspense.', v: { mix: 0.65, roomMix: 0.35, reverb: 0.18, filterHz: 4500 } },
  { name: 'Lointain, voilé', text: 'Le violon au loin, derrière un voile.', v: { mix: 0.2, roomMix: 0.5, reverb: 0.25, filterHz: 6000 } },
];
export const MARK_KEYS = ['mix', 'roomMix', 'reverb', 'filterHz'];
export const markUserPresets = settings => (settings.ctlPresets?.['mark:violin-experiments'] || []);
export function saveMarkPreset(settings, name, values) {
  const all = { ...(settings.ctlPresets || {}) }, list = (all['mark:violin-experiments'] || []).filter(p => p.name !== name);
  list.push({ name: name.slice(0, 32), v: Object.fromEntries(MARK_KEYS.map(k => [k, +(+values[k]).toFixed(4)])) }); all['mark:violin-experiments'] = list.slice(-24); settings.ctlPresets = all;
}
export function deleteMarkPreset(settings, name) {
  const all = { ...(settings.ctlPresets || {}) }; all['mark:violin-experiments'] = (all['mark:violin-experiments'] || []).filter(p => p.name !== name); settings.ctlPresets = all;
}
// 3.28.1 : effets de piste d'un préréglage « scène ». resolve(type, idDuPréréglage) rend les réglages de l'effet.
export const SCENE_PREFIX = 'ip_';
export const isSceneFx = f => typeof f?.id === 'string' && f.id.startsWith(SCENE_PREFIX);
export function sceneRack(preset, resolve) {
  return (preset?.fx || []).map(([type, id, over], i) => ({ id: SCENE_PREFIX + type + '_' + i, type, on: true, params: { ...resolve(type, id), ...(over || {}) } }));
}
// Effets de la piste après application d'un préréglage : les tiens d'abord, puis ceux de la scène
export const withScene = (trackFx, rack) => [...(trackFx || []).filter(f => !isSceneFx(f)), ...rack];
export const sceneSignature = list => JSON.stringify((list || []).filter(isSceneFx).map(f => [f.type, f.on !== false, f.params]));


