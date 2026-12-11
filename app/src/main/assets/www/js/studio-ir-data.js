// Same generated impulse PCM as 3.22.0, shared by worker and fallback.
export function generateStudioIR(sr,p){
 const seconds=Math.min(14,p.decay*Math.max(p.lowDecay,p.highDecay,1)+.12),n=Math.ceil(sr*seconds),out=[],models={pièce:[.012,.003,1],salle:[.075,.015,1],plaque:[.006,.004,0],chambre:[.035,.008,1],ambiante:[.16,.02,.5]},[rise,spread,taps]=models[p.model];let seed=57193;
 const kL=Math.exp(-6.91/(p.decay*p.lowDecay*sr)),kM=Math.exp(-6.91/(p.decay*sr)),kH=Math.exp(-6.91/(p.decay*p.highDecay*sr)),aL=1-Math.exp(-2*Math.PI*250/sr),aM=1-Math.exp(-2*Math.PI*2800/sr);
 const density=.25+.75*p.diffusion,stride=Math.max(1,Math.round(9*(1-p.diffusion)));
 for(let c=0;c<2;c++){const d=new Float32Array(n);out.push(d);let lo=0,mid=0,eL=1,eM=1,eH=1,energy=0;
  for(let i=0;i<n;i++){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;const x=(seed>>>0)/2147483648-1;lo+=(x-lo)*aL;mid+=(x-mid)*aM;const grain=((i+31*c)%stride)===0?1:0;const onset=1-Math.exp(-i/(sr*rise));d[i]=(lo*eL+(mid-lo)*eM+(x-mid)*eH)*onset*(density+(1-density)*grain);eL*=kL;eM*=kM;eH*=kH;}
  [0.011,.019,.031,.047,.067,.089].forEach((t,j)=>{const i=Math.round((t+c*spread*(j%2?.6:1))*sr);if(i<n)d[i]+=p.early*(.9-j*.09)*taps*(j%2?-1:1);});
  for(let i=0;i<n;i++){d[i]*=Math.min(1,(n-i)/(sr*.08));energy+=d[i]*d[i];}const gain=.8/Math.sqrt(Math.max(1e-12,energy));for(let i=0;i<n;i++)d[i]*=gain;
 }
 return out;
}


