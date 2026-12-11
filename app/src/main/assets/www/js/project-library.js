// Conservative lineage: names alone never identify a project.
const anonymous=new WeakMap();let anonymousId=0;
export function projectIdentity(p){
 if(typeof p?.projectId==='string'&&p.projectId)return p.projectId;
 const first=p?.song?.tracks?.[0]?.id;
 if(Number.isFinite(p?.created)&&typeof first==='string'&&first)return 'legacy:'+p.created+':'+first;
 if(p?.uid)return 'unlinked:'+p.uid;
 if(p&&typeof p==='object'){if(!anonymous.has(p))anonymous.set(p,'unlinked:object-'+(++anonymousId)+'-'+Date.now());return anonymous.get(p);}
 return 'unlinked:unknown-'+(++anonymousId);
}
export function projectGroups(versions){const map=new Map();for(const v of versions){const key=projectIdentity(v);if(!map.has(key))map.set(key,{key,versions:[]});map.get(key).versions.push(v);}return [...map.values()].map(g=>{g.versions.sort((a,b)=>(b.saved||b.created||0)-(a.saved||a.created||0)||String(b.uid).localeCompare(String(a.uid)));g.latest=g.versions[0];return g;}).sort((a,b)=>(b.latest.saved||b.latest.created||0)-(a.latest.saved||a.latest.created||0));}
export function oldVersionIds(versions){return projectGroups(versions).flatMap(g=>g.versions.slice(1).map(v=>v.uid));}
export function contentSize(project,catalog=null){const text=JSON.stringify(project),bytes=new TextEncoder().encode(text).byteLength,ids=new Set();for(const m of text.matchAll(/"assetId"\s*:\s*"([^"\\]+)"/g))ids.add(m[1]);let audio=0,missing=0;for(const id of ids){const n=catalog?.get(id);if(!Number.isFinite(n))missing++;else audio+=n;}return{definitionBytes:bytes,audioBytes:audio,referencedBytes:bytes+audio,assets:[...ids],unknownAssets:missing};}
export function formatBytes(n){if(n<1024)return n+' o';if(n<1048576)return(n/1024).toFixed(1)+' Ko';if(n<1073741824)return(n/1048576).toFixed(1)+' Mo';return(n/1073741824).toFixed(2)+' Go';}


