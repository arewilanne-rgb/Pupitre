const groups=new WeakMap();let sequence=0;
// Passive export-only snapshot. A long authored release is not a stuck note.
export function noteLifecycleSnapshot(contextTime,voices,limit=128){
 const list=[...voices],items=list.slice(0,limit).map(v=>{
  const key=v.noteGroup||v;if(!groups.has(key))groups.set(key,++sequence);
  const releases=[v.releasedAt,v.mappedReleasedAt,v.decentChokedAt,v.noteOff].filter(x=>Number.isFinite(x)&&x>=0),release=releases.length?Math.min(...releases):null,pending=!v.nodes?.length;
  const deadline=release===null?Infinity:pending?release+2:Math.max(release+2,Number.isFinite(v.end)?v.end+.25:Infinity);
  return{instrument:v.instId||null,note:Number.isFinite(v.midi)?v.midi:null,noteGroup:groups.get(key),releasedAt:v.releasedAt??null,mappedReleasedAt:v.mappedReleasedAt??null,decentChokedAt:v.decentChokedAt??null,noteOff:v.noteOff??null,end:v.end??null,pending,suspectedStuck:contextTime>deadline&&!v.cancelled};
 });
 return{contextTime,total:list.length,truncated:list.length>limit,suspectedStuck:items.filter(v=>v.suspectedStuck).length,voices:items};
}


