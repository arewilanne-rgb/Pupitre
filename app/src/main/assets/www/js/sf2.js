// SoundFont 2 PCM importer: preset/instrument zones, ranges, tuning, volume envelopes, forward loops.
// Custom modulators and unsupported nonzero generators are refused explicitly per preset.
const signed=new Set([0,1,2,3,4,12,17,33,34,35,36,37,38,45,48,50,51,52,56,58,8,9]);
const allowed=new Set([0,1,2,3,4,8,9,12,17,33,34,35,36,37,38,41,43,44,45,48,50,51,52,53,54,56,58]);
const text=(u,a,n)=>new TextDecoder().decode(u.subarray(a,a+n)).split('\0')[0];
export function parseSf2(ab){
 const v=new DataView(ab),u=new Uint8Array(ab);if(ab.byteLength<12||text(u,0,4)!=='RIFF'||text(u,8,4)!=='sfbk'||v.getUint32(4,true)+8>ab.byteLength)throw Error('SoundFont SF2 invalide');
 const chunks={};function scan(a,end){for(let p=a;p+8<=end;){const n=text(u,p,4),size=v.getUint32(p+4,true),next=p+8+size;if(next>end||next<p)throw Error('SF2 tronqué');if(n==='LIST')scan(p+12,next);else chunks[n]={a:p+8,n:size};p=next+(size&1);}}scan(12,Math.min(ab.byteLength,v.getUint32(4,true)+8));
 for(const k of ['phdr','pbag','pgen','inst','ibag','igen','shdr','smpl'])if(!chunks[k])throw Error('SF2 : table manquante '+k);
 if(chunks.ifil&&v.getUint16(chunks.ifil.a,true)!==2)throw Error('SF3 ou version SoundFont non prise en charge');
 const records=(k,size,fn)=>{const x=chunks[k];if(x.n%size||x.n/size>65536||k==='phdr'&&x.n/size>4097)throw Error('Table SF2 invalide ou trop grande '+k);return Array.from({length:x.n/size},(_,i)=>fn(x.a+i*size));};
 const presets=records('phdr',38,a=>({name:text(u,a,20),program:v.getUint16(a+20,true),bank:v.getUint16(a+22,true),bag:v.getUint16(a+24,true)}));
 const instruments=records('inst',22,a=>({name:text(u,a,20),bag:v.getUint16(a+20,true)}));
 const samples=records('shdr',46,a=>({name:text(u,a,20),start:v.getUint32(a+20,true),end:v.getUint32(a+24,true),loopStart:v.getUint32(a+28,true),loopEnd:v.getUint32(a+32,true),rate:v.getUint32(a+36,true),root:v.getUint8(a+40),correction:v.getInt8(a+41),link:v.getUint16(a+42,true),type:v.getUint16(a+44,true)}));
 const bags=k=>records(k,4,a=>({gen:v.getUint16(a,true),mod:v.getUint16(a+2,true)})),pbag=bags('pbag'),ibag=bags('ibag');
 const gens=k=>records(k,4,a=>{const op=v.getUint16(a,true);return[op,signed.has(op)?v.getInt16(a+2,true):v.getUint16(a+2,true)];}),pgen=gens('pgen'),igen=gens('igen');
 const mods=k=>chunks[k]?records(k,10,a=>({source:v.getUint16(a,true),dest:v.getUint16(a+2,true),amount:v.getInt16(a+4,true),amountSource:v.getUint16(a+6,true),transform:v.getUint16(a+8,true)})):[];
 const pmod=mods('pmod'),imod=mods('imod');
 const zones=(a,b,bags,gen,mod)=>{if(a<0||b>=bags.length||a>b)throw Error('Index de zones SF2 invalide');return Array.from({length:b-a},(_,i)=>{const q=bags[a+i],next=bags[a+i+1];if(q.gen>next.gen||next.gen>gen.length||q.mod>next.mod||next.mod>mod.length)throw Error('Zone SF2 invalide');const g=Object.fromEntries(gen.slice(q.gen,next.gen));g.customMod=mod.slice(q.mod,next.mod).some(m=>m.source||m.dest||m.amount||m.amountSource||m.transform);return g;});};
 // 3.29.38 : bornes du format SoundFont 2 (temps ≤ 100 s, atténuation ≥ 0) ramenées à celles des banques de Pupitre
 // (temps ≤ 60 s, maintien 0…1, résonance ≤ 24 dB) : une valeur hors limites faisait refuser toute l'importation.
 const clampTime=x=>Math.max(0,Math.min(60,x)),tc=x=>Math.pow(2,x/1200),range=x=>[x&255,(x>>8)&255];
 function regions(index){
  const p=presets[index];if(!p||index>=presets.length-1)throw Error('Programme SF2 absent');
  const result=[];let pg={};
  for(const pz of zones(p.bag,presets[index+1].bag,pbag,pgen,pmod)){
   if(pz[41]===undefined){pg=pz;continue;}const a={...pg,...pz},ix=a[41];if(ix>=instruments.length-1)throw Error('Instrument SF2 absent');let ig={};
   for(const iz of zones(instruments[ix].bag,instruments[ix+1].bag,ibag,igen,imod)){
    if(iz[53]===undefined){ig=iz;continue;}const b={...ig,...iz};if(a.customMod||b.customMod)throw Error('Modulateurs SF2 personnalisés non pris en charge');
    for(const z of [a,b])for(const [op,val]of Object.entries(z))if(op!=='customMod'&&!allowed.has(+op)&&val!==0)throw Error('Générateur SF2 non pris en charge : '+op);
    const sh=samples[b[53]];if(!sh||b[53]>=samples.length-1||sh.type&0x8000||![1,2,4].includes(sh.type&0x7fff))throw Error('Échantillon ROM ou liaison SF2 non prise en charge');
    const sum=(op,def=0)=>(b[op]??def)+(a[op]??0),rr=op=>{const x=range(a[op]??0x7f00),y=range(b[op]??0x7f00);return[Math.max(x[0],y[0]),Math.min(x[1],y[1])];},key=rr(43),vel=rr(44);if(key[0]>key[1]||vel[0]>vel[1])continue;
    const start=sh.start+sum(0)+32768*sum(4),end=sh.end+sum(1)+32768*sum(12),ls=sh.loopStart+sum(2)+32768*sum(45)-start,le=sh.loopEnd+sum(3)+32768*sum(50)-start,mode=b[54]??0;
    if(start<0||end<=start||end>chunks.smpl.n/2||sh.rate<8000||sh.rate>192000||![0,1,3].includes(mode))throw Error('Bornes ou mode SF2 invalides');
    const root=b[58]??sh.root;if(root>127)throw Error('Racine SF2 non prise en charge');
    const r={id:'r'+result.length,root,lokey:key[0],hikey:key[1],lovel:vel[0],hivel:vel[1],art:'sus',seq:1,volume:-sum(48)/10,pan:Math.max(-1,Math.min(1,sum(17)/500)),tune:sum(51)*100+sum(52)+sh.correction,scaleTuning:sum(56,100),attack:clampTime(tc(sum(34,-12000))),delay:clampTime(tc(sum(33,-12000))),hold:clampTime(tc(sum(35,-12000))),decay:clampTime(tc(sum(36,-12000))),sustain:Math.min(1,Math.max(0,Math.pow(10,-Math.max(0,sum(37))/200))),release:clampTime(tc(sum(38,-12000))),offset:0,end:end-start,loopMode:mode===1?'loop_continuous':mode===3?'loop_sustain':'no_loop',loopStart:ls,loopEnd:le,sampleRate:sh.rate,bitDepth:chunks.sm24?24:16,channels:1,startSample:start,endSample:end,sampleType:sh.type,sampleID:b[53],filterHz:Math.max(10,Math.min(192000,8.176*Math.pow(2,sum(8,13500)/1200))),filterQ:Math.max(0,Math.min(24,sum(9)/10))};
    // SF2 stereo sample headers retain their original channel placement.
    if(b[17]===undefined&&a[17]===undefined)r.pan=sh.type===4?-1:sh.type===2?1:0;
    if(mode&&(!(ls>=0)||le<=ls||le>end-start))throw Error('Boucle SF2 invalide');
    result.push(r);
   }
  }if(!result.length)throw Error('Programme sans échantillons jouables');
  for(const r of result)if([2,4].includes(r.sampleType)&&!result.some(other=>other.sampleID===samples[r.sampleID].link&&other.lokey===r.lokey&&other.hikey===r.hikey&&other.lovel===r.lovel&&other.hivel===r.hivel))throw Error('SF2 : paire stéréo incomplète non prise en charge');
  return result;
 }
 function wave(r){const bits=r.bitDepth,width=bits/8,frames=r.endSample-r.startSample,data=new ArrayBuffer(44+frames*width),d=new DataView(data),write=(a,s)=>{for(let i=0;i<s.length;i++)d.setUint8(a+i,s.charCodeAt(i));};write(0,'RIFF');d.setUint32(4,data.byteLength-8,true);write(8,'WAVEfmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,r.sampleRate,true);d.setUint32(28,r.sampleRate*width,true);d.setUint16(32,width,true);d.setUint16(34,bits,true);write(36,'data');d.setUint32(40,frames*width,true);
  for(let i=0;i<frames;i++){const src=r.startSample+i,hi=v.getInt16(chunks.smpl.a+src*2,true);if(width===2)d.setInt16(44+i*2,hi,true);else{if(src>=chunks.sm24.n)throw Error('Table sm24 tronquée');const lo=u[chunks.sm24.a+src];d.setUint8(44+i*3,lo);d.setInt16(45+i*3,hi,true);}}return data;
 }
 return {copyright:chunks.ICOP?text(u,chunks.ICOP.a,chunks.ICOP.n):'',name:chunks.INAM?text(u,chunks.INAM.a,chunks.INAM.n):'SoundFont',presets:presets.slice(0,-1),regions,wave};
}

// Read the preset catalogue without loading the large PCM sample chunk.
export async function sf2PresetList(file){
 const blob=file instanceof Blob?file:file.blob?await file.blob():new Blob([await file.arrayBuffer()]);
 const head=new Uint8Array(await blob.slice(0,12).arrayBuffer()),name=u=>new TextDecoder().decode(u);if(head.length<12||name(head.subarray(0,4))!=='RIFF'||name(head.subarray(8))!=='sfbk')throw Error('SF2 invalide');
 for(let p=12;p+12<=blob.size;){const ab=await blob.slice(p,p+12).arrayBuffer(),v=new DataView(ab),u=new Uint8Array(ab),n=v.getUint32(4,true),end=p+8+n;if(end>blob.size)throw Error('SF2 tronqué');
  if(name(u.subarray(0,4))==='LIST'&&name(u.subarray(8,12))==='pdta')for(let q=p+12;q+8<=end;){const h=new Uint8Array(await blob.slice(q,q+8).arrayBuffer()),count=new DataView(h.buffer).getUint32(4,true);if(q+8+count>end)throw Error('Table SF2 invalide');if(name(h.subarray(0,4))==='phdr'){if(count%38||count>4097*38)throw Error('Catalogue SF2 trop grand');const data=new Uint8Array(await blob.slice(q+8,q+8+count).arrayBuffer()),d=new DataView(data.buffer);return Array.from({length:count/38-1},(_,i)=>({index:i,name:name(data.subarray(i*38,i*38+20)).split('\0')[0],program:d.getUint16(i*38+20,true),bank:d.getUint16(i*38+22,true)}));}q+=8+count+(count&1);}
  p=end+(n&1);
 }throw Error('Catalogue de programmes SF2 absent');
}


