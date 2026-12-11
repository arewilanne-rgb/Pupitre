// Cumulative counters describe a graph's lifetime. Continuing overload requires
// new faults in consecutive observation intervals, not old accumulated faults.
export class RepeatedNativeFaults {
 constructor(minimumEvents){this.minimumEvents=minimumEvents;this.reset();}
 reset(total=null,now=null){this.total=total;this.at=now;this.pending=0;this.streak=0;this.recent=[];}
 observe(total,now){
  if(!Number.isFinite(total)||total<0||!Number.isFinite(now))return false;
  if(this.total===null||total<this.total||now<this.at){this.reset(total,now);return false;}
  this.pending+=total-this.total;this.total=total;
  const elapsed=now-this.at;if(elapsed<250)return false;
  // A delayed UI poll cannot establish that faults continued throughout a gap.
  if(elapsed>1000){this.streak=0;this.recent=[];}
  const count=this.pending;this.pending=0;this.at=now;
  this.streak=count>0?this.streak+1:0;
  this.recent=this.recent.filter(p=>now-p.at<2000);this.recent.push({at:now,count});
  return this.streak>=3&&this.recent.reduce((n,p)=>n+p.count,0)>=this.minimumEvents;
 }
}


