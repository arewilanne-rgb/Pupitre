import {bridge,toast,h} from './ui.js';
import {toBase64} from './midi.js';
let queue=Promise.resolve();
const recent=[];
export const exportStats=()=>recent.map(x=>({...x}));
// FileReader performs Base64 encoding in the browser implementation instead of
// constructing a binary JS string. Only this block and its successor are live.
function base64Block(blob){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>{const s=String(r.result),at=s.indexOf(',');if(at<0)reject(Error('Encodage du bloc impossible'));else resolve(s.slice(at+1));};r.onerror=()=>reject(r.error||Error('Lecture du bloc impossible'));r.onabort=()=>reject(Error('Lecture annulée'));r.readAsDataURL(blob);});}
function transferStatus(name,total){
 const title=h('div',{},'Écriture Android · '+name),bar=h('progress',{max:Math.max(1,total),value:0,'aria-label':'Octets écrits dans le fichier Android'}),detail=h('div',{class:'fine'},'0 %'),box=h('div',{class:'export-transfer',role:'status','aria-live':'polite'},title,bar,detail);document.body.append(box);const start=performance.now();let last=0;
 return{update(bytes,force=false){const now=performance.now();if(!force&&now-last<200)return false;last=now;bar.value=bytes;const elapsed=(now-start)/1000;detail.textContent=`${total>0?Math.round(bytes/total*100):100} % · ${(bytes/1048576).toFixed(1)} / ${(total/1048576).toFixed(1)} Mio${elapsed>=1?' · '+(bytes/1048576/elapsed).toFixed(1)+' Mio/s':''}`;return true;},remove:()=>box.remove()};
}
export function saveBlob(blob,name,mime=blob.type||'application/octet-stream'){
 const job=queue.then(async()=>{
  if(bridge?.beginExport){const token=bridge.beginExport(name,mime,blob.size);if(!token||token==='error')throw Error('Création du fichier impossible');let offset=0,pending=null;const chunk=256*1024,start=performance.now(),measurement={name,bytes:blob.size,chunkBytes:chunk,chunks:0,encodeWaitMs:0,bridgeWriteMs:0,success:false,physicalAndroidVerified:false},status=transferStatus(name,blob.size);
   const read=at=>{const p=base64Block(blob.slice(at,at+chunk));p.catch(()=>{});return p;};
   try{pending=read(0);while(offset<blob.size){const count=Math.min(chunk,blob.size-offset),wait=performance.now(),data=await pending;measurement.encodeWaitMs+=performance.now()-wait;
     // Prepare one block ahead. Do not queue an entire file in either process.
     pending=offset+count<blob.size?read(offset+count):null;
     const write=performance.now();if(!bridge.appendExport(token,data,offset))throw Error('Écriture du fichier interrompue');measurement.bridgeWriteMs+=performance.now()-write;measurement.chunks++;offset+=count;
     // FileReader already yields between blocks. Avoid a timer delay per chunk.
     if(status.update(offset))await new Promise(r=>setTimeout(r,0));
    }if(bridge.finishExport(token)!=='ok')throw Error('Finalisation du fichier impossible');measurement.success=true;status.update(offset,true);toast('Enregistré dans Téléchargements › Pupitre','gold');
   }catch(e){bridge.abortExport(token);measurement.error=e.message;throw e;}
   finally{status.remove();measurement.writtenBytes=offset;measurement.elapsedMs=performance.now()-start;measurement.mibPerSecond=offset/1048576/(measurement.elapsedMs/1000);recent.push(measurement);if(recent.length>20)recent.shift();}return;
  }
  if(bridge?.saveFile){if(blob.size>8*1048576)throw Error('Mettre à jour l’APK pour exporter les gros fichiers');const r=bridge.saveFile(toBase64(new Uint8Array(await blob.arrayBuffer())),name,mime);if(r!=='ok')throw Error('Export impossible');toast('Fichier enregistré');return;}
  const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);toast('Fichier prêt : '+name);
 });queue=job.catch(()=>{});return job;
}


