export function namedRoot(path,middleC=4){const name=path.split('/').at(-1),numeric=name.match(/(?:^|[_\s-])(?:midi|note|key)[_\s-]?(\d{1,3})(?=[_\s.\-]|$)/i);if(numeric){const n=+numeric[1];return n<=127?n:null;}const note=name.match(/(?:^|[_\s-])([A-Ga-g])([#b]?)(-?\d)(?=[_\s.\-]|$)/);if(!note)return null;const n=12*(+note[3]+(5-middleC))+'C D EF G A B'.indexOf(note[1].toUpperCase())+(note[2]==='#'?1:note[2]==='b'?-1:0);return n>=0&&n<=127?n:null;}
export function guessedMapping(entry,middleC=4){const name=entry.name,vel=name.match(/(?:^|[_\s-])(?:vel|v)[_\s-]?(\d{1,3})(?=[_\s.\-]|$)/i),rr=name.match(/(?:^|[_\s-])rr[_\s-]?(\d{1,3})(?=[_\s.\-]|$)/i);return {samplePath:name,root:namedRoot(name,middleC),velocity:vel&&+vel[1]<=127?+vel[1]:null,seq:rr?+rr[1]:1,selected:true};}
const bounded=(v,lo,hi)=>Number.isInteger(v)&&v>=lo&&v<=hi;
function bands(values,lo,hi){const a=[...new Set(values)].sort((a,b)=>a-b);return new Map(a.map((n,i)=>[n,[i?Math.floor((a[i-1]+n)/2)+1:lo,i<a.length-1?Math.floor((n+a[i+1])/2):hi]]));}
export function mappedRegions(rows,{low=null,high=null,release=.25,velocityTrack=1}={}){
 const chosen=rows.filter(r=>r.selected!==false);if(!chosen.length)throw Error('Choisis au moins un son');if(chosen.length>50000)throw Error('50000 zones maximum par import');
 if(!Number.isFinite(release)||release<.002||release>60||!Number.isFinite(velocityTrack)||velocityTrack<0||velocityTrack>1)throw Error('Enveloppe ou réponse à la vélocité invalide');
 for(const r of chosen)if(!bounded(r.root,0,127)||r.velocity!==null&&r.velocity!==undefined&&!bounded(r.velocity,1,127)||!bounded(r.seq??1,1,100))throw Error('Note, vélocité ou prise manquante/invalide : '+r.samplePath);
 const min=Math.min(...chosen.map(r=>r.root)),max=Math.max(...chosen.map(r=>r.root));low??=min===max?Math.max(0,min-6):min;high??=min===max?Math.min(127,max+6):max;if(!bounded(low,0,127)||!bounded(high,0,127)||low>min||high<max)throw Error('La tessiture doit contenir les notes enregistrées');
 const keys=bands(chosen.map(r=>r.root),low,high),byRoot=new Map();for(const r of chosen){if(!byRoot.has(r.root))byRoot.set(r.root,[]);byRoot.get(r.root).push(r);}
 const out=[];for(const [root,rs]of byRoot){const has=rs.some(r=>r.velocity!=null);if(has&&rs.some(r=>r.velocity==null))throw Error('Nuances nommées et non nommées mélangées pour la note '+root);const velocities=bands(rs.map(r=>r.velocity??64),0,127),groups=new Map();for(const r of rs){const v=r.velocity??64;if(!groups.has(v))groups.set(v,[]);groups.get(v).push(r);}
  for(const [v,samples]of groups){const seqs=samples.map(r=>r.seq??1),n=Math.max(...seqs);if(new Set(seqs).size!==seqs.length||n!==samples.length||!Array.from({length:n},(_,i)=>i+1).every(i=>seqs.includes(i)))throw Error('Prises ambiguës ou incomplètes pour la note '+root+' : sépare les micros/articulations ou indique RR 1, 2, 3…');
   for(const r of samples){const [lokey,hikey]=keys.get(root),[lovel,hivel]=velocities.get(v);out.push({samplePath:r.samplePath,root,lokey,hikey,lovel,hivel,art:'sus',rrLength:n,seq:r.seq??1,rrGroup:'ext:'+root+':'+lovel+':'+hivel,attack:.001,hold:0,delay:0,decay:0,sustain:1,release,tune:0,volume:0,pan:0,offset:0,end:null,loopMode:'no_loop',loopExplicit:false,velocityMode:'linear',ampVelTrack:velocityTrack});}
  }
 }return out;
}


