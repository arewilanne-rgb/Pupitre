// 3.28.1 : réglages d'un instrument de banque ajoutée, gardés dans les réglages de l'appli (settings.bankConf) :
// famille (rangement, scène, jeu expressif, ambiances, conseils), volume, réverbération de la banque (celle de la
// banque, la salle partagée du morceau, ou coupée) et réglages donnés aux nouvelles pistes (jeu lié, roue).
// La clé d'un instrument est faite de sa source et de son nom : elle survit à une réinstallation de la banque.
// Aucun échantillon n'est modifié ; retirer un réglage rend l'instrument tel que la banque l'a fourni.
import { INSTRUMENTS, FAMILIES, inst } from './instruments.js';

export const CONFIG_FAMS = ['cordes', 'bois', 'cuivres', 'voix', 'claviers', 'pincees', 'percu', 'synthe', 'monde', 'epique', 'rares'];
export const REVERB_MODES = { bank: 'Celle de la banque', room: 'Salle partagée du morceau', off: 'Coupée' };
export const DB_RANGE = 36; // 3.29.26 : 18 → 30 dB ; 3.29.32 : 36 dB, avec le renfort (banques Pianobook livrées très bas)
// Cahier « niveau, dynamique et relief » (lot 1) : rattrapage automatique du niveau d'une banque trop basse,
// mesuré hors lecture (RMS actif des couches de vélocité haute, cible −16 dBFS RMS). Jamais d'atténuation
// (borne basse 0 dB), au plus +14 dB, et jamais au-delà de ce que les crêtes de la banque permettent
// (plafond anti-écrêtage : les pics doivent rester sous −1 dBFS après le gain).
export const MAKEUP_TARGET_DB = -16;
export const MAKEUP_MAX_DB = 14;
export function autoMakeupGainDb(rmsDb, peakDb) {
  if (!Number.isFinite(rmsDb)) return 0;
  const lift = Math.min(MAKEUP_MAX_DB, Math.max(0, MAKEUP_TARGET_DB - rmsDb));
  if (!Number.isFinite(peakDb)) return lift;
  return Math.max(0, Math.min(lift, -1 - peakDb));
}

const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const original = new WeakMap(); // instrument → { fam, cinematic } tels que la banque les a fournis
let conf = {};
let gains = new Map(), reverbs = new Map(), boosts = new Set(), signature = '';

const keep = I => { if (!original.has(I)) original.set(I, { fam: I.fam, cinematic: I.cinematic }); return original.get(I); };
export const bankKey = I => norm(I.source || I.pack) + '/' + norm(I.nom);
export const bankInstruments = () => INSTRUMENTS.filter(I => I.pack && !I.missing);
// instrument importé sans famille connue : rangé d'office dans « Raretés » par les convertisseurs
export const isUnclassified = I => !!I.pack && keep(I).fam === 'rares' && keep(I).cinematic === 'Sound Design';
export const originalFamily = I => keep(I).fam;

// Famille devinée d'après le nom (anglais et français). L'ordre compte : « Tenor Saxophone » est un bois avant
// d'être une voix de ténor, « 12 String » une guitare avant d'être des cordes frottées.
const RULES = [
  ['bois', /\b(sax|saxo|saxophone|saxophones|clarinet|clarinets|clarinette|oboe|oboes|hautbois|bassoon|basson|piccolo|recorder|flute|flutes|ocarina|woodwind|woodwinds|bois|low whistle|tin whistle|irish whistle|penny whistle|cor anglais|english horn|duduk|shakuhachi|bansuri|pan ?flute)\b/],
  ['pincees', /\b(guitar|guitars|guitare|guitares|12 string|harp|harps|harpe|mandolin|mandoline|banjo|ukulele|lute|luth|zither|cithare|dulcimer|pizzicato|pizz|plucked|bouzouki|charango|oud|koto|kora|guzheng|pipa|balalaika)\b/],
  ['cordes', /\b(violin|violins|violon|violons|viola|violas|cello|cellos|celli|violoncelle|violoncelles|contrabass|contrebasse|contrebasses|double bass|string|strings|cordes|strands|quartet|quatuor|fiddle|erhu)\b/],
  ['cuivres', /\b(trumpet|trumpets|trompette|trompettes|trombone|trombones|french horn|horn|horns|cor|cors|tuba|tubas|brass|cuivre|cuivres|bugle|cornet|flugelhorn|euphonium)\b/],
  ['voix', /\b(choir|choirs|choeur|choeurs|chorus|voice|voices|voix|vocal|vocals|vox|soprano|sopranos|tenor|tenors|baritone|singer|singers|chant|chants|spellsinger)\b/],
  ['percu', /\b(drum|drums|percussion|percussions|perc|taiko|taikos|timpani|timbales|cymbal|cymbals|snare|kick|marimba|xylophone|vibraphone|glockenspiel|bell|bells|cloche|cloches|gong|kalimba|handpan|tambour|tambours|shaker|tabla|gamelan)\b/],
  ['claviers', /\b(piano|pianos|keys|rhodes|wurlitzer|organ|organs|orgue|orgues|celesta|harpsichord|clavecin|harmonium|upright|felt|clavinet)\b/],
  ['synthe', /\b(synth|synths|synthe|synthes|synthesizer|pad|pads|analog|moog|juno|prophet|wavetable|epharus|drone|drones|texture|textures|atmosphere|atmospheres|ambient)\b/],
  ['monde', /\b(sitar|bagpipe|bagpipes|cornemuse|accordion|accordeon|didgeridoo|ney|hulusi|dizi|bandoneon|harmonica)\b/],
];
export function guessFamily(name, context = '') {
  for (const text of [norm(name), norm(name + ' ' + context)]) for (const [fam, re] of RULES) if (re.test(text)) return fam;
  return null;
}
let packNameOf = () => '';
// nom de la banque d'un instrument (fourni par l'appli : ce module ne lit pas le stockage des banques)
export function setBankNames(fn) { packNameOf = typeof fn === 'function' ? fn : () => ''; }
export const guessFor = I => guessFamily(I.nom, (I.source || '') + ' ' + (packNameOf(I.pack) || ''));

const clean = e => {
  const out = {};
  if (e && CONFIG_FAMS.includes(e.fam)) out.fam = e.fam;
  if (e && Number.isFinite(e.db) && Math.abs(e.db) >= 0.05) out.db = Math.max(-DB_RANGE, Math.min(DB_RANGE, Math.round(e.db * 10) / 10));
  if (e && Number.isFinite(e.amakeup) && e.amakeup >= 0.05) out.amakeup = Math.max(0, Math.min(MAKEUP_MAX_DB, Math.round(e.amakeup * 10) / 10));
  if (e && (e.rev === 'room' || e.rev === 'off')) out.rev = e.rev;
  if (e && (e.legato === 'leg' || e.legato === 'port')) out.legato = e.legato;
  if (e && (e.mod === 'vibrato' || e.mod === 'filtre')) out.mod = e.mod;
  if (e && e.boost === true) out.boost = true;
  return out;
};
// Réglages validés (fichier de réglages abîmé ou venu d'une autre version : seules les valeurs connues restent)
export function sanitizeBankConf(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, e] of Object.entries(raw).slice(0, 2000)) { if (typeof k !== 'string' || k.length > 200) continue; const c = clean(e); if (Object.keys(c).length) out[k] = c; }
  return out;
}
export const bankConfOf = I => (I && conf[bankKey(I)]) || {};
export const hasBankConf = I => Object.keys(bankConfOf(I)).length > 0;

// Applique les réglages aux instruments chargés. À rappeler après un changement de réglages ou l'ajout d'une banque.
export function setBankConf(raw) {
  conf = sanitizeBankConf(raw); gains = new Map(); reverbs = new Map(); boosts = new Set(); const sig = [];
  for (const I of bankInstruments()) {
    const o = keep(I), c = bankConfOf(I);
    I.fam = c.fam || o.fam;
    if (c.fam && c.fam !== o.fam) delete I.cinematic; else if (o.cinematic !== undefined) I.cinematic = o.cinematic;
    if (I.sample && (c.db || c.amakeup)) gains.set(I.sample, Math.pow(10, ((c.db || 0) + (c.amakeup || 0)) / 20));
    else if (I.sample) gains.delete(I.sample);
    if (I.sample && c.rev) reverbs.set(I.sample, c.rev);
    if (I.sample && c.boost) boosts.add(I.sample);
    if (c.fam || c.db || c.rev || c.boost || c.amakeup) sig.push([I.id, c.fam || '', c.db || 0, c.rev || '', c.boost ? 1 : 0, c.amakeup || 0]);
  }
  signature = sig.length ? JSON.stringify(sig.sort((a, b) => a[0].localeCompare(b[0]))) : '';
  return conf;
}
// Lus par le moteur à chaque note ou à la création des effets d'une piste
export const bankGain = sample => gains.get(sample) || 1;
export const bankReverbMode = sample => reverbs.get(sample) || 'bank';
// 3.29.32 : renfort (compression douce puis limiteur) pour monter une banque très basse sans faire saturer ses attaques
export const bankBoost = sample => !!sample && boosts.has(sample);
// Ce qui change le son : entre dans la signature du mélange préparé
export const bankSoundSignature = () => signature;

// Nouveaux réglages après modification d'un instrument (objet à ranger dans settings.bankConf)
export function withBankConf(all, I, patch) {
  const next = { ...sanitizeBankConf(all) }, k = bankKey(I), merged = { ...(next[k] || {}) };
  for (const [name, value] of Object.entries(patch)) { if (value === null || value === undefined || value === '') delete merged[name]; else merged[name] = value; }
  // choisir la famille d'origine ou le réglage neutre revient à ne rien régler
  if (merged.fam === originalFamily(I)) delete merged.fam;
  if (merged.rev === 'bank') delete merged.rev;
  const c = clean(merged);
  if (Object.keys(c).length) next[k] = c; else delete next[k];
  return next;
}
// Classement automatique : propositions pour les instruments importés encore rangés dans « Raretés »
export function classifySuggestions(all = conf) {
  const cur = sanitizeBankConf(all);
  return bankInstruments().filter(I => isUnclassified(I) && !cur[bankKey(I)]?.fam).map(I => ({ I, fam: guessFor(I) })).filter(x => x.fam && x.fam !== 'rares');
}
export function withClassification(all, list = classifySuggestions(all)) {
  let next = sanitizeBankConf(all);
  for (const { I, fam } of list) next = withBankConf(next, I, { fam });
  return next;
}
// Réglages donnés à une piste qui prend cet instrument (seulement ce que l'utilisateur a choisi pour la banque)
export function applyTrackDefaults(track, instId = track?.inst) {
  const I = inst(instId); if (!track || !I || !I.pack) return track;
  const c = bankConfOf(I);
  if (c.legato) track.legato = c.legato;
  if (c.mod) track.modMode = c.mod;
  return track;
}
export const familyName = fam => FAMILIES[fam]?.nom || fam;

// Banques probablement en double : même nom et même taille logique, ou même source, sous deux identifiants
export function probableDuplicates(packs) {
  const groups = new Map();
  for (const p of packs || []) {
    const size = p.logicalBytes || p.bytes || 0; if (size < 1048576) continue;
    const key = p.sourceHash && p.externalType !== 'sf2' ? 'h:' + p.sourceHash : 'n:' + norm(p.nom || p.id) + ':' + p.instruments.length + ':' + Math.round(size / 1048576);
    if (!groups.has(key)) groups.set(key, []); groups.get(key).push(p);
  }
  return [...groups.values()].filter(g => g.length > 1).map(g => g.slice().sort((a, b) => (b.installedAt || 0) - (a.installedAt || 0)));
}


