// Outils musicaux déterministes et hors ligne : propositions isolées du projet jusqu’à Appliquer.
import { getKey, scaleNotes, chordsOf, harmonizeMelody, noteName } from '../theory.js';
import { inst, FAMILIES } from '../instruments.js';
import { newTrack, newClip, findClip, chordAt, r6, trackGain, BEATS_PER_BAR, currentMeter, syncMeter, meterOf, strongBeats, meterGrid, METERS } from './song.js';
import { RHYTHM_STYLES, emptyPattern, applyStyle, meterKind, stepsPerBar, groupSize, patternEvents, instrumentKind, packPattern, notesSig, voiceChord } from './rhythm.js';
import { artsOf } from '../instruments.js';
import { resolveChord, chordVoicings } from './harmony.js';

export const VARIATIONS = [
  {id:'answer',name:'Changer le sens de la mélodie',help:'Le contour se renverse dans la gamme autour de la première note.'},
  {id:'retrograde',name:'Lire la phrase à l’envers',help:'Les attaques et durées se lisent de la fin vers le début.'},
  {id:'sequence',name:'Faire monter la phrase',help:'Le motif monte d’un degré dans la gamme.'},
  {id:'augment',name:'Allonger les notes ×2',help:'La phrase respire deux fois plus lentement ; le clip s’allonge.'},
  {id:'diminish',name:'Raccourcir les notes ×½',help:'La phrase et ses durées sont deux fois plus courtes.'},
  {id:'swing',name:'Donner du rebond',help:'Les contretemps de croche sont retardés d’un sixième de temps.'},
  {id:'crescendo',name:'Monter en intensité',help:'Nuances et expression montent progressivement au fil de la phrase.'},
];
export const ORCHESTRATIONS = [
  {id:'intime',name:'Chambre intime',help:'Harpe, altos, violoncelle et cor anglais ; espaces et lignes douces.'},
  {id:'epique',name:'Épique',help:'Ostinato de cordes, cors, chœur, contrebasses, taikos et cymbale finale.'},
  {id:'feerie',name:'Féerie',help:'Célesta, harpe, flûte en contrechant, nappe et violoncelle.'},
];
export const HARMONIES = [
  {id:'third',name:'Ajouter une voix proche',help:'Une deuxième ligne suit la gamme et les notes d’accord sur les temps forts.'},
  {id:'sixth',name:'Ajouter une voix plus grave',help:'Un intervalle plus ouvert, ajusté aux accords sur les temps forts.'},
  {id:'choral',name:'Ajouter deux voix',help:'Deux lignes sous le thème, avec notes d’accord et registres distincts.'},
];
export const clone = x => JSON.parse(JSON.stringify(x));
const pc = m => ((m%12)+12)%12;
const clamp = (v,l,h) => Math.max(l,Math.min(h,v));
const nearest = (list,target) => list.reduce((a,b)=>Math.abs(b-target)<Math.abs(a-target)?b:a,list[0]);

export function sourcePhrase(song, clipId, trackId) {
  const selected = clipId && findClip(song,clipId);
  const track = selected?.track || song.tracks.find(t=>t.id===trackId);
  const clip = selected?.clip || track?.clips.find(c=>c.notes.some(n=>n.t<c.len));
  if (!clip || !track || clip.audio) return null;
  const notes = clip.notes.filter(n=>n.t<clip.len && n.d>0).map(n=>({...n,d:Math.min(n.d,clip.len-n.t)}));
  return {track,clip:{...clone(clip),notes}};
}
function requireSource(song, clipId, trackId) {
  syncMeter(song); // 3.19.1 : toutes les propositions comptent les mesures du morceau (3/4, 6/8…), pas 4 temps
  const source = sourcePhrase(song,clipId,trackId);
  if (!source?.clip.notes.length) throw new Error('Sélectionne un clip contenant des notes.');
  if (source.clip.len>256) throw new Error('Découpe la phrase en clips de 64 mesures maximum.');
  if (inst(source.track.inst).drum) throw new Error('Choisis une piste mélodique pour cette proposition.');
  return source;
}
function fit(m, instrument, comfort = true) {
  const [lo,hi] = instrument[comfort ? 'comfort' : 'range'] || [0,127];
  const candidates=[];
  for (let k=-10;k<=10;k++) {const n=m+k*12;if(n>=lo&&n<=hi)candidates.push(n);}
  return candidates.length ? nearest(candidates,m) : clamp(m,lo,hi);
}
function makePlan(song,title,start,len,summary) {
  return { song:clone(song), title, start, end:start+len, summary, added:[], warnings:[] };
}
// Temps par mesure du morceau, et temps fort de la mesure (position en temps depuis le début de la mesure)
const bpb = song => meterOf(song).beats;
const onStrong = (song,beat) => { const B=bpb(song),p=((beat%B)+B)%B;return strongBeats(song).some(x=>Math.abs(p-x)<.02); };
function grow(song,end) {
  if (end>16384) throw new Error('La proposition dépasse 4096 mesures.');
  song.bars=Math.max(song.bars,Math.ceil(end/bpb(song)-1e-9));
}
function addPart(plan,instrument,name,notes,start,len,vol=.6) {
  if(plan.song.tracks.length>=128) throw new Error('Le projet atteint la limite de 128 pistes.');
  const t=newTrack(instrument,name,plan.song.tracks.length);
  t.vol=vol;
  const I=inst(instrument);
  const output=notes.map(n=>({...n,m:fit(n.m,I),t:r6(n.t),d:r6(Math.min(len-n.t,Math.max(1/48,n.d))),v:clamp(n.v??.65,.05,1)})).filter(n=>n.t>=0&&n.t<len&&n.d>0);
  t.clips=[newClip(start,len,output,name)];
  plan.song.tracks.push(t);plan.added.push(t.id);grow(plan.song,start+len);
  return t;
}
function scaleFor(keyId) { return scaleNotes(getKey(keyId),'key',0,127,false); }
function degree(scale,m) { return scale.indexOf(nearest(scale,m)); }

export function motifPlan(song,keyId,clipId,trackId,mode) {
  const {track,clip}=requireSource(song,clipId,trackId);
  const spec=VARIATIONS.find(v=>v.id===mode);if(!spec)throw new Error('Variation inconnue');
  if(mode==='swing'&&meterOf(song).pulse===1.5)throw new Error('En '+meterOf(song).id+' les croches sont déjà groupées par trois : le rebond existe déjà. Essaie une autre transformation.');
  const plan=makePlan(song,spec.name,clip.start,clip.len,spec.help),scale=scaleFor(keyId);
  const root=degree(scale,clip.notes[0].m);
  let len=clip.len;
  const notes=clip.notes.map(n=>{
    const next={...n};
    if(mode==='answer')next.m=scale[clamp(2*root-degree(scale,n.m),0,scale.length-1)];
    if(mode==='sequence')next.m=scale[clamp(degree(scale,n.m)+1,0,scale.length-1)];
    if(mode==='retrograde')next.t=r6(Math.max(0,clip.len-n.t-n.d));
    if(mode==='augment'){next.t=r6(n.t*2);next.d=r6(n.d*2);len=clip.len*2;}
    if(mode==='diminish'){next.t=r6(n.t/2);next.d=Math.max(1/48,r6(n.d/2));len=Math.max(1/48,clip.len/2);}
    if(mode==='swing'&&Math.abs((n.t%1)-.5)<.02){next.t=r6(n.t+1/6);next.d=Math.max(1/48,r6(Math.min(n.d-1/6,clip.len-next.t)));}
    if(mode==='crescendo')next.v=Math.round(clamp(.4+.5*n.t/Math.max(1,clip.len-1),.05,1)*100)/100;
    next.d=Math.min(next.d,len-next.t);
    return next;
  }).filter(n=>n.t<len).sort((a,b)=>a.t-b.t||a.m-b.m);
  const target=findClip(plan.song,clip.id);
  // les clips peuvent se superposer : l'allongement n'est plus bloqué par le clip suivant
  target.clip.notes=notes;target.clip.len=len;
  if(mode==='crescendo'){
    const t=target.track;t.auto=t.auto||{};
    const range=[{b:clip.start,v:.55},{b:clip.start+clip.len-.01,v:1}];
    t.auto.expr=[...(t.auto.expr||[]).filter(p=>p.b<clip.start||p.b>=clip.start+clip.len),...range].sort((a,b)=>a.b-b.b);
  }
  grow(plan.song,clip.start+len);plan.end=clip.start+len;
  return plan;
}

export function harmonyProposals(song,keyId,clipId,trackId) {
  const {clip}=requireSource(song,clipId,trackId);
  const B=bpb(song),first=Math.floor(clip.start/B+1e-9),last=Math.ceil((clip.start+clip.len)/B-1e-9),bars=last-first;
  const notes=clip.notes.map(n=>({s:(clip.start+n.t-first*B)*2,l:n.d*2,m:n.m}));
  return harmonizeMelody(getKey(keyId),notes,bars,meterGrid(song)).map((ids,i)=>{
    const plan=makePlan(song,i?'Harmonie alternative':'Harmonie proposée',clip.start,clip.len,'Accords classés selon les notes, leurs durées, les temps forts et les enchaînements.');
    plan.song.chords=plan.song.chords.filter(c=>c.bar<first||c.bar>=last);
    ids.forEach((id,k)=>plan.song.chords.push({bar:first+k,id}));
    plan.song.chords.sort((a,b)=>a.bar-b.bar);
    const chords=ids.map(id=>resolveChord({id},keyId));
    const voicings=chordVoicings(chords);
    const out=[];
    voicings.forEach((voice,b)=>{
      const begin=Math.max(0,(first+b)*B-clip.start),end=Math.min(clip.len,(first+b+1)*B-clip.start);
      voice.forEach(m=>out.push({t:begin,d:Math.max(1/48,end-begin-.08),m,v:.55}));
    });
    addPart(plan,'piano','Harmonie proposée',out,clip.start,clip.len,.58);
    plan.chords=ids;
    return plan;
  });
}
function chordSegments(song,keyId,clip) {
  const entries=[],B=bpb(song);
  for(let b=Math.floor(clip.start/B+1e-9);b<Math.ceil((clip.start+clip.len)/B-1e-9);b++){
    const ch=chordAt(song,keyId,b*B)||resolveChord({id:chordsOf(getKey(keyId))[0].id},keyId);
    entries.push({ch,start:Math.max(0,b*B-clip.start),end:Math.min(clip.len,(b+1)*B-clip.start)});
  }
  return entries;
}
export function harmonyLinePlan(song,keyId,clipId,trackId,mode) {
  const {clip}=requireSource(song,clipId,trackId);
  const spec=HARMONIES.find(h=>h.id===mode);if(!spec)throw new Error('Harmonisation inconnue');
  const plan=makePlan(song,spec.name,clip.start,clip.len,spec.help),scale=scaleFor(keyId);
  const voices=mode==='choral'?2:1;
  for(let voice=0;voice<voices;voice++) {
    const notes=clip.notes.map(n=>{
      const ch=chordAt(song,keyId,clip.start+n.t);
      const delta=mode==='sixth'?-5:voice===0?-2:-4;
      let m=scale[clamp(degree(scale,n.m)+delta,0,scale.length-1)];
      if(ch&&(onStrong(song,clip.start+n.t)||n.d>=2)) {
        const options=[];
        for(let p=Math.max(0,n.m-19);p<n.m-2;p++)if(ch.pcs.includes(pc(p)))options.push(p);
        if(options.length)m=nearest(options,m);
      }
      return {...n,m,v:(n.v??.75)*(.76-voice*.08)};
    });
    addPart(plan,voice?'vc':'vla',voice?'Harmonie · basse':'Harmonie · alto',notes,clip.start,clip.len,.65);
  }
  return plan;
}

// rhythm : undefined = selon le style (taikos pour Épique), null = aucun, { instId, feel } = au choix
export function orchestrationPlan(song,keyId,clipId,trackId,style,rhythm,bpm=100) {
  const {clip}=requireSource(song,clipId,trackId),spec=ORCHESTRATIONS.find(s=>s.id===style);if(!spec)throw new Error('Orchestration inconnue');
  const plan=makePlan(song,spec.name,clip.start,clip.len,spec.help);
  const segments=chordSegments(song,keyId,clip),voices=chordVoicings(segments.map(s=>s.ch));
  const bass=[],pad=[],arp=[],pulse=[],percussion=[],M=meterOf(song),B=M.beats,P=M.pulse,nP=Math.round(B/P);
  voices.forEach((v,b)=>{
    const t=segments[b].start,end=segments[b].end;
    bass.push({t,d:end-t-.12,m:v[0],v:.64});
    v.slice(1).forEach(m=>pad.push({t,d:end-t-.15,m,v:.5}));
    const upper=v.slice(1);
    for(let j=0;t+j*.5<end;j++) {
      const at=t+j*.5;
      arp.push({t:at,d:Math.min(.43,end-at),m:upper[j%upper.length],v:onStrong(song,clip.start+at)?.68:.52});
      // L'ostinato respire à la fin de chaque mesure (la dernière croche reste vide).
      const barEnd=(Math.floor((clip.start+at)/B+1e-9)+1)*B-clip.start;
      if(at<Math.min(end,barEnd)-.5-1e-6)upper.slice(0,3).forEach(m=>pulse.push({t:at,d:Math.min(.34,end-at),m,v:j%2?.47:.65}));
    }
    // pulsation des percussions : un coup par temps (par noire pointée en 6/8 et 12/8), le premier plus grave
    for(let j=0;j<nP&&t+j*P<end;j++)percussion.push({t:t+j*P,d:Math.min(.18,end-t-j*P),m:j===0?36:45,v:j===0?.7:.46});
  });
  if(style==='intime'){
    addPart(plan,'hp','Harpe · arpèges',arp,clip.start,clip.len,.5);
    addPart(plan,'vla','Altos · harmonie',pad,clip.start,clip.len,.44);
    addPart(plan,'vc','Violoncelle · basse',bass,clip.start,clip.len,.62);
    addPart(plan,'ca','Cor anglais · thème',clip.notes.map(n=>({...n,d:Math.min(n.d,8)-.06,v:(n.v??.75)*.7})),clip.start,clip.len,.42);
  }else if(style==='epique'){
    addPart(plan,'vln2','Cordes · ostinato',pulse,clip.start,clip.len,.52);
    addPart(plan,'cor','Cors · harmonie',pad,clip.start,clip.len,.4);
    addPart(plan,'cb','Contrebasses · fondation',bass,clip.start,clip.len,.62);
    const choir=addPart(plan,'choeur','Chœur · montée',pad,clip.start,clip.len,.34);
    choir.auto={expr:[{b:clip.start,v:.4},{b:clip.start+clip.len-.01,v:.9}]};
    if(rhythm===undefined)addPart(plan,'taiko','Taikos · pulsation',percussion,clip.start,clip.len,.4);
    addPart(plan,'cymb','Cymbale · conclusion',[{t:Math.max(0,clip.len-1),d:Math.min(1,clip.len),m:49,v:.56}],clip.start,clip.len,.34);
  }else{
    addPart(plan,'celesta','Célesta · arpèges',arp,clip.start,clip.len,.5);
    addPart(plan,'hp','Harpe · lumière',arp.filter((_,i)=>i%2===0).map(n=>({...n,m:n.m+12})),clip.start,clip.len,.42);
    addPart(plan,'nappe','Nappe · halo',pad,clip.start,clip.len,.36);
    addPart(plan,'vc','Violoncelle · basse',bass,clip.start,clip.len,.5);
    const counter=harmonyLinePlan(song,keyId,clipId,trackId,'third');
    const notes=counter.song.tracks.find(t=>counter.added.includes(t.id)).clips[0].notes.map(n=>({...n,m:n.m+12,d:Math.min(n.d,6)}));
    addPart(plan,'fl','Flûte · contrechant',notes,clip.start,clip.len,.42);
  }
  if(rhythm&&rhythm.instId){
    const feel=rhythm.feel||(style==='epique'?'pulse':style==='intime'?'calme':'suit');
    const {info}=addRhythmPart(plan,rhythm.instId,clip,feel,bpm,keyId,song,`${inst(rhythm.instId).nom} · rythme`,style==='epique'?.45:.38);
    plan.summary+=` Rythme : ${inst(rhythm.instId).nom}, adapté à ta phrase (${info.used.join(', ').toLowerCase()}).`;
  }
  const missing=Array.from({length:Math.ceil(clip.len/B)},(_,i)=>chordAt(song,keyId,clip.start+i*B)).filter(c=>!c).length;
  if(missing)plan.warnings.push('Les mesures sans accord utilisent la tonique. Écris des accords pour préciser l’accompagnement.');
  return plan;
}

// ---------- Rythme adapté à la phrase (3.7.2) ----------
export const RHYTHM_FEELS = [
  {id:'suit',name:'Suivre ma phrase',help:'Les coups forts tombent avec les notes importantes de ta mélodie.'},
  {id:'repond',name:'Répondre à ma phrase',help:'Le rythme joue dans les silences de la mélodie, comme un dialogue.'},
  {id:'pulse',name:'Pulsation régulière',help:'Un style adapté à la mesure et à l’instrument, qui soutient sans gêner.'},
  {id:'energie',name:'Plus d’énergie',help:'Relances, roulements et coups serrés : ça pousse en avant.'},
  {id:'calme',name:'Tout en douceur',help:'Peu de coups, joués doucement : pour une phrase calme.'},
];
// Instruments proposés pour le rythme (ceux qui existent dans l'appli ou dans une banque ajoutée)
export const RHYTHM_PICKS = [
  {group:'Percussions',ids:['taiko','epicperc','wartoms','marchsnare','timp','pk_batterie','darbouka','tambourcadre','latines','tambourin','pk_coeur']},
  {group:'Instruments',ids:['vln2','vc','piano','guit','hp','cor','celesta','pk_eb_finger']},
];
export function rhythmPicks() { return RHYTHM_PICKS.map(g=>({group:g.group,ids:g.ids.filter(id=>{const I=inst(id);return I&&!I.missing;})})).filter(g=>g.ids.length); }
export function suggestRhythmInst(song,trackId) {
  const t=song.tracks.find(x=>x.id===trackId),fam=t&&inst(t.inst)?.fam;
  const ok=id=>{const I=inst(id);return I&&!I.missing;};
  if(fam==='rock')return ok('pk_batterie')?'pk_batterie':'cc';
  if(fam==='monde')return 'darbouka';
  if(fam==='claviers'||fam==='pincees')return ok('tambourcadre')?'tambourcadre':'taiko';
  return 'taiko';
}
const STYLE_FOR = {
  pulse:{epique:{bin:'trailer','3':'epique3',ter:'chevauchee'},rock:{bin:'rock','3':'valselente',ter:'ballade68'},monde:{bin:'maqsoum','3':'mazurka',ter:'afro68'},autre:{bin:'pop','3':'valse',ter:'ballade68'}},
  energie:{epique:{bin:'bataille','3':'epique3',ter:'chevauchee'},rock:{bin:'funk','3':'epique3',ter:'gigue'},monde:{bin:'samba','3':'mazurka',ter:'gigue'},autre:{bin:'galop','3':'epique3',ter:'gigue'}},
};
const famGroup = I => ['epique','percu'].includes(I.fam)?'epique':I.fam==='rock'?'rock':I.fam==='monde'?'monde':'autre';
const str = arr => arr.map(v=>!v?'.':v===2?'X':v===3?'o':'x').join('');
// Accord de chaque mesure : la piste d'accords, sinon l'accord de la tonalité qui colle le mieux aux notes de la mesure
export function phraseChords(song,keyId,clip) {
  const B=BEATS_PER_BAR,bars=Math.max(1,Math.ceil(clip.len/B)),key=getKey(keyId),cands=chordsOf(key).slice(0,7).map(c=>resolveChord({id:c.id},keyId)).filter(Boolean);
  const out=[];
  for(let b=0;b<bars;b++){
    const at=clip.start+b*B,given=song.chords&&song.chords.length?chordAt(song,keyId,at):null;
    if(given){out.push(given);continue;}
    const ns=clip.notes.filter(n=>n.t<(b+1)*B&&n.t+n.d>b*B);
    if(!ns.length){out.push(out[b-1]||cands[0]);continue;}
    let best=cands[0],score=-1;
    cands.forEach((c,i)=>{let sc=i===0?.3:0;ns.forEach(n=>{const w=(n.v??.7)*Math.min(B,n.d)*(Math.abs((n.t%B))<.01?1.6:1);if(c.pcs.includes(pc(n.m)))sc+=w;else sc-=w*.35;});if(sc>score){score=sc;best=c;}});
    out.push(best);
  }
  return out;
}
// Profil rythmique de la phrase, replié sur une mesure (doubles croches)
function phraseProfile(clip,spb) {
  const w=new Array(spb).fill(0),busy=new Array(spb).fill(0);let vel=0;
  clip.notes.forEach(n=>{const s=Math.round(n.t*4),i=((s%spb)+spb)%spb;w[i]+=(n.v??.7)*(.5+Math.min(2,n.d));vel+=(n.v??.7);for(let k=0;k<Math.max(1,Math.round(n.d*4));k++)busy[(s+k)%spb]++;});
  return {w,busy,density:clip.notes.length/Math.max(1,clip.len),vel:clip.notes.length?vel/clip.notes.length:.7};
}
// Rythme adapté : à l'instrument (ses sons, sa tessiture), à la mesure, au tempo, aux accords et à la phrase elle-même
export function adaptiveRhythm(song,keyId,clip,instId,feel='pulse',bpm=100) {
  const prev=currentMeter();syncMeter(song);
  try {
    const I=inst(instId),B=BEATS_PER_BAR,spb=stepsPerBar(4),g=groupSize(4),beats=spb/g,mk=meterKind(),kind=instrumentKind(instId),pitched=kind==='pitched';
    const bars=Math.max(1,Math.ceil(clip.len/B)),prof=phraseProfile(clip,spb);
    const eighth=i=>g%2===0?i%(g/2)===0:i%2===0;
    let rows,styleName;
    if(feel==='pulse'||feel==='energie'){
      const id=STYLE_FOR[feel][famGroup(I)][mk];
      const st=RHYTHM_STYLES.find(x=>x.id===id);rows={...st.rows};styleName=st.nom;
    }else{
      const kick=new Array(spb).fill(0),snare=new Array(spb).fill(0),hat=new Array(spb).fill(0),perc=new Array(spb).fill(0);
      const back=mk==='3'?[g,2*g]:Array.from({length:Math.floor(beats/2)},(_,k)=>(2*k+1)*g);
      if(feel==='suit'){
        const max=Math.max(...prof.w)||1;
        // chaque attaque de la mélodie reçoit un coup : les plus fortes à la grosse caisse, les autres en percussion
        prof.w.forEach((v,i)=>{if(!v||back.includes(i))return;const r=v/max;if(i===0||r>=.7)kick[i]=r>=.9||i===0?2:1;else perc[i]=eighth(i)?1:3;});
        kick[0]=2;
        back.forEach(i=>{snare[i]=2;});
        const hstep=g%2===0?g/2:2;
        for(let i=0;i<spb;i+=hstep)hat[i]=i%g===0?1:3;
        styleName='Suit ta phrase';
      }else if(feel==='repond'){
        kick[0]=2;
        // les coups se placent là où la mélodie n'attaque pas (notes tenues, silences)
        for(let i=1;i<spb;i++){if(prof.w[i])continue;if(i%g===0)snare[i]=2;else if(eighth(i))perc[i]=prof.busy[i]?1:2;else if(prof.busy[i])hat[i]=3;}
        styleName='Répond à ta phrase';
      }else{
        kick[0]=1;snare[back.length?back[back.length-1]:Math.floor(beats/2)*g]=3;
        for(let i=g;i<spb;i+=g)hat[i]=3;
        styleName='En douceur';
      }
      rows={kick:str(kick),snare:str(snare),hat:str(hat),perc:str(perc)};
    }
    // densité : une phrase très chargée garde un accompagnement simple ; un tempo rapide évite les doubles croches
    const thin=prof.density>2||bpm>150;
    if(thin)Object.keys(rows).forEach(r=>{if(r==='kick')return;rows[r]=[...rows[r]].map((c,i)=>i%2?'.':c).join('');});
    if(prof.density<.75&&feel!=='calme'&&rows.hat&&!/[xXo]/.test(rows.hat)){rows.hat=str(Array.from({length:spb},(_,i)=>eighth(i)?(i%g===0?1:3):0));}
    let p=applyStyle(emptyPattern(instId),{rows,bars:1},instId);
    // timbales, cloches, basses : une seule note (la fondamentale) plutôt que des accords
    if(pitched&&(I.fam==='percu'||I.comfort[1]<=64)){const bass=p.lines.find(l=>l.src.kind==='bass');if(bass){p.lines.forEach(l=>{if(l!==bass)l.vel.forEach((v,i)=>{if(v>bass.vel[i])bass.vel[i]=v;});});p.lines=[bass];}}
    p.lines=p.lines.filter(l=>l.vel.some(Boolean)||p.lines.length<=3);
    const level=Math.max(.55,Math.min(1.15,prof.vel/.7))*(feel==='calme'?.75:1);
    p.lines.forEach(l=>{l.vol=Math.round(level*100)/100;if(pitched)l.gate=feel==='energie'?.45:feel==='calme'?1.02:.88;});
    const opts={swing:0,human:.3,vary:bars>=4&&feel!=='calme'?2:0,fill:feel==='calme'?0:4,fillLast:feel!=='calme',fillLen:feel==='energie'&&bpm<130?2:1,crash:true,crashStart:feel==='energie'||feel==='pulse'};
    const chords=phraseChords(song,keyId,clip);
    const notes=patternEvents(p,{...opts,bars,bpm,instId,harm:b=>voiceChord(chords[Math.min(chords.length-1,b)],instId)}).filter(n=>n.t<clip.len);
    const used=p.lines.filter(l=>l.vel.some(Boolean)).map(l=>l.label);
    return {pattern:p,opts,notes,info:{styleName,used,perBar:Math.round(notes.length/bars),thin,chords:chords.length,pitched}};
  } finally { syncMeter({meter:prev.id}); }
}
function addRhythmPart(plan,instId,clip,feel,bpm,keyId,song,name,vol=.5) {
  if(plan.song.tracks.length>=128) throw new Error('Le projet atteint la limite de 128 pistes.');
  const r=adaptiveRhythm(song,keyId,clip,instId,feel,bpm);
  if(!r.notes.length) throw new Error('Pas de rythme possible avec cet instrument');
  const I=inst(instId);
  const t=newTrack(instId,name||`${I.nom} · rythme`,plan.song.tracks.length);t.vol=vol;
  if(r.info.pitched&&feel==='energie'&&artsOf(instId).includes('stac'))t.art='stac';
  const c=newClip(clip.start,clip.len,r.notes,(RHYTHM_FEELS.find(f=>f.id===feel)||{}).name||'Rythme');
  c.rhythm={...packPattern(r.pattern),opts:{swing:r.opts.swing,human:r.opts.human,vary:r.opts.vary,fill:r.opts.fill,fillLen:r.opts.fillLen,crash:r.opts.crash},sig:notesSig(r.notes)};
  t.clips=[c];plan.song.tracks.push(t);plan.added.push(t.id);grow(plan.song,clip.start+clip.len);
  return {track:t,info:r.info};
}
export function rhythmPlan(song,keyId,clipId,trackId,instId,feel,bpm=100) {
  const {clip}=requireSource(song,clipId,trackId),spec=RHYTHM_FEELS.find(f=>f.id===feel);if(!spec)throw new Error('Caractère inconnu');
  const I=inst(instId);if(!I||I.missing)throw new Error('Instrument introuvable');
  const plan=makePlan(song,`${I.nom} · ${spec.name.toLowerCase()}`,clip.start,clip.len,spec.help);
  const {info}=addRhythmPart(plan,instId,clip,feel,bpm,keyId,song);
  const parts=[info.pitched?`${I.nom} joue les accords (${info.used.join(', ').toLowerCase()})`:`Sons utilisés : ${info.used.join(', ')}`,`environ ${info.perBar} coups par mesure`];
  if(info.thin)parts.push('rythme allégé car ta phrase est chargée ou rapide');
  if(feel!=='calme'&&clip.len>BEATS_PER_BAR)parts.push('roulement à la fin de la phrase');
  plan.summary=spec.help+' '+parts.join(' · ')+'. Touche ensuite le clip puis « Grille rythmique » pour tout régler.';
  return plan;
}

export function alignPlan(song,keyId,clipId,trackId,mode='scale') {
  const {clip}=requireSource(song,clipId,trackId),scale=scaleFor(keyId);
  const plan=makePlan(song,mode==='range'?'Registre adapté':mode==='chords'?'Notes calées sur les accords':'Notes calées sur la gamme',clip.start,clip.len,'Les notes sont proposées au plus près ; l’original reste intact avant validation.');
  const target=findClip(plan.song,clip.id),I=inst(target.track.inst);
  let changed=0;
  target.clip.notes=target.clip.notes.map(n=>{
    if(n.t>=clip.len)return n;
    let m;
    if(mode==='range')m=fit(n.m,I,false);
    else {
      const ch=mode==='chords'?chordAt(song,keyId,clip.start+n.t):null;
      const options=ch?Array.from({length:128},(_,i)=>i).filter(p=>ch.pcs.includes(pc(p))):scale;
      m=nearest(options,n.m);
    }
    if(m!==n.m)changed++;
    return {...n,m};
  });
  plan.summary=`${changed} note${changed>1?'s':''} ajustée${changed>1?'s':''}. Les notes chromatiques peuvent être intentionnelles : compare à l’écoute.`;
  return plan;
}

export function analyzeSong(song,keyId,clipId=null,trackId=null) {
  const scale=new Set(scaleFor(keyId).map(pc)),families={},issues=[];
  let noteCount=0,outside=0,chromatic=0,low=0,total=0;
  song.tracks.forEach(t=>{
    const I=inst(t.inst),notes=t.clips.flatMap(c=>c.notes.filter(n=>n.t<c.len).map(n=>({...n,at:c.start+n.t,d:Math.min(n.d,c.len-n.t)})));
    const active=trackGain(song,t)>0;
    let range=0,leaps=0,long=0;
    notes.forEach((n,i)=>{
      noteCount++;
      if(!I.drum){if(n.m<I.range[0]||n.m>I.range[1])range++;if(!scale.has(pc(n.m)))chromatic++;}
      if(active){const energy=n.d*(n.v??.75)*t.vol;families[I.fam]=(families[I.fam]||0)+energy;total+=energy;if(n.m<48)low+=energy;}
      if(i&&Math.abs(n.m-notes[i-1].m)>12)leaps++;
      if(['bois','cuivres'].includes(I.fam)&&n.d>12)long++;
    });
    outside+=range;
    if(range)issues.push({kind:'range',trackId:t.id,text:`${t.name} : ${range} note${range>1?'s':''} hors tessiture indicative (${noteName(I.range[0])}–${noteName(I.range[1])}).`});
    if(long)issues.push({kind:'breath',trackId:t.id,text:`${t.name} : ${long} tenue${long>1?'s':''} de plus de 12 temps. Prévois des respirations si la piste représente un soliste.`});
    if(leaps>Math.max(3,notes.length*.3))issues.push({kind:'leaps',trackId:t.id,text:`${t.name} : beaucoup de sauts d’octave ; essaie une ligne plus liée.`});
  });
  if(total&&low/total>.65)issues.push({kind:'low',text:'Le grave concentre plus de 65 % de l’énergie MIDI estimée : vérifie que les basses ne masquent pas les voix intérieures.'});
  const source=sourcePhrase(song,clipId,trackId);
  return {noteCount,outside,chromatic,tracks:song.tracks.length,issues:issues.slice(0,12),families:Object.entries(families).map(([id,value])=>({id,name:FAMILIES[id]?.nom||id,ratio:total?value/total:0})),source};
}

export const STARTERS = [
  {id:'cinema',name:'Aventure de film',help:'Une mélodie chantante et une montée douce, en la mineur.',keyId:'Am',bpm:92,ids:['i','VI','III','VII','i','iv','V','i'],orch:'epique'},
  {id:'doux',name:'Piano rêveur',help:'Des accords lumineux et une phrase calme, en do majeur.',keyId:'C',bpm:72,ids:['I','vi','IV','V','I','iii','IV','I'],orch:'intime'},
  {id:'magie',name:'Conte magique',help:'Un thème léger porté par des sons de célesta et de harpe.',keyId:'Em',bpm:104,ids:['i','VI','III','VII','iv','VI','V','i'],orch:'feerie'},
];
// meterId : mesure choisie pour la première idée ('4/4', '3/4', '6/8'…) ; par défaut celle du morceau actuel
export function starterPlan(song,id,meterId) {
  const spec=STARTERS.find(s=>s.id===id);if(!spec)throw new Error('Ambiance inconnue');
  const prev=currentMeter(),M=METERS.find(m=>m.id===(meterId||(song&&song.meter)||'4/4'))||METERS[0],B=M.beats,P=M.pulse,n=Math.round(B/P);
  try {
    // Départ simple : thème clair, huit mesures. Le projet actuel n'est jamais modifié ici.
    const base={v:1,bars:32,loop:{on:true,start:0,end:8*B},metro:false,grid:.5,zoom:1,chords:spec.ids.map((id,bar)=>({bar,id})),tracks:[]};
    if(M.id!=='4/4')base.meter=M.id;
    syncMeter(base);
    const theme=newTrack('piano','Thème · à modifier',0);theme.vol=.78;
    const chords=spec.ids.map(id=>resolveChord({id},spec.keyId));
    const notes=[];
    chords.forEach((ch,b)=>{
      const last=b===chords.length-1;
      const tones=ch.pcs.map(p=>60+p).sort((a,b)=>a-b);
      const pattern=b%2?[1,0,2,1,2,0]:[0,1,2,1,0,1];
      if(last)notes.push({t:b*B,d:B-.5,m:60+ch.rootPc,v:.74});
      else if(P===1)for(let j=0;j<n;j++)notes.push({t:b*B+j,d:j===n-1?.85:.8,m:tones[pattern[j]],v:j===0?.8:.65});
      // 6/8 et 12/8 : trois croches par noire pointée
      else for(let j=0;j<n;j++)for(let k=0;k<3;k++)notes.push({t:b*B+j*P+k*.5,d:k===2?.45:.42,m:tones[pattern[(j+k)%3]],v:k===0?(j===0?.8:.7):.58});
    });
    theme.clips=[newClip(0,8*B,notes,'Mon premier thème')];base.tracks=[theme];
    const plan=orchestrationPlan(base,spec.keyId,theme.clips[0].id,theme.id,spec.orch);
    plan.title=spec.name;plan.summary=spec.help+' Tu peux ensuite toucher un clip puis Éditer pour changer les notes.'+(M.id==='4/4'?'':` Mesure : ${M.id}.`);
    plan.keyId=spec.keyId;plan.bpm=spec.bpm;plan.replaces=true;plan.sourceId=theme.clips[0].id;
    return plan;
  } finally { syncMeter({meter:prev.id}); }
}


