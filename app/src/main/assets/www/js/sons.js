import {bankExpressionFacts} from './bank-expression.js';
import {bankCoverage,coverageAlternatives} from './bank-coverage.js';
import {bankProgram} from './bank-program.js';
import {installedPacks} from './packs.js';
import { sampleMeta, sampleName, loadManifest } from './samples.js';
// Feuille « Sons » : écouter chaque instrument et choisir sa variante (solo, sourdine, épique, feutré…).
import { h, svg, ICONS, haptic, sheet, seg, toast } from './ui.js';
import { state, update, save, updateSettings } from './state.js';
import { INSTRUMENTS, FAMILIES, variantsOf, variantOf,extensionInstrument } from './instruments.js';
import { playNote, ensureAudio, audioCtx, setMix, preload } from './audio.js';
import { ctxOf, arrangement, tracksEvents, chordLoopEvents, layerEvents } from './render.js';
import {loadQualityFacts,qualityFacts,assessInstrument,qualityChoice,alternativeIds,ACOUSTIC_IDS} from './instrument-quality.js';
const reviewOf=I=>{const name=sampleName(I.id,state.project.variants?.[I.id]);return assessInstrument(I,sampleMeta(name),state.settings.instrumentQuality,qualityFacts(name));};

// Courte phrase de démonstration dans la tonalité du projet, au centre du registre de l'instrument
let previewSerial=0;
export async function previewInstrument(I,{phrase='normal',notes:requestedNotes=null}={}) {
  const request=++previewSerial;
  ensureAudio();
  const probe = [];
  if(requestedNotes){const notes=requestedNotes.filter(m=>Number.isInteger(m)&&m>=I.range[0]&&m<=I.range[1]).slice(0,6);await preload(notes.map(midi=>({inst:I.id,midi,vel:.6,dur:2})),1500);if(request!==previewSerial)return;const start=audioCtx().currentTime+.05;notes.forEach((m,i)=>playNote(I.id,m,start+i*2.3,2,.6));return;}
  for (let m = I.comfort[0]; m <= I.comfort[1]; m += 4) probe.push({ inst: I.id, midi: m });
  await preload(probe, 1500);
  if(request!==previewSerial)return;
  const t0 = audioCtx().currentTime + 0.05;
  if(phrase==='sustain'){
    const [lo,hi]=I.comfort,notes=[lo,Math.round((lo+hi)/2),hi];
    notes.forEach((m,i)=>playNote(I.id,m,t0+i*3.3,3,[.3,.6,.85][i]));return;
  }
  if (I.id === 'impact') { playNote('impact', 28, t0, 2, 0.9); return; }
  if (I.id === 'taiko') {
    [[0, 1], [0.32, 0.6], [0.64, 0.75], [0.96, 1], [1.44, 0.8]].forEach(([d, a]) => playNote('taiko', 40, t0 + d, 0.4, a));
    return;
  }
  if (I.preview === 'coup') { playNote(I.id, Math.round((I.comfort[0] + I.comfort[1]) / 2), t0, 2.5, 0.85); return; }
  if (I.preview === 'rythme') {
    const m = Math.round((I.comfort[0] + I.comfort[1]) / 2);
    [[0, 0, 1], [0.25, 0, 0.6], [0.5, 4, 0.8], [0.75, 0, 0.6], [1, 7, 1], [1.5, 4, 0.8]].forEach(([d, k, a]) => playNote(I.id, m + k, t0 + d, 0.25, a));
    return;
  }
  if (I.id === 'timp') { [0, 0.4, 0.8].forEach((d, i) => playNote('timp', [45, 40, 45][i], t0 + d, 0.5, 0.8)); return; }
  const { chords } = ctxOf(state.project);
  const c = chords[0];
  const mid = Math.round((I.comfort[0] + I.comfort[1]) / 2) - 5;
  let root = mid;
  while (((root % 12) + 12) % 12 !== c.rootPc) root--;
  const third = root + ((c.pcs[1] - c.pcs[0] + 12) % 12);
  const fifth = root + ((c.pcs[2] - c.pcs[0] + 12) % 12);
  const sustained = ['choir', 'pad', 'strings', 'horn', 'trombone', 'tuba'].includes(I.preset);
  const notes = [root, third, fifth, root + 12];
  const step = sustained ? 0.42 : 0.3;
  notes.forEach((m, i) => playNote(I.id, Math.max(I.comfort[0],Math.min(I.comfort[1],m)), t0 + i * step, i === 3 ? (sustained ? 1.6 : 1.2) : step * 0.95, 0.72));
}

// Instruments réellement utilisés par le projet (accords, pistes, couches, arrangement)
export function usedInstruments(p) {
  const ids = new Set();
  [chordLoopEvents(p), tracksEvents(p), layerEvents(p), arrangement(p).events].forEach(list => list.forEach(e => ids.add(e.inst)));
  // 3.29.39 : les pistes du studio comptent aussi (avant : seuls les anciens ateliers, la liste restait vide)
  for (const t of (p.song && p.song.tracks) || []) {
    const src = t.freeze?.original || t;
    if (src.type !== 'audio' && (src.clips || []).some(c => (c.notes || []).length)) ids.add(src.inst);
  }
  return INSTRUMENTS.filter(i => ids.has(i.id));
}

const volOf = (p, id) => (p.mix && p.mix[id] && typeof p.mix[id].vol === 'number' ? p.mix[id].vol : 1);
const mutedOf = (p, id) => !!(p.mix && p.mix[id] && p.mix[id].mute);

export function openSoundsSheet(startTab = 'volumes') {
  ensureAudio();
  let tab = startTab;
  let showAll = false;
  let solo = null; // écoute en solo d'un instrument, sans modifier le projet
  const applySolo = () => {
    if (!solo) { setMix(state.project.mix); return; }
    const m = {};
    INSTRUMENTS.forEach(i => { m[i.id] = { vol: volOf(state.project, i.id), mute: i.id !== solo }; });
    setMix(m);
  };
  sheet('Sons', body => {
    const drawVolumes = () => {
      const p = state.project;
      const list = showAll ? INSTRUMENTS : usedInstruments(p);
      body.append(
        h('p', { class: 'sheet-text' }, 'Règle le volume de chaque instrument dans tout le projet : écoute, ateliers, export WAV, et volume de piste (CC7) dans le MIDI. Un instrument coupé disparaît aussi du MIDI.'),
        h('div', { class: 'row-gap wrap' },
          h('button', { class: 'btn small' + (window.pupitreTogglePlay ? '' : ' hidden'), onclick: () => { haptic('tap'); if (window.pupitreTogglePlay) window.pupitreTogglePlay(); } }, svg(ICONS.play), 'Écouter'),
          h('button', { class: 'btn small ghost', onclick: () => { haptic('tap'); showAll = !showAll; draw(); } }, showAll ? 'Seulement ceux du projet' : 'Tous les instruments'),
          h('button', { class: 'btn small ghost', onclick: () => { haptic('tap'); solo = null; update(pr => { pr.mix = {}; }); setMix({}); draw(); } }, 'Tout à 100 %')));
      if (!list.length) body.append(h('p', { class: 'fine' }, 'Aucun instrument ne joue encore dans ce projet.'));
      list.forEach(I => {
        const vol = volOf(p, I.id), muted = mutedOf(p, I.id);
        const id = 'vol-' + I.id;
        const val = h('span', { class: 'mix-val mono' }, muted ? 'coupé' : Math.round(vol * 100) + ' %');
        const input = h('input', { id, type: 'range', class: 'range', min: '0', max: '1.5', step: '0.05', value: vol, 'aria-label': 'Volume ' + I.nom });
        input.addEventListener('input', () => {
          const v = +input.value;
          val.textContent = Math.round(v * 100) + ' %';
          state.project.mix = { ...(state.project.mix || {}), [I.id]: { vol: v, mute: false } };
          applySolo();
          save();
        });
        input.addEventListener('change', () => { update(() => {}); applySolo(); });
        body.append(h('section', { class: 'mix fam-' + I.fam + (muted ? ' muted' : '') + (solo === I.id ? ' solo' : '') },
          h('div', { class: 'mix-head' },
            h('span', { class: 'fam-dot' }),
            h('label', { class: 'mix-name', for: id }, I.nom),
            val,
            h('button', {
              class: 'mix-btn' + (solo === I.id ? ' on solo' : ''), 'aria-pressed': solo === I.id ? 'true' : 'false', 'aria-label': 'Écouter ' + I.nom + ' seul',
              onclick: () => { haptic('tap'); solo = solo === I.id ? null : I.id; applySolo(); draw(); },
            }, 'S'),
            h('button', {
              class: 'mix-btn' + (muted ? ' on' : ''), 'aria-pressed': muted ? 'true' : 'false', 'aria-label': (muted ? 'Réactiver ' : 'Couper ') + I.nom,
              onclick: () => { haptic('tap'); update(pr => { pr.mix = { ...(pr.mix || {}), [I.id]: { vol, mute: !muted } }; }); applySolo(); draw(); },
            }, 'M')),
          input));
      });
    };

    const drawVariants = () => {
      body.append(h('p', { class: 'sheet-text' }, 'Choisis la couleur de chaque instrument. Le choix vaut pour tout le projet, et le fichier MIDI reprend le bon programme (violon solo, cuivres en sourdine, célesta…).'));
      Object.entries(FAMILIES).forEach(([fid, F]) => {
        const list = INSTRUMENTS.filter(i => i.fam === fid && (!i.retired || reviewOf(i).status==='keep'));
        body.append(h('p', { class: 'sheet-label' }, F.nom));
        list.forEach(I => {
          const vars = variantsOf(I);
          const cur = variantOf(I, state.project.variants);
          body.append(h('section', { class: 'snd fam-' + I.fam },
            h('div', { class: 'snd-head' },
              h('span', { class: 'fam-dot' }),
              h('div', { class: 'snd-main' },
                h('b', {}, I.nom),
                h('span', {}, cur ? cur.aide : I.role)),
              h('button', { class: 'icon-btn small', 'aria-label': 'Écouter ' + I.nom, onclick: () => { haptic('tap'); previewInstrument(I); } }, svg(ICONS.play))),
            vars.length > 1 ? h('div', { class: 'snd-vars' }, vars.map(v => h('button', {
              class: 'snd-var' + (cur && cur.id === v.id ? ' on' : ''),
              onclick: () => {
                haptic('select');
                update(p => { p.variants = { ...(p.variants || {}), [I.id]: v.id }; });
                previewInstrument(I);
                draw();
              },
            }, v.nom))) : null));
        });
      });
    };

    const draw = () => {
      const keep = body.parentElement ? body.parentElement.scrollTop : 0;
      body.innerHTML = '';
      body.append(seg([{ value: 'volumes', label: 'Volumes' }, { value: 'variants', label: 'Variantes de son' }], tab, v => { tab = v; draw(); }));
      if (tab === 'volumes') drawVolumes(); else drawVariants();
      if (body.parentElement) body.parentElement.scrollTop = keep;
    };
    draw();
  }, { onClose: () => { solo = null; setMix(state.project.mix); } });
}

// Sélecteur compact de variante, réutilisé dans l'atelier Couches
export function variantChips(instId, I) {
  const vars = variantsOf(I);
  if (vars.length < 2) return null;
  const cur = variantOf(I, state.project.variants);
  return h('div', { class: 'snd-vars compact' }, vars.map(v => h('button', {
    class: 'snd-var' + (cur.id === v.id ? ' on' : ''),
    onclick: () => { haptic('select'); update(p => { p.variants = { ...(p.variants || {}), [instId]: v.id }; }); previewInstrument(I); },
  }, v.nom)));
}

// Choisir un instrument dans tout l'orchestre (feuille), avec écoute au toucher
// 3.26.10 : classement des instruments. Avec beaucoup de banques installées, on retrouve les derniers ajouts
// (section « Derniers ajouts », tri « Ajout récent »), ses instruments récents et ses favoris (étoile), et
// « Mes banques » regroupe les instruments importés par banque, de la plus récente à la plus ancienne.
export function pickInstrument(title, onPick, { current = null, exclude = [] } = {}) {
  let detach=()=>{};
  sheet(title, (body, close) => {
    const S = state.settings;
    let fam = 'tout', query = '', sub='', sort = ['famille','recent','az'].includes(S.instSort) ? S.instSort : 'famille';
    const categories=['Orchestral Strings','Brass','Woodwinds','Choir','Cinematic Piano','Epic Percussion','Hybrid Synth','Sound Design','World Instruments','Atmospheric Textures'];
    const category=I=>I.cinematic||({cordes:'Orchestral Strings',cuivres:'Brass',bois:'Woodwinds',voix:'Choir',claviers:'Cinematic Piano',percu:'Epic Percussion',synthe:'Hybrid Synth',rares:'Sound Design',epique:'Epic Percussion',monde:'World Instruments',pincees:'World Instruments'}[I.fam]);
    const norm = x => String(x||'').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const packs = new Map(installedPacks().map(m => [m.id, m]));
    const addedAt = I => (I.pack && packs.get(I.pack)?.installedAt) || 0;
    const bankName = I => (I.pack && (packs.get(I.pack)?.nom || packs.get(I.pack)?.name)) || '';
    const favs = () => new Set(Array.isArray(S.favInst) ? S.favInst : []);
    const recents = () => (Array.isArray(S.recentInst) ? S.recentInst : []).filter(id => INSTRUMENTS.some(i => i.id === id));
    const all=()=>INSTRUMENTS.filter(i=>!exclude.includes(i.id));
    const pool=()=>all().filter(i=>fam==='review'||reviewOf(i).status!=='review'||i.id===current||query.trim());
    const date = t => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
    const search = h('input', { class: 'field inst-search', type: 'search', placeholder: 'Chercher : flûte, western, nom de banque…', 'aria-label': 'Chercher un instrument' });
    const chips = h('div', { class: 'inst-fams' });
    const sortRow = h('div', { class: 'inst-sort' });
    const list = h('div', { class: 'inst-list' });
    const inFam = (i, n) => n === 'acoustic' ? ACOUSTIC_IDS.includes(i.id) : n === 'review' ? reviewOf(i).status==='review' : n === 'tout' || n === 'cinematic' || (n === 'nouveau' ? i.nouveau : n === 'recents' ? recents().includes(i.id) : n === 'favoris' ? favs().has(i.id) : n === 'banques' ? !!i.pack : i.fam === n);
    const count = n => all().filter(i => inFam(i,n)&&(n==='review'||reviewOf(i).status!=='review'||i.id===current)).length;
    const drawChips = () => {
      chips.innerHTML = '';
      [['tout', 'Tout'], ['review','À revoir — qualité sonore'], ['acoustic','Prises acoustiques'], ['recents', 'Récents'], ['favoris', '★ Favoris'], ['banques', 'Mes banques'], ['cinematic','CINEMATIC'], ['nouveau', 'Nouveautés'], ...Object.entries(FAMILIES).map(([id, F]) => [id, F.nom])].forEach(([id, nom]) => {
        if (!count(id)) return;
        chips.append(h('button', { class: 'chip' + (fam === id ? ' on' : '') + (FAMILIES[id] ? ' fam-' + id : ''), onclick: () => { fam = id; haptic('select'); drawChips(); drawList(); } }, nom, h('small', {}, String(count(id)))));
      });
      if(fam==='cinematic')categories.forEach(c=>chips.append(h('button',{class:'chip'+(sub===c?' on':''),onclick:()=>{sub=sub===c?'':c;drawChips();drawList();}},c)));
    };
    const drawSort = () => {
      sortRow.innerHTML = '';
      sortRow.append(h('small', {}, 'Trier'), ...[['famille', 'Par famille'], ['recent', 'Ajout récent'], ['az', 'A → Z']].map(([id, nom]) =>
        h('button', { class: 'chip' + (sort === id ? ' on' : ''), onclick: () => { sort = id; S.instSort = id; save(); haptic('select'); drawSort(); drawList(); } }, nom)));
    };
    const pick = I => {
      haptic('select'); previewInstrument(I);
      S.recentInst = [I.id, ...recents().filter(id => id !== I.id)].slice(0, 12); save();
      onPick(I.id); close();
    };
    const card = I => {
      const fav = favs().has(I.id), at = addedAt(I), bank = bankName(I),review=reviewOf(I);
      const star = h('button', { class: 'icon-btn small inst-fav' + (fav ? ' on' : ''), 'aria-label': (fav ? 'Retirer des favoris ' : 'Ajouter aux favoris ') + I.nom, 'aria-pressed': String(fav), onclick: e => {
        e.stopPropagation(); haptic('tap'); const f = favs(); f.has(I.id) ? f.delete(I.id) : f.add(I.id); S.favInst = [...f]; save(); drawChips(); drawList(); } }, fav ? '★' : '☆');
      return h('div', { class: 'inst-opt fam-' + I.fam + (current === I.id ? ' on' : '') },
        h('button', { class: 'inst-main', onclick: () => pick(I) },
          h('b', {}, I.nom, review.status==='review'?h('span',{class:'quality-badge'},'À revoir'):I.nouveau ? h('span', { class: 'new-badge' }, 'nouveau') : null),
          h('small', {}, fam==='review'?review.reason:I.role),
          at ? h('small', { class: 'inst-added' }, (bank && bank !== I.nom ? bank + ' · ' : '') + 'ajouté le ' + date(at)) : null),
        star,
        h('button',{class:'btn small ghost',onclick:()=>qualityInfo(I)},'Source · qualité'),
        h('button', { class: 'icon-btn small inst-listen', 'aria-label': 'Écouter ' + I.nom, onclick: e => { e.stopPropagation(); haptic('tap'); previewInstrument(I); } }, svg(ICONS.play)));
    };
    const section = (label, items) => { if (items.length) list.append(h('p', { class: 'sheet-label' }, label), h('div', { class: 'inst-grid' }, items.map(card))); };
    const byName = (a, b) => a.nom.localeCompare(b.nom, 'fr', { sensitivity: 'base' });
    const byAdded = (a, b) => addedAt(b) - addedAt(a) || byName(a, b);
    const drawList = () => {
      list.innerHTML = '';
      if(fam==='review')list.append(h('p',{class:'fine'},'Ces instruments restent jouables et présents dans tes projets. « Source · qualité » explique leurs limites et permet de les conserver dans la sélection principale. Leur classement ne modifie pas le son.'));
      if(fam==='acoustic')list.append(h('p',{class:'fine'},'Sélection des prises acoustiques natives déjà incluses : nuances enregistrées, fichiers sans perte. Les chœurs sont assemblés de solistes. Aucune transition legato enregistrée n’est ajoutée ; compare avec tes sons habituels avant de remplacer une piste.'));
      const q = norm(query.trim());
      const items = pool().filter(i => inFam(i, fam) && (fam!=='cinematic'||!sub||category(i)===sub)
        && (!q || norm(i.nom + ' ' + i.role + ' ' + (FAMILIES[i.fam]?.nom || '') + ' ' + bankName(i)).includes(q)));
      if (fam === 'recents') { const order = recents(); section('Choisis récemment', items.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))); }
      else if (sort === 'az') section(items.length + ' instrument' + (items.length > 1 ? 's' : '') + ' · A → Z', items.sort(byName));
      else if (sort === 'recent') { const added = items.filter(addedAt).sort(byAdded), rest = items.filter(i => !addedAt(i)).sort(byName); section('Ajoutés, du plus récent au plus ancien', added); section('Instruments fournis', rest); }
      else if (fam === 'banques') { const groups = new Map(); items.sort(byAdded).forEach(I => { const k = bankName(I) || 'Banque'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(I); }); groups.forEach((g, k) => section(k + ' · ajouté le ' + date(addedAt(g[0])), g.sort(byName))); }
      else {
        if (fam === 'tout' && !q) { const month = Date.now() - 30 * 864e5; section('Derniers ajouts', items.filter(i => addedAt(i) > month).sort(byAdded).slice(0, 8)); }
        Object.entries(FAMILIES).forEach(([fid, F]) => section(F.nom, items.filter(i => i.fam === fid).sort((a, b) => (a.pack ? 1 : 0) - (b.pack ? 1 : 0) || 0)));
      }
      if (!list.children.length) list.append(h('p', { class: 'sheet-text' }, fam === 'favoris' ? 'Touche ☆ sur un instrument pour l’ajouter aux favoris.' : 'Aucun instrument ne correspond. Essaie un autre mot.'));
    };
    search.addEventListener('input', () => { query = search.value; drawList(); });
    body.append(search, chips, sortRow, list);
    drawChips(); drawSort(); drawList();
    const changed=()=>{drawChips();drawList();};document.addEventListener('instrument-quality',changed);detach=()=>document.removeEventListener('instrument-quality',changed);
    Promise.all([loadManifest(),loadQualityFacts()]).then(()=>{if(body.isConnected)changed();});
  },{onClose:()=>detach()});
}

export async function qualityInfo(I){
 await Promise.all([loadManifest(),loadQualityFacts()]);const requestedId=I.id,va=state.project.variants?.[I.id],ext=extensionInstrument(I.id,va);if(ext)I=ext;const m=sampleMeta(sampleName(I.id,va)),r=m?.regions||[],notices=installedPacks().find(p=>p.id===I.pack)?.notices,review=reviewOf(I);
 const description=I.hybrid?'Synthèse Web Audio en temps réel.':m?.recordedLegato?(m.legatoDescription||'Transitions enregistrées : couverture partielle. Notes liées, par piste ; sinon attaque ordinaire.'):m?.assembly?'Ensemble assemblé de prises vocales solistes indépendantes, pas un chœur enregistré ensemble. Prises finies sans boucle.':r.length?(m.mapped?'Banque personnelle importée. Paramètres pris en charge explicitement.':m.format==='pupflac1'?'FLAC sans perte par blocs progressifs. PCM natif préservé. Aucun legato enregistré.':'WAV natifs préservés. Aucun legato enregistré.'):'Banque historique conservée : Ogg avec perte ou synthèse.';
 sheet(I.nom+' · qualité',body=>{body.append(h('p',{class:'sheet-text'},description),h('p',{class:'fine'},I.role||''),h('p',{class:'fine'},'Tessiture MIDI : '+I.range[0]+'–'+I.range[1]),h('p',{class:'fine'},'Source : '+(I.source||m?.source||'Voir samples/LICENCE.txt')),h('p',{class:'fine'},'Licence : '+(I.license||m?.license||'Voir samples/LICENCE.txt')),h('p',{class:'fine'},r.length?`${r.length} zones · ${Number.isFinite(m.bytes)?(m.bytes/1048576).toFixed(1)+' Mio par jeu avant partage des fichiers':'taille non précisée'} · ${[...new Set(r.map(x=>x.sampleRate+' Hz / '+(x.bitDepth||'?')+' bits / '+x.channels+' canal(aux)'))].join(', ')} · installée hors ligne`:'Intégré, hors ligne'),h('p',{class:'fine'},'Articulations : '+(I.arts||[]).join(', ')));
 const facts=bankExpressionFacts(I,m||{},Array.isArray(notices)?notices:[]);
 body.append(h('p',{class:'sheet-label'},'Fidélité au preset source'),h('p',{class:'fine'},facts.status),h('p',{class:'fine'},facts.effects),h('p',{class:'fine'},facts.transition));
 for(const issue of facts.issues)body.append(h('p',{class:'fine'},issue));
 const sourceControls=h('details',{},h('summary',{},'Commandes et valeurs initiales du preset'));
 for(const c of facts.controls)sourceControls.append(h('p',{class:'fine'},c.label+(Number.isFinite(c.default)?' · position initiale '+Math.round(c.default*100)+' %':'')+(c.cc!==undefined?' · CC'+c.cc:'')+(c.menu?' · choix discret':'')));
 if(facts.controls.length)body.append(sourceControls);
 const projectNotes=(state.project.song?.tracks||[]).filter(t=>t.inst===requestedId||t.inst===I.id).flatMap(t=>(t.freeze?.original||t).clips||[]).flatMap(c=>c.notes||[]).map(n=>n.m).filter(Number.isFinite),range=[Math.min(I.range[0],...projectNotes),Math.max(I.range[1],...projectNotes)],coverage=I.hybrid?{bands:[],problems:[]}:bankCoverage(m,range),program=bankProgram(m),hasBehavior=r.some(z=>z.behavior);
 body.append(h('p',{class:'sheet-label'},'Registres et compatibilité du lecteur'));
 if(I.hybrid)body.append(h('p',{class:'fine'},'Cet instrument est une synthèse volontaire ; l’analyse de prises enregistrées ne s’applique pas.'));
 body.append(h('p',{class:'fine'},'Format : '+({decent:'Decent Sampler',sfz:'SFZ',sf2:'SoundFont',native:'échantillons intégrés',imported:'banque importée (format source non précisé)',legacy:'banque historique'}[program?.format]||'source inconnue')+'. Analyse des zones à quatre vélocités ; ce résultat ne juge pas le timbre à l’écoute.'));
 for(const band of coverage.bands)body.append(h('p',{class:'fine'},'MIDI '+band.from+(band.to!==band.from?'–'+band.to:'')+' : '+band.reason+'.'));
 const artCoverage=h('details',{},h('summary',{},'Registres par articulation · analyse des prises déclarées'));let artDrawn=false;
 artCoverage.addEventListener('toggle',()=>{if(!artCoverage.open||artDrawn)return;artDrawn=true;for(const art of facts.arts.filter(a=>a!=='rleg')){artCoverage.append(h('p',{class:'sheet-label'},art));for(const band of bankCoverage(m,range,art).bands)artCoverage.append(h('p',{class:'fine'},'MIDI '+band.from+'–'+band.to+' : '+band.reason));}artCoverage.append(h('p',{class:'fine'},'Cartographie uniquement : elle ne démontre ni la justesse ni la richesse des prises à l’écoute.'));});
 if(facts.arts.length>1)body.append(artCoverage);
 if(hasBehavior)body.append(h('p',{class:'fine'},'Comportements traduits : gains, conditions de CC au départ de note, fondus de vélocité, de registre et de contrôleurs présents dans ce preset. Seuls les comportements explicitement reconnus sont traduits. Les scripts JavaScript et Kontakt ne sont pas pris en charge.'));
 if(projectNotes.length)body.append(h('p',{class:'fine'},'La plage analysée inclut les notes de cet instrument dans le projet ouvert, y compris les sources conservées des pistes gelées.'));
 if(r.some(z=>z.envelopeCurves?.some(x=>x!==0)))body.append(h('p',{class:'fine'},'Courbes d’enveloppe de l’auteur reproduites (forme approchée par segments).'));
 if(r.some(z=>z.ctl))body.append(h('p',{class:'fine'},'Commandes compatibles pendant la tenue : gains, enveloppe amplitude, filtre principal et son enveloppe, vibrato et effets traduits. Les filtres supplémentaires de vélocité restent évalués au départ ; les courbes non linéaires du lecteur d’origine ne sont pas certifiées équivalentes.'));
 const suggestions=coverageAlternatives(I,INSTRUMENTS,other=>sampleMeta(sampleName(other.id)),coverage.problems);
 if(suggestions.length){body.append(h('p',{class:'sheet-label'},'Alternatives pour ces notes'));for(const x of suggestions){const notes=coverage.problems.filter(n=>n>=x.instrument.range[0]&&n<=x.instrument.range[1]);body.append(h('button',{class:'btn small',onclick:()=>previewInstrument(x.instrument,{notes})},'Écouter '+x.instrument.nom+' · '+x.covered+'/'+x.total+' notes couvertes'));}body.append(h('p',{class:'fine'},'Comparaison à vélocité identique ; le niveau des banques peut différer. Aucun remplacement ni modification de projet.'));}
 if(coverage.problems.length&&!suggestions.length)body.append(h('p',{class:'fine'},'Aucune alternative comparable dont la couverture est confirmée pour ces notes. Aucun remplacement proposé par défaut.'));
 const status=h('p',{class:'sheet-label',role:'status'},review.label),note=h('textarea',{class:'field',rows:'2',maxlength:'300','aria-label':'Mon avis sur cet instrument',placeholder:'Mon avis après écoute…'});note.value=review.note;
 const set=statusValue=>{updateSettings(s=>{s.instrumentQuality=qualityChoice(s.instrumentQuality,I,statusValue,note.value);});status.textContent=reviewOf(I).label;document.dispatchEvent(new CustomEvent('instrument-quality'));toast('Avis enregistré ; projets et sons conservés');};
 body.append(status,h('p',{class:'fine'},review.cause+' · '+review.reason),h('p',{class:'fine'},review.remaining),h('div',{class:'row-gap wrap'},h('button',{class:'btn small',onclick:()=>previewInstrument(I)},'Écouter la phrase'),h('button',{class:'btn small',onclick:()=>previewInstrument(I,{phrase:'sustain'})},'Écouter les notes longues')),note,h('div',{class:'row-gap wrap'},h('button',{class:'btn small',onclick:()=>set('review')},'Mettre à revoir'),h('button',{class:'btn small primary',onclick:()=>set('keep')},'Conserver dans la sélection'),h('button',{class:'btn small ghost',onclick:()=>set(null)},'Rétablir le classement proposé')));
 const alternatives=alternativeIds(I).map(id=>INSTRUMENTS.find(x=>x.id===id)).filter(Boolean);
 if(alternatives.length){body.append(h('p',{class:'sheet-label'},'Comparer avec les alternatives disponibles'));for(const other of alternatives)body.append(h('button',{class:'btn small',onclick:()=>previewInstrument(other)},'Écouter « '+other.nom+' »'));body.append(h('p',{class:'fine'},'Écoutes avec tes réglages actuels ; aucun remplacement automatique.'));
 }
 if(m?.recordedLegato||m?.assembly)body.append(h('p',{class:'fine'},'Stockage FLAC sans perte ; lecture complète des fichiers dans le lecteur de zones. Les durées et nuances disponibles varient selon la prise.'));
 if(m?.recordedPairs)body.append(h('details',{},h('summary',{},'Intervalles enregistrés disponibles (MIDI natif)'),h('pre',{class:'fine',style:{whiteSpace:'pre-wrap'}},m.recordedPairs.map(p=>`${p.fromNote} → ${p.toNote} · ${p.dynamic||(p.soft?'doux':'fort')} · ${p.takes} prise(s)`).join('\n'))));
 for(const n of Array.isArray(notices)?notices:[])body.append(h('pre',{class:'fine',style:{whiteSpace:'pre-wrap'}},n.name+'\n'+n.text));
 });
}


