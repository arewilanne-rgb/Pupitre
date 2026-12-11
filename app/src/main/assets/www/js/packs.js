import {validateReleaseRegion} from './release-event.js';
import {validateReaderHeader,zoneProgram} from './bank-program.js';
import {validateDecentMetadata} from './decent-metadata.js';
import {APP_VERSION} from './version.js';
import {validTable} from './ctl-table.js';
import {CTL_PARAMS} from './decent.js';
// Banques de sons supplémentaires : un fichier .zip ajouté depuis les Réglages.
// Contenu : pupitre-pack.json (instruments + description des échantillons) et samples/<jeu>/<note>.ogg.
// Les fichiers sont rangés dans IndexedDB : la banque reste disponible hors ligne, sans alourdir l'appli.
import { registerInstrument, INSTRUMENTS, unregisterBank, ART_INFO } from './instruments.js';
import { addManifest, removeManifest } from './samples.js';

const DB_NAME = 'pupitre-packs';
let dbPromise = null;
const installed = []; // métadonnées des banques chargées

function db() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!window.indexedDB) { reject(new Error('Stockage indisponible sur cet appareil')); return; }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains('files')) d.createObjectStore('files');
      if (!d.objectStoreNames.contains('packs')) d.createObjectStore('packs', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Stockage indisponible'));
  });
  return dbPromise;
}

function tx(store, mode, fn) {
  return db().then(d => new Promise((resolve, reject) => {
    const t = d.transaction(store, mode);
    const s = t.objectStore(store);
    let out;
    Promise.resolve(fn(s)).then(v => { out = v; }, reject);
    t.oncomplete = () => resolve(out);
    t.onerror = () => reject(t.error || new Error('Écriture impossible'));
    t.onabort = () => reject(t.error || new Error('Espace de stockage insuffisant'));
  }));
}
const reqP = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

// ---------- Lecture d'un .zip (fichiers stockés ou compressés « deflate ») ----------
export function readZip(buf,{maxBytes=400*1048576}={}) {
  if(buf.byteLength<22)throw Error('ZIP tronqué');
  const v = new DataView(buf);
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Ce fichier n\'est pas une archive .zip');
  const count = v.getUint16(eocd + 10, true);
  let p = v.getUint32(eocd + 16, true);
  const dec = new TextDecoder();
  const entries = [];const names=new Set();let total=0;
  for (let i = 0; i < count; i++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error('Archive .zip abîmée');
    if(v.getUint16(p+8,true)&1)throw Error("ZIP chiffré non pris en charge");
    const crc=v.getUint32(p+16,true);
    const method = v.getUint16(p + 10, true);
    const csize = v.getUint32(p + 20, true), size = v.getUint32(p + 24, true);
    const nlen = v.getUint16(p + 28, true), xlen = v.getUint16(p + 30, true), clen = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    // 3.29.38 : en-tête local et données dans le fichier (avant : lecture hors limites → erreur incompréhensible,
    // ou données tronquées sans le dire)
    if (local + 30 > buf.byteLength) throw Error('ZIP tronqué (en-tête local hors du fichier)');
    const name = dec.decode(new Uint8Array(buf, p + 46, nlen));
    p += 46 + nlen + xlen + clen;
    total+=size;if(total>maxBytes||name.includes('..')||name.startsWith('/')||names.has(name))throw Error('Archive invalide ou trop volumineuse');names.add(name);
    if (name.endsWith('/')) continue;
    const lnlen = v.getUint16(local + 26, true), lxlen = v.getUint16(local + 28, true);
    if (local + 30 + lnlen + lxlen + csize > buf.byteLength) throw Error('ZIP tronqué : ' + name.slice(0, 80));
    entries.push({ name, method, crc, csize, size, start: local + 30 + lnlen + lxlen });
  }
  return entries;
}
export const crcTable=Uint32Array.from({length:256},(_,n)=>{let c=n;for(let i=0;i<8;i++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
export function crc32(ab){let c=0xffffffff;for(const x of new Uint8Array(ab))c=crcTable[(c^x)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
export async function entryData(buf,e){
 const raw=buf.slice(e.start,e.start+e.csize);let result;
 if(e.method===0)result=raw;
 else if(e.method===8&&window.DecompressionStream){const reader=new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(),chunks=[];let n=0;while(true){const r=await reader.read();if(r.done)break;n+=r.value.length;if(n>e.size){await reader.cancel();throw Error('ZIP : taille décompressée incohérente');}chunks.push(r.value);}const out=new Uint8Array(n);let at=0;for(const c of chunks){out.set(c,at);at+=c.length;}result=out.buffer;}
 else throw Error('Compression ZIP non prise en charge');
 if(result.byteLength!==e.size||crc32(result)!==e.crc)throw Error('Fichier ZIP corrompu : '+e.name);return result;
}

// Le dossier de la banque peut être à la racine du .zip ou dans un sous-dossier
function strip(entries) {
  const j = entries.find(e => /(^|\/)pupitre-pack\.json$/.test(e.name));
  if (!j) throw new Error('Ce .zip n\'est pas une banque Pupitre (pupitre-pack.json manquant)');
  const root = j.name.slice(0, j.name.length - 'pupitre-pack.json'.length);
  return { json: j, root };
}

function validPack(meta) {
  if(meta?.minimumEngine){const v=String(meta.minimumEngine).split('.').map(Number),current=APP_VERSION.split('.').map(Number);if(v.length!==3||v.some(x=>!Number.isInteger(x)||x<0)||v.some((x,i)=>x>current[i]&&v.slice(0,i).every((n,k)=>n===current[k])))throw Error('Cette banque exige Pupitre '+meta.minimumEngine+' ou une version ultérieure');}

  const ok = meta && meta.format === 'pupitre-pack' && /^[a-z0-9_-]{2,40}$/i.test(meta.id || '') && Array.isArray(meta.instruments) && meta.manifest && typeof meta.manifest === 'object';
  if (!ok) throw new Error('Description de banque invalide');
  meta.instruments.forEach(I => {
    for(const key of ['comfort','range'])if(!Array.isArray(I[key])||I[key].length!==2||!I[key].every(v=>Number.isFinite(v)&&v>=0&&v<=127)||I[key][0]>I[key][1])throw Error('Tessiture invalide');
    if(I.stack!==undefined){
      if(I.sample||!Array.isArray(I.stack)||!I.stack.length||I.stack.length>16)throw Error('Superposition invalide : '+I.id);
      for(const m of I.stack){if(!m||typeof m.inst!=='string'||m.gain!==undefined&&(!Number.isFinite(m.gain)||m.gain<0||m.gain>2)||m.shift!==undefined&&(!Number.isInteger(m.shift)||Math.abs(m.shift)>48)||m.midi!==undefined&&(!Number.isInteger(m.midi)||m.midi<0||m.midi>127)||m.variant!==undefined&&typeof m.variant!=='string'||m.opts!==undefined&&(!m.opts||typeof m.opts!=='object'||Array.isArray(m.opts)||Object.entries(m.opts).some(([k,v])=>!['art','pizz','trem','stac','roll','cresc'].includes(k)||!(typeof v==='boolean'||typeof v==='string'&&v.length<40))))throw Error('Couche de superposition invalide : '+I.id);}
    }else if(!meta.manifest[I.sample])throw Error('Source d’instrument absente : '+I.id+' → '+String(I.sample||'aucun échantillon'));
    if(I.recordedLegato&&!meta.manifest[I.sample].recordedLegato)throw Error('Instrument déclaré legato sans intervalles enregistrés');
    if(I.extensionTargets!==undefined&&(!I.recordedLegato||I.fam!=='cordes'||!Array.isArray(I.extensionTargets)||I.extensionTargets.length>16||I.extensionTargets.some(id=>typeof id!=='string'||!/^[a-z0-9_]{1,44}$/i.test(id)||id===I.id)))throw Error('Cibles d’extension invalides');
    if(I.unsupportedCC!==undefined&&(!Array.isArray(I.unsupportedCC)||I.unsupportedCC.length>128||I.unsupportedCC.some(cc=>!Number.isInteger(cc)||cc<0||cc>127)))throw Error('Contrôleurs non reproduits invalides');
    if(I.controls!==undefined&&(!Array.isArray(I.controls)||I.controls.length>32||I.controls.some(c=>!/^c\d{1,2}$/.test(c?.id)||typeof c.label!=='string'||c.label.length>40||!Number.isFinite(c.d)||c.d<0||c.d>1||c.cc!==undefined&&(!Number.isInteger(c.cc)||c.cc<0||c.cc>127)||c.t!==undefined&&!validTable(c.t)||c.unit!==undefined&&!['s','Hz','%','q','dB'].includes(c.unit)||c.fx!==undefined&&!(Number.isInteger(c.fx?.i)&&c.fx.i>=0&&c.fx.i<8&&['mix','wet','time','fb','room','damp','hz','res','irChoice'].includes(c.fx.k)))))throw Error('Boutons d’instrument invalides : '+I.id);
    // 3.29.27 : fiche de fidélité et interface de l'auteur (positions relatives, couleurs rgba, couverture en data URL)
    if(I.fidelity!==undefined&&I.fidelity!==null&&(typeof I.fidelity!=='object'||['reproduced','approximated','ignored'].some(k=>I.fidelity[k]!==undefined&&(!Array.isArray(I.fidelity[k])||I.fidelity[k].length>40||I.fidelity[k].some(x=>typeof x!=='string'||x.length>300)))))throw Error('Fiche de fidélité invalide');
    if(I.ui!==undefined&&!validAuthorUi(I.ui,I.controls))throw Error('Interface de l’auteur invalide : '+I.id);
    if (!/^pk_[a-z0-9_]{1,40}$/i.test(I.id || '') || typeof I.nom !== 'string' || !Array.isArray(I.comfort) || !Array.isArray(I.range)) throw new Error('Instrument invalide dans la banque : ' + (I.id || '?'));
  });
  const local=new Map(meta.instruments.map(i=>[i.id,i]));if(local.size!==meta.instruments.length)throw Error('Identifiants d’instruments répétés');
  const visit=(id,path=[])=>{if(path.includes(id)||path.length>6)throw Error('Superposition cyclique ou trop profonde : '+[...path,id].join(' → '));const I=local.get(id)||INSTRUMENTS.find(i=>i.id===id&&!i.missing);if(!I)throw Error('Instrument de superposition absent : '+id);const count=I.stack?I.stack.reduce((n,m)=>n+visit(m.inst,[...path,id]),0):1;if(count>64)throw Error('Superposition supérieure à 64 voix : '+id);return count;};
  for(const I of meta.instruments)if(I.stack)visit(I.id);
  Object.values(meta.manifest).forEach(e=>{if(!Array.isArray(e.keys)||!e.keys.length||!e.keys.every(k=>Number.isInteger(k)&&k>=0&&k<=127))throw Error('Racines MIDI invalides');if(e.profile&&(!['strings','winds','brass','drum','ring','pad','piano','choir','organ'].includes(e.profile.kind)||!Number.isFinite(e.profile.lvl)||e.profile.lvl<0||e.profile.lvl>1||!Number.isFinite(e.profile.att)||e.profile.att<=0||e.profile.att>60||!Number.isFinite(e.profile.rel)||e.profile.rel<=0||e.profile.rel>60))throw Error('Profil audio invalide');if(e.regions){const ids=new Set();e.regions.forEach(r=>{if(!/^[a-z0-9_-]+$/i.test(r.id)||ids.has(r.id)||!Number.isInteger(r.root)||r.root<0||r.root>127||!/^pk_[a-z0-9_]+\/r[0-9]+\.(?:wav|flac|pseg)$/i.test(r.file)||!Number.isInteger(r.lovel)||!Number.isInteger(r.hivel)||r.lovel<0||r.hivel>127||r.lovel>r.hivel)throw Error('Région invalide');ids.add(r.id);});}});
  for(const e of Object.values(meta.manifest)){if(e.releaseImportComplete!==undefined&&typeof e.releaseImportComplete!=='boolean')throw Error('État d’import des releases invalide');if(e.releaseTriggerVersion!==undefined&&e.releaseTriggerVersion!==1)throw Error('Lecteur de releases incompatible');validateReaderHeader(e.reader);for(const r of e.regions||[]){validateReleaseRegion(r);if(r.behavior)zoneProgram(r);}}
  Object.keys(meta.manifest).forEach(n => { if (!/^pk_[a-z0-9_]{1,60}$/i.test(n) || !Array.isArray(meta.manifest[n].keys)) throw new Error('Échantillons invalides : ' + n); });
  for(const e of Object.values(meta.manifest))if(e.mapped)for(const r of e.regions||[]){
    for(const k of ['lokey','hikey'])if(!Number.isInteger(r[k])||r[k]<0||r[k]>127)throw Error('Plage de touches invalide');if(r.lokey>r.hikey)throw Error('Plage de touches inversée');
    for(const k of ['attack','release','hold','decay','delay'])if(!Number.isFinite(r[k])||r[k]<0||r[k]>60)throw Error('Enveloppe importée invalide');
    {const bad=[['maintien',!Number.isFinite(r.sustain)||r.sustain<0||r.sustain>1],['accord',!Number.isFinite(r.tune)||Math.abs(r.tune)>4800],['volume '+r.volume,!Number.isFinite(r.volume)||r.volume>24||r.volume< -144],['panoramique',!Number.isFinite(r.pan)||Math.abs(r.pan)>1],['début',!Number.isInteger(r.offset)||r.offset<0||!Number.isInteger(r.frames)||r.frames<1||r.offset>=r.frames],['fin '+r.end+'/'+r.frames,r.end!==null&&r.end!==undefined&&(!Number.isInteger(r.end)||r.end<=r.offset||r.end>r.frames)]].find(x=>x[1]);if(bad)throw Error('Paramètres importés invalides ('+bad[0]+(r.id?', région '+r.id:'')+')');}
    if(!['no_loop','one_shot','loop_continuous','loop_sustain'].includes(r.loopMode))throw Error('Mode de boucle invalide');
    if(r.loopMode.startsWith('loop_')&&(!Number.isInteger(r.loopStart)||!Number.isInteger(r.loopEnd)||r.loopStart<r.offset||r.loopEnd<=r.loopStart||r.loopEnd>(r.end??r.frames)))throw Error('Bornes de boucle invalides');
    if(!Number.isInteger(r.sampleRate)||r.sampleRate<8000||r.sampleRate>192000||![1,2].includes(r.channels)||r.scaleTuning!==undefined&&(!Number.isFinite(r.scaleTuning)||r.scaleTuning<0||r.scaleTuning>1200))throw Error('Format ou accordage importé invalide');
    if(r.velocityMode!==undefined&&r.velocityMode!=='linear'||r.ampVelTrack!==undefined&&(!Number.isFinite(r.ampVelTrack)||r.ampVelTrack<0||r.ampVelTrack>1)||r.sampleDelay!==undefined&&(!Number.isFinite(r.sampleDelay)||r.sampleDelay<0||r.sampleDelay>60))throw Error('Paramètres Decent Sampler invalides');
    if(r.filterQ!==undefined&&(!Number.isFinite(r.filterQ)||r.filterQ<0||r.filterQ>24)||r.filterPoles!==undefined&&![1,2,4].includes(r.filterPoles)||r.filterHz!==undefined&&(!Number.isFinite(r.filterHz)||r.filterHz<=0||r.filterHz>192000))throw Error('Filtre importé hors des limites stables du lecteur');
    if(r.loopCrossfade!==undefined&&(!Number.isInteger(r.loopCrossfade)||r.loopCrossfade<0||r.loopCrossfade>r.frames)||r.loopCrossfadeMode!==undefined&&!['linear','equal_power'].includes(r.loopCrossfadeMode)||r.markLayer!==undefined&&!['raw','ex'].includes(r.markLayer))throw Error('Fondu ou couche importée invalide');
    if(r.vf!==undefined&&(!r.vf||!Number.isFinite(r.vf.amt)||r.vf.amt<0||r.vf.amt>1||!Number.isFinite(r.vf.x0)||!validTable(r.vf.tab)))throw Error('Filtre de vélocité importé invalide');
    if(r.ftab!==undefined&&(!validTable(r.ftab)||!Number.isFinite(r.fx0)||r.fx0<0||r.fx0>1.0001)||r.fenv!==undefined&&(!r.fenv||!['a','d','s','r','amt'].every(k=>Number.isFinite(r.fenv[k])&&r.fenv[k]>=0&&r.fenv[k]<=60)||r.fenv.s>1))throw Error('Filtre de couche importé invalide');
    if(r.ctl!==undefined&&(!Array.isArray(r.ctl)||r.ctl.length>32||r.ctl.some(q=>!/^c\d{1,2}$/.test(q?.c)||!CTL_PARAMS.includes(q.p)||q.t!==undefined&&!validTable(q.t)||!Number.isFinite(q.lo)||!Number.isFinite(q.hi)||Math.abs(q.lo)>1000||Math.abs(q.hi)>1000||!(q.d>=0&&q.d<=1))))throw Error('Bouton de piste importé invalide');
    if(r.wavPadding!==undefined&&(r.wavPadding!==1||r.bitDepth!==24||r.channels!==1||r.frames%2!==1))throw Error('Remplissage WAV importé invalide');
    if(r.rrLength!==undefined&&(!Number.isInteger(r.rrLength)||r.rrLength<1||r.rrLength>100||!Number.isInteger(r.seq)||r.seq<1||r.seq>r.rrLength))throw Error('Prises alternées invalides');
  }

 for(const e of Object.values(meta.manifest))if(e.dfx!==undefined){const d=e.dfx;if(!d||d.version!==1||!Array.isArray(d.chain)||d.chain.length>8||d.chain.some(x=>!x||!['conv','reverb','delay','lp','other'].includes(x.type)||x.type==='conv'&&(!e.regions?.some(r=>r.id===x.irId&&r.art==='__ir')||!(x.mix>=0&&x.mix<=1))||x.type==='reverb'&&!['wet','room','damp'].every(k=>x[k]>=0&&x[k]<=1)||x.type==='delay'&&!(x.time>0&&x.time<=4&&x.fb>=0&&x.fb<=.92&&x.wet>=0&&x.wet<=1&&(x.beats===undefined||x.beats>0&&x.beats<=8))||x.type==='lp'&&!(x.hz>=20&&x.hz<=22000&&x.res>0&&x.res<=10)))throw Error('Effets de banque invalides');}
 validateDecentMetadata(meta);
 for(const e of Object.values(meta.manifest))if(e.mark){const m=e.mark,ir=e.regions?.find(r=>r.id===m.irId);if(m.version!==1||!e.mapped||!ir||ir.art!=='__ir'||!e.regions.some(r=>r.markLayer==='raw')||!e.regions.some(r=>r.markLayer==='ex')||!['initialMix','roomMix','reverb'].every(k=>Number.isFinite(m[k])&&m[k]>=0&&m[k]<=1)||!Number.isFinite(m.filterHz)||m.filterHz<20||m.filterHz>22000||!Number.isFinite(m.filterQ)||m.filterQ<=0||m.filterQ>24)throw Error('Programme Mark ou IR invalide');}
 for(const e of Object.values(meta.manifest))if(e.recordedLegato){
  if(!e.mapped||!Number.isInteger(e.legatoTranspose)||e.legatoTranspose<0||e.legatoTranspose>2||!e.regions.some(r=>r.recordedInterval===true))throw Error('Description du legato enregistré invalide');
  for(const r of e.regions)if(r.recordedInterval){
   if(r.art!=='rleg'||!Number.isInteger(r.fromNote)||r.fromNote<0||r.fromNote>127||Math.abs(r.fromNote-r.root)>12||r.fromNote===r.root||!Number.isFinite(r.transitionSeconds)||r.transitionSeconds<=0||r.transitionSeconds>=((r.end??r.frames)-r.offset)/r.sampleRate)throw Error('Intervalle enregistré invalide');
   if(r.tailId){const t=e.regions.find(x=>x.id===r.tailId);if(!t||t.recordedInterval||Math.abs(t.root-r.root)>3||t.lovel>r.lovel||t.hivel<r.hivel||!Number.isFinite(r.tailGain)||r.tailGain<.5||r.tailGain>2)throw Error('Tenue du legato invalide');}
  }
 }

}

function register(meta) {
 for(const I of meta.instruments||[])for(const art of I.arts||[])if(/^ks_\d+$/.test(art))ART_INFO[art]={nom:'Keyswitch '+art.slice(3),aide:'Articulation de la banque importée',sym:'KS'+art.slice(3),cat:'son'};
  if (installed.some(m => m.id === meta.id)) return;
  const man = {};
  Object.entries(meta.manifest).forEach(([n, e]) => { man[n] = { ...e, pack: meta.id }; });
  addManifest(man);
  meta.instruments.forEach(I => registerInstrument({ ...I, pack: meta.id, sample: I.sample }));
  installed.push(meta);
}

export function installedPacks() { return installed.slice(); }
// 3.28.1 : prévenu quand une banque vient d'être ajoutée (pas au rechargement des banques déjà installées)
let installHook=null;
export function onBankInstalled(fn){installHook=typeof fn==='function'?fn:null;}
const announce=meta=>{try{installHook?.(meta);}catch(e){console.warn('Réglages de banque non appliqués',e);}}; // l'installation reste valide

// Au démarrage : recharge les banques déjà installées
export async function loadPacks() {
  try {
    const metas = await tx('packs', 'readonly', s => reqP(s.getAll()));
    for(const m of metas||[]){
      if(m.pending&&m.format==='pupitre-staging'){if(!liveStaging.has(m.id)){await removeFiles(m.id);await tx('packs','readwrite',s=>reqP(s.delete(m.id)));}continue;}
      try{register(m);}catch(_){/* banque illisible : ignorée */}
    }
  } catch (e) { /* pas de stockage : l'appli fonctionne sans banque */ }
  return installed;
}

// Installe une banque depuis un fichier choisi par l'utilisateur ; onProgress(0..1)
let installQueue=Promise.resolve();
export function installPack(file,onProgress=()=>{},options={}) {
 const job=installQueue.then(()=>performInstall(file,onProgress,options));installQueue=job.catch(()=>{});return job;
}
async function performInstall(file,onProgress,{skipExisting=false,verifyInstalled=false}={}) {
  if (!file) throw new Error('Aucun fichier');
  if (file.size > 400 * 1024 * 1024) throw new Error('Banque trop volumineuse (400 Mo maximum)');
  const buf = await file.arrayBuffer();
  const entries = readZip(buf);
  const { json, root } = strip(entries);
  const meta = JSON.parse(new TextDecoder().decode(await entryData(buf, json)));
  validPack(meta);
  const prior=installed.find(p=>p.id===meta.id);
  if(skipExisting&&prior&&!verifyInstalled)return {skipped:true,reason:'Banque déjà installée',meta:prior};

  const wanted = [];
  Object.entries(meta.manifest).forEach(([n, e]) => (e.regions?e.regions.map(r=>r.id):e.keys).forEach(k => wanted.push(`${n}/${k}`)));
  const byName = new Map(entries.map(e => [e.name.slice(root.length), e]));
  const pathFor=w=>{const [n,k]=w.split('/'),e=meta.manifest[n];return 'samples/'+(e.regions?.find(r=>r.id===k)?.file || w+'.'+(e.format||'ogg'));};
  const missing = wanted.filter(w => !byName.has(pathFor(w)));
  if (missing.length) throw new Error(`Échantillons manquants dans l'archive (${missing.length}), par exemple ${missing[0]}`);
  // All bytes prepared before one atomic transaction; failed update preserves installed bank.
  const datas=[],rawFiles=new Map();for(const w of wanted){const path=pathFor(w);if(!rawFiles.has(path))rawFiles.set(path,await entryData(buf,byName.get(path)));const data=rawFiles.get(path);const [n,k]=w.split('/'),r=meta.manifest[n].regions?.find(r=>r.id===k);if(r?.sha256){const digest=await crypto.subtle.digest('SHA-256',data),hex=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');if(hex!==r.sha256)throw Error('Échantillon corrompu : '+w);}datas.push(data);onProgress(datas.length/wanted.length*.8);}
  const stored={...meta,installedAt:Date.now(),bytes:datas.reduce((a,b)=>a+b.byteLength,0),files:wanted.length};
  // Content identity also catches repackaged copies with a different archive name or bank ID.
  const fileHashes=[];for(const data of datas){const digest=await crypto.subtle.digest('SHA-256',data);fileHashes.push(Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join(''));}
  const descriptors=[];let idx=0;for(const e of Object.values(meta.manifest)){if(e.regions)for(const r of e.regions)descriptors.push([fileHashes[idx++],r.root,r.lovel,r.hivel,r.art||'sus',r.seq||1,...(e.recordedLegato?[{recordedLegato:true,legatoTranspose:e.legatoTranspose}]:[]),...(e.mapped?[Object.fromEntries(Object.entries(r).filter(([k])=>!['id','file','sha256','label','source','blob','sourceSHA256'].includes(k)).sort(([a],[b])=>a.localeCompare(b)))]:[])]);else for(const k of e.keys)descriptors.push([fileHashes[idx++],k]);}
  for(const e of Object.values(meta.manifest))if(e.mark)descriptors.push(['mark',e.mark]);
   for(const I of meta.instruments){const e=meta.manifest[I.sample];if(e?.dfx?.buses)descriptors.push(['decent-mic',e.dfx,I.controls||[],e.regions.map(r=>Object.fromEntries(Object.entries(r).filter(([k])=>!['id','file','label','source'].includes(k)).sort(([a],[b])=>a.localeCompare(b))))]);}
  for(const I of meta.instruments)if(I.extensionTargets)descriptors.push(['extensionTargets',I.extensionTargets.slice().sort(),I.sample]);
  for(const I of meta.instruments)if(I.stack)descriptors.push(['stack',I.id,I.stack]);
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(descriptors.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))))));
  stored.contentHash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  if(skipExisting&&prior)return {skipped:true,kind:prior.contentHash===stored.contentHash?'duplicate':'different-version',reason:prior.contentHash===stored.contentHash?'Contenu installé vérifié':'Même identifiant, contenu différent : utiliser l’import manuel pour choisir la version, sans remplacement automatique',meta:prior};
  const duplicate=installed.find(p=>p.id!==meta.id&&p.contentHash===stored.contentHash);
  if(duplicate&&skipExisting)return {skipped:true,reason:'Même contenu audio déjà installé',meta:duplicate};
  if(duplicate)throw Error('Même contenu déjà installé : '+(duplicate.nom||duplicate.id));
  for(const I of meta.instruments){const existing=INSTRUMENTS.find(x=>x.id===I.id&&!x.missing);if(existing&&existing.pack!==meta.id)throw Error('Conflit avec un instrument existant : '+I.id);}
  for(const n of Object.keys(meta.manifest))if(installed.some(p=>p.id!==meta.id&&p.manifest[n]))throw Error('Conflit de jeu d’échantillons : '+n);
  const canonical=new Map();stored.logicalBytes=stored.bytes;stored.bytes=0;fileHashes.forEach((hash,i)=>{if(!canonical.has(hash)){canonical.set(hash,i);stored.bytes+=datas[i].byteLength;}});stored.aliases=wanted.length-canonical.size;
  const database=await db();await new Promise((resolve,reject)=>{const t=database.transaction(['files','packs'],'readwrite');const files=t.objectStore('files'),r=files.openCursor(IDBKeyRange.bound(meta.id+'/',meta.id+'/￿'));r.onsuccess=()=>{const c=r.result;if(c){c.delete();c.continue();}else{wanted.forEach((w,i)=>files.put(canonical.get(fileHashes[i])===i?new Blob([datas[i]]):{alias:meta.id+'/'+wanted[canonical.get(fileHashes[i])]},meta.id+'/'+w));t.objectStore('packs').put(stored);}};t.oncomplete=resolve;t.onerror=t.onabort=()=>reject(t.error||Error('Stockage insuffisant'));});onProgress(1);
  const wasThere = installed.some(m => m.id === meta.id);
  if (!wasThere) { register(stored); announce(stored); }
  return { meta: stored, reload: wasThere };
}

async function removeFiles(id) {
  await tx('files', 'readwrite', s => new Promise(res => {
    const range = IDBKeyRange.bound(id + '/', id + '/￿');
    const r = s.openCursor(range);
    r.onsuccess = () => { const c = r.result; if (c) { c.delete(); c.continue(); } else res(); };
    r.onerror = () => res();
  }));
}

export async function removePack(id) {
 const database=await db();await new Promise((resolve,reject)=>{const t=database.transaction(['files','packs'],'readwrite');const r=t.objectStore('files').openCursor(IDBKeyRange.bound(id+'/',id+'/￿'));r.onsuccess=()=>{const c=r.result;if(c){c.delete();c.continue();}};t.objectStore('packs').delete(id);t.oncomplete=resolve;t.onabort=t.onerror=()=>reject(t.error||Error('Suppression impossible'));});
 const index=installed.findIndex(p=>p.id===id);if(index>=0){removeManifest(Object.keys(installed[index].manifest));installed.splice(index,1);}unregisterBank(id);
}

// Fichier d'un échantillon de banque (ArrayBuffer) ou null
export async function packFile(pack,name,key){try{
 // 3.29.38 : une lecture pendant un import vide d'abord les écritures groupées de cette banque
 const flush=liveStaging.get(pack);if(flush)await flush();
 let data=await tx('files','readonly',s=>reqP(s.get(`${pack}/${name}/${key}`)));if(data?.alias){if(typeof data.alias!=='string'||!data.alias.startsWith(pack+'/'))return null;data=await tx('files','readonly',s=>reqP(s.get(data.alias)));if(data?.alias)return null;}return data||null;}catch(_){return null;}}
export async function packSample(pack,name,key){const x=await packFile(pack,name,key);return x instanceof Blob?x.arrayBuffer():x;}


// Import large personal libraries one sample at a time. A pending record is never
// registered as an instrument; publishing its final metadata is the commit point.
const liveStaging=new Map(); // identifiant → vidage des écritures groupées en attente
export function installStagedBank(build,onProgress=()=>{},signal=null,{replace:replaceId=null}={}){
 const job=installQueue.then(async()=>{
  // 3.29.28 : mise à jour d'une banque déjà installée : même identifiant, mêmes instruments, projets intacts
  const replace=replaceId?installed.find(p=>p.id===replaceId):null;if(replaceId&&!replace)throw Error('Banque à mettre à jour introuvable');
  const random=crypto.getRandomValues(new Uint8Array(12)),id='pk_ext_'+Array.from(random,b=>b.toString(16).padStart(2,'0')).join(''),hashes=new Map(),canonical=new Map();let logicalBytes=0,storedBytes=0,published=false;
  const aborted=()=>{if(signal?.aborted)throw new DOMException('Import annulé','AbortError');};
  liveStaging.set(id,null);
  try{
   await tx('packs','readwrite',s=>reqP(s.put({id,pending:true,format:'pupitre-staging',startedAt:Date.now()})));
   // un échec d'écriture est retenu : il fait échouer l'import même s'il survient pendant une lecture
   let pendingWrites=[],pendingBytes=0,flushError=null;
   const flushWrites=async()=>{if(flushError)throw flushError;if(!pendingWrites.length)return;const batch=pendingWrites;pendingWrites=[];pendingBytes=0;
    try{await tx('files','readwrite',s=>Promise.all(batch.map(([k,v])=>reqP(s.put(v,k)))));}catch(e){flushError=e;throw e;}};
   liveStaging.set(id,async()=>{try{await flushWrites();}catch(_){}});
   const stage=async(key,blob,copyFrom=null)=>{
    aborted();if(!/^pk_[a-z0-9_]+\/r\d+$/i.test(key)||hashes.has(key))throw Error('Clé d’import invalide');let sha,size,alias;
    if(copyFrom){const saved=hashes.get(copyFrom);if(!saved)throw Error('Alias d’import inconnu');({sha,size}=saved);alias=canonical.get(sha);}
    else{if(!(blob instanceof Blob)||blob.size>128*1048576)throw Error('128 Mio maximum par échantillon');const data=await blob.arrayBuffer(),digest=await crypto.subtle.digest('SHA-256',data);sha=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');size=blob.size;alias=canonical.get(sha);}
    // 3.29.38 : écritures groupées (24 sons ou 8 Mio par transaction) : une transaction par son coûtait une
    // synchronisation du disque chacune, très lente sur la tablette pour une banque de centaines de sons
    pendingWrites.push([id+'/'+key,alias?{alias:id+'/'+alias}:blob]);pendingBytes+=alias?0:size;
    if(!alias){canonical.set(sha,key);storedBytes+=size;}logicalBytes+=size;hashes.set(key,{sha,size});
    if(pendingWrites.length>=24||pendingBytes>=8*1048576)await flushWrites();
    aborted();return {sha,size,key};
   };
   const meta=await build({id,stage,aborted,onProgress});aborted();await flushWrites();validPack(meta);if(meta.id!==id)throw Error('Identité d’import incohérente');
   const descriptors=[];
   for(const [name,e]of Object.entries(meta.manifest))for(const r of e.regions||[]){const stored=hashes.get(name+'/'+r.id);if(!stored||stored.sha!==r.sha256)throw Error('Échantillon importé absent ou incohérent');descriptors.push([stored.sha,r.root,r.lovel,r.hivel,r.art||'sus',r.seq||1,Object.fromEntries(Object.entries(r).filter(([k])=>!['id','file','sha256','label','source','blob','sourceSHA256'].includes(k)).sort(([a],[b])=>a.localeCompare(b)))]);}
   for(const e of Object.values(meta.manifest))if(e.mark)descriptors.push(['mark',e.mark]);
   for(const I of meta.instruments){const e=meta.manifest[I.sample];if(e?.dfx?.buses)descriptors.push(['decent-mic',e.dfx,I.controls||[],e.regions.map(r=>Object.fromEntries(Object.entries(r).filter(([k])=>!['id','file','label','source'].includes(k)).sort(([a],[b])=>a.localeCompare(b))))]);}
   const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(descriptors.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))))),contentHash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
   // 3.29.30 : une mise à jour n'est jamais bloquée par une autre copie de la même banque (réimport fait avant la mise à jour)
   const duplicate=replace?null:installed.find(p=>p.contentHash===contentHash);if(duplicate){await removeFiles(id);await tx('packs','readwrite',s=>reqP(s.delete(id)));return {skipped:true,meta:duplicate,reason:'Même contenu déjà installé : '+duplicate.nom};}
   for(const I of meta.instruments)if(INSTRUMENTS.some(x=>x.id===I.id&&!x.missing))throw Error('Conflit d’instrument');
   const stored={...meta,contentHash,installedAt:Date.now(),bytes:storedBytes,logicalBytes,aliases:hashes.size-canonical.size,files:hashes.size};aborted();
   if(replace){const next=replacedMeta(replace,stored,id);
    // 3.29.28 : « déjà à jour » seulement si tout est identique : mêmes sons ET même description (fiche de fidélité,
    // interface, boutons, lecteur). Les sons seuls (contentHash) ne suffisent pas : une banque lue par un ancien lecteur
    // a souvent les mêmes zones mais pas les nouveautés.
    const same=(a,b)=>JSON.stringify([a.instruments,a.manifest,a.decentSource?.reader??null,a.decentSource?.files??null])===JSON.stringify([b.instruments,b.manifest,b.decentSource?.reader??null,b.decentSource?.files??null]);
    if(replace.contentHash===contentHash&&same(next,replace)){await removeFiles(id);await tx('packs','readwrite',s=>reqP(s.delete(id)));return {skipped:true,unchanged:true,meta:replace,reason:'Déjà à jour'};}
    validPack(next);await commitReplacement(id,replace.id,next);published=true;try{onProgress(1);}catch(_){}return {meta:next,updated:true,reload:true};}
   await tx('packs','readwrite',s=>reqP(s.put(stored)));published=true;register(stored);announce(stored);try{onProgress(1);}catch(_){}return {meta:stored};
  }catch(e){if(!published){await removeFiles(id).catch(()=>{});await tx('packs','readwrite',s=>reqP(s.delete(id))).catch(()=>{});}throw e;}
  finally{liveStaging.delete(id);}
 });installQueue=job.catch(()=>{});return job;
}

// 3.29.27 : l'interface de l'auteur est rendue avec des styles en ligne : tout est vérifié avant d'être gardé
const RGBA=/^rgba\(\d{1,3},\d{1,3},\d{1,3},(0|1|0?\.\d{1,3})\)$/,UNIT=x=>Number.isFinite(x)&&x>=0&&x<=1;
export function validAuthorUi(ui,controls){
  if(!ui||typeof ui!=='object'||!Array.isArray(ui.controls)||ui.controls.length>32||!Array.isArray(ui.labels||[])||(ui.labels||[]).length>60)return false;
  if(!(ui.width>0&&ui.width<=8000&&ui.height>0&&ui.height<=8000))return false;
  if(ui.bgColor!==undefined&&!RGBA.test(ui.bgColor))return false;
  if(ui.cover!==undefined&&(typeof ui.cover!=='string'||ui.cover.length>700000||!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(ui.cover)))return false;
  if(ui.tabs!==undefined&&(!Array.isArray(ui.tabs)||ui.tabs.length>16||ui.tabs.some(t=>typeof t!=='string'||t.length>30)))return false;
  const ids=new Set((controls||[]).map(c=>c.id)),box=q=>UNIT(q.x)&&UNIT(q.y)&&UNIT(q.w)&&UNIT(q.h)&&Number.isInteger(q.tab??0)&&(q.tab??0)>=0&&(q.tab??0)<16;
  for(const q of ui.controls)if(!q||!ids.has(q.id)||!box(q)||['fg','bg','text'].some(k=>q[k]!==undefined&&!RGBA.test(q[k]))||q.label!==undefined&&(typeof q.label!=='string'||q.label.length>40)||q.style!==undefined&&(typeof q.style!=='string'||q.style.length>40))return false;
  for(const l of ui.labels||[])if(!l||typeof l.text!=='string'||l.text.length>80||!box(l)||l.color!==undefined&&!RGBA.test(l.color)||l.size!==undefined&&!UNIT(l.size)||l.align!==undefined&&!/^(left|right|center)$/.test(l.align))return false;
  return true;
}

// 3.29.28 : la nouvelle version reprend l'identifiant, le nom et la date d'installation de l'ancienne. Les boutons de même
// nom gardent leur identifiant (réglages de piste et préréglages conservés) ; les nouveaux en prennent un libre.
function replacedMeta(old,stored,tmp){
  const next=JSON.parse(JSON.stringify(stored).split(tmp).join(old.id));
  next.id=old.id;next.nom=old.nom||next.nom;
  for(const [k,e] of Object.entries(next.manifest||{})){const o=old.manifest?.[k];if(o?.source!==undefined)e.source=o.source;if(o?.license!==undefined&&e.license!==undefined)e.license=o.license;}next.installedAt=old.installedAt||Date.now();next.updatedAt=Date.now();
  for(const I of next.instruments){
    const prev=old.instruments.find(x=>x.id===I.id);if(!prev)continue;
    // le fichier d'origine peut avoir été renommé : la source d'avant garde la clé des réglages de banque (volume, renfort)
    if(prev.source)I.source=prev.source;if(prev.license&&I.license)I.license=prev.license;
    if(I.ui&&!I.ui.cover&&prev.ui?.cover)I.ui.cover=prev.ui.cover;
    if(Array.isArray(I.controls)&&Array.isArray(prev.controls))stableControlIds(prev.controls,I,next.manifest[I.sample]);
  }
  return next;
}
export function stableControlIds(oldControls,I,entry){
  const keyOf=list=>{const seen=new Map();return list.map(c=>{const k=c.label+'|'+(c.kind||'')+'|'+(c.options?c.options.length:'');const n=seen.get(k)||0;seen.set(k,n+1);return k+'|'+n;});};
  const oldKeys=keyOf(oldControls),newKeys=keyOf(I.controls),byKey=new Map(oldKeys.map((k,i)=>[k,oldControls[i].id]));
  const map=new Map(),taken=new Set();
  I.controls.forEach((c,i)=>{const want=byKey.get(newKeys[i]);if(want&&!taken.has(want)){map.set(c.id,want);taken.add(want);}});
  const used=new Set([...taken,...oldControls.map(c=>c.id)]);let n=0;
  for(const c of I.controls)if(!map.has(c.id)){while(used.has('c'+n))n++;if(n>99)return;map.set(c.id,'c'+n);used.add('c'+n);}
  if([...map].every(([a,b])=>a===b))return;
  for(const c of I.controls)c.id=map.get(c.id);
  for(const q of I.ui?.controls||[])if(map.has(q.id))q.id=map.get(q.id);
  for(const r of entry?.regions||[])for(const q of r.ctl||[])if(map.has(q.c))q.c=map.get(q.c);
}
// Une seule transaction : les fichiers de l'ancienne version sont effacés, ceux de la nouvelle prennent leur place.
// En cas d'échec, rien n'est changé (la banque d'origine reste entière).
async function commitReplacement(tmp,target,meta){
  const database=await db();
  await new Promise((resolve,reject)=>{
    const t=database.transaction(['files','packs'],'readwrite'),files=t.objectStore('files'),packs=t.objectStore('packs');
    t.oncomplete=resolve;t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error||Error('Mise à jour annulée'));
    const old=files.openCursor(IDBKeyRange.bound(target+'/',target+'/\uffff'));
    old.onsuccess=()=>{const c=old.result;if(c){c.delete();c.continue();return;}
      const fresh=files.openCursor(IDBKeyRange.bound(tmp+'/',tmp+'/\uffff'));
      fresh.onsuccess=()=>{const d=fresh.result;if(d){const v=d.value,key=String(d.key).split(tmp).join(target);files.put(v&&typeof v.alias==='string'?{alias:v.alias.split(tmp).join(target)}:v,key);d.delete();d.continue();return;}
        packs.delete(tmp);packs.put(meta);};
    };
  });
}


