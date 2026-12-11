import {PERFORMANCE_INSTRUMENTS} from './performance-catalog.js';
import { CINEMATIC } from './cinematic.js';
import { KIT_HITS } from './drumkit.js';
// Instruments de l'orchestre. Hauteurs en sons réels (MIDI, Do4 = 60).
// comfort : zone où l'instrument sonne bien ; range : limites praticables.
// weight : poids sonore relatif à nuance égale (sert à l'analyse d'équilibre).

export const FAMILIES = {
  cordes: { nom: 'Cordes', css: 'cordes' },
  bois: { nom: 'Bois', css: 'bois' },
  cuivres: { nom: 'Cuivres', css: 'cuivres' },
  percu: { nom: 'Percussions', css: 'percu' },
  pincees: { nom: 'Cordes pincées', css: 'pincees' },
  claviers: { nom: 'Claviers', css: 'claviers' },
  voix: { nom: 'Chœur', css: 'voix' },
  synthe: { nom: 'Synthés cinéma', css: 'synthe' },
  monde: { nom: 'Couleurs du monde', css: 'monde' },
  rares: { nom: 'Raretés et sons étranges', css: 'rares' },
  epique: { nom: 'Épique et bande-annonce', css: 'epique' },
  rock: { nom: 'Rock et pop', css: 'rock' },
};

export const INSTRUMENTS = [
  { id: 'vln1', nom: 'Violons I', court: 'Vl. I', fam: 'cordes', comfort: [55, 88], range: [55, 100], weight: 4, preset: 'strings', gm: 48, pan: -0.5, role: 'Mélodie principale, aigus chantants' },
  { id: 'vln2', nom: 'Violons II', court: 'Vl. II', fam: 'cordes', comfort: [55, 84], range: [55, 96], weight: 3.5, preset: 'strings', gm: 48, pan: -0.25, role: 'Harmonie, doublure de la mélodie' },
  { id: 'vla', nom: 'Altos', court: 'Alt.', fam: 'cordes', comfort: [48, 81], range: [48, 88], weight: 3, preset: 'strings', gm: 48, pan: 0.12, role: 'Voix intérieures, contrechant' },
  { id: 'vc', nom: 'Violoncelles', court: 'Vc.', fam: 'cordes', comfort: [36, 69], range: [36, 81], weight: 3.5, preset: 'strings', gm: 48, pan: 0.32, role: 'Basse ou mélodie chaleureuse' },
  { id: 'cb', nom: 'Contrebasses', court: 'Cb.', fam: 'cordes', comfort: [28, 55], range: [28, 60], weight: 3, preset: 'strings', gm: 48, pan: 0.5, role: 'Fondation grave' },
  { id: 'fl', nom: 'Flûte', court: 'Fl.', fam: 'bois', comfort: [62, 96], range: [60, 98], weight: 1, preset: 'flute', gm: 73, pan: -0.12, role: 'Mélodie légère, aigus brillants' },
  { id: 'hb', nom: 'Hautbois', court: 'Hb.', fam: 'bois', comfort: [60, 89], range: [58, 91], weight: 1.3, preset: 'oboe', gm: 68, pan: 0.04, role: 'Mélodie expressive, pastorale' },
  { id: 'cl', nom: 'Clarinette', court: 'Cl.', fam: 'bois', comfort: [52, 84], range: [50, 91], weight: 1.2, preset: 'clarinet', gm: 71, pan: -0.04, role: 'Très polyvalente, douce' },
  { id: 'bn', nom: 'Basson', court: 'Bn.', fam: 'bois', comfort: [34, 64], range: [34, 72], weight: 1.1, preset: 'bassoon', gm: 70, pan: 0.12, role: 'Basse des bois' },
  { id: 'picc', nom: 'Piccolo', court: 'Picc.', fam: 'bois', comfort: [74, 103], range: [74, 108], weight: 1.4, preset: 'piccolo', gm: 72, pan: -0.15, role: 'Aigus perçants, éclat des marches' },
  { id: 'ca', nom: 'Cor anglais', court: 'C.A.', fam: 'bois', comfort: [55, 79], range: [52, 84], weight: 1.1, preset: 'coranglais', gm: 69, pan: 0.06, role: 'Mélancolie, solo pastoral et nostalgique' },
  { id: 'clb', nom: 'Clarinette basse', court: 'Cl.B.', fam: 'bois', comfort: [38, 65], range: [34, 72], weight: 1.2, preset: 'bassclarinet', gm: 71, pan: 0.08, role: 'Grave velouté, mystère' },
  { id: 'cbn', nom: 'Contrebasson', court: 'Cbn.', fam: 'bois', comfort: [24, 50], range: [22, 55], weight: 1.4, preset: 'contrabassoon', gm: 70, pan: 0.14, role: 'Le plus grave des bois, sombre et rugueux' },
  { id: 'cor', nom: 'Cors', court: 'Cor', fam: 'cuivres', comfort: [41, 77], range: [35, 77], weight: 2.5, preset: 'horn', gm: 60, pan: -0.3, role: 'Lien bois-cuivres, thèmes héroïques' },
  { id: 'tp', nom: 'Trompettes', court: 'Tp.', fam: 'cuivres', comfort: [55, 82], range: [54, 86], weight: 4.5, preset: 'trumpet', gm: 56, pan: 0.18, role: 'Fanfares, climax' },
  { id: 'tb', nom: 'Trombones', court: 'Tb.', fam: 'cuivres', comfort: [40, 70], range: [34, 72], weight: 4.5, preset: 'trombone', gm: 57, pan: 0.3, role: 'Puissance, accords graves' },
  { id: 'tu', nom: 'Tuba', court: 'Tu.', fam: 'cuivres', comfort: [29, 58], range: [26, 65], weight: 4, preset: 'tuba', gm: 58, pan: 0.38, role: 'Basse des cuivres' },
  { id: 'timp', nom: 'Timbales', court: 'Timb.', fam: 'percu', comfort: [40, 57], range: [38, 58], weight: 3.5, preset: 'timpani', gm: 47, pan: 0, role: 'Rythme, tension, crescendos' },
  { id: 'piano', nom: 'Piano', court: 'Pno', fam: 'claviers', comfort: [36, 96], range: [21, 108], weight: 1.6, preset: 'piano', gm: 0, pan: 0.05, role: 'Accords, arpèges, mélodie intime' },
  { id: 'celesta', nom: 'Célesta', court: 'Cel.', fam: 'claviers', comfort: [60, 100], range: [60, 108], weight: 0.7, preset: 'celesta', gm: 8, pan: -0.2, role: 'Magie, féerie, scintillement' },
  { id: 'choeur', nom: 'Chœur', court: 'Ch.', fam: 'voix', comfort: [48, 79], range: [40, 84], weight: 3, preset: 'choir', gm: 52, pan: 0, role: 'Ampleur sacrée ou épique, nappes vocales' },
  { id: 'nappe', nom: 'Nappe synthé', court: 'Syn.', fam: 'synthe', comfort: [36, 84], range: [24, 96], weight: 2, preset: 'pad', gm: 89, pan: 0, role: 'Fond atmosphérique, son hybride' },
  { id: 'taiko', nom: 'Taikos', court: 'Tk.', fam: 'percu', comfort: [36, 48], range: [28, 52], weight: 3.5, preset: 'taiko', gm: 116, pan: 0, role: 'Rythme tribal, énergie de bande-annonce' },
  { id: 'impact', nom: 'Impact', court: 'Imp.', fam: 'percu', comfort: [24, 40], range: [20, 44], weight: 4, preset: 'impact', gm: 116, pan: 0, role: 'Coup grave et massif en début de section' },
  { id: 'guit', nom: 'Guitare', court: 'Guit.', fam: 'pincees', comfort: [40, 76], range: [40, 86], weight: 0.9, preset: 'guitar', gm: 24, pan: 0.25, role: 'Arpèges intimes, couleur folk' },
  { id: 'orgue', nom: 'Orgue', court: 'Org.', fam: 'claviers', comfort: [36, 84], range: [24, 96], weight: 3.5, preset: 'organ', gm: 19, pan: 0, role: 'Majesté sacrée, accords tenus immenses' },
  { id: 'vibra', nom: 'Vibraphone', court: 'Vib.', fam: 'percu', comfort: [53, 89], range: [53, 89], weight: 0.9, preset: 'vibraphone', gm: 11, pan: -0.25, role: 'Lames métalliques vibrantes, rêverie' },
  { id: 'marimba', nom: 'Marimba', court: 'Mar.', fam: 'percu', comfort: [45, 96], range: [36, 96], weight: 0.9, preset: 'marimba', gm: 12, pan: 0.22, role: 'Bois boisé et rond, motifs rythmiques' },
  { id: 'cloches', nom: 'Cloches tubulaires', court: 'Cl.T.', fam: 'percu', comfort: [60, 77], range: [60, 77], weight: 1.5, preset: 'bells', gm: 14, pan: -0.1, role: 'Solennité, cérémonie, glas' },
  { id: 'cymb', nom: 'Cymbales', court: 'Cym.', fam: 'percu', comfort: [40, 60], range: [20, 100], weight: 3, preset: 'cymbal', gm: 0, drum: 49, pan: 0.1, role: 'Crash au sommet, roulements qui montent' },
  { id: 'cc', nom: 'Caisse claire', court: 'C.C.', fam: 'percu', comfort: [40, 60], range: [20, 100], weight: 2.5, preset: 'snare', gm: 0, drum: 38, pan: -0.05, role: 'Rythme militaire, roulements de tension' },
  { id: 'hp', nom: 'Harpe', court: 'Hp.', fam: 'pincees', comfort: [36, 91], range: [24, 103], weight: 0.8, preset: 'harp', gm: 46, pan: -0.38, role: 'Arpèges, scintillement' },
  // ---------- Banque étendue (2.4) : sample = échantillon MusyngKite utilisé, voice = retouche du timbre ----------
  // Bois
  { id: 'flalt', nom: 'Flûte alto', court: 'Fl.A.', fam: 'bois', comfort: [55, 86], range: [55, 91], weight: 0.9, preset: 'flute', gm: 73, pan: -0.1, sample: 'flute', voice: { bright: -0.35, gain: 1.1 }, role: 'Flûte grave et voilée : mystère, sensualité, nuit' },
  { id: 'flbec', nom: 'Flûte à bec', court: 'Fl.b.', fam: 'bois', comfort: [65, 96], range: [60, 98], weight: 0.8, preset: 'flute', gm: 74, pan: -0.08, sample: 'vc_recorder', role: 'Couleur baroque, médiévale ou enfantine' },
  { id: 'saxs', nom: 'Saxophone soprano', court: 'Sx.S.', fam: 'bois', comfort: [58, 87], range: [56, 88], weight: 1.4, preset: 'sax', gm: 64, pan: -0.06, sample: 'soprano_sax', role: 'Voix fine et lyrique, entre hautbois et clarinette' },
  { id: 'saxa', nom: 'Saxophone alto', court: 'Sx.A.', fam: 'bois', comfort: [51, 80], range: [49, 81], weight: 1.6, preset: 'sax', gm: 65, pan: 0.04, sample: 'alto_sax', role: 'Le saxophone du Boléro et du film noir' },
  { id: 'saxt', nom: 'Saxophone ténor', court: 'Sx.T.', fam: 'bois', comfort: [46, 75], range: [44, 76], weight: 1.7, preset: 'sax', gm: 66, pan: 0.1, sample: 'vc_tsax', role: 'Chaud et sensuel, jazz de minuit' },
  { id: 'saxb', nom: 'Saxophone baryton', court: 'Sx.B.', fam: 'bois', comfort: [38, 67], range: [36, 69], weight: 1.8, preset: 'sax', gm: 67, pan: 0.16, sample: 'baritone_sax', role: 'Grave mordant, pulsation cuivrée' },
  // Cuivres
  { id: 'bugle', nom: 'Bugle', court: 'Bgl.', fam: 'cuivres', comfort: [55, 80], range: [52, 82], weight: 2.6, preset: 'trumpet', gm: 56, pan: 0.12, sample: 'trumpet', voice: { bright: -0.45, att: 1.6, gain: 0.95 }, role: 'Trompette ronde et douce : nostalgie, souvenir' },
  { id: 'euph', nom: 'Euphonium', court: 'Euph.', fam: 'cuivres', comfort: [41, 70], range: [38, 72], weight: 3, preset: 'tuba', gm: 58, pan: 0.24, sample: 'tuba', voice: { bright: 0.15, gain: 0.85 }, role: 'Ténor des cuivres, chant noble et chaleureux' },
  { id: 'cimb', nom: 'Cimbasso', court: 'Cimb.', fam: 'cuivres', comfort: [29, 58], range: [26, 62], weight: 4.5, preset: 'trombone', gm: 57, pan: 0.34, sample: 'trombone', voice: { bright: 0.2, gain: 1.25 }, role: 'Grave cuivré de l\'opéra et des films d\'action' },
  // Cordes et cordes pincées
  { id: 'cbjazz', nom: 'Contrebasse pizz.', court: 'Cb.p.', fam: 'pincees', comfort: [28, 55], range: [28, 60], weight: 2, preset: 'guitar', gm: 32, pan: 0.2, sample: 'acoustic_bass', role: 'Contrebasse pincée : walking bass, suspense feutré' },
  { id: 'guitf', nom: 'Guitare folk', court: 'Gt.f.', fam: 'pincees', comfort: [40, 76], range: [40, 86], weight: 1, preset: 'guitar', gm: 25, pan: -0.22, sample: 'acoustic_guitar_steel', role: 'Cordes métalliques brillantes, grands espaces' },
  // Claviers
  { id: 'clavecin', nom: 'Clavecin', court: 'Clav.', fam: 'claviers', comfort: [36, 84], range: [29, 89], weight: 1.1, preset: 'guitar', gm: 6, pan: -0.12, sample: 'vc_harpsi', role: 'Baroque, salons d\'époque, menuets inquiétants' },
  { id: 'harmonium', nom: 'Harmonium', court: 'Harm.', fam: 'claviers', comfort: [36, 84], range: [36, 89], weight: 2.2, preset: 'organ', gm: 20, pan: 0.05, sample: 'reed_organ', role: 'Petit orgue à soufflet : chapelle, intimité fragile' },
  { id: 'boite', nom: 'Boîte à musique', court: 'B.mus.', fam: 'claviers', comfort: [60, 96], range: [60, 100], weight: 0.6, preset: 'celesta', gm: 10, pan: 0.15, sample: 'music_box', role: 'Fragile et enfantine, souvent inquiétante au cinéma' },
  // Percussions
  { id: 'glock', nom: 'Glockenspiel', court: 'Glock.', fam: 'percu', comfort: [79, 105], range: [77, 108], weight: 0.9, preset: 'celesta', gm: 9, pan: -0.18, sample: 'vc_glock', role: 'Lames d\'acier perçantes, magie et Noël' },
  { id: 'xylo', nom: 'Xylophone', court: 'Xyl.', fam: 'percu', comfort: [65, 104], range: [65, 108], weight: 1, preset: 'marimba', gm: 13, pan: 0.18, sample: 'vc_xylo', role: 'Bois sec et clair : squelettes, malice, course-poursuite' },
  { id: 'crotales', nom: 'Crotales', court: 'Crot.', fam: 'percu', comfort: [84, 108], range: [72, 108], weight: 0.7, preset: 'bells', gm: 112, pan: -0.22, sample: 'tinkle_bell', role: 'Petites cymbales accordées, éclat cristallin' },
  { id: 'blocs', nom: 'Blocs chinois', court: 'Bl.', fam: 'percu', comfort: [60, 84], range: [60, 84], weight: 1, preset: 'marimba', gm: 115, pan: 0.12, sample: 'vc_woodblock', preview: 'rythme', role: 'Tic-tac boisé, horloge, comédie' },
  { id: 'agogo', nom: 'Agogô', court: 'Ag.', fam: 'percu', comfort: [60, 84], range: [60, 84], weight: 1, preset: 'bells', gm: 113, pan: -0.12, sample: 'agogo', preview: 'rythme', role: 'Cloches doubles brésiliennes, rythme vif' },
  { id: 'toms', nom: 'Toms d\'orchestre', court: 'Toms', fam: 'percu', comfort: [38, 62], range: [36, 64], weight: 2.5, preset: 'taiko', gm: 117, pan: 0.05, sample: 'melodic_tom', preview: 'rythme', role: 'Tambours accordés, marche guerrière' },
  { id: 'hit', nom: 'Orchestra hit', court: 'Hit', fam: 'percu', comfort: [48, 79], range: [36, 84], weight: 4, preset: 'impact', gm: 55, pan: 0, sample: 'orchestra_hit', preview: 'rythme', role: 'Tout l\'orchestre en un coup : bandes-annonces, années 80' },
  { id: 'tamtam', nom: 'Tam-tam', court: 'T.t.', fam: 'percu', comfort: [36, 52], range: [28, 60], weight: 4, preset: 'tamtam', gm: 0, drum: 52, pan: -0.05, sample: 'vc_gong', hits: ['Coup', 'Coup fortissimo', 'Frotté'], preview: 'coup', role: 'Grand gong qui enfle : présage, fin du monde' },
  { id: 'enclume', nom: 'Enclume', court: 'Encl.', fam: 'percu', comfort: [72, 88], range: [60, 96], weight: 2, preset: 'anvil', gm: 114, pan: 0.15, sample: 'vc_anvil', hits: ['Marteau', 'Marteau 2'], preview: 'rythme', role: 'Métal frappé, le chœur des forgerons de Verdi' },
  // Voix
  { id: 'choeursyn', nom: 'Chœur synthé', court: 'Ch.S.', fam: 'voix', comfort: [45, 81], range: [40, 84], weight: 2.5, preset: 'choir', gm: 54, pan: 0, sample: 'synth_choir', role: 'Voix électroniques, science-fiction et rêve' },
  // Synthés cinéma
  { id: 'atmos', nom: 'Atmosphère', court: 'Atm.', fam: 'synthe', comfort: [40, 80], range: [36, 84], weight: 1.8, preset: 'pad', gm: 99, pan: 0, sample: 'fx_4_atmosphere', role: 'Texture qui respire, voix lointaines' },
  { id: 'bo', nom: 'Texture bande originale', court: 'Tex.', fam: 'synthe', comfort: [40, 80], range: [36, 84], weight: 1.8, preset: 'pad', gm: 97, pan: 0, sample: 'fx_2_soundtrack', role: 'Nappe qui évolue lentement, ouverture de film' },
  { id: 'cristal', nom: 'Cristal', court: 'Cris.', fam: 'synthe', comfort: [52, 92], range: [48, 96], weight: 1, preset: 'celesta', gm: 98, pan: 0.1, sample: 'fx_3_crystal', role: 'Éclats de verre scintillants, magie' },
  { id: 'metal', nom: 'Nappe métallique', court: 'Mét.', fam: 'synthe', comfort: [40, 80], range: [36, 84], weight: 1.6, preset: 'pad', gm: 93, pan: 0, sample: 'pad_6_metallic', role: 'Résonances d\'acier, vaisseau, usine' },
  { id: 'sweep', nom: 'Nappe balayée', court: 'Bal.', fam: 'synthe', comfort: [40, 80], range: [36, 84], weight: 1.6, preset: 'pad', gm: 95, pan: 0, sample: 'pad_8_sweep', role: 'Filtre qui s\'ouvre et se ferme, vague de son' },
  // Couleurs du monde
  { id: 'panflute', nom: 'Flûte de Pan', court: 'Pan', fam: 'monde', comfort: [62, 94], range: [60, 96], weight: 0.9, preset: 'flute', gm: 75, pan: -0.15, sample: 'pan_flute', role: 'Souffle des Andes, nature, solitude' },
  { id: 'shakuhachi', nom: 'Shakuhachi', court: 'Shak.', fam: 'monde', comfort: [57, 89], range: [55, 91], weight: 0.9, preset: 'flute', gm: 77, pan: -0.1, sample: 'shakuhachi', role: 'Flûte japonaise en bambou, méditation et samouraïs' },
  { id: 'ocarina', nom: 'Ocarina', court: 'Oca.', fam: 'monde', comfort: [62, 94], range: [60, 96], weight: 0.7, preset: 'flute', gm: 79, pan: 0.1, sample: 'vc_ocarina', role: 'Petite flûte de terre, conte et aventure' },
  { id: 'cornemuse', nom: 'Cornemuse', court: 'Corn.', fam: 'monde', comfort: [57, 79], range: [55, 81], weight: 2.5, preset: 'sax', gm: 109, pan: 0, sample: 'bagpipe', role: 'Highlands, clans, bataille et deuil' },
  { id: 'shehnai', nom: 'Shehnai', court: 'Sheh.', fam: 'monde', comfort: [62, 89], range: [60, 91], weight: 1.6, preset: 'oboe', gm: 111, pan: 0.08, sample: 'shanai', role: 'Hautbois indien nasillard, désert et mystique' },
  { id: 'fiddle', nom: 'Violon folk', court: 'Fdl.', fam: 'monde', comfort: [57, 93], range: [55, 96], weight: 1.4, preset: 'strings', gm: 110, pan: -0.2, sample: 'fiddle', role: 'Violon de taverne, celtique et bluegrass' },
  { id: 'cymbalum', nom: 'Cymbalum', court: 'Cymb.', fam: 'monde', comfort: [50, 94], range: [48, 96], weight: 1, preset: 'harp', gm: 15, pan: 0.14, sample: 'dulcimer', role: 'Cordes frappées d\'Europe de l\'Est, tziganes et espions' },
  { id: 'koto', nom: 'Koto', court: 'Koto', fam: 'monde', comfort: [50, 89], range: [48, 91], weight: 0.9, preset: 'harp', gm: 107, pan: -0.16, sample: 'koto', role: 'Cithare japonaise, jardins et cerisiers' },
  { id: 'sitar', nom: 'Sitar', court: 'Sit.', fam: 'monde', comfort: [50, 82], range: [48, 84], weight: 1, preset: 'guitar', gm: 104, pan: 0.16, sample: 'sitar', role: 'Résonance indienne, transe et psychédélisme' },
  { id: 'shamisen', nom: 'Shamisen', court: 'Sham.', fam: 'monde', comfort: [54, 86], range: [52, 88], weight: 1, preset: 'guitar', gm: 106, pan: 0.12, sample: 'shamisen', role: 'Luth japonais claquant, théâtre kabuki' },
  { id: 'kalimba', nom: 'Kalimba', court: 'Kal.', fam: 'monde', comfort: [60, 94], range: [60, 96], weight: 0.7, preset: 'celesta', gm: 108, pan: -0.1, sample: 'kalimba', role: 'Lamelles africaines, douceur et enfance' },
  { id: 'steel', nom: 'Steel drum', court: 'Steel', fam: 'monde', comfort: [54, 86], range: [52, 88], weight: 1, preset: 'bells', gm: 114, pan: 0.2, sample: 'steel_drums', role: 'Bidons des Caraïbes, soleil et insouciance' },
  { id: 'accordeon', nom: 'Accordéon', court: 'Acc.', fam: 'monde', comfort: [45, 86], range: [41, 89], weight: 2, preset: 'organ', gm: 21, pan: -0.1, sample: 'accordion', role: 'Musette, Paris d\'Amélie, bal populaire' },
  { id: 'bandoneon', nom: 'Bandonéon', court: 'Band.', fam: 'monde', comfort: [45, 86], range: [41, 89], weight: 2, preset: 'organ', gm: 23, pan: 0.1, sample: 'tango_accordion', role: 'L\'âme du tango, nostalgie de Buenos Aires' },
  { id: 'harmonica', nom: 'Harmonica', court: 'Harm.', fam: 'monde', comfort: [60, 93], range: [60, 96], weight: 1.2, preset: 'sax', gm: 22, pan: 0.05, sample: 'vc_harmonica', role: 'Western, solitude du cow-boy, blues' },
  // Raretés
  { id: 'theremine', nom: 'Thérémine', court: 'Thér.', fam: 'rares', comfort: [55, 91], range: [48, 96], weight: 1.2, preset: 'theremin', gm: 79, pan: 0, role: 'Joué sans contact : soucoupes volantes et films noirs des années 50' },
  { id: 'ondes', nom: 'Ondes Martenot', court: 'Ondes', fam: 'rares', comfort: [48, 91], range: [36, 96], weight: 1.3, preset: 'ondes', gm: 81, pan: 0, role: 'Voix électrique de Messiaen, céleste et étrange' },
  { id: 'verre', nom: 'Verres chantants', court: 'Verre', fam: 'rares', comfort: [72, 89], range: [66, 94], weight: 0.8, preset: 'glass', gm: 92, pan: 0.05, sample: 'vc_glass', role: 'Verres frottés au doigt mouillé : pureté irréelle, comme l\'harmonica de verre de Mozart' },
  { id: 'scie', nom: 'Scie musicale', court: 'Scie', fam: 'rares', comfort: [62, 88], range: [55, 93], weight: 1, preset: 'saw', gm: 79, pan: -0.05, role: 'Lame chantante, plainte fantomatique' },
  { id: 'waterphone', nom: 'Waterphone', court: 'Water.', fam: 'rares', comfort: [55, 91], range: [48, 96], weight: 1.2, preset: 'waterphone', gm: 98, pan: 0.1, preview: 'coup', role: 'Tiges d\'acier frottées : le son de l\'angoisse au cinéma' },
  { id: 'bouteille', nom: 'Bouteille soufflée', court: 'Bout.', fam: 'rares', comfort: [62, 94], range: [60, 96], weight: 0.7, preset: 'flute', gm: 76, pan: -0.12, sample: 'blown_bottle', role: 'Souffle creux et poétique, vent dans les ruines' },
  { id: 'siffleur', nom: 'Sifflement', court: 'Siff.', fam: 'rares', comfort: [74, 98], range: [72, 100], weight: 0.8, preset: 'flute', gm: 78, pan: 0.12, sample: 'whistle', role: 'Le siffleur des westerns de Morricone' },
  // ---------- Épique et bande-annonce (2.6) : vrais enregistrements CC0 et superpositions ----------
  { id: 'wartoms', nom: 'Toms de guerre', court: 'T.g.', fam: 'epique', comfort: [60, 65], range: [36, 84], weight: 3.5, preset: 'taiko', gm: 0, drum: 41, pan: 0.05, sample: 'vc_wartoms', hits: ['Grave', 'Aigu', 'Roulement grave', 'Roulement aigu'], preview: 'rythme', nouveau: true, role: 'Gros toms frappés à la mailloche : marche guerrière, bataille' },
  { id: 'tenors', nom: 'Tambours ténors', court: 'Tén.', fam: 'epique', comfort: [60, 65], range: [36, 84], weight: 3, preset: 'taiko', gm: 0, drum: 45, pan: -0.08, sample: 'vc_tenors', hits: ['Grave', 'Aigu', 'Grave 2', 'Aigu 2'], preview: 'rythme', nouveau: true, role: 'Tambours de défilé sans timbre : rythme d\'armée, tension' },
  { id: 'marchsnare', nom: 'Caisse claire militaire', court: 'C.mil.', fam: 'epique', comfort: [60, 64], range: [36, 84], weight: 2.5, preset: 'snare', gm: 0, drum: 38, pan: 0.05, sample: 'vc_marchsnare', hits: ['Coup', 'Coup léger', 'Cerclage'], preview: 'rythme', nouveau: true, role: 'Caisse de défilé très tendue : roulements de bataille, marche' },
  { id: 'epicdrum', nom: 'Grosse caisse épique', court: 'G.C.É.', fam: 'epique', comfort: [60, 64], range: [36, 84], weight: 4.5, preset: 'taiko', gm: 0, drum: 36, pan: 0, sample: 'vc_epicdrum', hits: ['Frappe', 'Frappe 2', 'Frappe 3'], preview: 'rythme', nouveau: true, role: 'Coup grave et profond qui fait trembler la salle' },
  { id: 'epiccrash', nom: 'Cymbales épiques', court: 'Cym.É.', fam: 'epique', comfort: [60, 62], range: [36, 84], weight: 3.5, preset: 'cymbal', gm: 0, drum: 57, pan: 0.12, sample: 'vc_epiccrash', hits: ['Crash fortissimo', 'Crash'], preview: 'coup', nouveau: true, role: 'Grandes cymbales frappées à deux mains : le sommet' },
  { id: 'bigong', nom: 'Gong de bande-annonce', court: 'Gong', fam: 'epique', comfort: [60, 64], range: [36, 84], weight: 4.5, preset: 'tamtam', gm: 0, drum: 52, pan: 0, sample: 'vc_bigong', hits: ['Frappe', 'Frappe 2', 'Frotté'], preview: 'coup', nouveau: true, role: 'Immense gong qui s\'épanouit : ouverture, révélation, fin' },
  { id: 'brake', nom: 'Métal industriel', court: 'Métal', fam: 'epique', comfort: [60, 65], range: [36, 84], weight: 2.5, preset: 'anvil', gm: 0, pan: 0.1, sample: 'vc_brake', hits: ['Marteau', 'Marteau 2', 'Suspendu', 'À l\'archet'], preview: 'rythme', nouveau: true, role: 'Tambour de frein frappé au marteau : action, usine, science-fiction' },
  { id: 'tbfall', nom: 'Trombones : chute', court: 'Tb.ch.', fam: 'epique', comfort: [43, 59], range: [40, 62], weight: 4, preset: 'trombone', gm: 57, pan: 0.25, sample: 'vs_tb_fall', nouveau: true, role: 'Glissé descendant des trombones : chute, catastrophe, ironie' },
  { id: 'tbbuzz', nom: 'Trombones : growl', court: 'Tb.gr.', fam: 'epique', comfort: [41, 62], range: [38, 65], weight: 4.5, preset: 'trombone', gm: 57, pan: 0.25, sample: 'vs_tb_buzz', nouveau: true, role: 'Cuivres qui grondent et râpent : menace, monstre, colère' },
  { id: 'braam', nom: 'Braam', court: 'Braam', fam: 'epique', comfort: [40, 60], range: [33, 64], weight: 6, preset: 'trombone', gm: 61, pan: 0, nouveau: true, stack: [{ inst: 'tb', variant: 'epique', gain: 0.9 }, { inst: 'tu', shift: -12, gain: 0.8 }, { inst: 'tbbuzz', gain: 0.5 }, { inst: 'cbn', shift: -12, gain: 0.35 }], role: 'Le grondement massif des bandes-annonces : trombones, tuba et growl ensemble' },
  { id: 'herobrass', nom: 'Cuivres héroïques', court: 'Cuiv.H.', fam: 'epique', comfort: [48, 72], range: [43, 77], weight: 6, preset: 'horn', gm: 61, pan: -0.05, nouveau: true, stack: [{ inst: 'cor', variant: 'epique', gain: 0.9 }, { inst: 'tp', shift: 12, gain: 0.5 }, { inst: 'tb', shift: -12, gain: 0.7 }], role: 'Cors, trompettes et trombones en octaves : le thème du héros' },
  { id: 'epicstrings', nom: 'Cordes épiques', court: 'Cord.É.', fam: 'epique', comfort: [50, 76], range: [43, 84], weight: 6, preset: 'strings', gm: 49, pan: 0, nouveau: true, stack: [{ inst: 'vln1', variant: 'epique', shift: 12, gain: 0.6 }, { inst: 'vla', variant: 'epique', gain: 0.8 }, { inst: 'vc', variant: 'epique', shift: -12, gain: 0.8 }], role: 'Tout le pupitre en trois octaves : lyrisme immense' },
  { id: 'epicchoir', nom: 'Chœur épique', court: 'Ch.É.', fam: 'epique', comfort: [48, 76], range: [43, 81], weight: 5, preset: 'choir', gm: 52, pan: 0, nouveau: true, stack: [{ inst: 'choeur', gain: 0.9 }, { inst: 'choeur', shift: -12, gain: 0.6 }, { inst: 'choeursyn', gain: 0.35 }], role: 'Grand chœur doublé à l\'octave grave : bataille finale, sacré' },
  { id: 'epicperc', nom: 'Percussions épiques', court: 'Perc.É.', fam: 'epique', comfort: [60, 65], range: [36, 84], weight: 6, preset: 'taiko', gm: 0, drum: 36, pan: 0, nouveau: true, preview: 'rythme', hits: ['Frappe', 'Frappe aiguë', 'Roulement', 'Roulement aigu'], stack: [{ inst: 'taiko', midi: 38, gain: 0.85 }, { inst: 'epicdrum' }, { inst: 'wartoms', gain: 0.8 }], role: 'Taikos, grosse caisse et toms de guerre frappés ensemble' },
  { id: 'trailerhit', nom: 'Impact de bande-annonce', court: 'Imp.B.A.', fam: 'epique', comfort: [60, 62], range: [36, 84], weight: 7, preset: 'impact', gm: 55, drum: 57, pan: 0, nouveau: true, preview: 'coup', hits: ['Impact'], stack: [{ inst: 'hit', midi: 55, gain: 0.55 }, { inst: 'epicdrum', midi: 60 }, { inst: 'bigong', midi: 60, gain: 0.6 }, { inst: 'epiccrash', midi: 60, gain: 0.55 }, { inst: 'taiko', midi: 36, gain: 0.9 }], role: 'Orchestre, grosse caisse, gong et cymbales d\'un seul coup' },
  { id: 'riser', nom: 'Montée (crescendo)', court: 'Montée', fam: 'epique', comfort: [60, 62], range: [36, 84], weight: 5, preset: 'cymbal', gm: 0, drum: 55, pan: 0, nouveau: true, preview: 'coup', hits: ['Montée'], stack: [{ inst: 'cymb', midi: 60, variant: 'roll' }, { inst: 'timp', midi: 43, gain: 0.8, opts: { roll: true, cresc: true } }, { inst: 'grossecaisse', midi: 62, gain: 0.6 }], role: 'Cymbale, timbales et grosse caisse qui enflent jusqu\'à la fin de la note' },
  // ---------- Banque 2.7 : nouveaux enregistrements VSCO 2 et VCSL (CC0) ----------
  { id: 'pianodroit', nom: 'Piano droit', court: 'Pno.d.', fam: 'claviers', comfort: [36, 96], range: [21, 108], weight: 1.4, preset: 'piano', gm: 0, pan: 0.05, sample: 'vc_upright', nouveau: true, role: 'Piano de salon, boisé et un peu vieilli : souvenirs d\'enfance, saloon, scène intime' },
  { id: 'harpeceltique', nom: 'Harpe celtique', court: 'Hp.C.', fam: 'pincees', comfort: [43, 88], range: [36, 93], weight: 0.7, preset: 'harp', gm: 46, pan: -0.3, sample: 'vc_folkharp', nouveau: true, role: 'Petite harpe à leviers, chaleureuse et boisée : légendes, Irlande, ménestrels' },
  { id: 'clochesmain', nom: 'Cloches à main', court: 'Cl.m.', fam: 'percu', comfort: [60, 96], range: [60, 98], weight: 0.8, preset: 'bells', gm: 14, pan: 0.15, sample: 'vc_handchimes', nouveau: true, role: 'Clochettes accordées qui résonnent longtemps : Noël, émerveillement, contes' },
  { id: 'arbrecloches', nom: 'Arbre à cloches', court: 'Arb.', fam: 'percu', comfort: [60, 64], range: [60, 71], weight: 0.6, preset: 'bells', gm: 0, drum: 84, pan: 0.22, sample: 'vc_belltree', hits: ['Cascade', 'Cascade douce', 'Cascade longue'], preview: 'coup', nouveau: true, role: 'Cascade de clochettes enfilées : apparition, magie, lever de rideau' },
  { id: 'glissglock', nom: 'Glissando de glockenspiel', court: 'Gl.gl.', fam: 'percu', comfort: [60, 65], range: [60, 71], weight: 0.6, preset: 'bells', gm: 9, drum: 84, pan: -0.2, sample: 'vs_glockgliss', hits: ['Montée', 'Descente', 'Montée pentatonique', 'Descente pentatonique'], preview: 'coup', nouveau: true, role: 'Traînée d\'étincelles vers le haut ou vers le bas : transition féerique' },
  { id: 'latines', nom: 'Percussions latines', court: 'Lat.', fam: 'monde', comfort: [60, 71], range: [60, 71], weight: 0.8, preset: 'bells', gm: 0, drum: 75, pan: 0.15, sample: 'vc_latin', hits: ['Claves', 'Guiro long', 'Guiro court', 'Cabasa', 'Shaker', 'Cloche', 'Agogô'], preview: 'rythme', nouveau: true, role: 'Claves, guiro, cabasa, shaker et cloche : salsa, bossa nova, fête' },
  { id: 'pianofm', nom: 'Piano électrique FM', court: 'P.FM', fam: 'synthe', comfort: [36, 88], range: [24, 96], weight: 1.1, preset: 'piano', gm: 5, pan: -0.05, sample: 'vc_fmpiano', nouveau: true, role: 'Le piano électrique cristallin des synthés FM des années 80 : nostalgie, séries rétro' },
  // ---------- Banque 2.5 : enregistrements libres VSCO 2 et VCSL (Versilian Studios, CC0) ----------
  { id: 'vibarchet', nom: 'Vibraphone à l\'archet', court: 'Vib.a.', fam: 'rares', comfort: [57, 88], range: [53, 89], weight: 0.8, preset: 'glass', gm: 11, pan: -0.15, sample: 'vc_vibbow', role: 'Lames frottées à l\'archet de contrebasse : halo spectral, science-fiction' },
  { id: 'psalterion', nom: 'Psaltérion à archet', court: 'Psal.', fam: 'rares', comfort: [70, 90], range: [67, 93], weight: 0.8, preset: 'glass', gm: 110, pan: 0.12, sample: 'vc_psaltery', role: 'Cithare médiévale frottée : fragile, féerique, un peu hantée' },
  { id: 'flexatone', nom: 'Flexatone', court: 'Flex.', fam: 'rares', comfort: [60, 65], range: [60, 71], weight: 1, preset: 'saw', gm: 79, pan: 0.1, sample: 'vc_flexatone', hits: ['Vibré', 'Vibré 2', 'Long', 'Rapide'], preview: 'coup', role: 'Lame d\'acier qui ondule : dessins animés, frissons, fantômes' },
  { id: 'sirene', nom: 'Sirène', court: 'Sir.', fam: 'rares', comfort: [60, 67], range: [60, 71], weight: 2, preset: 'saw', gm: 125, pan: 0, sample: 'vc_siren', hits: ['Sirène 1', 'Sirène 2', 'Sirène 3', 'Sirène 4', 'Sirène 5'], preview: 'coup', role: 'La sirène d\'orchestre de Varèse (Ionisation) : alarme, ville, danger' },
  { id: 'ocean', nom: 'Tambour océan', court: 'Océan', fam: 'rares', comfort: [60, 64], range: [60, 71], weight: 1, preset: 'tamtam', gm: 122, pan: 0, sample: 'vc_ocean', hits: ['Vague', 'Vague 2', 'Vague 3'], preview: 'coup', role: 'Billes qui roulent sur une peau : le ressac de la mer' },
  { id: 'vibraslap', nom: 'Vibraslap', court: 'Vslap', fam: 'rares', comfort: [60, 62], range: [60, 71], weight: 1, preset: 'marimba', gm: 0, drum: 58, pan: 0.15, sample: 'vc_vibraslap', hits: ['Claquement', 'Claquement 2'], preview: 'coup', role: 'Mâchoire qui claque et grelotte : western spaghetti, surprise' },
  { id: 'triangle', nom: 'Triangle', court: 'Trg.', fam: 'percu', comfort: [60, 64], range: [60, 71], weight: 0.8, preset: 'bells', gm: 0, drum: 81, pan: 0.2, sample: 'vc_triangle', hits: ['Coup', 'Étouffé', 'Roulement'], preview: 'rythme', role: 'Éclat de lumière au sommet de l\'orchestre (Do coup, Ré étouffé, Mi roulement)' },
  { id: 'tambourin', nom: 'Tambourin', court: 'Tamb.', fam: 'percu', comfort: [60, 64], range: [60, 71], weight: 1.2, preset: 'snare', gm: 0, drum: 54, pan: -0.15, sample: 'vc_tamb', hits: ['Coup', 'Roulement', 'Secoué'], preview: 'rythme', role: 'Danse, fête, Espagne et Orient (Do coup, Ré roulement, Mi secoué)' },
  { id: 'grelots', nom: 'Grelots', court: 'Grel.', fam: 'percu', comfort: [60, 62], range: [60, 71], weight: 1, preset: 'bells', gm: 0, drum: 83, pan: 0.18, sample: 'vc_sleigh', hits: ['Coup', 'Secoué'], preview: 'rythme', role: 'Clochettes de traîneau : Noël, neige, galop' },
  { id: 'carillon', nom: 'Carillon à vent', court: 'Car.', fam: 'percu', comfort: [60, 64], range: [60, 71], weight: 0.8, preset: 'bells', gm: 0, drum: 84, pan: -0.2, sample: 'vc_marktree', hits: ['Montée', 'Descente', 'Au hasard'], preview: 'coup', role: 'La cascade scintillante des films : magie, souvenir, réveil' },
  { id: 'crecelle', nom: 'Crécelle', court: 'Créc.', fam: 'percu', comfort: [60, 64], range: [60, 71], weight: 1.2, preset: 'snare', gm: 0, pan: 0.1, sample: 'vc_ratchet', hits: ['Tour', 'Rapide', 'Lent'], preview: 'coup', role: 'Roue dentée qui crépite : comédie, Till l\'Espiègle de Strauss' },
  { id: 'fouet', nom: 'Fouet', court: 'Fouet', fam: 'percu', comfort: [60, 62], range: [60, 71], weight: 1.5, preset: 'snare', gm: 0, pan: 0, sample: 'vc_slapstick', hits: ['Claquement'], preview: 'rythme', role: 'Deux planches qui claquent : le coup de fouet du Concerto de Ravel' },
  { id: 'grossecaisse', nom: 'Grosse caisse', court: 'G.C.', fam: 'percu', comfort: [36, 48], range: [24, 72], weight: 4, preset: 'taiko', gm: 0, drum: 35, pan: 0, sample: 'vc_bassdrum', hits: ['Coup', 'Roulement', 'Crescendo'], preview: 'rythme', role: 'Le grondement de l\'orchestre symphonique (Do coup, Ré roulement, Mi crescendo)' },
  { id: 'didgeridoo', nom: 'Didgeridoo', court: 'Didg.', fam: 'monde', comfort: [60, 69], range: [60, 71], weight: 2, preset: 'sax', gm: 109, pan: 0, sample: 'vc_didge', hits: ['Bourdon', 'Bourdon 2', 'Phrase', 'Phrase 2', 'Cri', 'Phrase 3'], preview: 'coup', role: 'Bourdon d\'Australie : transe, terre rouge, origine du monde' },
  { id: 'dantranh', nom: 'Đàn tranh', court: 'Đàn', fam: 'monde', comfort: [48, 83], range: [47, 86], weight: 0.9, preset: 'harp', gm: 107, pan: -0.12, sample: 'vc_dantranh', role: 'Cithare vietnamienne aux notes ondulantes : rizières, brume, poésie' },
  { id: 'balafon', nom: 'Balafon', court: 'Bal.', fam: 'monde', comfort: [62, 88], range: [58, 92], weight: 1, preset: 'marimba', gm: 12, pan: 0.14, sample: 'vc_balafon', role: 'Xylophone d\'Afrique de l\'Ouest à calebasses, bourdonnant et chaleureux' },
  { id: 'darbouka', nom: 'Darbouka', court: 'Darb.', fam: 'monde', comfort: [60, 67], range: [60, 71], weight: 1.4, preset: 'taiko', gm: 0, pan: 0.1, sample: 'vc_darbuka', hits: ['Dum', 'Tek', 'Ka', 'Tek 2', 'Slap'], preview: 'rythme', role: 'Tambour en gobelet du Maghreb et du Moyen-Orient' },
  { id: 'tambourcadre', nom: 'Tambour sur cadre', court: 'T.cad.', fam: 'monde', comfort: [60, 65], range: [60, 71], weight: 1.4, preset: 'taiko', gm: 0, pan: -0.1, sample: 'vc_framedrum', hits: ['Grave', 'Grave étouffé', 'Aigu', 'Aigu étouffé'], preview: 'rythme', role: 'Grand tambour plat joué à la main : rituel, voyage, Méditerranée' },
  // 3.17 : pour les modèles « jeu vidéo » et « folk-rock » (batterie synthétisée, guitare et basse électriques)
  { id: 'batterie', nom: 'Batterie', court: 'Batt.', fam: 'percu', comfort: [60, 71], range: [24, 107], weight: 2, preset: 'bells', gm: 0, pan: 0, kit: true, hits: KIT_HITS, preview: 'rythme', nouveau: true, role: 'Kit de batterie synthétisé (Do grosse caisse, Ré caisse claire, Mi et Fa charleston, Sol et La toms, Si crash) : rock, trip-hop, folk-rock de jeu vidéo' },
  { id: 'guitelec', nom: 'Guitare électrique', court: 'Gt.él.', fam: 'pincees', comfort: [40, 76], range: [40, 88], weight: 1.4, preset: 'guitar', gm: 27, pan: -0.3, sample: 'acoustic_guitar_steel', voice: { bright: 0.25, gain: 1.15 }, nouveau: true, role: 'Cordes métalliques à passer dans l\'effet « Ampli guitare » : crunch, riffs, arpèges saturés' },
  { id: 'basselec', nom: 'Basse électrique', court: 'B.él.', fam: 'pincees', comfort: [28, 55], range: [28, 62], weight: 2, preset: 'guitar', gm: 33, pan: 0, sample: 'acoustic_bass', voice: { bright: 0.2, gain: 1.2 }, nouveau: true, role: 'Basse aux doigts, ronde et présente : groove, folk-rock, trip-hop' },

];

INSTRUMENTS.push(...CINEMATIC,...PERFORMANCE_INSTRUMENTS);
const BY_ID = Object.fromEntries(INSTRUMENTS.map(i => [i.id, i]));
export function inst(id) { return BY_ID[id] || (id && /^pk_/.test(id) ? missingInstrument(id) : undefined); }
// Instruments d'une banque ajoutée (voir packs.js)
export function unregisterBank(id){for(let n=INSTRUMENTS.length-1;n>=0;n--)if(INSTRUMENTS[n].pack===id){delete BY_ID[INSTRUMENTS[n].id];INSTRUMENTS.splice(n,1);}}
export function registerInstrument(I) {
  if (BY_ID[I.id] && !BY_ID[I.id].missing) return;
  const idx = INSTRUMENTS.findIndex(x => x.id === I.id);
  if (idx >= 0) INSTRUMENTS.splice(idx, 1);
  INSTRUMENTS.push(I); BY_ID[I.id] = I;
}
// Projet qui utilise une banque absente : un piano de remplacement, sans planter
function missingInstrument(id) {
  const I = { ...BY_ID.piano, id, nom: 'Instrument d\'une banque absente', court: '?', missing: true, sample: null, role: 'Ajoute la banque de sons de ce projet dans les Réglages' };
  BY_ID[id] = I;
  return I;
}

export const DYNAMICS = [
  { id: 'p', label: 'p', vel: 0.42, nom: 'piano' },
  { id: 'mp', label: 'mp', vel: 0.55, nom: 'mezzo-piano' },
  { id: 'mf', label: 'mf', vel: 0.68, nom: 'mezzo-forte' },
  { id: 'f', label: 'f', vel: 0.84, nom: 'forte' },
  { id: 'ff', label: 'ff', vel: 0.98, nom: 'fortissimo' },
];
export function dyn(id) { return DYNAMICS.find(d => d.id === id) || DYNAMICS[2]; }

// Écart d'une note par rapport à la zone confortable : 0 = dedans, 1 = zone praticable, 2 = hors limites
export function rangeStatus(instrument, midi) {
  if (midi >= instrument.comfort[0] && midi <= instrument.comfort[1]) return 0;
  if (midi >= instrument.range[0] && midi <= instrument.range[1]) return 1;
  return 2;
}

// Variantes de son : même instrument, autre couleur (et autre programme General MIDI à l'export)
export const VARIANTS = {
  strings: [
    { id: 'ensemble', nom: 'Ensemble', aide: 'Tout le pupitre, son plein' },
    { id: 'solo', nom: 'Solo', aide: 'Un seul musicien, intime et expressif', gm: { vln1: 40, vln2: 40, vla: 41, vc: 42, cb: 43 } },
    { id: 'sourdine', nom: 'Sourdine', aide: 'Feutré, voilé, mystérieux' },
    { id: 'epique', nom: 'Épique', aide: 'Large et brillant, pour les grands moments', gm: 49 },
    { id: 'chambre', nom: 'Chambre', aide: 'Petit ensemble enregistré pupitre par pupitre : réaliste, intime et détaillé' },
  ],
  brass: [
    { id: 'classique', nom: 'Classique', aide: 'Noble, rond' },
    { id: 'epique', nom: 'Épique', aide: 'Massif, « braam » de bande-annonce' },
    { id: 'sourdine', nom: 'Sourdine', aide: 'Nasillard, lointain, tendu', gm: 59, only: ['cor', 'tp'] },
    { id: 'harmon', nom: 'Sourdine harmon', aide: 'Le son feutré et métallique du jazz de Miles Davis', gm: 59, only: ['tp'] },
    { id: 'solo', nom: 'Solo expressif', aide: 'Un seul musicien enregistré, avec vibrato : idéal pour une mélodie chantante', only: ['tp', 'tb'] },
  ],
  flute: [
    { id: 'classique', nom: 'Classique', aide: 'Clair et chantant' },
    { id: 'aerienne', nom: 'Aérienne', aide: 'Beaucoup de souffle, comme une flûte du monde', gm: 77 },
    { id: 'solo', nom: 'Solo expressif', aide: 'Flûte soliste enregistrée, vibrato chantant', only: ['fl'] },
  ],
  reed: [
    { id: 'classique', nom: 'Classique', aide: 'Son d\'orchestre, droit et rond', only: ['hb', 'bn'] },
    { id: 'solo', nom: 'Solo expressif', aide: 'Soliste enregistré avec vibrato : mélodies tendres et lyriques', only: ['hb', 'bn'] },
  ],
  piano: [
    { id: 'feutre', nom: 'Feutré cinéma', aide: 'Doux, proche, mécanique audible : le piano des films intimistes' },
    { id: 'concert', nom: 'Concert', aide: 'Grand piano clair et précis' },
    { id: 'cinema', nom: 'Cinéma ample', aide: 'Pédale enfoncée et halo à l\'octave, très large' },
  ],
  celesta: [
    { id: 'celesta', nom: 'Célesta', aide: 'Féerique, la fée Dragée' },
    { id: 'glock', nom: 'Glockenspiel', aide: 'Lames métalliques, brillant et perçant', gm: 9 },
    { id: 'boite', nom: 'Boîte à musique', aide: 'Fragile, enfantin, souvent inquiétant au cinéma', gm: 10 },
  ],
  choir: [
    { id: 'aah', nom: 'Aah', aide: 'Voix ouvertes, puissantes' },
    { id: 'ooh', nom: 'Ooh', aide: 'Voix rondes et sombres', gm: 53 },
    { id: 'mmm', nom: 'Bouches fermées', aide: 'Fredonné, très doux' },
  ],
  pad: [
    { id: 'chaude', nom: 'Chaude', aide: 'Analogique, enveloppante' },
    { id: 'sombre', nom: 'Sombre', aide: 'Grondement sourd pour les scènes de tension', gm: 95 },
    { id: 'cristal', nom: 'Cristal', aide: 'Aigus scintillants, ambiance rêveuse', gm: 88 },
  ],
  organ: [
    { id: 'eglise', nom: 'Grand orgue', aide: 'Tous les jeux, ample' },
    { id: 'doux', nom: 'Jeux doux', aide: 'Flûtes de l\'orgue, très tendre' },
    { id: 'positif', nom: 'Orgue positif', aide: 'Petit orgue Renaissance, flûtes anciennes et douces' },
  ],
  cymbal: [
    { id: 'crash', nom: 'Crash', aide: 'Un coup éclatant' },
    { id: 'roll', nom: 'Roulement', aide: 'Frémissement qui enfle, idéal avant un sommet' },
  ],
  taiko: [
    { id: 'taiko', nom: 'Taikos', aide: 'Gros tambours japonais, percutants' },
    { id: 'grosse', nom: 'Grosse caisse', aide: 'Grave de concert, plus rond' },
  ],
};

const VARIANT_KEY = { organ: 'organ', cymbal: 'cymbal', strings: 'strings', horn: 'brass', trumpet: 'brass', trombone: 'brass', tuba: 'brass', flute: 'flute', oboe: 'reed', bassoon: 'reed', piano: 'piano', celesta: 'celesta', choir: 'choir', pad: 'pad', taiko: 'taiko' };

export function variantsOf(instrument) {
  if (!instrument) return [];
  const extensions=INSTRUMENTS.filter(i=>i.extensionTargets?.includes(instrument.id)).map(i=>({id:i.id,nom:i.nom,aide:i.role}));
  const base=instrument.pack?[]:(VARIANTS[VARIANT_KEY[instrument.preset]] || []).filter(v => !v.only || v.only.includes(instrument.id));
  return base.concat(extensions.length&&!base.length?[{id:'original',nom:'Son d’origine'},...extensions]:extensions);
}

export function extensionInstrument(id,variant){const i=BY_ID[variant];return BY_ID[id]?.fam==='cordes'&&i?.extensionTargets?.includes(id)?i:null;}

// Modes de jeu possibles : pizz. et trémolo pour les cordes, staccato là où de vrais coups courts sont enregistrés
const STAC_IDS = ['vln1', 'vln2', 'vla', 'vc', 'cb', 'fl', 'picc', 'flalt', 'hb', 'ca', 'cl', 'clb', 'bn', 'cbn', 'cor', 'tp', 'bugle', 'tb', 'cimb', 'tu', 'euph'];
// Modes de jeu : nom, explication pour débutant, symbole affiché sur la note
export const ART_INFO = {
  detach:{nom:'Attaques séparées',aide:'Chaque note repart sur une tenue ; aucun intervalle legato ne se déclenche.',sym:'sep',cat:'duree',long:true},
  rleg:{nom:'Legato enregistré',aide:'Notes liées : transition réellement enregistrée si disponible ; sinon attaque ordinaire. Voir la couverture dans Source · qualité.',sym:'Lr',cat:'duree',long:true},
  // longueur et liaison
  leg: { nom: 'Legato', aide: 'Notes liées sans attaque marquée : une phrase chantée d\'un seul souffle', sym: '⁀', cat: 'duree', long: true },
  stac: { nom: 'Staccato', aide: 'Notes courtes et piquées (vraies attaques enregistrées)', sym: '•', cat: 'duree' },
  spic: { nom: 'Spiccato', aide: 'Très court et léger, rebondi : course, pizzicato d\'archet, nervosité', sym: '‧', cat: 'duree' },
  // attaque et nuance
  accent: { nom: 'Accent', aide: 'Attaque appuyée qui retombe aussitôt : pour marquer un temps fort', sym: '>', cat: 'attaque' },
  marc: { nom: 'Marcato', aide: 'Très appuyé et un peu détaché : marche, fanfare, puissance', sym: '^', cat: 'attaque' },
  sfz: { nom: 'Sforzando', aide: 'Coup très fort, chute immédiate puis remontée : l\'effet dramatique des cuivres de cinéma', sym: 'sfz', cat: 'attaque', long: true },
  fp: { nom: 'Forte-piano', aide: 'Attaque forte puis aussitôt douce et tenue : surprise, suspense', sym: 'fp', cat: 'attaque', long: true },
  cresc: { nom: 'Crescendo', aide: 'La note part doucement et enfle jusqu\'à la fin', sym: '<', cat: 'attaque', long: true },
  swell: { nom: 'Soufflet', aide: 'La note enfle puis s\'éteint, comme une vague ou une respiration', sym: '<>', cat: 'attaque', long: true },
  // ornements
  trill: { nom: 'Trille', aide: 'Alternance très rapide avec la note voisine de la gamme : ornement, oiseau, nervosité', sym: 'tr', cat: 'orne', long: true },
  grace: { nom: 'Appoggiature', aide: 'Petite note voisine jouée juste avant : ornement baroque, folklore', sym: '♪', cat: 'orne' },
  roll: { nom: 'Roulement', aide: 'Frappes très rapides qui enflent', sym: '≈', cat: 'orne', long: true },
  // couleur du son
  pizz: { nom: 'Pizzicato', aide: 'Cordes pincées avec le doigt', sym: 'pz', cat: 'son' },
  trem: { nom: 'Trémolo', aide: 'Archet frotté très vite : tension, frisson', sym: '≋', cat: 'son', long: true },
  pont: { nom: 'Sul ponticello', aide: 'Archet près du chevalet : son métallique et fantomatique, idéal pour l\'angoisse', sym: 'pont', cat: 'son', long: true },
  tasto: { nom: 'Sul tasto', aide: 'Archet sur la touche : son doux et voilé, comme une flûte lointaine', sym: 'tasto', cat: 'son', long: true },
  vib: { nom: 'Vibrato expressif', aide: 'La note ondule doucement après l\'attaque : solo lyrique, émotion', sym: '∿', cat: 'son', long: true },
  flutter: { nom: 'Frullato', aide: 'Langue roulée dans l\'instrument : son grondant, sauvage, bourdon d\'insecte', sym: '✻', cat: 'son', long: true },
  mute: { nom: 'Étouffé', aide: 'Note courte et sourde, la main posée sur les cordes (palm mute) : rythmique rock', sym: 'pm', cat: 'son' },
  // glissés
  scoop: { nom: 'Attaque glissée', aide: 'La note arrive en glissant par en dessous : jazz, voix, expressivité', sym: '↗', cat: 'gliss' },
  fall: { nom: 'Chute', aide: 'La note glisse vers le grave en s\'éteignant : cuivres jazz, effet comique ou tragique', sym: '↘', cat: 'gliss', long: true },
  doit: { nom: 'Envolée', aide: 'À la fin, la note s\'envole vers l\'aigu en s\'éteignant (doit) : big band, cuivres', sym: '⤴', cat: 'gliss', long: true },
  bend: { nom: 'Bend', aide: 'La note monte d\'un ton en tirant la corde : solo de guitare', sym: '⤒', cat: 'gliss', long: true },
};
export const ART_CATS = [
  { id: 'duree', nom: 'Longueur et liaison' }, { id: 'attaque', nom: 'Attaque et nuance' }, { id: 'orne', nom: 'Ornements' },
  { id: 'son', nom: 'Couleur du son' }, { id: 'gliss', nom: 'Glissés' },
];

// Articulations du moteur proposées selon le type d'instrument
const GLIDE_FAMS = ['cordes', 'bois', 'cuivres', 'voix', 'synthe', 'monde', 'rares', 'epique'];
const WIND_IDS = ['panflute', 'shakuhachi', 'ocarina', 'cornemuse', 'shehnai', 'harmonica', 'didgeridoo'];
const GUITAR = id => ['guit', 'guitf', 'cbjazz'].includes(id) || /^pk_(gt|power|basse|fretless|slap|leadsaw)/.test(id);
export function artsOf(id,variant=null) {
  const I = BY_ID[id];
  if (!I) return [];
  const ext=extensionInstrument(id,variant);if(ext)return ext.arts.slice();
  if(I.arts)return I.arts.slice();
  const arts = [];
  const winds = I.fam === 'bois' || I.fam === 'cuivres' || WIND_IDS.includes(id);
  if (I.hits || I.stack && I.preview === 'coup') arts.push('accent', 'marc');
  else if (['claviers', 'pincees', 'percu'].includes(I.fam) && !['orgue', 'harmonium'].includes(id)) arts.push('accent', 'marc', 'spic', 'trill', 'grace');
  else {
    arts.push('leg', 'spic', 'accent', 'marc', 'fp', 'cresc', 'swell', 'sfz', 'trill', 'grace', 'vib');
    if (GLIDE_FAMS.includes(I.fam)) arts.push('scoop', 'fall');
  }
  if (winds) arts.push('flutter');
  if (I.fam === 'cuivres' || /^sax/.test(id)) arts.push('doit');
  if (I.fam === 'cordes' && id !== 'fiddle' && !I.pack) arts.push('pizz', 'trem', 'pont', 'tasto');
  if (GUITAR(id)) arts.push('mute', 'bend', 'vib', 'scoop', 'fall');
  if (STAC_IDS.includes(id) || I.stacSample) arts.push('stac');
  const ORDER = Object.keys(ART_INFO);
  return [...new Set(arts)].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
}

export function variantOf(instrument, variants) {
  const list = variantsOf(instrument);
  if (!list.length) return null;
  const id = variants && variants[instrument.id];
  return list.find(v => v.id === id) || list[0];
}

// Programme General MIDI selon la variante choisie
export function gmOf(instrument, variants) {
  const v = variantOf(instrument, variants);
  if (v && v.gm !== undefined) return typeof v.gm === 'object' ? (v.gm[instrument.id] ?? instrument.gm) : v.gm;
  return instrument.gm;
}

// Percussions à plusieurs sons : Do = 1er son, Ré = 2e, Mi = 3e… (les touches noires reprennent la blanche d'en dessous)
const WHITE_INDEX = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
export function hitLabel(I, m) {
  if (I && I.drumNames) {
    const keys = Object.keys(I.drumNames).map(Number).sort((a, b) => a - b), lo = keys[0];
    const f = I.drumNames[m] !== undefined ? m : lo + (((m - lo) % 24) + 24) % 24;
    return I.drumNames[f] || '';
  }
  if (!I || !I.hits) return null;
  const pc = ((m % 12) + 12) % 12;
  if ([1, 3, 6, 8, 10].includes(pc)) return '';
  return I.hits[WHITE_INDEX[pc] % I.hits.length];
}


