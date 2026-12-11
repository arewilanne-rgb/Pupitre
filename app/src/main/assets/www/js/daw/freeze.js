import {creditsForSong} from '../bank-credits.js';
import {renderOffline,ensureAudio,transport,getVariants} from '../audio.js';
import {encodeWav} from '../wav.js';
import {songEvents,autoEvents,uid,songLength,BEATS_PER_BAR} from './song.js';
import {syncBuses,songTimeMap} from './engine.js';
import {audioEvents} from './audioclip.js';
import {newTrack} from './song.js';
import {importAsset,importRenderedBuffer,MAX_FILE,releaseAssetBuffers} from './assets.js';
export function freezeStamp(song,bpm){return JSON.stringify([bpm,song.tempo||[],song.meter||'4/4']);}
export function thawTrack(track){
 if(!track.freeze?.original)throw Error('Cette piste n’est pas gelée');
 const original=structuredClone(track.freeze.original);return{...original,name:track.name,color:track.color,mute:track.mute,solo:track.solo};
}
export function thawInvalidTracks(song,bpm){let n=0;const stamp=freezeStamp(song,bpm);song.tracks=song.tracks.map(t=>{if(t.freeze&&t.freeze.stamp!==stamp){n++;return thawTrack(t);}return t;});return n;}
export async function freezeTrack(song,trackId,bpm,onProgress=()=>{}){
 if(transport.playing)throw Error('Arrête la lecture avant de geler la piste');
 const original=song.tracks.find(t=>t.id===trackId);if(!original||original.type==='audio'||original.freeze)throw Error('Choisis une piste MIDI non gelée');
 if(song.tempo?.length)throw Error('Le gel est actuellement disponible à tempo fixe. Les pistes restent éditables avec un tempo variable.');
 const snapshot=structuredClone(original);snapshot.variant=snapshot.variant||getVariants()[snapshot.inst]||null;const one={...song,tracks:[{...snapshot,mute:false,solo:false}]},events=songEvents(one),end=Math.max(0,...events.map(e=>e.beat+e.dur));if(!end)throw Error('La piste ne contient aucune note');
 await syncBuses(one);events.push(...autoEvents(one,0,end));onProgress(.05);
 let buffer;
 try{buffer=await renderOffline(events,bpm,end,ensureAudio().sampleRate,songTimeMap(one,bpm),{mastering:[],raw:true,freeze:true});}finally{await syncBuses(song);}
 onProgress(.6);const clips=[],skip=Math.round(.05*buffer.sampleRate),frames=buffer.length-skip,step=Math.floor((MAX_FILE-64)/8),ctx=ensureAudio();
 for(const pair of [0,2]){
  // A silent return needs no media file. Keep dry and wet stems separate to preserve master routing.
  let peak=0;for(let ch=pair;ch<pair+2;ch++){const d=buffer.getChannelData(ch);for(let i=skip;i<d.length;i++)peak=Math.max(peak,Math.abs(d[i]));}if(!peak&&pair===2)continue;
  for(let start=0;start<frames;start+=step){const n=Math.min(step,frames-start),b=ctx.createBuffer(2,n,buffer.sampleRate);for(let ch=0;ch<2;ch++)b.copyToChannel(buffer.getChannelData(pair+ch).subarray(skip+start,skip+start+n),ch);
   const bytes=encodeWav(b,{float:true}),meta=await importRenderedBuffer(b,bytes,snapshot.name+(pair?' retour':' gel')+'.wav'),duration=n/b.sampleRate;
   clips.push({id:uid('c'),name:pair?'Retour gelé':'Gel · '+snapshot.name,start:start/b.sampleRate*bpm/60,len:duration*bpm/60,notes:[],audio:{assetId:meta.id,sourceDuration:duration,offset:0,duration,gain:1,fadeIn:0,fadeOut:0,...(pair?{masterReturn:true}:{})}});
   releaseAssetBuffers();onProgress(.6+.35*(start+n)/frames);
  }
 }
 onProgress(1);return{...snapshot,type:'audio',vol:1,pan:0,fx:[],tone:null,ax:null,auto:{},modMode:'nuance',clips,freeze:{version:1,attribution:creditsForSong({tracks:[snapshot]}),original:snapshot,stamp:freezeStamp(song,bpm),sampleRate:buffer.sampleRate,bitDepth:32,float:true}};
}

// Return a new song only after all renders and media checks have succeeded.
// The caller commits once, so edits or cancellation never publish half a batch.
export async function prepareSong(song,bpm,onProgress=()=>{},isCurrent=()=>true){
 if(song.loop?.on)throw Error('Désactive Boucle avant de préparer l’écoute complète du morceau.');
 const mastering=song.mastering;
 const masteringEffects=mastering?.on!==false && Array.isArray(mastering?.fx)?mastering.fx:[];
 const effects=[...(song.masterFx||[]),...masteringEffects,...song.tracks.flatMap(t=>t.fx||[])]
   .filter(effect=>effect&&effect.on!==false);
 if(effects.some(effect=>effect.params?.source&&effect.params.source!=='interne'))throw Error('Ce morceau utilise un effet piloté par une autre piste. La préparation complète demande des pistes indépendantes.');
 if(song.tempo?.length)throw Error('La préparation complète demande un tempo fixe. Le gel individuel reste accessible dans les réglages de piste.');
 const snapshot=structuredClone(song),next=structuredClone(song);
 const targets=next.tracks.filter(t=>t.type!=='audio'&&!t.freeze&&songEvents({...next,tracks:[t]}).length);
 if(!targets.length)throw Error('Les pistes contenant des notes sont déjà préparées.');
 const check=()=>{if(!isCurrent())throw Error('Préparation annulée ou morceau modifié. Les pistes originales sont conservées.');};
 for(let i=0;i<targets.length;i++){
  check();
  onProgress({index:i,total:targets.length,name:targets[i].name});
  const frozen=await freezeTrack(snapshot,targets[i].id,bpm,()=>check());
  check();
  next.tracks[next.tracks.findIndex(t=>t.id===frozen.id)]=frozen;
 }
 const ids=[...new Set(next.tracks.flatMap(t=>t.clips.filter(c=>c.audio).map(c=>c.audio.assetId)))];
 const {getAsset,MAX_SESSION}=await import('./assets.js');
 let decodedBytes=0;
 for(const id of ids){
  check();
  const asset=await getAsset(id);
  if(!asset)throw Error('Un rendu de piste est manquant.');
  decodedBytes+=Math.ceil(asset.duration*ensureAudio().sampleRate)*asset.channels*4;
 }
 if(decodedBytes>MAX_SESSION)throw Error('Le rendu complet dépasse 192 Mio. Prépare les pistes individuellement dans leurs réglages.');
 next.bars=Math.max(next.bars,Math.ceil(Math.max(0,...next.tracks.flatMap(t=>t.clips.map(c=>c.start+c.len)))/BEATS_PER_BAR));
 check();
 onProgress({index:targets.length,total:targets.length,name:'Terminé'});
 return {song:next,tracks:targets.length,decodedBytes};
}

// ---------- 3.26.4 : Préparer = un seul mixage du morceau entier ----------
// Avant : chaque piste était rendue séparément (son direct + retours, Float32, tout le morceau) : 13 pistes de 3 min
// demandaient ≈ 1,8 Go décodés, bien au-delà de la limite de 192 Mio. Maintenant, le morceau est rendu une fois, comme
// l'export WAV (mastering, finition et garde-fou compris), puis rangé en blocs de ≈ 58 s (PCM 24 bits) sur une piste
// audio porteuse. Une minute de morceau ≈ 23 Mio décodés : jusqu'à ≈ 8 min dans la limite. Les pistes d'origine ne
// sont pas touchées ; la porteuse n'est jouée que si le morceau n'a pas changé depuis (signature, engine.listenSong).
const SOUNDLESS=new Set(['name','color','collapsed','height','h','open','view','ui','sel']);
export function preparedSignature(song,{bpm,fx=null,variants={},settings={}}={}){
 const tracks=song.tracks.filter(t=>!t.prepared).map(t=>{const o={};for(const k of Object.keys(t).sort())if(!SOUNDLESS.has(k))o[k]=t[k];return o;});
 const text=JSON.stringify([tracks,bpm,song.tempo||[],song.meter||'4/4',song.mastering||null,song.masterFx||[],song.sendRoom||null,song.scale||null,song.sections||[],song.chords||[],fx,variants,settings]);
 let a=0x811c9dc5,b=0x9e3779b9^text.length;
 for(let i=0;i<text.length;i++){const c=text.charCodeAt(i);a=Math.imul(a^c,16777619);b=Math.imul(b^c,2246822519);b^=b>>>13;}
 return 'p1:'+(a>>>0).toString(16)+(b>>>0).toString(16)+':'+text.length;
}
export async function prepareMix(song,bpm,{signature,onProgress=()=>{},isCurrent=()=>true}={}){
 if(transport.playing)throw Error('Arrête la lecture avant de préparer le morceau');
 if(song.tempo?.length)throw Error('La préparation demande un tempo fixe. Le gel individuel reste accessible dans les réglages de piste.');
 const check=()=>{if(!isCurrent())throw Error('Préparation annulée ou morceau modifié. Les pistes originales sont conservées.');};
 const src=structuredClone(song);src.tracks=src.tracks.filter(t=>!t.prepared);thawInvalidTracks(src,bpm);
 const events=songEvents(src).concat(audioEvents(src,bpm));
 if(!events.length)throw Error('Aucune note à préparer.');
 const end=Math.max(...events.map(e=>e.beat+e.dur));events.push(...autoEvents(src,0,end));
 await syncBuses(src);check();onProgress({phase:'render',ratio:.02});
 let buffer;
 try{buffer=await renderOffline(events,bpm,end,ensureAudio().sampleRate,songTimeMap(src,bpm),{mastering:null,prepared:true});}finally{await syncBuses(song);}
 check();
 const ctx=ensureAudio(),rate=buffer.sampleRate,skip=Math.round(.05*rate);
 // fin : dernier échantillon audible (−100 dBFS) + 50 ms
 let last=skip;for(let ch=0;ch<buffer.numberOfChannels;ch++){const d=buffer.getChannelData(ch);for(let i=d.length-1;i>last;i--)if(Math.abs(d[i])>1e-5){last=i;break;}}
 const frames=Math.min(buffer.length-skip,last-skip+Math.round(.05*rate)),step=Math.floor((MAX_FILE-8192)/6),clips=[];
 const {MAX_SESSION}=await import('./assets.js');
 if(frames*2*4>MAX_SESSION)throw Error('Ce morceau dure plus de '+Math.floor(MAX_SESSION/(rate*8)/60)+' min : trop long pour une écoute préparée en mémoire.');
 for(let start=0;start<frames;start+=step){
  check();
  const n=Math.min(step,frames-start),b=ctx.createBuffer(2,n,rate);
  for(let ch=0;ch<2;ch++)b.copyToChannel(buffer.getChannelData(Math.min(ch,buffer.numberOfChannels-1)).subarray(skip+start,skip+start+n),ch);
  const bytes=encodeWav(b,{bitDepth:24}),meta=await importAsset(new File([bytes],'Morceau préparé '+(clips.length+1)+'.wav',{type:'audio/wav'}),ctx),duration=n/rate;
  clips.push({id:uid('c'),name:'Préparé '+(clips.length+1),start:start/rate*bpm/60,len:duration*bpm/60,notes:[],audio:{assetId:meta.id,sourceDuration:duration,offset:0,duration,gain:1,fadeIn:0,fadeOut:0,masterReturn:true}});
  releaseAssetBuffers();onProgress({phase:'store',ratio:(start+n)/frames});
 }
 check();
 const carrier={...newTrack('piano','Morceau préparé',song.tracks.length),type:'audio',vol:1,pan:0,fx:[],tone:null,clips,prepared:{version:1,sig:signature,at:Date.now(),seconds:frames/rate,sampleRate:rate,bitDepth:24}};
 const next=structuredClone(song);next.tracks=next.tracks.filter(t=>!t.prepared);next.tracks.push(carrier);
 next.bars=Math.max(next.bars,Math.ceil(Math.max(...clips.map(c=>c.start+c.len))/BEATS_PER_BAR));
 return{song:next,seconds:frames/rate,decodedBytes:frames*2*4};
}


