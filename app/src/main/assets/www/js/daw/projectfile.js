// Copie transportable du projet. Ne touche jamais aux réglages/progrès de l'appareil.
import { sanitizePattern } from './rhythm.js';
import { newProject } from '../state.js';
import { INSTRUMENTS } from '../instruments.js';
import { KEYS } from '../theory.js';
import { EXTENSIONS } from './harmony.js';
import { normalizeFx } from '../fx.js';
import { EFFECTS } from '../fxrack.js';
import { TONE_KEYS } from './ambx.js';

export function projectBytes(project) {
  if(project.song?.tracks.some(t=>t.clips.some(c=>c.audio)))throw new Error('Utilise la sauvegarde complète pour inclure les sons');
  return new TextEncoder().encode(JSON.stringify({ format: 'pupitre-project', version: 1, project }, null, 2));
}
export function parseProject(text) {
  if (text.length > 64 * 1024 * 1024) throw new Error('Projet trop volumineux (64 Mo maximum)');
  const data = JSON.parse(text);
  if (data.format !== 'pupitre-project' || ![1,2].includes(data.version) || !data.project?.song) throw new Error('Ce fichier n’est pas un projet Pupitre');
  if(JSON.stringify(data.project).length>16*1024*1024)throw new Error('Les données du projet dépassent 16 Mo');
  const p = data.project, s = p.song;
  let location='projet';
  const valid = (condition,field=location) => { if (!condition) throw new Error('Donnée de projet invalide : '+field); };
  const number = (v, min, max) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
  // effets du master et chaîne de mastering : types connus, réglages simples (nombres ou textes courts)
  const cleanFx = list => (Array.isArray(list) ? list : []).slice(0, 32).filter(f => f && EFFECTS[f.type]).map(f => ({
    id: String(f.id || 'fx').slice(0, 80), type: f.type, on: f.on !== false,
    params: Object.fromEntries(Object.entries(f.params || {}).filter(([k, v]) => EFFECTS[f.type].params[k] && ((typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && v.length < (k==='source'?81:24))))),
  }));
  valid(KEYS.some(k=>k.id===p.keyId),'keyId = '+String(p.keyId));valid(number(p.bpm,40,200),'bpm = '+String(p.bpm));
  valid(number(s.bars, 1, 4096) && Number.isInteger(s.bars) && Array.isArray(s.tracks) && s.tracks.length <= 128 && Array.isArray(s.chords));
  // temps (noires) par mesure : 12/8 = 6 noires, plus que 4
  const BPB = Math.max(4, { '5/4': 5, '12/8': 6 }[s.meter] || 4);
  location='song.loop';valid(s.loop && number(s.loop.start, 0, s.bars*BPB) && number(s.loop.end, s.loop.start+.01, s.bars*BPB));
  valid(number(s.zoom,.25,4),'song.zoom = '+String(s.zoom));valid(number(s.grid,1/48,4),'song.grid = '+String(s.grid));
  const ids = new Set(); let count = 0;
  const id = v => { valid(typeof v === 'string' && /^[a-z0-9_-]{1,80}$/i.test(v) && !ids.has(v)); ids.add(v); };
  s.tracks.forEach((t,ti) => {
    location='song.tracks['+ti+'] ('+String(t?.name||'piste').slice(0,24)+')';
    id(t.id); valid((INSTRUMENTS.some(i => i.id === t.inst) || /^pk_[a-z0-9_]{1,40}$/i.test(t.inst)) && (t.type===undefined||['midi','audio'].includes(t.type)));
    valid(number(t.vol,0,1.25),location+'.vol = '+String(t.vol));valid(number(t.pan,-1,1),location+'.pan = '+String(t.pan));valid(typeof t.name==='string',location+'.name');valid(/^#[0-9a-f]{6}$/i.test(t.color),location+'.color = '+String(t.color));
    valid(Array.isArray(t.clips));
    if(t.external!==undefined){valid(t.external&&typeof t.external==='object'&&!Array.isArray(t.external),'Réglages externes invalides');for(const[k,v]of Object.entries(t.external))valid(['mix','roomMix','reverb'].includes(k)?number(v,0,1):k==='filterHz'&&number(v,20,22000),'Réglage externe '+k+' invalide');}
    if (t.legato !== undefined && !['leg', 'port'].includes(t.legato)) delete t.legato; // 3.16 : jeu lié de la piste
    if (t.expr !== undefined && typeof t.expr !== 'boolean') delete t.expr; // 3.17.7 : jeu expressif
    t.clips.forEach((c,ci) => {
      location='song.tracks['+ti+'].clips['+ci+']';
      id(c.id);valid(number(c.start,0,s.bars*BPB) && number(c.len,1/48,s.bars*BPB-c.start) && Array.isArray(c.notes));
      if(c.audio) {
        const a=c.audio;
        valid(t.type==='audio' && c.notes.length===0 && /^a[0-9a-f]{64}$/.test(a.assetId));
        valid(number(a.sourceDuration,.03,600)&&number(a.offset,0,a.sourceDuration)&&number(a.duration,.03,a.sourceDuration-a.offset+.00001));
        valid(number(a.gain,0,2)&&number(a.fadeIn,0,a.duration/2)&&number(a.fadeOut,0,a.duration/2));
        valid(Math.abs(c.len-a.duration*p.bpm/60)<1/48);
      }else valid(t.type!=='audio');
      c.notes.forEach((n,ni) => {const at=location+'.notes['+ni+']';/* 3.17.2 : notes très courtes (enregistrement, quantification) ramenées au minimum au lieu de refuser tout le projet */if(typeof n.d==='number'&&n.d>0&&n.d<1/96)n.d=1/96;if(typeof n.t==='number'&&n.t<0&&n.t>-1e-6)n.t=0;if(typeof n.v==='number'&&n.v>1&&n.v<1.0001)n.v=1;valid(number(n.t,0,16384),at+'.t = '+String(n.t));valid(number(n.d,1/96,16384),at+'.d = '+String(n.d));valid(number(n.m,0,127)&&Number.isInteger(n.m),at+'.m = '+String(n.m));/* 3.29.39 : vélocité absente acceptée telle quelle (lue 0,75 partout dans le studio) */valid(n.v===undefined||number(n.v,0,1),at+'.v = '+String(n.v));if(++count>100000)throw new Error('Trop de notes');});
      c.name = String(c.name || '').slice(0,24);
      if (c.rhythm !== undefined) { const r = sanitizePattern(c.rhythm); if (r) c.rhythm = r; else delete c.rhythm; }
    });
    if(t.auto) Object.entries(t.auto).forEach(([key,points])=>{
      const bounds={vol:[0,1.25],pan:[-1,1],expr:[0,1],mod:[0,1],pressure:[0,1]}[key];valid(bounds && Array.isArray(points) && points.length<=50000);
      points.forEach(point=>valid(number(point.b,0,s.bars*BPB) && number(point.v,...bounds)));
      points.sort((a,b)=>a.b-b.b);
    });
    if(t.freeze){valid(t.type==='audio'&&t.freeze.version===1&&typeof t.freeze.stamp==='string'&&t.freeze.stamp.length<20000&&t.freeze.original&&t.freeze.original.id===t.id&&!t.freeze.original.freeze&&t.freeze.original.prepared===undefined&&t.freeze.original.type!=='audio');
      t.freeze.original=parseProject(JSON.stringify({format:'pupitre-project',version:1,project:{...p,song:{...s,tracks:[t.freeze.original]}}})).song.tracks[0];
    }
    if(t.instCtl!==undefined&&t.instCtl!==null){location='song.tracks['+ti+'].instCtl';valid(typeof t.instCtl==='object'&&typeof t.instCtl.inst==='string'&&t.instCtl.v&&typeof t.instCtl.v==='object'&&Object.keys(t.instCtl.v).length<=32&&Object.entries(t.instCtl.v).every(([k,x])=>/^c\d{1,2}$/.test(k)&&Number.isFinite(x)&&x>=0&&x<=1));}
    if(t.prepared!==undefined){location='song.tracks['+ti+'].prepared';valid(t.type==='audio'&&!t.freeze&&t.prepared&&t.prepared.version===1&&typeof t.prepared.sig==='string'&&t.prepared.sig.length<80&&t.clips.every(c=>c.audio));}
    if(t.artMap!==undefined){location='song.tracks['+ti+'].artMap';valid(t.artMap===null||typeof t.artMap==='object'&&!Array.isArray(t.artMap)&&Object.keys(t.artMap).length<=16&&Object.entries(t.artMap).every(([k,v])=>typeof k==='string'&&k.length<16&&typeof v==='string'&&v.length<120));}
    // 3.29.34 : suivi du mixage automatique et profondeur sur la scène
    if(t.mixRide!==undefined){location='song.tracks['+ti+'].mixRide';valid(Array.isArray(t.mixRide)&&t.mixRide.length<=20000&&t.mixRide.every(x=>x&&number(x.b,0,s.bars*BPB+64)&&number(x.v,0,1.5)));}
    if(t.stageDepth!==undefined){location='song.tracks['+ti+'].stageDepth';valid(number(t.stageDepth,0,1));}
    // 3.29.38 : gestes enregistrés (liveCurves) et réglages du jeu en direct (live) : jamais vérifiés jusqu'ici. Ils sont
    // nettoyés plutôt que refusés (un projet ancien s'ouvre toujours) : courbes c0…c99, points {b ≥ 0, v ∈ [0, 1]}.
    /* 3.29.39 : couleur de piste nettoyée (valeurs non finies retirées, bornes des réglages) au lieu de passer telle quelle au moteur */
    if(t.tone!==undefined&&t.tone!==null){if(typeof t.tone!=='object'||Array.isArray(t.tone))delete t.tone;else for(const [k,m] of Object.entries(TONE_KEYS)){if(!(k in t.tone))continue;const v=t.tone[k];if(typeof v!=='number'||!Number.isFinite(v))delete t.tone[k];else t.tone[k]=Math.max(m.min,Math.min(m.max,v));}}
    if(t.liveCurves!==undefined){const L=t.liveCurves;if(!L||typeof L!=='object'||typeof L.inst!=='string'||L.inst.length>200||!L.lanes||typeof L.lanes!=='object'||Array.isArray(L.lanes))delete t.liveCurves;
      else{const lanes={};for(const [k,pts] of Object.entries(L.lanes).slice(0,64)){if(!/^c\d{1,2}$/.test(k)||!Array.isArray(pts)||pts.length>50000)continue;lanes[k]=pts.filter(q=>q&&Number.isFinite(q.b)&&q.b>=0&&q.b<=s.bars*BPB+64&&Number.isFinite(q.v)).map(q=>({b:q.b,v:Math.max(0,Math.min(1,q.v))})).sort((a,b)=>a.b-b.b);}t.liveCurves={inst:L.inst,lanes};}}
    if(t.live!==undefined){const L=t.live;if(!L||typeof L!=='object'||Array.isArray(L)||typeof L.inst!=='string'||L.gain!==undefined&&!number(L.gain,0,4)||L.slots!==undefined&&(!Array.isArray(L.slots)||L.slots.length>64)||L.routes!==undefined&&(typeof L.routes!=='object'||Array.isArray(L.routes))||JSON.stringify(L).length>200000)delete t.live;}
    t.name=t.name.slice(0,24);
    if (t.fx !== undefined) t.fx = cleanFx(t.fx);
  });
  location='song.sections';valid(s.sections===undefined||Array.isArray(s.sections)&&s.sections.length<=512);
  location='song.meter';valid(s.meter===undefined||['4/4','3/4','2/4','5/4','6/8','12/8'].includes(s.meter));
  location='song.tempo';valid(s.tempo===undefined||Array.isArray(s.tempo)&&s.tempo.length<=256);
  (s.tempo||[]).forEach(x=>valid(number(x.bar,0.0001,s.bars)&&x.bar<s.bars&&number(x.bpm,30,240)&&(x.ramp===undefined||typeof x.ramp==='boolean')));
  (s.sections||[]).forEach(x=>{valid(typeof x.id==='string'&&x.id.length<=80&&Number.isInteger(x.start)&&x.start>=0&&Number.isInteger(x.len)&&x.len>=1&&x.len<=4096&&(x.color===undefined||/^#[0-9a-f]{6}$/i.test(x.color)));x.name=String(x.name||'Section').slice(0,20);});
  location='song.chords';valid(s.chords.length<=4096);
  s.chords.forEach(c=>valid(Number.isInteger(c.bar) && number(c.bar,0,s.bars-1) && typeof c.id==='string' && c.id.length<24 && (c.ext===undefined||EXTENSIONS.some(x=>x.value===c.ext)) && (c.inv===undefined||Number.isInteger(c.inv)&&number(c.inv,0,4))));
  if (s.masterFx !== undefined) s.masterFx = cleanFx(s.masterFx);
  // 3.26.26 : salle partagée (préréglage de réverbération Studio) ; absente ou illisible = salle d'origine
  if (s.sendRoom !== undefined) { const r = s.sendRoom && cleanFx([{ id: 'salle', type: 'spaceverb', params: s.sendRoom.params }])[0]; s.sendRoom = r ? { preset: String(s.sendRoom.preset || '').slice(0, 40), name: String(s.sendRoom.name || '').slice(0, 40), params: r.params } : null; }
  if (s.mastering !== undefined) s.mastering = { on: s.mastering?.on !== false, preset: String(s.mastering?.preset || '').slice(0, 40), target: number(s.mastering?.target, -30, -6) ? s.mastering.target : -14, fx: cleanFx(s.mastering?.fx) };
  p.fx=normalizeFx(p.fx);
  return { ...newProject(), ...p, name: String(p.name || 'Morceau').slice(0,40) };
}


