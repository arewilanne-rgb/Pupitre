import { kvGet, kvSet } from './store.js';
// Journal de secours indépendant du projet courant. localStorage.setItem est atomique par clé.
// Les sons restent dans IndexedDB ; ce journal ne recopie que les références et les notes.
export const STORE='pupitre.v1';
const LATEST=STORE+'.rescue.latest',PREVIOUS=STORE+'.rescue.previous';
let lastSnapshot=0;
export function validState(d) {
  if(!d||typeof d!=='object'||Array.isArray(d))return false;
  for(const key of ['project','settings','progress'])if(d[key]!==undefined&&(!d[key]||typeof d[key]!=='object'||Array.isArray(d[key])))return false;
  if(d.carnet!==undefined&&!Array.isArray(d.carnet))return false;
  const s=d.project?.song;
  if(!s)return true; // migration des ateliers et premières installations
  if(!Number.isInteger(s.bars)||s.bars<1||s.bars>4096||!Array.isArray(s.tracks)||s.tracks.length>128||!s.loop||!Array.isArray(s.chords))return false;
  return s.tracks.every(t=>t&&typeof t.id==='string'&&Number.isFinite(t.vol)&&Array.isArray(t.clips)&&t.clips.every(c=>c&&typeof c.id==='string'&&Number.isFinite(c.start)&&c.start>=0&&Number.isFinite(c.len)&&c.len>0&&Array.isArray(c.notes)&&c.notes.every(n=>Number.isFinite(n.t)&&Number.isFinite(n.d)&&n.d>0&&Number.isInteger(n.m)&&n.m>=0&&n.m<=127)));
}
function parse(raw) {try{const d=JSON.parse(raw);return validState(d)?d:null;}catch(_){return null;}}
export function snapshots(storage=localStorage) {
  return [LATEST,PREVIOUS].flatMap(key=>{
    try {const item=JSON.parse(storage.getItem(key));return item&&Number.isFinite(item.at)&&validState(item.data)?[{key,...item}]:[];}catch(_){return [];}
  }).sort((a,b)=>b.at-a.at);
}
const CARNET=STORE+'.carnet';
// Le carnet (versions enregistrées) a sa propre clé : il n'est réécrit que lorsqu'il change
function withCarnet(data,storage) {
  if(data&&!Array.isArray(data.carnet)){try{const c=JSON.parse(storage.getItem(CARNET));data.carnet=Array.isArray(c)?c:[];}catch(_){data.carnet=[];}}
  return data;
}
// Le carnet vit dans IndexedDB (grande capacité) ; localStorage ne sert plus que de secours si la base manque
export async function writeCarnet(carnet,storage=localStorage){
  try{await kvSet('carnet',carnet||[]);try{storage.removeItem(CARNET);}catch(_){/* rien */}}
  catch(_){storage.setItem(CARNET,JSON.stringify(carnet||[]));}
}
// 3.26.19 : savoir si le carnet a vraiment été lu (le ménage automatique des sons n'agit qu'à cette condition)
export let carnetReadOk=false;
export async function loadCarnet(){try{const c=await kvGet('carnet');carnetReadOk=true;return Array.isArray(c)?c:null;}catch(_){return null;}}
// Copie du projet en cours dans la base, à chaque sauvegarde : si localStorage est plein, rien n'est perdu
export async function mirrorProject(raw,at){await kvSet('project',{at,raw});}
export async function loadMirror(){try{const m=await kvGet('project');return m&&Number.isFinite(m.at)&&typeof m.raw==='string'?m:null;}catch(_){return null;}}
export function readSavedState(storage=localStorage) {
  try {
    const raw=storage.getItem(STORE),data=raw&&withCarnet(parse(raw),storage);
    if(data)return {data,recovered:false};
    const copy=snapshots(storage)[0];
    if(copy)return {data:withCarnet(copy.data,storage),recovered:true,at:copy.at};
    return {data:null,recovered:false,corrupt:!!raw};
  }catch(_){return {data:null,recovered:false,unavailable:true};}
}
let lastRaw=null,quotaFailedAt=Infinity; // dernière version écrite, gardée en mémoire (évite de relire et d'analyser le stockage)
export function writeSavedState(data,storage=localStorage,now=Date.now(),raw=null) {
  if(!validState(data))throw new Error('Projet invalide : sauvegarde refusée');
  raw=raw||JSON.stringify(data);
  // 3.29.38 : une fois qu'un projet de cette taille a dépassé le quota de localStorage, l'écriture n'est plus tentée
  // (deux écritures synchrones de plusieurs Mo qui échouent, et les copies de secours effacées à chaque sauvegarde).
  // La copie dans la base (mirrorProject, appelée par state.js) prend le relais ; l'appelant reçoit l'erreur, comme avant.
  if(raw.length>=quotaFailedAt)throw Object.assign(new Error('Projet trop gros pour le stockage local'),{tooLarge:true});
  if(lastRaw===null){lastRaw=storage.getItem(STORE);if(lastRaw&&!parse(lastRaw))lastRaw=null;}
  if(raw===lastRaw)return;
  const old=lastRaw;
  // La copie précédente est écrite AVANT le remplacement du projet courant.
  // Une erreur/quota laisse le projet courant ou une copie valide récupérable.
  if(old&&now-lastSnapshot>=30000) {
    // copies de secours : utiles, mais jamais au prix du projet en cours (stockage plein → on les abandonne)
    try{
      const latest=storage.getItem(LATEST);
      if(latest)storage.setItem(PREVIOUS,latest);
      storage.setItem(LATEST,'{"at":'+now+',"data":'+old+'}');
    }catch(_){try{storage.removeItem(PREVIOUS);}catch(__){/* rien */}}
    lastSnapshot=now;
  }
  try{storage.setItem(STORE,raw);}
  catch(e){
    // stockage plein : on libère les copies de secours et on réessaie ; sinon l'appelant garde la copie de la base
    try{storage.removeItem(PREVIOUS);storage.removeItem(LATEST);}catch(_){/* rien */}
    try{storage.setItem(STORE,raw);}catch(e2){quotaFailedAt=Math.min(quotaFailedAt,raw.length);throw e2;}
  }
  lastRaw=raw;
  if(!old) {try{storage.setItem(LATEST,'{"at":'+now+',"data":'+raw+'}');lastSnapshot=now;}catch(_){/* projet principal déjà sauvegardé */}}
}


