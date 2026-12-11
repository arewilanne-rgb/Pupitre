// 3.26.30 : assistant d'orchestration « anti-boue ». Lit les notes (pas le son) : qui joue dans quel registre, où les
// tenues s'entassent dans le bas-médium (≈ 130–400 Hz, Do3–Sol4 : la zone qui rend un mélange « boueux »), les
// intervalles serrés dans le grave, la mélodie couverte par d'autres pistes, les notes hors tessiture.
// Chaque remarque peut proposer une correction simple (octave sur quelques mesures, notes repliées), annulable.
import { inst } from '../instruments.js';
import { noteName } from '../theory.js';
import { BEATS_PER_BAR } from './song.js';
import { guessRoles } from './automix.js';

export const MUD = [48, 67];            // Do3 – Sol4
const LOW = 48;                          // sous Do3 : les intervalles serrés sonnent sourds
const WIN_BARS = 2;
const nm = m => noteName(m, null, true);

function notesOf(t) {
  const out = [];
  for (const c of t.clips || []) if (!c.audio) for (const n of c.notes || []) if (n.t < c.len) out.push({ m: n.m, a: c.start + n.t, b: c.start + Math.min(c.len, n.t + n.d), clip: c.id });
  return out.sort((x, y) => x.a - y.a);
}
const cover = (ns, from, to, lo, hi) => { let s = 0; for (const n of ns) { if (n.m < lo || n.m > hi || n.b <= from || n.a >= to) continue; s += Math.min(to, n.b) - Math.max(from, n.a); } return s / (to - from); };
const median = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const pct = (a, k) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * k))]; };
const barsTxt = (from, to) => { const B = BEATS_PER_BAR, a = Math.floor(from / B) + 1, b = Math.ceil(to / B); return a === b ? `mesure ${a}` : `mesures ${a} à ${b}`; };

export function orchestraCheck(song) {
  const B = BEATS_PER_BAR, roles = guessRoles(song), tracks = [], issues = [];
  const add = (level, track, text, fix = null) => issues.push({ level, track: track?.id || null, trackName: track?.name || 'Morceau', text, fix });
  for (const t of song.tracks || []) {
    if (t.type === 'audio' || t.mute || t.prepared) continue;
    const ns = notesOf(t); if (!ns.length) continue;
    const role = roles[t.id]; if (role === 'rhythm') continue;
    const I = inst(t.inst) || {}, ms = ns.map(n => n.m);
    tracks.push({ t, I, ns, role, low: pct(ms, .05), high: pct(ms, .95), med: median(ms), min: Math.min(...ms), max: Math.max(...ms) });
  }
  // 1. tessiture
  for (const x of tracks) {
    const r = x.I.range, c = x.I.comfort; if (!r) continue;
    const out = x.ns.filter(n => n.m < r[0] || n.m > r[1]);
    if (out.length) add('conflit', x.t, `${out.length} note${out.length > 1 ? 's' : ''} impossible${out.length > 1 ? 's' : ''} pour ${x.I.nom || 'cet instrument'} (tessiture ${nm(r[0])}–${nm(r[1])}).`, { kind: 'fold', track: x.t.id, lo: r[0], hi: r[1], label: 'Replier dans la tessiture' });
    else if (c) { const tense = x.ns.filter(n => n.m < c[0] || n.m > c[1]).length; if (tense / x.ns.length > .25) add('info', x.t, `${Math.round(tense / x.ns.length * 100)} % des notes hors de la zone où ${x.I.nom || 'l’instrument'} sonne le mieux (${nm(c[0])}–${nm(c[1])}) : son tendu ou faible.`); }
  }
  const end = Math.max(B, ...tracks.flatMap(x => x.ns.map(n => n.b)));
  const W = WIN_BARS * B, lead = tracks.find(x => x.role === 'lead');
  // 2. bas-médium encombré : ≥ 4 pistes tenues dans Do3–Sol4 sur la même fenêtre de 2 mesures
  let run = null;
  const flush = () => { if (!run) return; const names = run.ids.map(id => tracks.find(x => x.t.id === id)).filter(Boolean);
    // à déplacer : une piste d'harmonie qui peut monter d'une octave (sinon descendre), jamais la mélodie ni la basse
    const movable = names.filter(x => x.role === 'harmony' || x.role === 'counter').map(x => { const r = x.I.range || [0, 127], up = x.max + 12 <= r[1], down = x.min - 12 >= r[0] && x.med >= 55; return { x, shift: up ? 12 : down ? -12 : 0 }; }).filter(o => o.shift).sort((a, b) => Math.abs(a.x.med - 58) - Math.abs(b.x.med - 58))[0];
    add('boue', null, `${names.length} pistes tiennent des notes entre ${nm(MUD[0])} et ${nm(MUD[1])} (${barsTxt(run.from, run.to)}) : ${names.map(x => x.t.name).join(', ')}. C’est la zone qui rend un mélange boueux.` + (movable ? ` Déplace ${movable.x.t.name} d’une octave ${movable.shift > 0 ? 'au-dessus' : 'en dessous'}, ou allège-la.` : ' Allège une des tenues ou écarte les accords.'),
      movable ? { kind: 'octave', track: movable.x.t.id, from: run.from, to: run.to, shift: movable.shift, label: `${movable.x.t.name} : ${movable.shift > 0 ? '+' : '−'}1 octave (${barsTxt(run.from, run.to)})` } : null);
    run = null; };
  for (let from = 0; from < end; from += W) {
    const ids = tracks.filter(x => x.role !== 'bass' && cover(x.ns, from, from + W, MUD[0], MUD[1]) >= .35).map(x => x.t.id);
    if (ids.length >= 4) { if (run && run.ids.join() === ids.join() && run.to === from) run.to = from + W; else { flush(); run = { from, to: from + W, ids }; } } else flush();
  }
  flush();
  // 3. intervalles serrés dans le grave (tierces, secondes sous Do3)
  const lows = tracks.flatMap(x => x.ns.filter(n => n.m < LOW).map(n => ({ ...n, tr: x }))).sort((a, b) => a.a - b.a), seen = new Set();
  for (let i = 0; i < lows.length && seen.size < 3; i++) for (let j = i + 1; j < lows.length && lows[j].a < lows[i].b; j++) {
    const d = Math.abs(lows[j].m - lows[i].m) % 12, bar = Math.floor(lows[j].a / B) + 1;
    if (d >= 1 && d <= 4 && Math.abs(lows[j].m - lows[i].m) < 12 && !seen.has(bar)) { seen.add(bar); const lo = Math.min(lows[i].m, lows[j].m), hi = Math.max(lows[i].m, lows[j].m);
      add('attention', lows[j].tr.t, `Intervalle serré dans le grave mesure ${bar} : ${nm(lo)} et ${nm(hi)} (${lows[i].tr.t.name}${lows[i].tr !== lows[j].tr ? ' et ' + lows[j].tr.t.name : ''}). Sous ${nm(LOW)}, préfère l’octave ou la quinte : le reste sonne sourd.`); }
  }
  // 4. mélodie couverte : une autre piste (hors basse) tient dans le même registre que la mélodie
  if (lead) {
    const lo = lead.med - 5, hi = lead.med + 5;
    for (const x of tracks) {
      if (x === lead || x.role === 'bass') continue;
      let hit = null;
      for (let from = 0; from < end; from += W) { const mine = cover(lead.ns, from, from + W, 0, 127), theirs = cover(x.ns, from, from + W, lo, hi); if (mine > .3 && theirs > .5) { if (hit && hit.to === from) hit.to = from + W; else if (!hit) hit = { from, to: from + W }; } }
      if (!hit) continue;
      const r = x.I.range || [0, 127], shift = x.med <= lead.med && x.min - 12 >= r[0] ? -12 : x.max + 12 <= r[1] ? 12 : 0;
      add('attention', x.t, `${x.t.name} joue dans le registre de la mélodie (${lead.t.name}, autour de ${nm(lead.med)}) ${barsTxt(hit.from, hit.to)} : elle la couvre.`, shift ? { kind: 'octave', track: x.t.id, from: hit.from, to: hit.to, shift, label: `${x.t.name} : ${shift > 0 ? '+' : '−'}1 octave (${barsTxt(hit.from, hit.to)})` } : null);
    }
    // 5. doublure conseillée : une mélodie seule dans un morceau fourni
    const doubled = tracks.some(x => x !== lead && x.ns.some(n => lead.ns.some(l => Math.abs(l.a - n.a) < .05 && (l.m - n.m) % 12 === 0)));
    if (!doubled && tracks.length >= 4) {
      const idea = lead.med >= 72 ? 'flûte ou violons II à l’octave inférieure' : lead.med >= 60 ? 'cors ou violoncelles à l’octave inférieure' : 'violons à l’octave supérieure';
      add('info', lead.t, `La mélodie (${lead.t.name}) n’est doublée par personne : dans les passages forts, double-la (${idea}) pour qu’elle porte au-dessus de l’orchestre. Outil « Doubler » de la piste.`);
    }
  }
  return { issues, map: tracks.map(x => ({ id: x.t.id, name: x.t.name, fam: x.I.fam || null, role: x.role, low: x.low, high: x.high, med: x.med, min: x.min, max: x.max })) };
}

export function applyOrchestraFix(project, fix) {
  const t = project.song.tracks.find(x => x.id === fix.track); if (!t) return 0;
  let n = 0;
  for (const c of t.clips || []) for (const note of c.notes || []) {
    if (fix.kind === 'octave') { const a = c.start + note.t; if (a >= fix.from && a < fix.to) { note.m = Math.max(0, Math.min(127, note.m + fix.shift)); n++; } }
    else if (fix.kind === 'fold') { const m0 = note.m; while (note.m < fix.lo) note.m += 12; while (note.m > fix.hi) note.m -= 12; if (note.m !== m0) n++; }
  }
  return n;
}


