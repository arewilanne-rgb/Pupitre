// Official offers checked on 2026-11-05. Links do not mean audio is installed.
export const FREE_INSTRUMENTS=Object.freeze([
 {id:'slinky-violin',name:'Slinky Violin',maker:'Decent Samples',route:'preset',price:'free',formats:['Decent Sampler','SFZ'],url:'https://www.decentsamples.com/product/slinky-violin-free/',help:'Violon relié à un ressort, avec résonances métalliques. Télécharge la version Decent Sampler ou SFZ et ses sons. Commence par le preset simple ; les commandes de modulation du lecteur original ne sont pas transférées.'},
 {id:'violin-experiments',name:'Violin Experiments',maker:'Mark (Nowa) Taylor',route:'preset',price:'free',formats:['Decent Sampler'],url:'https://www.decentsamples.com/product/violin-experiments-by-mark-nowa-taylor/',help:'Archets agressifs, glissandos, tremolos et micro-intervalles. Télécharge les fichiers Decent Sampler. Pour Violin Experiments 1.0.1 : huit articulations progressives Naturel ↔ Expérimental, boucles en fondu, convolution avec l’IR et commandes CC1/CC11. Réverbération adaptée à Pupitre ; fenêtres de fondu longues bornées à la demi-boucle. Les seize variantes statiques restent disponibles.'},
 {id:'marxophone',name:'Marxophone',maker:'Decent Samples',route:'preset',price:'free',formats:['Decent Sampler','SFZ'],url:'https://www.decentsamples.com/product/mandolin-guitarophone-marxophone/',help:'Cithare à marteaux métalliques, sons pincés et textures. Télécharge la version Decent Sampler ou SFZ. Choisis un preset à la fois : aucun échantillon de ta sélection ne sera retiré automatiquement.'},
 {id:'box-violin-harmonics',name:'Box Violin Harmonics',maker:'Decent Samples',route:'preset',price:'free',formats:['SFZ'],url:'https://www.decentsamples.com/product/box-violin-harmonics-kontakt-ableton-sfz-free/',help:'Harmoniques d’un violon artisanal. Choisis impérativement la version SFZ avec ses WAV : aucune version Decent Sampler n’est annoncée pour cette banque. Le fichier Kontakt seul ne peut pas être importé.'}
].map(p=>Object.freeze({...p,verifiedOn:'2026-11-05'})));
// Discovery only. Their actual archives have not been downloaded or validated.
export const FREE_DISCOVERIES=Object.freeze([
 ...FREE_INSTRUMENTS.map(p=>({name:p.name,url:p.url,formats:p.formats.join(' / '),sound:p.help.split('. ')[0],prepared:true})),
 {name:'Resonator Glockenspiel',url:'https://www.decentsamples.com/product/resonator-glockenspiel-free/',formats:'Decent Sampler / SFZ',sound:'Glockenspiel ancien avec tubes résonateurs'},
 {name:'Box Harp',url:'https://www.decentsamples.com/product/box-harp-free/',formats:'Decent Sampler / SFZ',sound:'Harpe artisanale construite dans une boîte en bois'},
 {name:'Sonic Toothbrush',url:'https://www.decentsamples.com/product/sonic-toothbrush-free/',formats:'Decent Sampler',sound:'Brosse à dents électrique transformée en sons de synthèse'},
 {name:'Metal Desk Lamp',url:'https://www.decentsamples.com/product/metal-desk-lamp/',formats:'Decent Sampler',sound:'Percussions issues d’une lampe métallique'},
 {name:'Santa Monica Waves & Bells',url:'https://www.decentsamples.com/product/santa-monica-waves-bells-free/',formats:'Decent Sampler',sound:'Vagues et clochettes transformées en nappes'},
 {name:'The Ektara',url:'https://www.decentsamples.com/product/the-ektara-by-rajobrata-das/',formats:'Decent Sampler',sound:'Instrument à corde indien pour lignes mélodiques et bourdons'},
 {name:'Gourd Kalimba',url:'https://www.decentsamples.com/product/gourd-kalimba-mbira-thumb-piano-kontakt/',formats:'Decent Sampler',sound:'Kalimba à caisse de résonance en calebasse'},
 {name:'Electron Echo Mini Piano',url:'https://www.decentsamples.com/product/electron-echo-mini-piano/',formats:'Decent Sampler / SFZ',sound:'Petit clavier électronique vintage au caractère instable'},
 {name:'Dave Choir',url:'https://www.decentsamples.com/product/dave-choir-kontakt/',formats:'Decent Sampler / SFZ',sound:'Chœur assemblé à partir de prises multiples d’une même voix'},
 {name:'Tiger Xylophone',url:'https://www.decentsamples.com/product/tiger-xylophone-kontakt-sfz/',formats:'SFZ',sound:'Petit xylophone jouet'},
 {name:'Balloon Drum',url:'https://www.decentsamples.com/product/balloon-drum-kontakt-sfz/',formats:'SFZ',sound:'Percussion artisanale utilisant un ballon'},
 {name:'London Overground Train',url:'https://www.decentsamples.com/product/london-overground-train-proof-of-concept-kontakt-sfz/',formats:'SFZ',sound:'Instrument expérimental fondé sur un enregistrement de train'},
 {name:'Box Violin Sustains & Swells',url:'https://www.decentsamples.com/product/box-violin-sustains-swells-kontakt-sfz-free/',formats:'Decent Sampler / SFZ',sound:'Notes tenues et gonflements d’un violon fabriqué dans une boîte'},
 {name:'Stella Mandolin & Warps',url:'https://www.decentsamples.com/product/stella-mandolin/',formats:'Decent Sampler',sound:'Mandoline ancienne et nappes issues de pédales d’effets'},
 {name:'Dave’s Modular Synth Vol. 1',url:'https://www.decentsamples.com/product/daves-modular-synth-vol-1-free/',formats:'Decent Sampler',sound:'Sons échantillonnés d’un synthétiseur modulaire'},
 {name:'Banjo Ukulele',url:'https://www.decentsamples.com/product/banjo-ukulele-banjolele-kontakt-sfz-free/',formats:'Decent Sampler / SFZ',sound:'Petit instrument hybride entre banjo et ukulélé'}
].map(p=>Object.freeze({...p,price:'free',verifiedOn:'2026-11-05'})));


