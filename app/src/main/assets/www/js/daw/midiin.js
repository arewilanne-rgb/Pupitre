// Entrée MIDI : claviers USB ou Bluetooth via le pont Android (MidiManager), ou Web MIDI dans un navigateur.
// Les écrans s'abonnent avec onMidi(fn) ; fn reçoit { type: 'on' | 'off' | 'cc', note, vel, cc, val }.
import { toast } from '../ui.js';

const listeners = new Set();
const devices = new Set();
let started = false;

function dispatch(st, d1, d2) {
  const type = st & 0xf0;
  let msg = null;
  if (type === 0x90 && d2 > 0) msg = { type: 'on', note: d1, vel: d2 / 127 };
  else if (type === 0x80 || (type === 0x90 && d2 === 0)) msg = { type: 'off', note: d1 };
  else if (type === 0xb0) msg = { type: 'cc', cc: d1, val: d2 / 127 };
  if(type===0xd0)msg={type:'pressure',val:d1/127};
  if (!msg) return;
  msg.channel = st & 15;
  listeners.forEach(fn => { try { fn(msg); } catch (e) { /* un écran fermé */ } });
}

export function startMidiInput() {
  if (started) return;
  started = true;
  window.pupitreMidi = (st, d1, d2) => dispatch(st, d1, d2);
  window.pupitreMidiDevice = (evt, name) => {
    if (evt === 'added') { devices.add(name); toast(`Clavier MIDI connecté : ${name}`, 'gold'); }
    else { devices.delete(name); listeners.forEach(fn => fn({type:'panic'})); toast(`Clavier MIDI débranché : ${name}`); }
    document.dispatchEvent(new CustomEvent('midi-devices'));
  };
  // navigateur de bureau (tests, Chromebook) : Web MIDI
  if (!window.AndroidBridge && navigator.requestMIDIAccess) {
    navigator.requestMIDIAccess().then(access => {
      const bind = () => {
        devices.clear();
        listeners.forEach(fn => fn({type:'panic'}));
        access.inputs.forEach(input => {
          input.onmidimessage = e => { const [a, b = 0, c = 0] = e.data; if (a < 0xf0) dispatch(a, b, c); };
          devices.add(input.name || 'Clavier MIDI');
        });
        document.dispatchEvent(new CustomEvent('midi-devices'));
      };
      bind();
      access.onstatechange = bind;
    }).catch(() => { /* pas d'accès MIDI */ });
  }
}

export function onMidi(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function midiDevices() {
  if (window.AndroidBridge && window.AndroidBridge.midiCount && !devices.size) {
    try { const n = window.AndroidBridge.midiCount(); if (n > 0) return [`${n} clavier${n > 1 ? 's' : ''}`]; } catch (e) { /* ok */ }
  }
  return [...devices];
}


