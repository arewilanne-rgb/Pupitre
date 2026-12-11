// User choice, independent of bank-authored DSP and personal effect racks.
let enabled = true;
export const faithfulPlayback = () => enabled;
export function configurePlaybackFidelity(value = true) { enabled = value !== false; }
export const acousticFamily = kind => ['strings', 'winds', 'brass', 'choir'].includes(kind);


