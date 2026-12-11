// 3.26.30 : historique d'annulation visible. Chaque étape est décrite en comparant le projet avant / après
// (notes, pistes, effets, mixage, tempo…) : aucune étiquette à écrire à chaque modification. Toucher une étape
// ramène le projet juste après elle (les étapes suivantes deviennent « rétablissables »).
import { h, sheet, haptic, toast } from '../ui.js';
import { historySteps, travel } from '../state.js';

const count = t => (t.clips || []).reduce((n, c) => n + (c.notes?.length || 0), 0);
const js = x => JSON.stringify(x ?? null);
export function describeStep(beforeText, afterText) {
  let a, b; try { a = JSON.parse(beforeText); b = JSON.parse(afterText); } catch (_) { return 'Modification'; }
  const out = [], sa = a.song || {}, sb = b.song || {};
  if (a.bpm !== b.bpm) out.push(`Tempo ${a.bpm} → ${b.bpm}`);
  if (a.keyId !== b.keyId) out.push(`Tonalité ${a.keyId || '?'} → ${b.keyId || '?'}`);
  if (js(sa.tempo) !== js(sb.tempo)) out.push('Courbe de tempo');
  if (sa.meter !== sb.meter) out.push(`Mesure ${sa.meter || '4/4'} → ${sb.meter || '4/4'}`);
  const ta = new Map((sa.tracks || []).map(t => [t.id, t])), tb = new Map((sb.tracks || []).map(t => [t.id, t]));
  for (const [id, t] of tb) if (!ta.has(id)) out.push(`Piste ajoutée : ${t.name}`);
  for (const [id, t] of ta) if (!tb.has(id)) out.push(`Piste supprimée : ${t.name}`);
  for (const [id, y] of tb) {
    const x = ta.get(id); if (!x) continue;
    const parts = [], dn = count(y) - count(x);
    if (dn) parts.push(`${dn > 0 ? '+' : ''}${dn} note${Math.abs(dn) > 1 ? 's' : ''}`);
    else if (js(x.clips) !== js(y.clips)) parts.push((x.clips || []).length !== (y.clips || []).length ? 'clips' : 'notes modifiées');
    if (x.name !== y.name) parts.push(`renommée « ${y.name} »`);
    if (x.inst !== y.inst || x.variant !== y.variant) parts.push('instrument');
    if (js(x.fx) !== js(y.fx)) parts.push('effets');
    if (js(x.tone) !== js(y.tone) || x.preset !== y.preset) parts.push('son / ambiance');
    if (x.vol !== y.vol || x.pan !== y.pan) parts.push('volume / panoramique');
    if (x.mute !== y.mute || x.solo !== y.solo) parts.push(y.mute ? 'muette' : y.solo ? 'solo' : 'muet / solo');
    if (js(x.auto) !== js(y.auto)) parts.push('automation');
    if (js(x.instCtl) !== js(y.instCtl)) parts.push('réglages de l’instrument');
    if (parts.length) out.push(`${y.name} : ${parts.join(', ')}`);
  }
  if (js(sa.chords) !== js(sb.chords)) out.push('Accords');
  if (js(sa.sections) !== js(sb.sections)) out.push('Sections');
  if (js(sa.masterFx) !== js(sb.masterFx) || js(sa.mastering) !== js(sb.mastering)) out.push('Master / mastering');
  if (js(sa.sendRoom) !== js(sb.sendRoom)) out.push('Salle partagée');
  if (js(a.fx) !== js(b.fx)) out.push('Console d’effets');
  if (sa.bars !== sb.bars) out.push(`Longueur ${sa.bars} → ${sb.bars} mesures`);
  if (js(sa.loop) !== js(sb.loop)) out.push('Boucle');
  if (!out.length) out.push('Réglage');
  return out.length > 3 ? out.slice(0, 3).join(' · ') + ` · +${out.length - 3}` : out.join(' · ');
}
const when = at => { if (!at) return ''; const s = Math.round((Date.now() - at) / 1000); return s < 60 ? `il y a ${s} s` : s < 3600 ? `il y a ${Math.round(s / 60)} min` : new Date(at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); };

export function openHistory() {
  sheet('Historique', body => {
    const draw = () => {
      body.innerHTML = '';
      const { done, undone } = historySteps(30);
      if (!done.length && !undone.length) { body.append(h('p', { class: 'sheet-text' }, 'Rien à annuler pour l’instant.')); return; }
      body.append(h('p', { class: 'fine' }, 'Touche une étape pour revenir juste après elle. Les étapes plus récentes restent rétablissables tant que tu ne modifies rien.'));
      // étapes annulées : de la plus lointaine à la prochaine à rétablir
      undone.slice().reverse().forEach((st, i, arr) => body.append(h('button', { class: 'hist-step undone', onclick: () => { haptic('tap'); travel(-(arr.length - i)); toast('Rétabli'); draw(); } },
        h('span', {}, describeStep(st.before, st.after)), h('small', {}, 'annulée'))));
      body.append(h('div', { class: 'hist-now' }, 'Maintenant'));
      done.forEach((st, i) => body.append(h('button', { class: 'hist-step', onclick: () => { if (!i) return; haptic('tap'); travel(i); toast(`${i} étape${i > 1 ? 's' : ''} annulée${i > 1 ? 's' : ''}`); draw(); } },
        h('span', {}, describeStep(st.before, st.after)), h('small', {}, i ? when(st.at) : 'dernière'))));
      if (done.length) body.append(h('button', { class: 'btn small ghost', onclick: () => { haptic('tap'); const n = travel(done.length); toast(`${n} étape${n > 1 ? 's' : ''} annulée${n > 1 ? 's' : ''}`); draw(); } }, 'Revenir avant tout ce qui est listé'));
    };
    draw();
  });
}


