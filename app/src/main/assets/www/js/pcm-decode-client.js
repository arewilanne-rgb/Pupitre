// One worker per WebView. An immutable Blob also permits recovery after worker loss.
let worker, disabled=false, serial=0;
const jobs=new Map();
const stats={completed:0,unavailable:0};
export const waveWorkerStats=()=>({...stats,pending:jobs.size});

function disable(){
  disabled=true;
  worker?.terminate();
  worker=null;
  for(const job of jobs.values()){clearTimeout(job.timer);job.resolve(null);}
  jobs.clear();
  stats.unavailable++;
}

export async function tryWorkerWave(blob,file){
  if(disabled || typeof Worker==='undefined' || !/\.wav$/i.test(file) ||
     blob.size<256*1024 || blob.size>16*1024*1024)return null;
  if(!worker){
    try{
      worker=new Worker(new URL('./pcm-decode-worker.js',import.meta.url),{type:'module'});
      worker.onerror=event=>{event.preventDefault();disable();};
      worker.onmessageerror=disable;
      worker.onmessage=({data})=>{
        const job=jobs.get(data.id);
        if(!job)return;
        clearTimeout(job.timer);jobs.delete(data.id);
        if(data.error)job.reject(Error(data.error));
        else job.resolve(data.planes?data:null);
      };
    }catch{disable();return null;}
  }
  const data=await new Promise((resolve,reject)=>{
    const id=++serial;
    jobs.set(id,{resolve,reject,timer:setTimeout(disable,15000)});
    try{worker.postMessage({id,blob});}catch{disable();}
  });
  if(!data)return null;
  const buffer=new AudioBuffer({numberOfChannels:data.planes.length,length:data.planes[0].length,sampleRate:data.sampleRate});
  data.planes.forEach((plane,channel)=>buffer.copyToChannel(plane,channel));
  stats.completed++;
  return buffer;
}


