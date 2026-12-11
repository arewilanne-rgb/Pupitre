// Import sources; no publisher audio is bundled.
import {FREE_INSTRUMENTS} from './free-instruments.js';
export const EXTERNAL_INSTRUMENTS=Object.freeze([
 ...FREE_INSTRUMENTS,
 {id:'fountain-wires',name:'Fountain Wires',maker:'Soundiron',route:'preset',price:'paid',url:'https://soundiron.com/products/fountain-wires',help:'Choisis un preset .dspreset dans le ZIP de ta banque, avec son dossier de WAV. Les contrôles et effets du lecteur original ne sont pas exécutés.'},
 {id:'nightmare-violin',name:'Nightmare Violin',maker:'Soundiron',route:'preset',price:'paid',url:'https://soundiron.com/products/nightmare-violin',help:'Choisis un preset .dspreset et ses WAV. Une articulation ou un preset à la fois permet de vérifier le résultat avant d’en ajouter d’autres.'},
 {id:'kaivo',name:'Kaivo — sons échantillonnés',maker:'Madrona Labs',route:'capture',price:'paid',url:'https://www.madronalabs.com/products/kaivo',help:'Kaivo est un synthétiseur pour ordinateur. Le kit MIDI permet d’enregistrer un son dans ton DAW puis de l’importer ici. Ses paramètres de synthèse et modulations restent sur l’ordinateur.'},
 {id:'aquaalt',name:'Aquaalt',maker:'Soundiron',route:'samples',price:'paid',url:'https://soundiron.com/products/hopkin-instrumentarium-aquaalt',help:'Choisis les WAV accessibles d’une articulation et d’un micro. Vérifie les notes, nuances et prises alternées avant l’installation. Un .nki seul ne contient pas une cartographie lisible par Pupitre.'},
 {id:'handsome-dan',name:'Handsome Dan',maker:'Soundiron',route:'samples',price:'paid',url:'https://soundiron.com/products/hopkin-instrumentarium-handsome-dan',help:'Choisis un ensemble cohérent de WAV : même articulation et même micro. La banque complète est volumineuse ; aucun échantillon ne sera retiré automatiquement de ta sélection.'},
 {id:'weighted-strings',name:'Weighted Strings',maker:'Soundiron',route:'samples',price:'paid',url:'https://soundiron.com/products/hopkin-instrumentarium-weighted-strings',help:'Sépare la lyre, la cithare et les positions de micro. Les WAV choisis sont conservés à leur fréquence et précision d’origine ; les paramètres Kontakt ne sont pas lus.'},
 {id:'bowed-gamelan',name:'Bowed Gamelan',maker:'Soniccouture',route:'capture',price:'paid',url:'https://www.soniccouture.com/en/products/p56-bowed-gamelan/',help:'La version actuelle utilise Kontakt Player. Si ton édition ne fournit pas de WAV/SFZ accessibles, importe un rendu personnel autorisé avec le kit MIDI. Les conteneurs protégés ne sont pas ouverts.'}
]);
export function externalInstrument(id){const p=EXTERNAL_INSTRUMENTS.find(x=>x.id===id);if(!p)throw Error('Instrument externe inconnu');return p;}


