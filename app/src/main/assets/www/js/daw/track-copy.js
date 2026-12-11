// Une copie de piste garde aussi les ambiances des sections et un gel dégélable.
import { uid } from './song.js';

export function duplicateTrack(song, trackId) {
  const index = song.tracks.findIndex(t => t.id === trackId);
  if (index < 0) return null;
  const source = song.tracks[index], copy = JSON.parse(JSON.stringify(source));
  copy.id = uid('t');
  copy.name = (source.name + ' (copie)').slice(0, 24);
  copy.clips.forEach(c => { c.id = uid('c'); });
  if (copy.freeze?.original) {
    copy.freeze.original.id = copy.id;
    copy.freeze.original.clips.forEach(c => { c.id = uid('c'); });
  }
  for (const section of song.sections || []) {
    if (section.amb && Object.prototype.hasOwnProperty.call(section.amb, trackId)) {
      section.amb[copy.id] = JSON.parse(JSON.stringify(section.amb[trackId]));
    }
  }
  song.tracks.splice(index + 1, 0, copy);
  return copy;
}


