// Avoid a timer and a DOM update for every mapped region in a large bank.
export function importProgress(onProgress, {now=()=>performance.now(), yieldTask=()=>globalThis.scheduler?.yield ? globalThis.scheduler.yield() : new Promise(r=>setTimeout(r,0))}={}) {
  let reported=-Infinity, yielded=now();
  return async (done,total) => {
    const t=now();
    if(t-reported>=80 || done===total){onProgress(done/total*.95);reported=t;}
    if(t-yielded>=8){await yieldTask();yielded=now();}
  };
}


