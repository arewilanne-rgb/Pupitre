import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseLatencyHint, KEYBOARD_BUFFER_S, isStableHint, transportStartLead} from '../app/src/main/assets/www/js/output-buffer.js';
test('3.29.5: the keyboard no longer changes the output buffer; explicit modes keep their meaning', () => {
  for (const route of ['speaker','wired','bluetooth','unknown']) {
    assert.equal(chooseLatencyHint({android:true,keyboard:true,route}), chooseLatencyHint({android:true,keyboard:false,route}));
    assert.equal(chooseLatencyHint({android:true,keyboard:true,route,mode:'stable'}), .17);
    assert.equal(chooseLatencyHint({android:true,keyboard:true,route,mode:'rapide'}), 'interactive');
  }
  assert.equal(chooseLatencyHint({android:true,route:'speaker'}), .1);
  assert.equal(chooseLatencyHint({android:true,route:'bluetooth'}), .17);
  assert.equal(isStableHint(KEYBOARD_BUFFER_S), false);
});
test('song startup stays ahead of two large output buffers; live profile keeps its shorter startup', () => {
  assert.equal(transportStartLead(.032, .032), .1);
  for (const buffer of [.1, .17, .22]) assert.ok(transportStartLead(buffer, buffer) > buffer * 2);
  assert.equal(transportStartLead('interactive', .004), .1);
});


