import { meterOf } from './song.js';
// Les positions sont en noires ; offsets et durées de source sont en secondes.
// Aucun étirement : un changement de tempo conserve la hauteur et la vitesse de la source.
export function audioEvents(song,bpm,{from=0,to=song.bars*meterOf(song).beats}={}) {
  const spb=60/bpm,events=[];
  song.tracks.forEach(t=>t.clips.forEach(c=>{
    if(!c.audio)return;
    const onset=Math.max(c.start,from),end=Math.min(c.start+c.len,to);
    if(end<=onset)return;
    const a=c.audio;
    events.push({beat:onset,dur:end-onset,audio:{...a,offset:a.offset+(onset-c.start)*spb,duration:(end-onset)*spb,elapsed:(onset-c.start)*spb,total:a.duration},opts:{bus:t.id}});
  }));
  return events;
}
export function retimeAudio(song,bpm) {
  song.tracks.forEach(t=>t.clips.forEach(c=>{if(c.audio)c.len=c.audio.duration*bpm/60;}));
  song.bars=Math.max(song.bars,Math.ceil(Math.max(0,...song.tracks.flatMap(t=>t.clips.map(c=>c.start+c.len)))/meterOf(song).beats)); // 3.29.39 : mesure réelle (3/4, 6/8…), pas 4 temps
  if(song.bars>4096)throw new Error('Ce tempo ferait dépasser la limite de 4096 mesures');
}
export function trimAudio(clip,offset,duration,bpm,sourceDuration) {
  if(!clip.audio||!Number.isFinite(offset)||!Number.isFinite(duration)||offset<0||duration<.03||offset+duration>sourceDuration+.00001)throw new Error('La sélection dépasse le fichier audio');
  clip.audio.offset=offset;clip.audio.duration=duration;clip.len=duration*bpm/60;
  clip.audio.fadeIn=Math.min(clip.audio.fadeIn||0,duration/2);
  clip.audio.fadeOut=Math.min(clip.audio.fadeOut||0,duration/2);
}
export function splitAudio(clip,at,bpm,rightId) {
  const seconds=at*60/bpm,a=clip.audio;
  if(!a||seconds<=0||seconds>=a.duration)throw new Error('Place le curseur dans le clip audio');
  const right={...clip,id:rightId,start:clip.start+at,len:clip.len-at,notes:[],audio:{...a,offset:a.offset+seconds,duration:a.duration-seconds,fadeIn:0}};
  clip.len=at;clip.audio={...a,duration:seconds,fadeOut:0};
  return right;
}
export function waveformSvg(clip,meta,width,height) {
  if(!meta?.peaks)return '';
  const count=Math.min(256,Math.max(8,Math.ceil(width/3))),a=clip.audio,rects=[];
  for(let i=0;i<count;i++) {
    const lo=Math.floor((a.offset+a.duration*i/count)/meta.duration*512),hi=Math.ceil((a.offset+a.duration*(i+1)/count)/meta.duration*512);
    let peak=0;for(let j=Math.max(0,lo);j<Math.min(512,hi);j++)peak=Math.max(peak,meta.peaks[j]);
    const h=Math.max(1,Math.min(1,peak)*height);
    rects.push(`<rect x="${(i*width/count).toFixed(2)}" y="${((height-h)/2).toFixed(2)}" width="${Math.max(.5,width/count-1).toFixed(2)}" height="${h.toFixed(2)}"/>`);
  }
  return `<svg class="clip-notes clip-wave" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true">${rects.join('')}</svg>`;
}


