// 3.29.39 : feuilles de route code_7 et code_8, parties testables hors navigateur.
import test from 'node:test';
import assert from 'node:assert';
import { mapProgression, getKey, freeChordId } from '../app/src/main/assets/www/js/theory.js';
import { sourceCrossfade } from '../app/src/main/assets/www/js/source-crossfade.js';
import fs from 'node:fs';
import vm from 'node:vm';

test('accords libres : suivent la tonique, même mode ou non', () => {
  const C = getKey('C'), G = getKey('G'), Am = getKey('Am') || getKey('A-') ;
  assert.deepEqual(mapProgression([freeChordId(0, 'maj'), freeChordId(5, 'min7')], C, G), ['x:7:maj', 'x:0:min7']);
  const toMinor = mapProgression([freeChordId(2, 'sus4')], C, Am);
  assert.equal(toMinor[0], 'x:11:sus4', 'C → La mineur : +9 demi-tons');
  assert.deepEqual(mapProgression(['x:abc'], C, G), ['x:abc'], 'identifiant libre illisible laissé tel quel');
});
test('fondu croisé continu autour d’une corrélation nulle, linéaire en opposition de phase', () => {
  const mid = x => x.incoming[32] + x.outgoing[32];
  assert.ok(Math.abs(20 * Math.log10(mid(sourceCrossfade(.01)) / mid(sourceCrossfade(-.01)))) < .05);
  const opp = sourceCrossfade(-1); for (let i = 0; i < 64; i++) assert.ok(Math.abs(opp.incoming[i] + opp.outgoing[i] - 1) < 1e-6);
});
test('compléments WebView ancienne : findLast, at, structuredClone posés seulement s’ils manquent', () => {
  const src = fs.readFileSync(new URL('../app/src/main/assets/www/js/compat.js', import.meta.url), 'utf8');
  const g = vm.createContext({ Object, Array, Int8Array, Float32Array, String, Math, JSON });
  vm.runInContext('delete Array.prototype.findLast; delete Array.prototype.at; delete String.prototype.at; var globalThis = this;', g);
  vm.runInContext(src, g);
  assert.equal(vm.runInContext('[1,2,3,4].findLast(x => x % 2)', g), 3);
  assert.equal(vm.runInContext('[5,6].at(-1) + "|" + "ab".at(-1) + "|" + new Float32Array([1,2]).findLastIndex(x => x > 0)', g), '6|b|1');
  assert.equal(vm.runInContext('JSON.stringify(structuredClone({a:[1,{b:2}]}))', g), '{"a":[1,{"b":2}]}');
});


