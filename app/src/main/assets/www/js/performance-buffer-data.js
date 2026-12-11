// Pure PCM preparation, shared by the worker and the compatibility path.
export function analyseSustain(sampleRate,planes){
 const sr=sampleRate,length=planes[0].length,duration=length/sr,hop=Math.max(64,Math.round(sr*.02)),ds=planes,env=[];
 for(let from=0;from<length;from+=hop){let sum=0,n=0;for(const d of ds)for(let i=from;i<Math.min(length,from+hop);i+=4){sum+=d[i]*d[i];n++;}env.push(Math.sqrt(sum/Math.max(1,n)));}
 const sorted=env.slice().sort((a,b)=>a-b),ref=sorted[Math.floor(sorted.length*.65)]||0;
 if(ref<1e-7){const info={offset:0,bodyStart:0,bodyEnd:duration,loopStart:0,loopEnd:0};return info;}
 let first=env.findIndex(v=>v>=ref*.12),last=env.length-1;while(last>first&&env[last]<ref*.45)last--;
 let strong=first;while(strong<last-2&&(env[strong]<ref*.55||env[strong+1]<ref*.55||env[strong+2]<ref*.55))strong++;
 const step=hop/sr,offset=Math.max(0,Math.min(.16,first*step-.012)),bodyStart=Math.min(duration*.35,Math.max(offset+.08,strong*step)),bodyEnd=Math.max(bodyStart+.05,Math.min(duration-.02,last*step-.04)),span=bodyEnd-bodyStart;
 const info={offset,bodyStart,bodyEnd,loopStart:span>.5?bodyStart+span*.2:0,loopEnd:span>.5?bodyStart+span*.88:0};
 if(info.loopEnd){
  // 3.29.39 : début fixe, fin cherchée à l'échantillon près pour que la forme d'onde avant la fin prolonge celle
  // d'avant le début (même phase) : le fondu de bouclage ne mélange plus deux ondes décalées (battement, creux).
  // Passe 1 tous les 4 échantillons sur ±25 ms, passe 2 à l'échantillon autour du meilleur. Le PCM d'origine
  // n'est jamais modifié ; les deux canaux partagent le même choix.
  const a=Math.floor(info.loopStart*sr),b0=Math.floor(info.loopEnd*sr),lim=Math.floor(bodyEnd*sr);
  const win=Math.max(16,Math.min(Math.floor(sr*.025),a,Math.floor(span*sr*.15)));
  const half=Math.max(4,Math.min(Math.floor(sr*.025),Math.floor((b0-a)*.25)));
  let compared=0;
  const score=b=>{let xx=0,yy=0,xy=0,delta=0;for(const p of planes){for(let i=0;i<win;i++){const x=p[b-win+i]||0,y=p[a-win+i]||0;xx+=x*x;yy+=y*y;xy+=x*y;delta+=(x-y)**2;}}compared++;
   const rho=xy/Math.max(1e-20,Math.sqrt(xx*yy)),imbalance=Math.abs(Math.log((xx+1e-15)/(yy+1e-15)));return{b,score:rho-.15*imbalance,correlation:rho,relativeMismatch:delta/Math.max(1e-20,xx+yy)};};
  const ok=b=>b<=lim&&b-a>=.3*sr&&b-win>=0;
  let best=null;
  for(let sh=-half;sh<=half;sh+=4){const b=b0+sh;if(!ok(b))continue;const r=score(b);if(!best||r.score>best.score)best=r;}
  if(best){const c=best.b;for(let sh=-6;sh<=6;sh++){const b=c+sh;if(sh===0||!ok(b))continue;const r=score(b);if(r.score>best.score)best=r;}}
  if(best){info.loopEnd=best.b/sr;info.loopQuality={correlation:best.correlation,relativeMismatch:best.relativeMismatch,comparedCandidates:compared,originalPCMChanged:false};}
 }
 return info;
}
export function makeSustainLoop(sampleRate,planes,info){
 const sr=sampleRate,a=Math.floor(info.loopStart*sr),b=Math.floor(info.loopEnd*sr);if(b-a<sr*.25)return null;
 // 3.29.39 : fondu de 0,12 s au plus (fin alignée en phase : plus besoin d'un long mélange) et corrélation à pleine résolution
 const fade=Math.min(Math.floor(sr*.12),Math.floor((b-a)*.22),a),out=planes.map(()=>new Float32Array(b));let xx=0,yy=0,xy=0,ea=0,eb=0;
 for(let c=0;c<planes.length;c++){const d=planes[c];for(let i=0;i<fade;i++){const x=d[b-fade+i],y=d[a-fade+i];xx+=x*x;yy+=y*y;xy+=x*y;ea+=d[a+i]*d[a+i];eb+=x*x;}}
 const rho=Math.max(-.5,Math.min(1,xy/Math.max(1e-12,Math.sqrt(xx*yy))));
 // 3.29.39 : une tenue qui décroît sautait de niveau à chaque retour au début de boucle (pompage). Au-delà de 0,5 dB
 // d'écart, une rampe de gain douce de a à b amène la fin au niveau du début (bornée à ±6 dB).
 const k=ea>1e-12&&eb>1e-12&&Math.abs(Math.log(ea/eb))>.115?Math.max(.5,Math.min(2,Math.sqrt(ea/eb))):1;
 const gain=p=>p<=a?1:1+(k-1)*(p-a)/(b-a);
 for(let c=0;c<planes.length;c++){const src=planes[c],d=out[c];d.set(src.subarray(0,b));if(k!==1)for(let p=a+1;p<b;p++)d[p]=src[p]*gain(p);
  for(let i=0;i<fade;i++){const x=i/(fade-1),u=Math.cos(x*Math.PI/2),v=Math.sin(x*Math.PI/2),norm=Math.sqrt(Math.max(.5,1+2*rho*u*v));d[b-fade+i]=(src[b-fade+i]*gain(b-fade+i)*u+src[a-fade+i]*v)/norm;}}
 return {planes:out,start:a/sr,end:b/sr,levelRamp:k};
}


