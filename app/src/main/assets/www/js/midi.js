// Écriture d'un fichier MIDI standard (type 1, 480 PPQ), une piste par instrument.

function vlq(n) {
  const bytes = [n & 0x7f];
  n >>= 7;
  while (n > 0) { bytes.unshift((n & 0x7f) | 0x80); n >>= 7; }
  return bytes;
}

function str(s) { return Array.from(new TextEncoder().encode(s)); }
function u32(n) { return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]; }
function u16(n) { return [(n >>> 8) & 255, n & 255]; }

function trackChunk(events) {
  // events : [{ tick, data: [...] , order }]
  events.sort((a, b) => a.tick - b.tick || a.order - b.order);
  const out = [];
  let last = 0;
  for (const e of events) {
    out.push(...vlq(Math.max(0, e.tick - last)), ...e.data);
    last = e.tick;
  }
  out.push(0, 0xff, 0x2f, 0x00);
  return [...str('MTrk'), ...u32(out.length), ...out];
}

// song : { bpm, name, meter?:{num,den,pulse}, tempos?:[{beat,bpm}], tracks: [{ name, program, notes:[{beat,dur,midi,vel}],
//          cc:[{beat,cc,val}], ks?:[{beat,midi}] (keyswitches : notes courtes juste avant la note), text?: '' }] }
const tempoBytes = bpm => { const t = Math.round(60000000 / bpm); return [0xff, 0x51, 0x03, (t >> 16) & 255, (t >> 8) & 255, t & 255]; };
const textBytes = (type, s) => { const b = str(s); return [0xff, type, ...vlq(b.length), ...b]; };
export function buildMidi(song, ppq = 480) {
  const chunks = [];
  const m = song.meter || { num: 4, den: 4, pulse: 1 };
  const meta = [
    { tick: 0, order: 0, data: textBytes(0x03, song.name || 'Pupitre') },
    { tick: 0, order: 1, data: tempoBytes(song.bpm) },
    // métronome : une pulsation par noire, ou par noire pointée en 6/8 et 12/8
    { tick: 0, order: 2, data: [0xff, 0x58, 0x04, m.num, Math.round(Math.log2(m.den)), m.pulse === 1.5 ? 36 : 24, 8] },
  ];
  (song.tempos || []).forEach(t => { if (t.beat > 0) meta.push({ tick: Math.round(t.beat * ppq), order: 1, data: tempoBytes(t.bpm) }); });
  chunks.push(trackChunk(meta));

  let ch = 0;
  for (const tr of song.tracks) {
    if (!tr.notes.length) continue;
    let c;
    if (tr.drum) c = 9;
    else {
      c = ch;
      ch++;
      if (ch === 9) ch++;
      if (ch > 15) ch = 0;
    }
    const ev = [{ tick: 0, order: 0, data: textBytes(0x03, tr.name) }];
    if (tr.text) ev.push({ tick: 0, order: 0, data: textBytes(0x01, tr.text) });
    for (const k of tr.ks || []) {
      const on = Math.max(0, Math.round(k.beat * ppq) - 12);
      ev.push({ tick: on, order: 4, data: [0x90 | c, k.midi & 127, 100] });
      ev.push({ tick: on + 10, order: 3, data: [0x80 | c, k.midi & 127, 0] });
    }
    if (!tr.drum) ev.push({ tick: 0, order: 1, data: [0xc0 | c, tr.program & 127] });
    for (const cc of tr.cc || []) {
      ev.push({ tick: Math.round(cc.beat * ppq), order: 2, data: cc.pressure||cc.cc===128?[0xd0|c,Math.max(0,Math.min(127,Math.round(cc.val)))]:[0xb0 | c, cc.cc, Math.max(0, Math.min(127, Math.round(cc.val)))] });
    }
    for (const n of tr.notes) {
      const on = Math.round(n.beat * ppq);
      const off = Math.max(on + 1, Math.round((n.beat + n.dur) * ppq) - 4);
      const vel = Math.max(1, Math.min(127, Math.round(n.vel * 127)));
      ev.push({ tick: on, order: 4, data: [0x90 | c, n.midi & 127, vel] });
      ev.push({ tick: off, order: 3, data: [0x80 | c, n.midi & 127, 0] });
    }
    chunks.push(trackChunk(ev));
  }
  const header = [...str('MThd'), ...u32(6), ...u16(1), ...u16(chunks.length), ...u16(ppq)];
  return new Uint8Array([...header, ...chunks.flat()]);
}

export function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

// ---------- Lecture d'un fichier MIDI (types 0 et 1) ----------
// Renvoie { ppq, bpm, name, tracks: [{ name, channel, program, notes:[{ beat, dur, midi, vel }], cc:[{ beat, cc, val }] }] }
export function parseMidi(bytes) {
  const d = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (d.length > 8 * 1024 * 1024) throw new Error('Fichier MIDI trop volumineux (8 Mo maximum)');
  let p = 0, limit = d.length;
  const need = n => { if (n < 0 || p + n > limit) throw new Error('Fichier MIDI tronqué ou invalide'); };
  const byte = () => { need(1); return d[p++]; };
  const text = n => { need(n); const out = new TextDecoder().decode(d.subarray(p,p+n)); p += n; return out; };
  const u16 = () => byte() * 256 + byte();
  const u32 = () => byte() * 0x1000000 + byte() * 0x10000 + byte() * 256 + byte();
  const vlq = () => { let v=0; for (let i=0;i<4;i++) { const b=byte(); v=v*128+(b&127); if (!(b&128)) return v; } throw new Error('Valeur MIDI variable invalide'); };
  if (text(4) !== 'MThd') throw new Error('Ce fichier n’est pas un fichier MIDI');
  const hl = u32();
  if (hl < 6) throw new Error('En-tête MIDI invalide');
  need(hl);
  const format=u16(), ntr=u16(), div=u16();
  if (format > 1) throw new Error('Seuls les fichiers MIDI de type 0 et 1 sont pris en charge');
  if (!ntr || ntr > 256 || !div) throw new Error('En-tête MIDI invalide');
  if (div & 0x8000) throw new Error('Fichier MIDI en timecode SMPTE non pris en charge');
  p=8+hl;
  let bpm=0, songName='', tempoTick=Infinity, noteCount=0, meter=null, meterTick=Infinity;
  const tempos=[];
  const warnings = new Set();
  const out=new Map();
  const get=(ti,ch,name)=>{const k=ti+':'+ch;if(!out.has(k))out.set(k,{name:name||'',channel:ch,program:0,notes:[],cc:[],order:ti*16+ch});return out.get(k);};
  for(let ti=0;ti<ntr;ti++) {
    limit=d.length;
    if(text(4)!=='MTrk') throw new Error('Piste MIDI invalide');
    const len=u32(); need(len); const end=p+len; limit=end;
    let tick=0, running=0, name='';
    const open=new Map();
    while(p<end) {
      tick+=vlq();
      let status=byte();
      if(status<128) { if(!running) throw new Error('Statut MIDI manquant'); p--;status=running; }
      if(status===0xff) {
        const type=byte(), length=vlq(); need(length); const raw=d.subarray(p,p+length);
        if(type===0x51 && length===3) {
          const tempo=raw[0]*65536+raw[1]*256+raw[2];
          if(!tempo) throw new Error('Tempo MIDI invalide');
          if(tick<tempoTick) { bpm=Math.round(60000000/tempo); tempoTick=tick; }
          if(tempos.length<4000) tempos.push({beat:tick/div,bpm:60000000/tempo});
        }
        if(type===0x58 && length>=2) {
          const m={num:raw[0],den:Math.pow(2,raw[1])};
          if(tick<meterTick) { meter=m; meterTick=tick; }
          else if(tick>meterTick && (m.num!==meter.num||m.den!==meter.den)) warnings.add('Les changements de mesure en cours de morceau ne sont pas repris : la première mesure s’applique partout.');
        }
        if(type===0x03) { name=new TextDecoder('utf-8',{fatal:false}).decode(raw).trim(); if(ti===0&&!songName) songName=name; }
        p+=length;
        if(type===0x2f) { p=end; break; }
        continue;
      }
      if(status===0xf0||status===0xf7) { running=0; const length=vlq(); need(length);p+=length;continue; }
      if(status<0x80||status>=0xf0) throw new Error('Événement MIDI invalide');
      running=status;
      const type=status&0xf0,ch=status&15;
      const a=byte(),b=(type===0xc0||type===0xd0)?0:byte();
      if(a>127||b>127) throw new Error('Donnée MIDI invalide');
      const beat=tick/div;
      if(type===0x90&&b>0) { const k=ch+':'+a; if(!open.has(k))open.set(k,[]);open.get(k).push({tick,vel:b}); if(++noteCount>100000) throw new Error('Trop de notes (100 000 maximum)'); }
      else if(type===0x80||(type===0x90&&b===0)) {
        const queue=open.get(ch+':'+a);
        if(queue?.length) {const on=queue.shift();get(ti,ch,name).notes.push({beat:on.tick/div,dur:Math.max(1/32,(tick-on.tick)/div),midi:a,vel:on.vel/127});}
      }
      else if(type===0xd0)get(ti,ch,name).cc.push({beat,cc:128,pressure:true,val:a});
      else if(type===0xc0) get(ti,ch,name).program=a;
      else if(type===0xb0&&[1,7,10,11,64].includes(a)) get(ti,ch,name).cc.push({beat,cc:a,val:b});
    }
    open.forEach((queue,k)=>queue.forEach(on=>{const[ch,midi]=k.split(':').map(Number);get(ti,ch,name).notes.push({beat:on.tick/div,dur:Math.max(1,(tick-on.tick)/div),midi,vel:on.vel/127});}));
    out.forEach(t=>{if(t.order>=ti*16&&t.order<(ti+1)*16&&!t.name)t.name=name;});
    p=end;
  }
  const tracks=[...out.values()].filter(t=>t.notes.length).sort((a,b)=>a.order-b.order);
  tracks.forEach(t=>t.notes.sort((a,b)=>a.beat-b.beat||a.midi-b.midi));
  tempos.sort((a,b)=>a.beat-b.beat);
  return {ppq:div,bpm:bpm||120,name:songName,tracks,warnings:[...warnings],meter,tempos};
}


