// 3.29.26 : presets d'effets par instrument : valeurs dans les bornes, identifiants uniques, classement par piste.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EFFECTS } from '../app/src/main/assets/www/js/fxrack.js';
import { effectPresets, presetGroups, targetsOf, TARGETS } from '../app/src/main/assets/www/js/fx-presets.js';
import { inst, INSTRUMENTS } from '../app/src/main/assets/www/js/instruments.js';

test('chaque preset respecte les bornes de son effet', () => {
  for (const [type, E] of Object.entries(EFFECTS)) {
    const list = effectPresets(type);
    assert.equal(new Set(list.map(p => p.id)).size, list.length, 'identifiants en double : ' + type);
    for (const p of list) {
      assert.deepEqual(Object.keys(p.params).sort(), Object.keys(E.params).sort(), type + '/' + p.id + ' : paramètres inconnus');
      for (const [k, v] of Object.entries(p.params)) {
        const P = E.params[k];
        if (P.options) assert.ok(P.options.includes(v), `${type}/${p.id}.${k}=${v}`);
        else assert.ok(v >= P.min && v <= P.max, `${type}/${p.id}.${k}=${v} hors [${P.min}, ${P.max}]`);
      }
      for (const f of p.for || []) assert.ok(TARGETS[f], `${type}/${p.id} : famille ${f}`);
    }
  }
});

test('les anciens identifiants restent en place (projets et scènes)', () => {
  for (const [type, id] of [['spaceverb', 'strings-epic'], ['spaceverb', 'piano'], ['studiodelay', 'piano-memory'], ['abyss', 'strings-halo'], ['peq', 'strings']])
    assert.ok(effectPresets(type).some(p => p.id === id), type + '/' + id);
});

test('chaque instrument d’orchestre trouve ses réglages', () => {
  const expect = { piano: 'piano', vln1: 'violons', pr_violin_solo: 'violons', vc: 'violoncelles', vla: 'cordes', fl: 'bois', cor: 'cuivres', choeur: 'choeur', hp: 'harpe', celesta: 'cloches', taiko: 'tambours', guit: 'guitare', nappe: 'nappes' };
  for (const [id, t] of Object.entries(expect)) assert.equal(targetsOf(inst(id))[0], t, id);
  assert.deepEqual(targetsOf(inst('vln1')), ['violons', 'cordes']);
  // banque importée (famille « rares ») : reconnue par son nom
  assert.deepEqual(targetsOf({ id: 'pk_x', nom: 'Felt & Fog · Felted Piano', fam: 'rares' }), ['piano']);
  assert.deepEqual(targetsOf({ id: 'pk_y', nom: 'Banque absente', fam: 'claviers', missing: true }), []);
  const covered = INSTRUMENTS.filter(I => !/^pk_/.test(I.id) && targetsOf(I).length).length;
  assert.ok(covered / INSTRUMENTS.length > 0.8, 'couverture ' + covered + '/' + INSTRUMENTS.length);
});

test('une piste voit d’abord les réglages de son instrument', () => {
  const g = presetGroups('studiodelay', inst('vln1'));
  assert.equal(g[0].id, 'mine');
  assert.ok(g[0].presets.length >= 4);
  assert.ok(g[0].presets.every(p => p.for.some(f => f === 'violons' || f === 'cordes')));
  assert.ok(g[0].presets[0].for.includes('violons'), 'violons avant cordes');
  assert.equal(g[1].id, 'general');
  const all = effectPresets('studiodelay');
  assert.equal(g.reduce((n, x) => n + x.presets.length, 0), all.length, 'aucun preset perdu ni doublé');
  assert.equal(presetGroups('studiodelay', null)[0].id, 'general');
  for (const type of ['studiodelay', 'delay', 'echo', 'spaceverb', 'reverb', 'peq', 'studiocomp', 'shimmer', 'abyss'])
    assert.equal(presetGroups(type, inst('piano'))[0].id, 'mine', 'piano/' + type);
});


