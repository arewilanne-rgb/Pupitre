// Existing conservative export tail calculation, reused before preview retirement.
export const effectTailSeconds=(list,bpm=120)=>(list||[]).filter(f=>f.on!==false).reduce((sum,f)=>{
    const p=f.params||{};if(f.type==='spaceverb')return sum+(Number(p.decay)||2.4)*Math.max(Number(p.lowDecay)||1,Number(p.highDecay)||1,1)+(Number(p.pre)||25)/1000;
    if(f.type==='studiodelay'){const fb=Math.min(.82,Math.max(.01,Number(p.fb)||.35)),v={'1/2':2,'1/4':1,'1/4.':1.5,'1/8':.5,'1/8.':.75,'1/8T':1/3,'1/16':.25}[p.div]||.75;return sum+v*60/bpm*(2+Math.ceil(Math.log(.0001)/Math.log(fb)));}
    if(f.type==='reverb')return sum+(Number(p.size)||2.4)+(Number(p.pre)||25)/1000;
    if(f.type==='abyss')return sum+(p.freeze==='oui'?20:Math.min(60,Number(p.decay)||8)*1.1)+(Number(p.pre)||20)/1000;
    if(f.type==='shimmer')return sum+(Number(p.size)||5.5)*(1+3*(Number(p.shimmer)||.45))+(Number(p.pre)||40)/1000;
    if(['delay','tapeDelay','echo'].includes(f.type)){const fb=Math.min(.98,Math.max(0,Number(p.fb)||.4)),div={'1/1':4,'1/2':2,'1/4':1,'1/8':.5,'1/16':.25,'1/8.':.75,'1/4.':1.5,'1/4T':2/3,'1/8T':1/3,'1/16T':1/6}[p.div]||4,time=f.type==='delay'?div*60/bpm:(Number(p.time)||600)/1000;return sum+time*Math.ceil(Math.log(.0001)/Math.log(fb||.001));}return sum;
  },0);


