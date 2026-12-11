// Partition → MusicXML 4.0 (partwise), lisible par MuseScore, Sibelius, Finale, Dorico et Cubase.
// Une partie par piste (deux portées pour piano et harpe), divisions = 4 par noire.
import { UNITS, ART_MARKS, ART_RETURN } from './score.js';

const STEPS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const TYPES = { 1: ['16th', 0], 2: ['eighth', 0], 3: ['eighth', 1], 4: ['quarter', 0], 6: ['quarter', 1], 8: ['half', 0], 12: ['half', 1], 16: ['whole', 0], 24: ['whole', 1] };
const xe = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const CLEFS = { treble: ['G', 2], bass: ['F', 4], alto: ['C', 3], perc: ['percussion', 2] };

function direction(inner, placement = 'above', staff = 1, sound = '') {
  return `<direction placement="${placement}"><direction-type>${inner}</direction-type><staff>${staff}</staff>${sound}</direction>`;
}

export function scoreToMusicXML(score) {
  const out = [];
  const date = new Date().toISOString().slice(0, 10);
  out.push('<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">',
    '<score-partwise version="4.0">',
    `<work><work-title>${xe(score.title)}</work-title></work>`,
    `<identification><encoding><software>Pupitre</software><encoding-date>${date}</encoding-date></encoding></identification>`,
    '<part-list>');
  let nextCh = 1; // canaux 1 à 16, le 10 réservé aux percussions
  const ids = score.parts.map((p, i) => `P${i + 1}`);
  score.parts.forEach((p, i) => {
    let ch = 10;
    if (!p.drum) { ch = nextCh; nextCh = nextCh === 9 ? 11 : nextCh >= 16 ? 1 : nextCh + 1; }
    out.push(`<score-part id="${ids[i]}"><part-name>${xe(p.name)}</part-name><part-abbreviation>${xe(p.short)}</part-abbreviation>`,
      `<score-instrument id="${ids[i]}-I1"><instrument-name>${xe(p.name)}</instrument-name></score-instrument>`,
      `<midi-instrument id="${ids[i]}-I1"><midi-channel>${Math.min(16, ch)}</midi-channel><midi-program>${(p.gm || 0) + 1}</midi-program></midi-instrument></score-part>`);
  });
  out.push('</part-list>');
  const m = score.meter;
  score.parts.forEach((p, pi) => {
    out.push(`<part id="${ids[pi]}">`);
    const lastArt = {};
    for (let b = 0; b < score.nBars; b++) {
      out.push(`<measure number="${score.fromBar + b + 1}">`);
      if (b === 0) {
        const clefs = p.staves.map((st, si) => `<clef number="${si + 1}"><sign>${CLEFS[st.clef][0]}</sign><line>${CLEFS[st.clef][1]}</line></clef>`).join('');
        out.push(`<attributes><divisions>${UNITS}</divisions><key><fifths>${score.fifths}</fifths><mode>${score.key.mode === 'min' ? 'minor' : 'major'}</mode></key>`
          + `<time><beats>${m.num}</beats><beat-type>${m.den}</beat-type></time>${p.staves.length > 1 ? `<staves>${p.staves.length}</staves>` : ''}${clefs}`
          + (p.octaveChange ? `<transpose><diatonic>0</diatonic><chromatic>0</chromatic><octave-change>${p.octaveChange}</octave-change></transpose>` : '') + '</attributes>');
      }
      // tempo (sur la première partie seulement, comme dans une partition d'orchestre)
      if (pi === 0) score.tempos.filter(t => t.bar === score.fromBar + b).forEach(t => {
        if (t.text) out.push(direction(`<words font-style="italic">${xe(t.text)}</words>`));
        if (t.bpm) out.push(direction(`<metronome><beat-unit>quarter</beat-unit><per-minute>${t.bpm}</per-minute></metronome>`, 'above', 1, `<sound tempo="${t.bpm}"/>`));
      });
      const parts = [];
      p.staves.forEach((st, si) => (st.measures[b].voices).forEach((items, vi) => parts.push({ st, si, vi, items })));
      parts.forEach((v, k) => {
        const voice = v.si * 4 + v.vi + 1, staff = v.si + 1, key = `${v.si}:${v.vi}`;
        if (!v.items.length || (v.items.length === 1 && v.items[0].rest && v.items[0].dur === score.barU)) {
          out.push(`<note><rest measure="yes"/><duration>${score.barU}</duration><voice>${voice}</voice>${p.staves.length > 1 ? `<staff>${staff}</staff>` : ''}</note>`);
        } else v.items.forEach(it => {
          const [type, dot] = TYPES[it.dur] || ['16th', 0];
          const staffTag = p.staves.length > 1 ? `<staff>${staff}</staff>` : '';
          if (it.rest) {
            out.push(`<note${v.vi > 0 ? ' print-object="no"' : ''}><rest/><duration>${it.dur}</duration><voice>${voice}</voice><type>${type}</type>${dot ? '<dot/>' : ''}${staffTag}</note>`);
            return;
          }
          // mots (pizz., arco…) et nuances avant la note
          if (!it.tieStop) {
            const a = it.art || '';
            if (a !== (lastArt[key] || '')) {
              const mk = ART_MARKS[a];
              if (mk && mk.words) out.push(direction(`<words>${xe(mk.words)}</words>`, 'above', staff));
              else if (!a && ART_RETURN[lastArt[key]]) out.push(direction(`<words>${ART_RETURN[lastArt[key]]}</words>`, 'above', staff));
              lastArt[key] = a;
            }
            const mk = ART_MARKS[a];
            if (it.dyn && v.vi === 0) out.push(direction(`<dynamics><${it.dyn}/></dynamics>`, 'below', staff));
            if (mk && mk.dyn) out.push(direction(`<dynamics><${mk.dyn}/></dynamics>`, 'below', staff));
          }
          it.pitches.forEach((pt, j) => {
            const mk = !it.tieStop ? ART_MARKS[it.art || ''] : null;
            const notations = [];
            if (it.tieStop) notations.push('<tied type="stop"/>');
            if (it.tieStart) notations.push('<tied type="start"/>');
            if (j === 0 && mk) {
              if (mk.xml) notations.push(`<articulations><${mk.xml}/></articulations>`);
              if (mk.orn) notations.push(`<ornaments><${mk.orn}/></ornaments>`);
              if (mk.trem) notations.push(`<ornaments><tremolo type="single">${mk.trem}</tremolo></ornaments>`);
            }
            out.push('<note>' + (j > 0 ? '<chord/>' : '')
              + `<pitch><step>${STEPS[pt.step]}</step>${pt.alter ? `<alter>${pt.alter}</alter>` : ''}<octave>${pt.octave}</octave></pitch>`
              + `<duration>${it.dur}</duration>${it.tieStop ? '<tie type="stop"/>' : ''}${it.tieStart ? '<tie type="start"/>' : ''}`
              + `<voice>${voice}</voice><type>${type}</type>${dot ? '<dot/>' : ''}${parts.some(x => x.si === v.si && x.vi !== v.vi) ? `<stem>${v.vi === 0 ? 'up' : 'down'}</stem>` : ''}${staffTag}`
              + (notations.length ? `<notations>${notations.join('')}</notations>` : '') + '</note>');
          });
        });
        if (k < parts.length - 1) out.push(`<backup><duration>${score.barU}</duration></backup>`);
      });
      if (b === score.nBars - 1) out.push('<barline location="right"><bar-style>light-heavy</bar-style></barline>');
      out.push('</measure>');
    }
    out.push('</part>');
  });
  out.push('</score-partwise>');
  return out.join('\n');
}


