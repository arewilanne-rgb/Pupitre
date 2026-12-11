// 3.28.1 : feuille « Régler cet instrument » d'une banque ajoutée (famille, volume, réverbération de la banque, réglages
// des nouvelles pistes), classement automatique par famille et signalement des banques en double.
import { h, sheet, toast, seg, haptic, confirmSheet } from './ui.js';
import { state, updateSettings } from './state.js';
import { inst, FAMILIES } from './instruments.js';
import { installedPacks, onBankInstalled } from './packs.js';
import { sampleMeta } from './samples.js';
import { bankProgram } from './bank-program.js';
import { renderOffline, setBusParams, refreshBankFx, transport } from './audio.js';
import { analyzeBuffer } from './daw/automaster.js';
import { previewInstrument } from './sons.js';
import { CONFIG_FAMS, REVERB_MODES, DB_RANGE, MAKEUP_MAX_DB, autoMakeupGainDb, setBankConf, setBankNames, bankConfOf, withBankConf, classifySuggestions, withClassification, guessFor, originalFamily, isUnclassified, familyName, probableDuplicates, bankInstruments, bankKey } from './bank-config.js';

const mib = n => (n / 1048576).toFixed(n >= 100 * 1048576 ? 0 : 1) + ' Mio';
const packName = id => installedPacks().find(p => p.id === id)?.nom || '';

// Réglages enregistrés → instruments chargés et moteur. À appeler au démarrage et après tout changement.
export function applyBankSettings() {
  setBankNames(packName);
  setBankConf(state.settings.bankConf);
  refreshBankFx();
}
function save(next) {
  updateSettings(s => { if (Object.keys(next).length) s.bankConf = next; else delete s.bankConf; });
  applyBankSettings();
  document.dispatchEvent(new CustomEvent('bank-config'));
}
// Au démarrage : applique les réglages ; ensuite, toute banque ajoutée est classée d'office par famille d'après son nom.
// Les banques déjà là avant cette version ne changent pas sans ton accord (bouton « Classer » du gestionnaire).
export function initBankConfig() {
  applyBankSettings();
  onBankInstalled(meta => {
    if (state.settings.bankAutoClass === false) return;
    setBankNames(packName); setBankConf(state.settings.bankConf);
    const ids = new Set((meta.instruments || []).map(I => I.id)), list = classifySuggestions(state.settings.bankConf).filter(x => ids.has(x.I.id));
    setTimeout(() => autoLevel(meta.instruments || []), 1500);
    if (!list.length) { applyBankSettings(); return; }
    save(withClassification(state.settings.bankConf, list));
    const fams = [...new Set(list.map(x => familyName(x.fam)))];
    setTimeout(() => toast(`Rangé dans ${fams.join(', ')} d’après le nom · modifiable dans « Régler »`), 1200);
  });
}

// 3.29.26 : volume réel d'un instrument : trois notes de 3 s dans sa tessiture, rendues hors ligne à 22 kHz. On mesure
// le début de chaque note (1,5 s) : un piano ou une harpe qui s'éteint n'est plus jugé plus faible qu'une note tenue.
// Avant, chaque famille visait un instrument de Pupitre ; « Claviers » et « Raretés » visaient le piano intégré,
// 15 dB plus doux que les cordes à vélocité égale : « Mettre au niveau » baissait Felt & Fog au lieu de le monter.
// La cible est maintenant le niveau commun de l'orchestre (violoncelles, violons, chœur, flûte).
const ORCHESTRA = ['vc', 'vln1', 'choeur', 'fl'];
let orchestraLevel = null;
async function measure(I) {
  const [lo, hi] = I.comfort || [48, 72], span = hi - lo, notes = [lo + span * 0.25, lo + span * 0.5, lo + span * 0.75].map(m => Math.round(m));
  const bus = 'bank-level'; setBusParams(bus, { gain: 1, pan: 0 });
  const ev = notes.map((midi, i) => ({ inst: I.id, midi, beat: i * 3.5, dur: 3, vel: 0.7, opts: { bus } }));
  const buf = await renderOffline(ev, 60, 10.5, 22050, null, { mastering: [], raw: true, tailSeconds: 0.5 });
  const sr = buf.sampleRate, ch = Math.min(2, buf.numberOfChannels);
  let peak = 0;for (let c = 0; c < ch; c++) for (const v of buf.getChannelData(c)) peak = Math.max(peak, Math.abs(v));
  let energy = 0, n = 0;
  for (let k = 0; k < notes.length; k++) {
    const from = Math.floor(k * 3.5 * sr), len = Math.min(Math.floor(1.5 * sr), buf.length - from);if (len <= 0) continue;
    const part = new AudioBuffer({ length: len, sampleRate: sr, numberOfChannels: ch });
    for (let c = 0; c < ch; c++) part.copyToChannel(buf.getChannelData(c).subarray(from, from + len), c);
    const l = analyzeBuffer(part).lufs;if (Number.isFinite(l) && l > -80) { energy += 10 ** (l / 10); n++; }
  }
  if (!n || peak < 1e-5) throw Error('Le rendu de cet instrument est silencieux');
  return { lufs: 10 * Math.log10(energy / n), peakDb: 20 * Math.log10(peak) };
}
async function orchestraTarget() {
  if (orchestraLevel != null) return orchestraLevel;
  const levels = [];for (const id of ORCHESTRA) { const I = inst(id);if (I) try { levels.push((await measure(I)).lufs); } catch (_) {} }
  levels.sort((a, b) => a - b);orchestraLevel = levels.length ? levels[Math.floor(levels.length / 2)] : -23;return orchestraLevel;
}
// Écart (dB) à appliquer pour que l'instrument joue au niveau de l'orchestre de Pupitre, sans que ses notes les plus
// fortes (vélocité maximale) dépassent −3 dBFS : au-delà, le limiteur de sécurité écraserait les attaques.
let lastMeasure = null;
const fmtDb = x => Number.isFinite(x) ? (x > 0 ? '+' : '') + x.toFixed(1).replace('.', ',') : '?';
// 3.29.38 : une seule mesure à la fois (réglage automatique à l'import et bouton « Régler » pouvaient se croiser), et
// après chaque mesure les réglages ACTUELS sont rétablis, pas ceux du début (un changement fait pendant la mesure
// était annulé dans le moteur jusqu'au prochain réglage).
let levelQueue = Promise.resolve();
export function suggestLevel(I, options = {}) {
  const run = levelQueue.then(() => suggestLevelNow(I, options));
  levelQueue = run.catch(() => {});
  return run;
}
async function suggestLevelNow(I, { allowBoost = true } = {}) {
  // 3.29.32 : mesure sans réglage de l'utilisateur ; si le gain nécessaire ferait saturer les attaques, le renfort
  // (compression douce + limiteur) est proposé et le gain recalculé à travers lui, jusqu'au niveau de l'orchestre.
  const target = await orchestraTarget();
  const measureWith = async patch => { setBankConf(withBankConf(state.settings.bankConf, I, { db: null, boost: null, ...patch })); try { return await measure(I); } finally { setBankConf(state.settings.bankConf); } };
  const m0 = await measureWith({}), own = m0.lufs, meta0 = sampleMeta(I.sample), fmt0 = meta0 ? bankProgram(meta0)?.format : null, regs0 = meta0?.regions || [];
  const quadVel = !!meta0?.mapped && (fmt0 === 'sfz' || fmt0 === 'sf2' || !regs0.some(r => r.velocityMode === 'linear'));
  const tMax = regs0.length ? Math.max(0, ...regs0.map(r => r.ampVelTrack ?? 1)) : 1;
  const velMarginDb = meta0?.mapped ? 20 * Math.log10(1 / Math.max(0.1, 1 - tMax + tMax * (quadVel ? 0.49 : 0.7))) : 20 * Math.log10(1 / 0.7);
  const peakAtMax = m0.peakDb + velMarginDb;
  const want = Math.max(-DB_RANGE, Math.min(DB_RANGE, Math.round((target - own) * 2) / 2));
  const room = Math.floor((-3 - peakAtMax) * 2) / 2;
  if (want <= room || !allowBoost) { const capped = want > room, db = capped ? Math.max(-DB_RANGE, room) : want; return withMakeup({ db, boost: false, ref: 'l’orchestre de Pupitre', own, target, capped, peakAtMax, result: own + db }, own, db, peakAtMax); }
  let db = want, level = own + db;
  for (let k = 0; k < 3; k++) { const m = await measureWith({ db, boost: true }); level = m.lufs; const step = target - level; if (Math.abs(step) < 0.5) break; db = Math.max(-DB_RANGE, Math.min(DB_RANGE, Math.round((db + step) * 2) / 2)); }
  return withMakeup({ db, boost: true, ref: 'l’orchestre de Pupitre', own, target, capped: Math.abs(target - level) > 1.5, peakAtMax, result: level }, own, db, peakAtMax);
}
// Cahier « niveau, dynamique et relief » (lot 1) : rattrapage automatique vers −16 dBFS RMS, borné à +14 dB et
// plafonné par les crêtes (pics sous −1 dBFS après volume et rattrapage). La mesure LUFS de l'instrument tient
// lieu de RMS actif : c'est le niveau perçu du rendu réel, nuances hautes comprises.
function withMakeup(result, own, db, peakAtMax) {
  const makeup = autoMakeupGainDb(own, peakAtMax + Math.max(0, db));
  return { ...result, amakeup: makeup >= 0.05 ? Math.round(makeup * 10) / 10 : 0 };
}
// 3.29.26 : chaque instrument d'une banque ajoutée est mis au niveau de l'orchestre dès l'import (réglable ensuite)
async function autoLevel(instruments) {
  if (state.settings.bankAutoLevel === false || !instruments.length) return;
  for (let tries = 0; transport.playing && tries < 60; tries++) await new Promise(r => setTimeout(r, 2000));
  let next = state.settings.bankConf, done = 0, capped = 0;
  for (const I0 of instruments) {
    const I = inst(I0.id);if (!I || I.missing || I.stack || bankConfOf(I).db || bankConfOf(I).amakeup != null || !sampleMeta(I.sample)?.mapped) continue;
    try { const r = await suggestLevel(I);if (r.db || r.amakeup) { next = withBankConf(next, I, { db: r.db || null, boost: r.boost || null, amakeup: r.amakeup || null });done++;if (r.capped) capped++; } } catch (_) {}
  }
  if (!done) return;
  save(next);toast(`Volume de ${done} instrument${done > 1 ? 's' : ''} réglé au niveau de l’orchestre${capped ? ' (limité pour garder les attaques)' : ''} · modifiable dans « Régler »`);
}

export function openBankConfig(instId, onChange = () => {}) {
  sheet('Régler cet instrument', (body, close) => {
    const draw = () => {
      const I = inst(instId); if (!I || !I.pack || I.missing) { close(); return; }
      const c = bankConfOf(I), meta = sampleMeta(I.sample), guess = isUnclassified(I) ? guessFor(I) : null, orig = originalFamily(I);
      const set = patch => { save(withBankConf(state.settings.bankConf, I, patch)); onChange(); draw(); };
      const hasReverb = !!meta?.dfx?.chain?.some(e => e.type === 'reverb' || e.type === 'conv');
      body.innerHTML = '';
      const fam = h('select', { class: 'field', 'aria-label': 'Famille de l’instrument' }, ...CONFIG_FAMS.map(f => h('option', { value: f }, FAMILIES[f].nom + (f === orig ? ' (d’origine)' : f === guess ? ' (conseillée)' : ''))));
      fam.value = I.fam; fam.addEventListener('change', () => { haptic('select'); set({ fam: fam.value }); });
      const db = c.db || 0, dbLabel = h('b', {}, (db > 0 ? '+' : '') + db.toFixed(1).replace('.', ',') + ' dB');
      const slider = h('input', { type: 'range', min: String(-DB_RANGE), max: String(DB_RANGE), step: '0.5', value: String(db), 'aria-label': 'Volume de l’instrument en décibels' });
      slider.addEventListener('input', () => { const v = +slider.value; dbLabel.textContent = (v > 0 ? '+' : '') + v.toFixed(1).replace('.', ',') + ' dB'; });
      slider.addEventListener('change', () => set({ db: +slider.value || null }));
      const status = h('p', { class: 'fine', role: 'status' });
      const auto = h('button', { class: 'btn small', onclick: async () => {
        if (transport.playing) { toast('Arrête la lecture avant la mesure'); return; }
        auto.disabled = true; status.textContent = 'Écoute de l’instrument…';
        try { const r = await suggestLevel(I); lastMeasure = { ...r, instId: I.id }; set({ db: r.db || null, boost: r.boost || null, amakeup: r.amakeup || null }); toast(r.db ? `Volume réglé à ${r.db > 0 ? '+' : ''}${String(r.db).replace('.', ',')} dB${r.boost ? ' avec renfort' : ''}, au niveau de ${r.ref}${r.capped ? ' (au plus près)' : ''}` : `Déjà au niveau de ${r.ref}${r.amakeup ? ` · rattrapage +${String(r.amakeup).replace('.', ',')} dB` : ''}`); }
        catch (e) { status.textContent = e.message || 'Mesure impossible'; auto.disabled = false; }
      } }, 'Mettre au niveau de l’orchestre de Pupitre');
      body.append(
        h('p', { class: 'sheet-text' }, h('b', {}, I.nom), packName(I.pack) ? ' · ' + packName(I.pack) : ''),
        h('button', { class: 'btn small', onclick: () => previewInstrument(I) }, 'Écouter'),
        h('p', { class: 'sheet-label' }, 'Famille'), fam,
        h('p', { class: 'fine' }, 'La famille range l’instrument dans le choix des sons et règle sa place sur la scène, les ambiances proposées, les motifs et les conseils d’orchestration. Cordes, bois, cuivres et chœur reçoivent aussi le jeu expressif d’office (réglable sur chaque piste).' + (guess && guess !== I.fam ? ' D’après son nom : ' + familyName(guess) + '.' : '')),
        meta?.mapped ? h('p', { class: 'sheet-label' }, 'Volume ', dbLabel) : null,
        meta?.mapped ? slider : null,
        meta?.mapped ? (() => {
          const mk = c.amakeup || 0, mkLabel = h('b', {}, '+' + mk.toFixed(1).replace('.', ',') + ' dB');
          const mkSlider = h('input', { type: 'range', min: '0', max: String(MAKEUP_MAX_DB), step: '0.5', value: String(mk), 'aria-label': 'Rattrapage de niveau de la banque en décibels' });
          mkSlider.addEventListener('input', () => { mkLabel.textContent = '+' + (+mkSlider.value).toFixed(1).replace('.', ',') + ' dB'; });
          mkSlider.addEventListener('change', () => { haptic('select'); set({ amakeup: +mkSlider.value || null }); });
          return [h('p', { class: 'sheet-label' }, 'Rattrapage de niveau ', mkLabel), mkSlider, h('p', { class: 'fine' }, 'Remonte une banque enregistrée trop bas (cible −16 dB RMS), sans jamais l’atténuer ni pousser ses crêtes au-delà de −1 dBFS. Réglé d’office à l’import ; tu peux le changer ici.')];
        })() : null,
        meta?.mapped ? h('div', { class: 'row-gap wrap' }, auto) : null,
        meta?.mapped ? status : null,
        meta?.mapped ? h('label', { class: 'fine', style: 'display:flex;gap:8px;align-items:center' }, (() => { const b = h('input', { type: 'checkbox', checked: !!c.boost }); b.addEventListener('change', () => { haptic('select'); set({ boost: b.checked || null }); }); return b; })(), h('span', {}, h('b', {}, 'Renfort'), ' : compression douce et limiteur, pour monter une banque très basse sans faire saturer ses attaques. Activé seul par la mise au niveau quand il le faut.')) : null,
        meta?.mapped && lastMeasure?.instId === I.id ? h('p', { class: 'fine' }, `Mesure : instrument seul ${fmtDb(lastMeasure.own)} LUFS · crête au fort ${fmtDb(lastMeasure.peakAtMax)} dBFS · orchestre ${fmtDb(lastMeasure.target)} LUFS · résultat ${fmtDb(lastMeasure.result)} LUFS${lastMeasure.boost ? ' (avec renfort)' : ''}.`) : null,
        meta?.mapped ? h('p', { class: 'fine' }, 'S’applique à toutes les pistes qui jouent cet instrument, sans toucher à leurs faders. Les échantillons ne sont pas modifiés.') : null,
        hasReverb ? h('p', { class: 'sheet-label' }, 'Réverbération de la banque') : null,
        hasReverb ? seg(Object.entries(REVERB_MODES).map(([value, label]) => ({ value, label })), c.rev || 'bank', v => set({ rev: v }), 'wrap') : null,
        hasReverb ? h('p', { class: 'fine' }, (c.rev === 'room' ? 'Le dosage de la banque part dans la salle partagée du morceau : tous tes instruments sonnent dans le même lieu, et une seule réverbération est calculée au lieu d’une par piste.' : c.rev === 'off' ? 'L’instrument est sec : à placer dans tes propres salles et effets. Sa réverbération n’est plus calculée.' : 'La banque garde sa propre réverbération, calculée pour chaque piste qui la joue. En lecture légère, elle passe d’elle-même dans la salle partagée.') + ' Le bouton de réverbération de la piste continue de régler le dosage.') : null,
        h('p', { class: 'sheet-label' }, 'Sur une nouvelle piste : jeu'),
        seg([{ value: '', label: 'Détaché' }, { value: 'leg', label: 'Lié' }, { value: 'port', label: 'Portamento' }], c.legato || '', v => set({ legato: v || null })),
        h('p', { class: 'sheet-label' }, 'Sur une nouvelle piste : roue de modulation'),
        seg([{ value: '', label: 'Nuance' }, { value: 'vibrato', label: 'Vibrato' }, { value: 'filtre', label: 'Filtre' }], c.mod || '', v => set({ mod: v || null })),
        h('p', { class: 'fine' }, 'Ces deux choix sont donnés aux pistes qui prennent cet instrument. Les pistes existantes gardent leurs réglages.'),
        Object.keys(c).length ? h('button', { class: 'btn ghost', onclick: () => confirmSheet('Rétablir', `Rendre « ${I.nom} » tel que la banque l’a fourni (famille, volume, réverbération) ?`, 'Rétablir', () => { const next = { ...(state.settings.bankConf || {}) }; delete next[bankKey(I)]; save(next); onChange(); draw(); }) }, 'Rétablir les réglages d’origine') : null);
      body.append(fidelityBlock(I));
    };
    draw();
  });
}

// Bloc du gestionnaire de banques : classement automatique des instruments encore rangés dans « Raretés »
export function classifyBlock(onChange = () => {}) {
  const box = h('div');
  const draw = () => {
    box.replaceChildren();
    const list = classifySuggestions(state.settings.bankConf), configured = bankInstruments().filter(I => Object.keys(bankConfOf(I)).length).length;
    if (list.length) {
      const names = list.slice(0, 4).map(x => `${x.I.nom} → ${familyName(x.fam)}`).join(' · ');
      box.append(h('section', { class: 'pack-card bank-tool-card' }, h('b', {}, `${list.length} instrument${list.length > 1 ? 's' : ''} à ranger par famille`),
        h('p', { class: 'fine' }, names + (list.length > 4 ? '…' : '')),
        h('p', { class: 'fine' }, 'Les instruments importés arrivent tous dans « Raretés ». Rangés dans leur famille, ils reçoivent la bonne place sur scène, les bonnes ambiances et, pour les cordes, bois, cuivres et chœurs, le jeu expressif. Chaque choix reste modifiable.'),
        h('button', { class: 'btn small primary', onclick: () => { save(withClassification(state.settings.bankConf, list)); toast(`${list.length} instrument${list.length > 1 ? 's rangés' : ' rangé'} par famille`); onChange(); draw(); } }, 'Ranger automatiquement')));
    } else if (configured) box.append(h('p', { class: 'fine' }, `${configured} instrument${configured > 1 ? 's réglés' : ' réglé'} (famille, volume ou réverbération). Ouvre « Instruments et détails » puis « Régler » pour modifier.`));
  };
  draw(); return box;
}
// 3.29.27 : fiche de fidélité à l'auteur : ce que Pupitre reproduit, approche ou ignore pour ce preset
export function fidelityBlock(I) {
  const f = I?.fidelity, box = h('details', { class: 'fidelity-card' }, h('summary', { class: 'sheet-label' }, 'Fidélité à l’auteur'));
  if (!f) {
    // 3.29.28 : la fiche est calculée à la lecture de la banque : une banque lue par une version plus ancienne doit être mise à jour
    const pack = installedPacks().find(p => p.id === I.pack);
    box.open = true;
    box.append(h('p', { class: 'fine' }, 'Cette banque a été lue par une version plus ancienne de Pupitre : mets-la à jour pour voir ce qui est reproduit, approché ou ignoré du réglage de l’auteur (et profiter des dernières améliorations). Projets et réglages sont conservés.'),
      pack?.externalType === 'decent' ? h('button', { class: 'btn small primary', onclick: () => import('./bank-manager-ui.js').then(m => m.updateBankSheet(pack)) }, 'Mettre à jour cette banque') : null);
    return box;
  }
  const list = (title, items, mark) => items?.length ? [h('p', { class: 'fine' }, h('b', {}, mark + ' ' + title + ' (' + items.length + ')')), h('ul', { class: 'fine fidelity-list' }, ...items.map(x => h('li', {}, x)))] : [];
  box.append(...list('Reproduit', f.reproduced, '✓'), ...list('Approché', f.approximated, '≈'), ...list('Ignoré', f.ignored, '✕'));
  if (!f.reproduced?.length && !f.approximated?.length && !f.ignored?.length) box.append(h('p', { class: 'fine' }, 'Preset simple : cartographie et réglages de l’auteur repris tels quels.'));
  return box;
}
// Bloc du gestionnaire : mise au niveau de tous les instruments importés, mesurés un par un
export function levelBlock(onChange = () => {}) {
  const box = h('section', { class: 'pack-card bank-tool-card' }), status = h('p', { class: 'fine', role: 'status' });
  const todo = () => bankInstruments().filter(I => !I.stack && !I.hits && !I.drum && !I.kit && !I.drumNames && sampleMeta(I.sample)?.mapped);
  let running = false, stop = false;
  const draw = () => {
    const list = todo(), done = list.filter(I => bankConfOf(I).db !== undefined).length;
    box.replaceChildren(h('b', {}, 'Volume des banques'),
      h('p', { class: 'fine' }, 'Chaque banque arrive avec son propre niveau : certaines jouent 10 à 20 dB sous l’orchestre de Pupitre et paraissent ternes ou absentes. Cette mesure joue trois notes de chaque instrument (sans son) et règle son volume sur l’instrument de Pupitre de la même famille. Les pistes qui jouent déjà ces instruments changeront de volume d’autant ; les faders ne bougent pas.'),
      status,
      h('div', { class: 'row-gap wrap' },
        h('button', { class: 'btn small primary', disabled: !list.length || running, onclick: async () => {
          if (transport.playing) { toast('Arrête la lecture avant la mesure'); return; }
          running = true; stop = false; draw(); let next = state.settings.bankConf, n = 0, failed = 0;
          for (const I of list) {
            if (stop) break;
            status.textContent = `Écoute de « ${I.nom} » (${++n}/${list.length})…`;
            try { const r = await suggestLevel(I); next = withBankConf(next, I, { db: r.db || null, boost: r.boost || null, amakeup: r.amakeup || null }); save(next); } catch (_) { failed++; }
            await new Promise(r => setTimeout(r, 30));
          }
          running = false; status.textContent = stop ? 'Mesure arrêtée : les instruments déjà mesurés gardent leur réglage.' : `${n - failed} instrument${n - failed > 1 ? 's' : ''} mis au niveau${failed ? ' · ' + failed + ' non mesurable' + (failed > 1 ? 's' : '') : ''}.`;
          onChange(); draw();
        } }, list.length ? `Mettre au niveau (${list.length} instrument${list.length > 1 ? 's' : ''})` : 'Aucun instrument importé à mesurer'),
        running ? h('button', { class: 'btn small ghost', onclick: () => { stop = true; } }, 'Arrêter') : null),
      !running && done ? h('p', { class: 'fine' }, `${done} instrument${done > 1 ? 's ont' : ' a'} déjà un volume réglé ; la mesure les recalcule.`) : null);
  };
  draw(); return box;
}
// Bloc du gestionnaire : banques probablement installées deux fois
export function duplicatesBlock() {
  const groups = probableDuplicates(installedPacks()); if (!groups.length) return null;
  const used = p => { const ids = new Set(p.instruments.map(I => I.id)); return (state.project.song?.tracks || []).filter(t => ids.has(t.inst)).length; };
  return h('section', { class: 'pack-card bank-tool-card' }, h('b', {}, 'Banques probablement en double'),
    ...groups.map(g => h('p', { class: 'fine' }, `« ${g[0].nom || g[0].id} » : ${g.length} copies de ${mib(g[0].bytes || 0)} · ` + g.map((p, i) => `copie ${i + 1} : ${used(p)} piste(s) du studio`).join(', ') + '.')),
    h('p', { class: 'fine' }, 'Garde la copie que tes pistes utilisent et retire l’autre avec son bouton « Retirer » : tu récupères sa place. Vérifie aussi tes autres morceaux du carnet avant de retirer.'));
}


