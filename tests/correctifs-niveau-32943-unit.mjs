// Cahier « niveau, dynamique et relief sonore » : correctifs des lots 1 à 5 (partie moteur testable sous Node).
import test from 'node:test';
import assert from 'node:assert/strict';
import { autoMakeupGainDb, MAKEUP_MAX_DB, sanitizeBankConf } from '../app/src/main/assets/www/js/bank-config.js';
import { velocityCurveGain, DYNAMIC_RANGE_DB, VELOCITY_GAMMA } from '../app/src/main/assets/www/js/bank-expression.js';
import { velocityCutoffHz, velocityAttackSec, VELOCITY_FMIN_HZ, VELOCITY_FMAX_HZ } from '../app/src/main/assets/www/js/mapped-extra-filters.js';
import { parseSfz } from '../app/src/main/assets/www/js/sfz.js';
import { effectPresets, wantsPresenceRelief, presenceReliefFx } from '../app/src/main/assets/www/js/fx-presets.js';

const db = g => 20 * Math.log10(g);

test('lot 1 : autoMakeupGainDb remonte sans jamais atténuer, borné à +14 dB, plafonné par les crêtes', () => {
  assert.equal(autoMakeupGainDb(-31, -20), 14); // cible −16 : +15 demandés, bornés à +14
  assert.equal(autoMakeupGainDb(-30, -14), 13); // +14 demandés, plafond des crêtes : −1 − (−14) = +13
  assert.equal(autoMakeupGainDb(-18, -20), 2); // cible −16 : +2
  assert.equal(autoMakeupGainDb(-10, -20), 0); // banque déjà au niveau : jamais d'atténuation
  assert.equal(autoMakeupGainDb(-30, 0), 0); // crêtes déjà à 0 dBFS : aucun gain
  assert.equal(autoMakeupGainDb(-30, -3), 2); // plafond anti-écrêtage : −1 − (−3) = +2
  assert.equal(autoMakeupGainDb(NaN, -20), 0);
  assert.ok(MAKEUP_MAX_DB === 14);
});

test('lot 1 : le rattrapage est un réglage de banque validé (amakeup 0…+14 dB)', () => {
  assert.equal(sanitizeBankConf({ a: { amakeup: 7.5 } }).a.amakeup, 7.5);
  assert.equal(sanitizeBankConf({ a: { amakeup: 40 } }).a.amakeup, 14);
  assert.equal(sanitizeBankConf({ a: { amakeup: -3 } }).a?.amakeup, undefined);
  assert.equal(sanitizeBankConf({ a: { amakeup: 0.02 } }).a?.amakeup, undefined);
});

test('lot 2 : courbe de vélocité 34 dB, gamma 0,75 — repères 30 / 80 / 120', () => {
  assert.equal(DYNAMIC_RANGE_DB, 34); assert.equal(VELOCITY_GAMMA, 0.75);
  const g = v => db(velocityCurveGain(v / 127));
  assert.ok(Math.abs(g(30) - (34 * (Math.pow(30 / 127, .75) - 1))) < 1e-9);
  assert.ok(Math.abs(g(30) - (-22.5)) < 1.2, 'vel 30 → ≈ −22 dB, reçu ' + g(30).toFixed(1));
  assert.ok(Math.abs(g(80) - (-9)) < 2, 'vel 80 → ≈ −9 dB, reçu ' + g(80).toFixed(1));
  assert.ok(Math.abs(g(120) - (-1.3)) < 1, 'vel 120 → ≈ −1,3 dB, reçu ' + g(120).toFixed(1));
  assert.ok(Math.abs(db(velocityCurveGain(1))) < 1e-9);
  assert.ok(Math.abs(db(velocityCurveGain(0.001)) - 34 * (Math.pow(0.001, .75) - 1)) < 1e-9);
});

test('lot 3 : coupure du filtre de toucher — 850 Hz au silence, 16,5 kHz à pleine vélocité, croissante', () => {
  assert.equal(VELOCITY_FMIN_HZ, 850); assert.equal(VELOCITY_FMAX_HZ, 16500);
  assert.ok(Math.abs(velocityCutoffHz(0) - 850) < 1e-9);
  assert.ok(Math.abs(velocityCutoffHz(1) - 16500) < 1e-9);
  let prev = 0;
  for (let v = 0; v <= 1.0001; v += 0.05) { const hz = velocityCutoffHz(v); assert.ok(hz > prev); assert.ok(hz >= 850 && hz <= 16500); prev = hz; }
  assert.ok(Math.abs(velocityCutoffHz(.5, 450, 8000) - 450 * Math.pow(8000 / 450, Math.pow(.5, 1.2))) < 1e-9);
});

test('lot 3 : attaque feutrée aux faibles vélocités (+27 ms au plus), intacte au fort et sur les percussions', () => {
  assert.equal(velocityAttackSec(.02, 1), .02);
  assert.equal(velocityAttackSec(.02, .45), .02);
  assert.ok(Math.abs(velocityAttackSec(.02, .2) - (.02 + .25 * .06)) < 1e-9);
  assert.ok(Math.abs(velocityAttackSec(0, 0) - .027) < 1e-9);
  assert.equal(velocityAttackSec(.02, 0, true), .02);
});

test('lot 4 : les volumes SFZ des étages s’additionnent et la somme reste bornée à +18 dB', () => {
  const r = parseSfz('<global> volume=-6\n<master> volume=-4\n<group> volume=-2\n<region> sample=a.wav volume=-3\n<region> sample=b.wav');
  assert.equal(r.regions[0].volume, -15);
  assert.equal(r.regions[1].volume, -12);
  const loud = parseSfz('<group> volume=10\n<region> sample=a.wav volume=12').regions[0];
  assert.equal(loud.volume, 18);
  // une région qui réécrit le volume du groupe ne l'additionne pas deux fois
  const own = parseSfz('<group> volume=-6\n<region> sample=a.wav').regions[0];
  assert.equal(own.volume, -6);
});

test('lot 4 : CC1/CC11 à mi-course explicite partent de 110/127 quand ils dosent le volume ; les autres CC inchangés', () => {
  const r = parseSfz('<control> set_cc1=64 set_cc7=64\n<region> sample=a.wav volume_oncc1=-24 amplitude_oncc7=50');
  const c1 = r.controls.find(c => c.cc === 1), c7 = r.controls.find(c => c.cc === 7);
  assert.ok(Math.abs(c1.d - 110 / 127) < 1e-9);
  assert.ok(Math.abs(c7.d - 64 / 127) < 1e-9);
  const none = parseSfz('<control> set_cc1=64\n<region> sample=a.wav locc1=0 hicc1=127').controls;
  assert.ok(Math.abs(none.find(c => c.cc === 1).d - 64 / 127) < 1e-9);
  const low = parseSfz('<control> set_cc1=10\n<region> sample=a.wav volume_oncc1=-24').controls;
  assert.ok(Math.abs(low.find(c => c.cc === 1).d - 10 / 127) < 1e-9);
});

test('lot 5 : profil « Relief & Présence » proposé et posé d’office sur les banques acoustiques de base', () => {
  const relief = effectPresets('peq').find(p => p.id === 'relief');
  assert.ok(relief, 'préréglage peq « relief » absent');
  for (const [k, v] of Object.entries({ f1: 220, g1: 1.5, q1: .9, f2: 480, g2: -1.2, q2: 1.4, f3: 3500, g3: 2.2, q3: 1.1 })) assert.equal(relief.params[k], v);
  assert.deepEqual(presenceReliefFx(), [{ id: 'ip_relief', type: 'peq', on: true, params: { f1: 220, g1: 1.5, q1: .9, f2: 480, g2: -1.2, q2: 1.4, f3: 3500, g3: 2.2, q3: 1.1 } }]);
  assert.equal(wantsPresenceRelief({ fam: 'cordes' }), true);
  assert.equal(wantsPresenceRelief({ fam: 'claviers' }), true);
  assert.equal(wantsPresenceRelief({ fam: 'cordes', pack: 'x' }), false);
  assert.equal(wantsPresenceRelief({ fam: 'percu' }), false);
  assert.equal(wantsPresenceRelief(null), false);
});
