// 3.26.26 : choix de la salle partagée du morceau (envois de réverbération des pistes : réglages fins, Ambiances sans
// salle propre, pistes regroupées par « Vérifier les effets »). Une seule réverbération Studio pour tout l'orchestre.
import { h, sheet, haptic, toast } from '../ui.js';
import { state, update } from '../state.js';
import { effectPresets } from '../fx-presets.js';
import { ensureAudio } from '../audio.js';
import { prepareStudioReverb } from '../fx-studio.js';

export const sendRoomLabel = song => song?.sendRoom ? (song.sendRoom.name || 'Studio') : 'D’origine';

export function openSendRoom(onDone = () => {}) {
  sheet('Salle partagée', body => {
    const draw = () => {
      body.innerHTML = '';
      const cur = state.project.song.sendRoom, users = (state.project.song.tracks || []).filter(t => (t.tone?.rev || 0) > 0.02).length;
      body.append(h('p', { class: 'fine' }, 'Toutes les pistes qui envoient de la réverbération (réglages fins, Ambiances sans salle à elles) partagent cette salle : un seul calcul pour tout l’orchestre, et des instruments qui sonnent dans la même pièce. ' + (users ? `${users} piste${users > 1 ? 's' : ''} y envoie${users > 1 ? 'nt' : ''} déjà du son.` : 'Aucune piste n’y envoie encore de son : monte « Réverbération » dans les réglages fins d’une piste.')));
      const pick = (room, label) => async () => {
        haptic('select');
        if (room) { try { await prepareStudioReverb(ensureAudio(), room.params); } catch (_) { /* calculée à la volée */ } }
        update(pr => { pr.song.sendRoom = room; });
        toast('Salle partagée : ' + label); draw(); onDone();
      };
      body.append(h('button', { class: 'btn small' + (!cur ? ' primary' : ''), onclick: pick(null, 'd’origine') }, 'D’origine (salle légère, 3 s)'));
      for (const p of effectPresets('spaceverb').filter(x => x.id !== 'default' && !x.byInstrument)) { // salle partagée : liste inchangée (les réglages par instrument restent sur les pistes)
        const { mix, ...params } = p.params, sel = cur && cur.preset === p.id;
        body.append(h('button', { class: 'btn small' + (sel ? ' primary' : ' ghost'), onclick: pick({ preset: p.id, name: p.name, params }, p.name) }, p.name));
      }
      if (cur && !cur.preset) body.append(h('p', { class: 'fine' }, 'Salle actuelle : ' + (cur.name || 'personnalisée') + ' (reprise d’une réverbération de piste).'));
    };
    draw();
  });
}


