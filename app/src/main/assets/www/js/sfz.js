import {validateBehavior} from './bank-behavior.js';
// Lecture SFZ. 3.17.1 : les banques SFZ réelles (Karoryfer, sforzando/ARIA…) ne sont plus refusées dès qu'un
// paramètre est inconnu. #define et #include sont développés (expandSfz) ; les commandes MIDI (CC) prennent leur
// valeur par défaut (set_ccN), ce qui choisit les micros et couches actifs comme dans sforzando ; les sons de
// relâchement, les modulations et les effets intégrés sont ignorés et listés dans le rapport d'import.
// Ce qui change vraiment le son et que Pupitre ne sait pas faire reste refusé (échantillons générés, sorties
// multiples, boucles inconnues).
const supported = new Set('xf_velcurve xf_keycurve xf_cccurve xfin_lovel xfin_hivel xfout_lovel xfout_hivel xfin_lokey xfin_hikey xfout_lokey xfout_hikey sample default_path key lokey hikey pitch_keycenter lovel hivel tune transpose volume pan ampeg_attack ampeg_release ampeg_decay ampeg_sustain ampeg_hold ampeg_delay loop_mode loop_start loop_end offset end seq_length seq_position sw_last sw_lokey sw_hikey sw_default group_label region_label global_label master_label label_key output'.split(' '));
// Pris en compte (3.17.1)
const handled = new Set('amplitude amp_veltrack pitch_keytrack cutoff resonance fil_type delay lorand hirand trigger lochan hichan note_offset octave_offset loopmode loopstart loopend pitch rt_decay'.split(' '));
const handledRe = /^(xfin_locc|xfin_hicc|xfout_locc|xfout_hicc|locc|hicc|set_cc|amplitude_oncc|amplitude_cc|volume_oncc|gain_oncc|gain_cc|label_cc)\d+$/;
// Ignorés sans conséquence grave : modulations, courbes, effets, étiquettes, polyphonie et étouffement (charleston)
const ignorableRe = /(_oncc\d+|_cc\d+|_curvecc\d+|_smoothcc\d+|_stepcc\d+|^amp_velcurve_\d+|^xf(in|out)_|^xf_|^effect\d|^fil\d?_|^fileg_|^pitcheg_|^ampeg_vel2|^amp_random|^pitch_random|^offset_random|^pitch_veltrack|^bend_|^rt_decay|^polyphony|^note_polyphony|^group$|^off_by$|^off_mode$|^off_time$|^width$|^position$|^hint_|_label$|^sw_label$|^image$|^define$|^amplfo_|^pitchlfo_|^fillfo_|^lfo\d|^eg\d|^direction$|^sw_vel$|^sw_previous$|^lobend$|^hibend$|^count$|^tune_|^ampeg_dynamic$|^key_label|^master_amplitude$|^global_amplitude$|^group_amplitude$|^amp_keytrack$|^amp_keycenter$|^bend$|^lohdcc|^hihdcc|^pan_|^amp_|^loprog$|^hiprog$|^sustain_|^sostenuto_)/;
const note = s => { if (s === undefined) return undefined; if (/^-?\d+$/.test(s)) return +s; const m = /^([a-g])([#b]?)(-?\d+)$/i.exec(s); if (!m) throw Error('Note SFZ invalide : ' + s); return (+m[3] + 1) * 12 + { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }[m[1].toLowerCase()] + ({ '#': 1, b: -1 }[m[2]] || 0); };
const num = (x, d) => x === undefined ? d : Number(x);
export function normalizePath(path, base = '') {
  const raw = (base + '/' + path).replace(/\\/g, '/'); if (/^[a-z]+:|^\/\//i.test(raw)) throw Error('Chemin externe refusé'); const parts = [];
  for (const s of raw.split('/')) { if (!s || s === '.') continue; if (s === '..') { if (!parts.length) throw Error('Échantillon hors du dossier sélectionné'); parts.pop(); } else parts.push(s); } return parts.join('/');
}
// #define $NOM valeur et #include "fichier.sfz" (chemin relatif au SFZ principal), 16 niveaux au plus
export async function expandSfz(text, readText, depth = 0, defs = new Map()) {
  if (depth > 16) throw Error('SFZ : #include trop imbriqués');
  let out = '', total = 0;
  for (const line of text.split(/\r?\n/)) {
    const d = /^\s*#define\s+(\$\w+)\s+(.*?)\s*$/.exec(line);
    if (d) { defs.set(d[1], d[2]); continue; }
    const sub = s => s.replace(/\$\w+/g, v => defs.has(v) ? defs.get(v) : v);
    const inc = /^\s*#include\s+"([^"]+)"/.exec(line);
    if (inc) {
      if (!readText) throw Error('SFZ : #include sans dossier ; choisis le dossier complet de la banque');
      const child = await readText(sub(inc[1]));
      const expanded = await expandSfz(child, readText, depth + 1, defs);
      out += expanded + '\n'; total += expanded.length;
    } else { const l = sub(line) + '\n'; out += l; total += l.length; }
    if (total > 8 * 1048576) throw Error('SFZ développé trop volumineux');
  }
  return out;
}
export function parseSfz(text) {
  if (text.length > 8 * 1048576) throw Error('SFZ trop volumineux');
  if (/^\s*#(?:include|define)/m.test(text)) throw Error('SFZ : include/define à développer avant lecture (dossier ou ZIP complet nécessaire)');
  text = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  const tokens = [...text.matchAll(/<([^>]+)>|([a-zA-Z_][\w]*)\s*=\s*("[^"]*"|'[^']*'|[\s\S]*?)(?=\s+[a-zA-Z_][\w]*\s*=|\s*<|$)/g)];
  let global = {}, master = {}, group = {}, current = null, type = '', regions = [], control = {}, skip = false; const unknown = new Set(), ignored = new Set();
  const finish = () => { if (type === 'region' && current) regions.push({ ...current }); };
  for (const t of tokens) {
    if (t[1]) {
      finish(); type = t[1].trim().toLowerCase(); skip = false;
      if (type === 'global') { global = {}; master = {}; group = {}; current = global; }
      else if (type === 'master') { master = {}; group = {}; current = master; }
      else if (type === 'group') { group = {}; current = group; }
      else if (type === 'region') current = { ...global, ...master, ...group, volume: undefined, _volumeSum: num(global.volume, 0) + num(master.volume, 0) + num(group.volume, 0) };
      else if (type === 'control') current = control;
      else if (['curve', 'effect', 'midi', 'sample'].includes(type)) { skip = true; ignored.add('<' + type + '>'); current = null; }
      else throw Error('Section SFZ non prise en charge : ' + type);
    } else {
      if (skip) continue;
      const k = t[2].toLowerCase(), v = t[3].trim().replace(/^(['"])([\s\S]*)\1$/, '$2');
      if (!current) throw Error('SFZ : opcode sans section');
      if (!supported.has(k) && !handled.has(k) && !handledRe.test(k)) { if (ignorableRe.test(k)) ignored.add(k.replace(/\d+$/, 'N')); else unknown.add(k); }
      current[k] = v;
    }
  }
  finish();
  // paramètres inconnus : ignorés et signalés (3.17.1) ; seuls ceux qui produiraient un son faux sont refusés plus bas
  unknown.forEach(k => ignored.add(k));
  const cc = n => num(control['set_cc' + n], 0);
  const controllers=new Map();
  for(const r of regions)for(const k of Object.keys(r)){const m=/^(?:lo|hi|set_|amplitude_on|amplitude_|volume_on|gain_on|gain_|xfin_lo|xfin_hi|xfout_lo|xfout_hi)cc(\d+)$/.exec(k);if(m){const n=Number(m[1]);if(n>127)throw Error('SFZ : contrôleur hors limites');if(!controllers.has(n))controllers.set(n,{id:'c'+controllers.size,label:String(control['label_cc'+n]||'CC'+n).slice(0,40),cc:n,d:cc(n)/127,kind:'mix',lo:0,hi:1});}}
  if(controllers.size>32||[...controllers.values()].some(c=>!Number.isFinite(c.d)||c.d<0||c.d>1))throw Error('SFZ : plus de 32 contrôleurs ou valeur initiale invalide');
  // Cahier « niveau, dynamique et relief » (lot 4) : un CC1 (nuance) ou CC11 (expression) qui dose le volume ou un
  // crossfade ne doit pas laisser la banque à mi-course (set_cc 64) avant toute automation : départ à 110/127 (~87 %),
  // un peu de course gardée vers le haut pour les crescendos. Les autres contrôleurs et les valeurs hautes ne bougent pas.
  const ccUsed=n=>regions.some(r=>Object.keys(r).some(k=>new RegExp('(?:volume_oncc|gain_oncc|gain_cc|amplitude_oncc|amplitude_cc|xf(?:in|out)_(?:lo|hi)cc)'+n+'$').test(k)));
  for(const c of controllers.values())if((c.cc===1||c.cc===11)&&ccUsed(c.cc)&&control['set_cc'+c.cc]!==undefined&&c.d>=0.25&&c.d<=0.75)c.d=110/127;
  const build = () => {
  const dropped = { release: 0, ccOff: 0, channel: 0, disabled: 0, silent: 0, generated: 0 };
  const noteOffset = num(control.note_offset, 0) + 12 * num(control.octave_offset, 0);
  const kept = regions.map(r => ({ ...r })).filter(r => {
    const trig = (r.trigger || 'attack').toLowerCase();
    if(!['attack','release','release_key','first','legato'].includes(trig))throw Error('SFZ : trigger non pris en charge '+trig);if(['first','legato'].includes(trig))ignored.add('trigger='+trig+' : sélection conditionnelle non reproduite');
    if (num(r.lochan, 1) > 1 || num(r.hichan, 16) < 1) { dropped.channel++; return false; }
    if(r.end==='-1'){dropped.silent++;return false;}
    if (r.key === '-1' || r.hikey === '-1' || r.lokey === '-1') { dropped.disabled++; return false; }
    // Les conditions de CC (locc/hicc) sont compilées en portes à l'attaque, pas en filtres d'import.
    return true;
  });
  // round-robin aléatoire (lorand/hirand) → alternance régulière entre les mêmes notes
  const randGroups = new Map();
  kept.forEach(r => { if (r.lorand === undefined && r.hirand === undefined) return; const k = [r.lokey ?? r.key, r.hikey ?? r.key, r.lovel, r.hivel, r.sw_last, r.seq_position,r.trigger||'attack'].join(':'); if (!randGroups.has(k)) randGroups.set(k, []); randGroups.get(k).push(r); });
  randGroups.forEach(list => { list.sort((a, b) => num(a.lorand, 0) - num(b.lorand, 0)); if (list.length > 1 && list.every(r => num(r.seq_length, 1) === 1)) list.forEach((r, i) => { r.seq_length = String(list.length); r.seq_position = String(i + 1); }); });
  if (kept.length > 20000) throw Error('SFZ trop volumineux (plus de 20 000 régions)');
  const out = [];
  kept.forEach((r, i) => {
    // sons générés (*silence, *sine…) : souvent un silence technique (étouffement) ; retirés, signalés
    if (!r.sample || r.sample.startsWith('*')) { dropped.generated++; return; }
    if (/\$\w/.test(r.sample)) throw Object.assign(Error('Fragment SFZ : variables définies par un autre programme ($…)'), { code: 'SFZ_FRAGMENT' });
    // Keep controlled silent microphones and layers: CC can reveal them later.
    // Cahier lot 4 : les volumes des étages s'additionnent en décibels (global + master + groupe + région),
    // sans plafond intermédiaire ; la somme finale est seule bornée (+18 dB).
    let vol=num(r._volumeSum,0)+num(r.volume,0),amp=num(r.amplitude,100);const behavior={version:1,ops:[]};
    const ctrl=n=>controllers.get(Number(n));
    for(const [k,v] of Object.entries(r)){
      let m=/^(?:volume_oncc|gain_oncc|gain_cc)(\d+)$/.exec(k);if(m){const c=ctrl(m[1]);behavior.ops.push({op:'gain',c:c.id,d:c.d,lo:0,hi:Number(v),db:true});}
      m=/^(?:amplitude_oncc|amplitude_cc)(\d+)$/.exec(k);if(m){const c=ctrl(m[1]);behavior.ops.push({op:'gain',c:c.id,d:c.d,lo:0,hi:Number(v)/100});}
    }
    for(const c of controllers.values()){
      if(r['locc'+c.cc]!==undefined||r['hicc'+c.cc]!==undefined)behavior.ops.push({op:'controlGate',c:c.id,d:c.d,lo:num(r['locc'+c.cc],0),hi:num(r['hicc'+c.cc],127)});
      for(const direction of ['in','out']){const lo=r['xf'+direction+'_locc'+c.cc],hi=r['xf'+direction+'_hicc'+c.cc];if(lo!==undefined||hi!==undefined)behavior.ops.push({op:'controlFade',c:c.id,d:c.d,lo:num(lo,direction==='in'?0:127),hi:num(hi,direction==='in'?0:127),direction,curve:r.xf_cccurve||'power'});}
    }
    for(const [suffix,op] of [['vel','velocityFade'],['key','keyFade']])for(const direction of ['in','out']){
      const lo=r['xf'+direction+'_lo'+suffix],hi=r['xf'+direction+'_hi'+suffix];if(lo!==undefined||hi!==undefined)behavior.ops.push({op,lo:lo===undefined?(direction==='in'?0:127):(suffix==='key'?note(lo):Number(lo)),hi:hi===undefined?(direction==='in'?0:127):(suffix==='key'?note(hi):Number(hi)),direction,curve:r['xf_'+suffix+'curve']||'power'});
    }
    if(behavior.ops.length)validateBehavior(behavior);
    if (!(amp > 0.5)) { dropped.silent++; return; }
    vol += 20 * Math.log10(Math.min(400, amp) / 100);
    const root = note(r.pitch_keycenter ?? r.key ?? '60') - noteOffset, lokey = note(r.lokey ?? r.key ?? '0') - noteOffset, hikey = note(r.hikey ?? r.key ?? '127') - noteOffset, lovel = num(r.lovel, 1) <= 1 ? 0 : num(r.lovel, 0), hivel = num(r.hivel, 127);
    const releaseTrigger=['release','release_key'].includes((r.trigger||'').toLowerCase()),trig=(r.trigger||'attack').toLowerCase();if(releaseTrigger&&['loop_continuous','loop_sustain'].includes(r.loop_mode||r.loopmode))throw Error('SFZ : boucle de release non bornée non prise en charge');const loopMode=releaseTrigger?'one_shot':(r.loop_mode||r.loopmode||'no_loop').toLowerCase(); if (!['no_loop', 'one_shot', 'loop_continuous', 'loop_sustain'].includes(loopMode)) throw Error('Boucle SFZ non prise en charge : ' + loopMode);
    if (r.output !== undefined && r.output !== '0') throw Error('SFZ : sorties multiples non prises en charge');
    const rr = num(r.seq_length, 1), seq = num(r.seq_position, 1), sw = note(r.sw_last);
    const ls = r.loop_start ?? r.loopstart, le = r.loop_end ?? r.loopend;
    const region = {
      ...(releaseTrigger?{trigger:trig,sfzRelease:true,releaseDecayDb:trig==='release'?num(r.rt_decay,0):0}:{}),...(behavior.ops.length?{behavior}:{}),sfzImport:true,id: 'r' + i, root: Math.max(0, Math.min(127, root)), lokey: Math.max(0, Math.min(127, lokey)), hikey: Math.max(0, Math.min(127, hikey)), lovel, hivel, art: sw === undefined ? 'sus' : 'ks_' + sw, seq, rrLength: rr, rrGroup: rr > 1 ? [lokey, hikey, lovel, hivel, sw ?? 'sus', root, r.group_label || '',trig].join(':') : null,
      tune: num(r.tune, 0) + num(r.pitch, 0) + num(r.transpose, 0) * 100, volume: Math.max(-144, Math.min(18, vol)), pan: Math.max(-1, Math.min(1, num(r.pan, 0) / 100)),
      attack: num(r.ampeg_attack, .001), release: num(r.ampeg_release, .05), hold: num(r.ampeg_hold, 0), decay: num(r.ampeg_decay, 0), sustain: num(r.ampeg_sustain, 100) / 100, delay: num(r.ampeg_delay, 0),
      loopExplicit: releaseTrigger||(r.loop_mode ?? r.loopmode) !== undefined, offset: num(r.offset, 0), end: r.end === undefined ? null : num(r.end, 0) + 1, loopMode, loopStart: ls === undefined ? null : num(ls, 0), loopEnd: le === undefined ? null : num(le, 0) + 1,
      switchLow: note(r.sw_lokey), switchHigh: note(r.sw_hikey), samplePath: (control.default_path || '') + r.sample, keyswitch: sw, swDefault: note(r.sw_default), label: r.region_label || r.group_label || null,
    };
    if(releaseTrigger&&(!Number.isFinite(region.releaseDecayDb)||region.releaseDecayDb<0||region.releaseDecayDb>200))throw Error('SFZ : rt_decay hors limites');if (r.pitch_keytrack !== undefined) region.scaleTuning = num(r.pitch_keytrack, 100);
    if (r.amp_veltrack !== undefined) { region.velocityMode = 'linear'; region.ampVelTrack = Math.max(0, Math.min(1, num(r.amp_veltrack, 100) / 100)); }
    if (r.cutoff !== undefined && (!r.fil_type || /^lpf/.test(r.fil_type))) { region.filterHz = num(r.cutoff, 20000); region.filterQ = num(r.resonance, 0);
      // 3.29.39 : pente écrite par l'auteur (avant : toujours 12 dB/oct) : lpf_1p 6 dB/oct, lpf_4p et lpf_6p 24 dB/oct (6p approché)
      if (/^lpf_1p$/.test(r.fil_type || '')) region.filterPoles = 1; else if (/^lpf_[46]p$/.test(r.fil_type || '')) region.filterPoles = 4; }
    if (r.delay !== undefined) region.sampleDelay = Math.max(0, Math.min(10, num(r.delay, 0)));
    if (![region.root, region.lokey, region.hikey, lovel, hivel].every(x => Number.isInteger(x) && x >= 0 && x <= 127) || region.lokey > region.hikey || lovel > hivel || !Number.isInteger(rr) || rr < 1 || rr > 100 || seq < 1 || seq > rr || ![region.tune, region.volume, region.pan, region.attack, region.release, region.hold, region.decay, region.sustain, region.delay, region.offset].every(Number.isFinite) || Math.abs(region.tune) > 4800 || region.attack < 0 || region.release < 0 || Math.max(region.attack, region.release, region.hold, region.decay, region.delay) > 60 || region.sustain < 0 || region.sustain > 1 || region.offset < 0) throw Error('Région SFZ hors limites');
    out.push(region);
  });
  return { out, dropped };
  };
  // 3.29.38 : une seule construction. Les trois passes (réglages par défaut, volumes CC au maximum, conditions de CC
  // ignorées) produisaient le même résultat depuis que les CC sont des portes à l'attaque : la même analyse était
  // refaite trois fois quand rien ne sonnait, et leurs messages n'apparaissaient jamais.
  const { out, dropped } = build();
  if(out.length&&out.every(r=>r.trigger==='release'||r.trigger==='release_key')) throw Error('SFZ : uniquement des sons de relâchement (trigger=release) ; rien à jouer');
  if (!out.length && dropped.generated && !regions.some(r => r.sample && !r.sample.startsWith('*'))) throw Error('SFZ : uniquement des sons générés (*sine, *noise…) ; rien à importer');
  if (!out.length && !/<control>/i.test(text)) throw Object.assign(Error('Fragment SFZ sans région jouable seul (inclus par un autre programme)'), { code: 'SFZ_FRAGMENT' });
  if (!out.length) throw Error('SFZ : aucune région audible avec les réglages par défaut');
  out.forEach((r, i) => { r.id = 'r' + i; });
  return {controls:[...controllers.values()], regions: out, name: global.global_label || master.master_label || 'Instrument SFZ', keyswitches: [...new Set(out.map(r => r.keyswitch).filter(x => x !== undefined))], ignored: [...ignored].sort(), dropped };
}

// 3.17.1 : allègement d'une banque trop grosse pour la tablette (budget de sons). Les régions sont prises par
// ordre d'importance : d'abord une prise par note et une nuance moyenne-forte sur tout le clavier, puis les
// nuances extrêmes, les nuances intermédiaires, et enfin les prises alternées (round-robin). Quand le budget est
// atteint, le reste est laissé de côté ; les plages de nuances gardées sont étirées pour ne laisser aucun trou et
// les alternances renumérotées.
export function priorityOrder(regions) {
  const groups = new Map();
  regions.forEach(r => { const k = [r.lokey, r.hikey, r.art,r.trigger||'attack'].join(':'); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); });
  const rank = new Map();
  groups.forEach(list => {
    const vels = [...new Set(list.map(r => r.lovel + '-' + r.hivel))].sort((a, b) => parseInt(a) - parseInt(b)), n = vels.length, order = [];
    const push = i => { if (i >= 0 && i < n && !order.includes(i)) order.push(i); };
    push(Math.round((n - 1) * 0.7)); push(0); push(n - 1);
    for (let step = 2; order.length < n && step < 64; step *= 2) for (let j = 1; j < step; j += 2) push(Math.round((n - 1) * j / step));
    for (let i = 0; i < n; i++) push(i);
    list.forEach(r => rank.set(r, order.indexOf(vels.indexOf(r.lovel + '-' + r.hivel))));
  });
  return regions.map((r, i) => ({ r, i, key: (r.seq - 1) * 1000 + rank.get(r) * 10 })).sort((a, b) => a.key - b.key || a.i - b.i).map(x => x.r);
}
export function repairSelection(kept) {
  // nuances : chaque plage gardée s'étend jusqu'à la suivante (de 0 à 127)
  const groups = new Map();
  kept.forEach(r => { const k = [r.lokey, r.hikey, r.art, r.seq,r.trigger||'attack'].join(':'); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); });
  groups.forEach(list => {
    const ranges = [...new Set(list.map(r => r.lovel))].sort((a, b) => a - b);
    list.forEach(r => { const j = ranges.indexOf(r.lovel); r.lovel = j === 0 ? 0 : r.lovel; r.hivel = j === ranges.length - 1 ? 127 : ranges[j + 1] - 1; });
  });
  // alternances : renumérotées parmi les prises gardées
  const rr = new Map();
  kept.filter(r => r.rrLength > 1).forEach(r => { const k = [r.lokey, r.hikey, r.lovel, r.art, r.root,r.trigger||'attack'].join(':'); if (!rr.has(k)) rr.set(k, []); rr.get(k).push(r); });
  rr.forEach(list => { const seqs = [...new Set(list.map(r => r.seq))].sort((a, b) => a - b); list.forEach(r => { r.seq = seqs.indexOf(r.seq) + 1; r.rrLength = seqs.length; r.rrGroup = seqs.length > 1 ? [r.lokey, r.hikey, r.lovel, r.hivel, r.art, r.root].join(':') : null; }); });
  kept.forEach((r, i) => { r.id = 'r' + i; });
  return kept;
}


