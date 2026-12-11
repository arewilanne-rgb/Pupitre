import { projectBytes, parseProject } from './projectfile.js';
import { referencedAssets, getAsset, restoreAssets, MAX_FILE } from './assets.js';
import { toBase64 } from '../midi.js';

export async function bundleBytes(project) {
  const ids=referencedAssets(project.song);
  if(!ids.length)return projectBytes(project);
  const assets=[];let total=0;
  for(const id of ids) {
    const a=await getAsset(id);
    if(!a)throw new Error('Son manquant : retrouve le fichier original avant la sauvegarde portable');
    total+=a.bytes.byteLength;
    if(total>32*1024*1024)throw new Error('Projet portable : 32 Mo de fichiers audio originaux maximum');
    assets.push({id:a.id,name:a.name,mime:a.mime,data:toBase64(new Uint8Array(a.bytes))});
  }
  const text=JSON.stringify({format:'pupitre-project',version:2,project,assets});
  if(text.length>64*1024*1024)throw new Error('Projet portable trop volumineux (64 Mo maximum)');
  return new TextEncoder().encode(text);
}
export async function parseBundle(text,context) {
  const project=parseProject(text),data=JSON.parse(text),ids=referencedAssets(project.song);
  if(data.version===1) {
    if(ids.length)throw new Error('Ce projet audio ne contient pas ses sons');
    return project;
  }
  if(!Array.isArray(data.assets)||data.assets.length>128)throw new Error('Bibliothèque du projet invalide');
  const seen=new Set(),records=[];let total=0;
  for(const a of data.assets) {
    if(typeof a.id!=='string'||!ids.includes(a.id)||seen.has(a.id)||typeof a.data!=='string'||a.data.length>MAX_FILE*4/3+4||!/^[A-Za-z0-9+/]*={0,2}$/.test(a.data))throw new Error('Bibliothèque du projet invalide');
    seen.add(a.id);
    const raw=atob(a.data),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0)).buffer;
    total+=bytes.byteLength;if(total>32*1024*1024)throw new Error('Trop de médias dans le projet');
    records.push({id:a.id,name:String(a.name||'Son'),mime:String(a.mime||''),bytes});
  }
  if(ids.some(id=>!seen.has(id)))throw new Error('Un son manque dans ce projet');
  await restoreAssets(records,context,meta=>{
    for(const t of project.song.tracks)for(const c of t.clips)if(c.audio) {
      const a=meta.find(x=>x.id===c.audio.assetId);
      if(Math.abs(a.duration-c.audio.sourceDuration)>.05||c.audio.offset+c.audio.duration>a.duration+.00001)throw new Error('La sélection audio dépasse sa source');
    }
  });
  return project;
}


