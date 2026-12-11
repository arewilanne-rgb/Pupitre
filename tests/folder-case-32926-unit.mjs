// 3.29.26 : sons d'une banque Decent dont la casse des dossiers diffère sur Android (« samples » / « Samples »)
import test from 'node:test';
import assert from 'node:assert/strict';

const { caseVariants, fetchRelated } = await import('../app/src/main/assets/www/js/related-path.js');

test('variantes de casse des dossiers, nom écrit essayé en premier', () => {
  const v = caseVariants('samples/Loud_C0.wav');
  assert.equal(v[0], 'samples/Loud_C0.wav');
  assert.ok(v.includes('Samples/Loud_C0.wav') && v.includes('SAMPLES/Loud_C0.wav'));
  assert.ok(caseVariants('../a b/c/x.WAV').includes('../A B/C/x.wav'));
  assert.ok(caseVariants('a/b/c/d/e/f.wav').length <= 48);
});

test('le bon dossier est trouvé puis retenu pour les sons suivants', async () => {
  const disk = new Set(['Samples/Loud_C0.wav', 'Samples/Loud_G0.wav']), asked = [];
  const get = async u => { const p = decodeURIComponent(u.split('?sample=')[1]); asked.push(p); return { ok: disk.has(p) }; };
  assert.equal((await fetchRelated('https://x/bank-import/t1', 'samples/Loud_C0.wav', get)).ok, true);
  asked.length = 0;
  assert.equal((await fetchRelated('https://x/bank-import/t2', 'samples/Loud_G0.wav', get)).ok, true);
  assert.deepEqual(asked, ['Samples/Loud_G0.wav']);
  assert.equal((await fetchRelated('https://x/bank-import/t3', 'samples/Absent.wav', get)).ok, false);
});


