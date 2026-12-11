// 3.29.27 : courbes d'enveloppe de l'auteur (Decent attackCurve/decayCurve/releaseCurve)
import test from 'node:test';
import assert from 'node:assert/strict';
import { curveShape, heldEnvelopeAt } from '../app/src/main/assets/www/js/mapped-envelope.js';

test('forme des courbes : droite à 0, rapide ou lente selon le signe', () => {
  assert.equal(curveShape(.5, 0, false), .5);
  assert.ok(curveShape(.25, -100, false) > .5, 'attaque logarithmique : monte vite');
  assert.ok(curveShape(.25, 100, false) < .05, 'attaque exponentielle : départ lent');
  assert.ok(curveShape(.25, 100, true) > .5, 'déclin exponentiel : chute rapide');
  for (const c of [-100, -30, 0, 40, 100]) { assert.equal(curveShape(0, c, true), 0); assert.equal(curveShape(1, c, false), 1); }
});

test('enveloppe tenue : attaque et déclin courbés, mêmes points de départ et d’arrivée', () => {
  const base = { delay: 0, attack: 1, hold: 0, decay: 1, sustain: .5 };
  const curved = { ...base, curves: [-100, 100, 0] };
  assert.equal(heldEnvelopeAt(curved, 1), 1);
  assert.equal(heldEnvelopeAt(curved, 2.5), .5);
  assert.ok(heldEnvelopeAt(curved, .25) > heldEnvelopeAt(base, .25) + .3);
  assert.ok(heldEnvelopeAt(curved, 1.25) < heldEnvelopeAt(base, 1.25) - .1);
});


