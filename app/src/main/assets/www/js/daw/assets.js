// Médias utilisateur : les octets originaux sont durables, les buffers décodés restent en RAM.
// Aucune lecture de fichier dans le tick du transport ; préparer avant de lancer le son.
export const MAX_FILE = 16 * 1024 * 1024;
export const MAX_DECODED = 48 * 1024 * 1024;
export const MAX_SESSION = 192 * 1024 * 1024;
const buffers = new Map();
const infos = new Map();
let database;
function db() {
  if (!database) database = new Promise((resolve,reject)=>{
    const request=indexedDB.open('pupitre-media',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('audio',{keyPath:'id'});
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(new Error('Le stockage des sons est indisponible'));
  });
  return database;
}
async function transact(mode,operation) {
  const database=await db();
  return new Promise((resolve,reject)=>{
    const tx=database.transaction('audio',mode), request=operation(tx.objectStore('audio'));
    let result;
    request.onsuccess=()=>{result=request.result;};
    tx.oncomplete=()=>resolve(result);
    tx.onerror=tx.onabort=()=>reject(new Error('Sauvegarde du son impossible : espace disponible insuffisant ou stockage indisponible'));
  });
}
export const getAsset=id=>transact('readonly',store=>store.get(id));
// 3.26.30 : sons gardés en mémoire seulement (accompagnement préparé) : jamais écrits, jamais retirés par prepareAssets
const transient=new Map();
export function setTransient(id,buffer){transient.set(id,buffer);}
export function dropTransient(id){transient.delete(id);}
export const getBuffer=id=>transient.get(id)||buffers.get(id)?.buffer;
export const getAssetInfo=id=>infos.get(id);
export const referencedAssets=song=>[...new Set(song.tracks.flatMap(t=>t.clips.filter(c=>c.audio).map(c=>c.audio.assetId)))];
export async function hashAudio(bytes) {
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return 'a'+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
}
function sizeOf(buffer) { return buffer.length*buffer.numberOfChannels*4; }
function validateBuffer(buffer) {
  if (!Number.isFinite(buffer.duration)||buffer.duration<=0||buffer.duration>600||buffer.numberOfChannels>2||sizeOf(buffer)>MAX_DECODED)
    throw new Error('Son trop long ou trop volumineux : 10 minutes, mono/stéréo, 48 Mo décodés maximum');
}
function metadata(id,name,mime,buffer) {
  const peaks=Array(512).fill(0);
  for(let c=0;c<buffer.numberOfChannels;c++) {
    const data=buffer.getChannelData(c);
    for(let i=0;i<data.length;i++) { const bucket=Math.min(511,Math.floor(i*512/data.length)); peaks[bucket]=Math.max(peaks[bucket],Math.abs(data[i])); }
  }
  return {id,name:String(name).slice(0,80),mime,duration:buffer.duration,sampleRate:buffer.sampleRate,channels:buffer.numberOfChannels,peaks};
}
async function decode(bytes,context) {
  let buffer;
  try { buffer=await context.decodeAudioData(bytes.slice(0)); }
  catch (_) { throw new Error('Son illisible : WAV, MP3 ou FLAC pris en charge selon le décodeur Android'); }
  validateBuffer(buffer);
  return buffer;
}
export async function importAsset(file,context) {
  if(!file.size||file.size>MAX_FILE)throw new Error('Fichier audio : 16 Mo maximum');
  const bytes=await file.arrayBuffer(),id=await hashAudio(bytes);
  const buffer=await decode(bytes,context),meta=metadata(id,file.name,file.type,buffer);
  if([...buffers.entries()].reduce((n,[key,x])=>n+(key===id?0:sizeOf(x.buffer)),sizeOf(buffer))>MAX_SESSION)throw new Error('Limite de 192 Mo de sons décodés. Ferme puis rouvre le Studio après avoir retiré des pistes.');
  await transact('readwrite',store=>store.put({...meta,bytes})); // durable avant de référencer le son
  buffers.set(id,{buffer,meta});infos.set(id,meta);
  return meta;
}
// 3.29.40 : son que l'appli vient de calculer (gel de piste, morceau préparé) : enregistré tel quel. Avant, le WAV
// écrit était relu et décodé une seconde fois (decodeAudioData) pour retrouver ce même tampon : temps et mémoire doublés.
export async function importRenderedBuffer(buffer,wav,name,mime='audio/wav') {
  validateBuffer(buffer);
  const bytes=wav instanceof ArrayBuffer?wav:wav.buffer.byteLength===wav.byteLength&&wav.byteOffset===0?wav.buffer:wav.slice().buffer;
  if(!bytes.byteLength||bytes.byteLength>MAX_FILE)throw new Error('Fichier audio : 16 Mo maximum');
  const id=await hashAudio(bytes),meta=metadata(id,name,mime,buffer);
  if([...buffers.entries()].reduce((n,[key,x])=>n+(key===id?0:sizeOf(x.buffer)),sizeOf(buffer))>MAX_SESSION)throw new Error('Limite de 192 Mo de sons décodés. Ferme puis rouvre le Studio après avoir retiré des pistes.');
  await transact('readwrite',store=>store.put({...meta,bytes}));
  buffers.set(id,{buffer,meta});infos.set(id,meta);
  return meta;
}
export async function prepareAssets(ids,context) {
  const keep=new Set(ids);
  for(const id of buffers.keys())if(!keep.has(id))buffers.delete(id);
  let total=[...buffers.values()].reduce((n,x)=>n+sizeOf(x.buffer),0);
  for(const id of ids) {
    if(transient.has(id)||buffers.get(id)?.buffer.sampleRate===context.sampleRate)continue;
    if(buffers.has(id)){total-=sizeOf(buffers.get(id).buffer);buffers.delete(id);}
    const record=await getAsset(id);
    if(!record)throw new Error('Un son est manquant. Ouvre son clip puis « Retrouver le fichier original ».');
    const buffer=await decode(record.bytes,context);
    total+=sizeOf(buffer);
    if(total>MAX_SESSION)throw new Error('Ces sons dépassent la limite de 192 Mo décodés. Réduis le nombre ou la durée des fichiers.');
    const {bytes,...meta}=record;
    buffers.set(id,{buffer,meta});infos.set(id,meta);
  }
  if(total>MAX_SESSION)throw new Error('Ces sons dépassent la limite de 192 Mo décodés.');
}
export async function restoreAssets(records,context,validate=()=>{}) {
  const prepared=[];let total=0;
  // Tout vérifier avant la première écriture ; une erreur ne remplace jamais le projet.
  for(const record of records) {
    if(!(record.bytes instanceof ArrayBuffer)||record.bytes.byteLength>MAX_FILE||await hashAudio(record.bytes)!==record.id)throw new Error('Un son du projet est corrompu');
    const buffer=await decode(record.bytes,context);total+=sizeOf(buffer);
    if(total>MAX_SESSION)throw new Error('Le projet dépasse 192 Mo de sons décodés');
    prepared.push({buffer,meta:metadata(record.id,record.name,record.mime,buffer),bytes:record.bytes});
  }
  validate(prepared.map(x=>x.meta));
  if(prepared.length) {
    const database=await db();
    await new Promise((resolve,reject)=>{
      const tx=database.transaction('audio','readwrite');
      prepared.forEach(x=>tx.objectStore('audio').put({...x.meta,bytes:x.bytes}));
      tx.oncomplete=resolve;tx.onabort=tx.onerror=()=>reject(new Error('Sauvegarde des sons impossible'));
    });
  }
  prepared.forEach(x=>{buffers.set(x.meta.id,{buffer:x.buffer,meta:x.meta});infos.set(x.meta.id,x.meta);});
  return prepared.map(x=>x.meta);
}

export function releaseAssetBuffers(){buffers.clear();}
// 3.26.4 : inventaire et nettoyage du stockage des sons (un enregistrement à la fois : jamais tout en mémoire)
export async function storedAssets(){
 const database=await db();
 return new Promise((resolve,reject)=>{const out=[],tx=database.transaction('audio','readonly'),request=tx.objectStore('audio').openCursor();
  request.onsuccess=()=>{const c=request.result;if(!c)return;const v=c.value;out.push({id:v.id,name:v.name||'',bytes:v.bytes?.byteLength||0,duration:v.duration||0});c.continue();};
  tx.oncomplete=()=>resolve(out);tx.onerror=tx.onabort=()=>reject(new Error('Stockage des sons illisible'));});
}
export async function deleteAssets(ids){
 if(!ids.length)return 0;const database=await db();
 await new Promise((resolve,reject)=>{const tx=database.transaction('audio','readwrite'),store=tx.objectStore('audio');ids.forEach(id=>store.delete(id));tx.oncomplete=resolve;tx.onerror=tx.onabort=()=>reject(new Error('Suppression impossible'));});
 ids.forEach(id=>{buffers.delete(id);infos.delete(id);});return ids.length;
}
export function mediaStats(){return{decodedBytes:[...buffers.values()].reduce((n,x)=>n+sizeOf(x.buffer),0),decodedAssets:buffers.size,limitBytes:MAX_SESSION};}


