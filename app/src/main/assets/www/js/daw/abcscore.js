// Partition → texte ABC (affiché par abcjs). Une portée par piste (deux pour piano et harpe), deux voix au plus par portée.
import { keySigAlter, ART_MARKS, ART_RETURN } from './score.js';

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const esc = t => String(t).replace(/["\\]/g, ' ').replace(/[\r\n]/g, ' ');

function pitchToken(p, state) {
  // altération écrite seulement si elle diffère de ce qui est en vigueur dans la mesure
  const k = p.step + ':' + p.octave;
  const current = k in state.acc ? state.acc[k] : keySigAlter(state.fifths, p.step);
  let accTxt = '';
  if (p.alter !== current) { accTxt = p.alter === 1 ? '^' : p.alter === -1 ? '_' : p.alter === 2 ? '^^' : p.alter === -2 ? '__' : '='; state.acc[k] = p.alter; }
  let letter = LETTERS[p.step], oct = '';
  if (p.octave >= 5) { letter = letter.toLowerCase(); oct = "'".repeat(p.octave - 5); }
  else oct = ','.repeat(Math.max(0, 4 - p.octave));
  return accTxt + letter + oct;
}
const lenTxt = d => (d === 1 ? '' : String(d));

function measureText(items, ctx, voiceIdx, barU, group, isFirstVoiceOfScore, extra) {
  const state = { acc: {}, fifths: ctx.fifths };
  let out = '';
  if (!items.length) return voiceIdx === 0 ? 'z' + barU : 'x' + barU;
  if (voiceIdx > 0 && items.every(it => it.rest)) return 'x' + barU;
  // mesure entière de silence dans la voix 1
  if (items.length === 1 && items[0].rest && items[0].dur === barU) return (extra || '') + 'z' + barU;
  out += extra || '';
  items.forEach((it, i) => {
    if (i > 0 && it.start % group === 0) out += ' '; // ligature par temps
    if (it.rest) { out += (voiceIdx > 0 ? 'x' : 'z') + lenTxt(it.dur); return; }
    let deco = '';
    if (!it.tieStop) {
      const a = it.art || '';
      const mk = ART_MARKS[a];
      // mots (pizz., arco…) seulement quand le mode de jeu change
      if (a !== ctx.lastArt[voiceIdx]) {
        const prev = ctx.lastArt[voiceIdx];
        if (mk && mk.words) deco += `"^${esc(mk.words)}"`;
        else if (!a && prev && ART_RETURN[prev]) deco += `"^${ART_RETURN[prev]}"`;
        ctx.lastArt[voiceIdx] = a;
      }
      if (mk && mk.abc) deco += mk.abc;
      if (it.dyn && voiceIdx === 0) deco += `!${it.dyn}!`;
    }
    const ps = it.pitches.map(p => pitchToken(p, state));
    const body = ps.length > 1 ? `[${ps.join('')}]` : ps[0];
    out += deco + body + lenTxt(it.dur) + (it.tieStart ? '-' : '');
  });
  void isFirstVoiceOfScore;
  return out;
}

const CLEF = { treble: 'treble', bass: 'bass', alto: 'alto', perc: 'perc' };

// opts : { measuresPerLine, fromBar (numéro affiché de la première mesure) }
export function scoreToAbc(score, opts = {}) {
  const per = Math.max(1, opts.measuresPerLine || 4);
  const m = score.meter;
  const group = m.pulse === 1.5 ? 6 : 4;
  const lines = [];
  lines.push('X:1', `T:${esc(score.title)}`, `M:${m.num}/${m.den}`, 'L:1/16');
  const t0 = score.tempos.find(t => t.bpm && t.bar === score.fromBar);
  if (t0) lines.push(`Q:1/4=${t0.bpm}`);
  lines.push('%%barnumbers 1', `%%measurenb ${score.fromBar + 1}`, '%%stretchlast 1');
  // voix : une ou deux par portée
  const voices = [];
  score.parts.forEach((p, pi) => p.staves.forEach((st, si) => {
    const nv = Math.max(1, ...st.measures.map(x => x.voices.length));
    for (let v = 0; v < nv; v++) voices.push({ id: `P${pi}S${si}V${v}`, part: p, pi, si, v, staff: st, nv, label: si === 0 && v === 0 }); 
  }));
  // %%score : parenthèses = même portée, accolades = piano / harpe
  const groups = score.parts.map((p, pi) => {
    const st = p.staves.map((s, si) => '(' + voices.filter(x => x.pi === pi && x.si === si).map(x => x.id).join(' ') + ')');
    return st.length > 1 ? '{' + st.join(' ') + '}' : st[0];
  });
  lines.push(`%%score [${groups.join(' ')}]`);
  voices.forEach(x => {
    const name = x.label ? ` name="${esc(x.part.name)}" snm="${esc(x.part.short)}"` : '';
    lines.push(`V:${x.id} clef=${CLEF[x.staff.clef] || 'treble'}${name}${x.v === 1 ? ' stem=down' : x.nv > 1 ? ' stem=up' : ''}`);
  });
  lines.push(`K:${score.key.id}`);
  const ctx = { fifths: score.fifths };
  const lastArt = new Map();
  for (let b0 = 0; b0 < score.nBars; b0 += per) {
    const b1 = Math.min(score.nBars, b0 + per);
    voices.forEach((x, vi) => {
      if (!lastArt.has(x.id)) lastArt.set(x.id, ['', '']);
      const c = { fifths: ctx.fifths, lastArt: lastArt.get(x.id) };
      const parts = [];
      for (let b = b0; b < b1; b++) {
        const meas = x.staff.measures[b];
        const items = (meas.voices[x.v] || []);
        let extra = '';
        if (vi === 0) {
          // tempo et rit./accel. au-dessus de la première portée
          score.tempos.filter(t => t.bar === score.fromBar + b).forEach(t => {
            if (t.text) extra += `"^${t.text}"`;
            else if (t.bpm && b > 0) extra += `[Q:1/4=${t.bpm}]`;
          });
        }
        parts.push(measureText(items, c, Math.min(1, x.v), score.barU, group, vi === 0, extra));
      }
      lines.push(`[V:${x.id}] ` + parts.join(' | ') + (b1 >= score.nBars ? ' |]' : ' |'));
    });
  }
  return lines.join('\n');
}


