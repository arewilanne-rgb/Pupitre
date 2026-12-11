// Read-only, bounded comparison of already decoded PCM. No phase shift, sample
// copy, decoding or scan of the recording at note onset (1024 points maximum since 3.29.39).
export function sourceCorrelation(left,right,at,seconds=.045){
 if(!left?.length||!right?.length)return null;
 const point=(sources,t,ch)=>{let sum=0;for(const s of sources){if(t<s.start)continue;let p=s.offset+(t-s.start)*s.rate;
  if(s.loopEnd>s.loopStart&&p>=s.loopEnd)p=s.loopStart+(p-s.loopStart)%(s.loopEnd-s.loopStart);
  const frame=p*s.buffer.sampleRate,i=Math.floor(frame),d=s.buffer.getChannelData(Math.min(ch,s.buffer.numberOfChannels-1));if(i<0||i>=d.length)continue;
  const x=d[i]+((d[i+1]??d[i])-d[i])*(frame-i);sum+=x*(typeof s.weight==='function'?s.weight(t):s.weight??1);
 }return sum;};
 let xy=0,xx=0,yy=0;const n=Math.min(512,Math.max(64,Math.round(seconds*16000))); // 3.29.39 : 48 points sur 45 ms ne voyaient pas les composantes au-delà de ~500 Hz
 for(let ch=0;ch<2;ch++)for(let i=0;i<n;i++){const t=at+(i+.5)/n*seconds,a=point(left,t,ch),b=point(right,t,ch);xy+=a*b;xx+=a*a;yy+=b*b;}
 return xx*yy>1e-20?Math.max(-1,Math.min(1,xy/Math.sqrt(xx*yy))):null;
}
export function sourceCrossfade(correlation,points=64){
 // Positive correlation needs less overlap gain. Opposed or unknown sources
 // retain a linear fade: never amplify cancellation or rotate their phases.
 // 3.29.39 : une corrélation légèrement négative passait au fondu linéaire et une légèrement positive à la
 // puissance constante : 3 dB d'écart au milieu pour un écart de 0,02. Négative : du fondu à puissance constante (ρ = 0) au fondu linéaire (ρ = −1, jamais d'amplification d'une
 // annulation), continûment ; inconnue = linéaire.
 const rho=correlation===null?1:Math.max(0,Math.min(1,correlation)),incoming=new Float32Array(points),outgoing=new Float32Array(points);
 for(let i=0;i<points;i++){const x=i/(points-1),a=1-x,b=x,pw=Math.sqrt(a*a+b*b+2*rho*a*b),normal=correlation===null?1:correlation>=0?pw:pw*(1+Math.max(-1,correlation))-Math.max(-1,correlation);incoming[i]=b/normal;outgoing[i]=a/normal;}
 return{incoming,outgoing,correlation,phaseAdjusted:false};
}


