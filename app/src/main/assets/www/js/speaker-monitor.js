// Output-only listening adjustment, not a calibrated tablet response or mastering.
export function speakerMonitor(context,{profile='source',amount=.5}={}){
 const input=context.createGain(),output=context.createGain(),dry=context.createGain(),wet=context.createGain(),filter=context.createBiquadFilter();
 filter.type='peaking';filter.frequency.value=330;filter.Q.value=.7;wet.gain.value=0;input.connect(dry);dry.connect(output);
 let attached=false,timer=null,disposed=false,current={};
 function apply(next,immediate=false){if(disposed)return;current={profile:next.profile==='clarity'?'clarity':'source',amount:Math.max(0,Math.min(1,Number.isFinite(+next.amount)?+next.amount:.5))};clearTimeout(timer);timer=null;const on=current.profile==='clarity'&&current.amount>0,at=context.currentTime;
  if(on&&!attached){input.connect(filter);filter.connect(wet);wet.connect(output);attached=true;}const gain=-4*current.amount;
  if(immediate){filter.gain.value=gain;dry.gain.value=on?0:1;wet.gain.value=on?1:0;}else{filter.gain.setTargetAtTime(gain,at,.025);dry.gain.setTargetAtTime(on?0:1,at,.025);wet.gain.setTargetAtTime(on?1:0,at,.025);}
  const detach=()=>{timer=null;if(attached&&!(current.profile==='clarity'&&current.amount>0)){try{input.disconnect(filter);filter.disconnect(wet);wet.disconnect(output);}catch(_){}attached=false;}};
  if(!on){if(immediate)detach();else timer=setTimeout(detach,250);}
 }
 apply({profile,amount},true);
 return{input,output,nodes:[input,output,dry,wet,filter],apply,info:()=>({...current,filterConnected:attached,cutDb:current.profile==='clarity'?-4*current.amount:0,frequency:330}),dispose(){disposed=true;clearTimeout(timer);for(const n of [input,output,dry,wet,filter])try{n.disconnect();}catch(_){}}};
}


