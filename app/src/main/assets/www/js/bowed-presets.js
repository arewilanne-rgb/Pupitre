// Bowed Effigy : les positions suivent les boutons réellement importés, sans modifier les WAV.
// Body parcourt 0,1…1 : le point neutre (valeur auteur 0,5) se trouve donc à 4/9.
const neutral = 4 / 9;
const p = (name, text, v, fx = []) => ({ name, text, v, fx });
const solo = (cc, mid, side, omni, body, vibrate, pressure, air) => ({
  'Molette · CC1': cc, 'Mid Mic': mid, 'Side Mic': side, 'Omni Mics': omni,
  Body: body, Vibrate: vibrate, Pressure: pressure, Air: air,
});
const main = [
  p('Archet proche', 'Micro central, très peu de salle et de vibrato : détails du frottement. La molette rejoint les rebows.', solo(0, .72, .08, 0, neutral, .08, .78, .04)),
  p('Bois chaleureux', 'Centre et côtés, aigus légèrement voilés, toucher sensible : une ligne chaleureuse.', solo(.1, .65, .25, .08, .32, .18, .8, .1)),
  p('Fil fragile', 'Timbre voilé, salle discrète, grande sensibilité au toucher. À jouer doucement.', solo(0, .6, .2, .06, .27, .12, 1, .12)),
  p('Quatuor de chambre', 'Mélange des trois micros et pièce courte : proximité avec un peu de largeur.', solo(.12, .57, .33, .18, neutral, .2, .72, .16), [['spaceverb', 'chamber', { mix: .12, pre: 12 }]]),
  p('Ensemble ouvert', 'Micros latéraux et ambiants plus présents, vibrato modéré, sans chorus ajouté.', solo(.18, .48, .45, .3, neutral, .24, .65, .22)),
  p('Rebow vivant', 'Rebows en avant pour entendre les reprises d’archet. CC1 permet de revenir au son tenu.', solo(.76, .65, .22, .1, neutral, .13, .85, .09)),
  p('Tension d’archet', 'Rebows dominants, grave allégé, salle courte : une texture tendue pour les notes répétées.', solo(.92, .67, .25, .05, .56, .3, .85, .07)),
  p('Velours sombre', 'Body ferme les aigus, peu de vibrato : accords graves et mélodies retenues.', solo(.08, .62, .22, .1, .2, .08, .7, .18)),
  p('Verre suspendu', 'Body allège le grave ; un halo discret prolonge les notes hautes.', solo(.18, .48, .4, .18, .62, .15, .65, .12), [['shimmer', 'glow', { mix: .12 }]]),
  p('Mémoire de cinéma', 'Archet tenu dans une salle ample, aigus adoucis. L’attaque d’origine reste audible.', solo(.08, .6, .3, .14, .36, .22, .8, .08), [['spaceverb', 'strings-emotion', { mix: .2, pre: 24 }]]),
  p('Pulsation de bois', 'Le son tenu pulse en croches au tempo du morceau ; les notes restent jouables en accords.', solo(.4, .65, .22, .06, .38, .08, .75, .06), [['gate', 'pulse', { depth: .6, smooth: 22 }], ['studiodelay', 'epic-ostinato', { mix: .1, fb: .22 }]]),
  p('Abîme frotté', 'Archet sombre et longue traîne : jouer des accords espacés pour laisser respirer la texture.', solo(.55, .5, .3, .2, .23, .28, .65, .08), [['abyss', 'abysse', { mix: .22, decay: 12 }]]),
];
const pads = [
  p('Texture proche', 'Très peu d’Air, Body neutre : la texture de Swarm ou du pad reste devant.', { Body: neutral, Vibrate: .05, Pressure: .8, Air: .03 }),
  p('Brume de bois', 'Aigus voilés, vibrato lent et ambiance légère : accords doux.', { Body: .25, Vibrate: .14, Pressure: .8, Air: .16 }),
  p('Nappe de velours', 'Filtre plus sombre, réponse au toucher adoucie, petite chambre.', { Body: .18, Vibrate: .08, Pressure: .5, Air: .08 }, [['spaceverb', 'chamber', { mix: .14 }]]),
  p('Lueur fragile', 'Grave allégé, toucher très sensible et scintillement discret dans la traîne.', { Body: .6, Vibrate: .15, Pressure: 1, Air: .1 }, [['shimmer', 'glow', { mix: .12 }]]),
  p('Suspension de cinéma', 'Body presque neutre, salle ample, toucher expressif pour les accords tenus.', { Body: .4, Vibrate: .23, Pressure: .85, Air: .08 }, [['spaceverb', 'strings-emotion', { mix: .22 }]]),
  p('Mouvement lent', 'Panorama lent et écho feutré au tempo, derrière la texture.', { Body: .35, Vibrate: .18, Pressure: .7, Air: .1 }, [['autopan', 'slow', { depth: .22 }], ['studiodelay', 'emotion', { mix: .13, fb: .3 }]]),
  p('Battement obscur', 'Nappe sombre découpée en croches douces au tempo du morceau.', { Body: .24, Vibrate: .08, Pressure: .65, Air: .06 }, [['gate', 'pulse', { depth: .55, smooth: 25 }]]),
  p('Profondeur nocturne', 'Filtre sombre et vaste espace, à jouer lentement dans le grave.', { Body: .2, Vibrate: .25, Pressure: .65, Air: .06 }, [['abyss', 'abysse', { mix: .23, decay: 14 }]]),
];
export function bowedPresetEntries(controls, instrument = {}) {
  // Les quatre boutons des pads sont génériques : le nom de la banque est indispensable.
  if (!/bowed[\s_-]*effig[yi]/i.test([instrument.nom, instrument.name, instrument.source].filter(Boolean).join(' '))) return [];
  const labels = new Set(controls.map(c => c.label));
  const air=controls.find(c=>c.label==='Air')?.d??.4;
  const endings=p('Fins liées', 'Fin de note et Air de l’auteur, sans halo supplémentaire. Réapplique ce préréglage pour retirer le halo de la 3.29.15 ; tes propres effets sont conservés.', {Air:air});
  return labels.has('Molette · CC1')
    ? [{ match: ['Mid Mic', 'Side Mic', 'Omni Mics', 'Body', 'Vibrate', 'Pressure', 'Air', 'Molette · CC1'], presets: [...main,endings] }]
    : [{ match: ['Body', 'Vibrate', 'Pressure', 'Air'], presets: [...pads,endings] }];
}


