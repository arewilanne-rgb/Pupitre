// 3.29.26 : Android distingue majuscules et minuscules, pas macOS ni Windows (où les banques sont faites) :
// « samples/Loud_C0.wav » écrit dans le preset, dossier « Samples » sur la tablette. On essaie la casse écrite, puis
// les variantes courantes des noms de dossiers ; la bonne correspondance est retenue pour les sons suivants.
const folderCase=new Map();
export function caseVariants(path){
 const parts=String(path).replace(/\\/g,'/').split('/'),file=parts.pop(),dirs=parts;
 const forms=d=>d===''||d==='.'||d==='..'?[d]:[...new Set([d,d.charAt(0).toUpperCase()+d.slice(1),d.toLowerCase(),d.toUpperCase(),d.replace(/\b\p{L}/gu,m=>m.toUpperCase())])];
 let out=[[]];for(const d of dirs){const next=[];for(const pre of out)for(const v of forms(d))next.push([...pre,v]);out=next.slice(0,32);}
 const names=[...new Set([file,file.toLowerCase(),file.replace(/\.[^.]+$/,m=>m.toUpperCase()),file.replace(/\.[^.]+$/,m=>m.toLowerCase())])];
 const res=[];for(const d of out)for(const n of names)res.push([...d,n].join('/'));return [...new Set(res)].slice(0,48);
}
export async function fetchRelated(url,path,get=fetch){
 const dir=p=>String(p).replace(/\\/g,'/').split('/').slice(0,-1).join('/'),known=folderCase.get(url.replace(/[^/]*$/,'')+'|'+dir(path));
 const first=known!=null?[known+(known?'/':'')+String(path).replace(/\\/g,'/').split('/').pop(),path]:[path];
 let r=null;for(const p of [...new Set([...first,...caseVariants(path)])]){r=await get(url+'?sample='+encodeURIComponent(p));if(r.ok){if(p!==path)folderCase.set(url.replace(/[^/]*$/,'')+'|'+dir(path),dir(p));return r;}}
 return r;
}
export const caseHint=path=>/\//.test(path)?' — vérifie que le dossier « '+String(path).replace(/\\/g,'/').split('/')[0]+' » est bien à côté du preset (ou importe directement le ZIP de la banque)':'';


