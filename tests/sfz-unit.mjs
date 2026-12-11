import {behaviorGain} from '../app/src/main/assets/www/js/bank-behavior.js';
// 3.17.1 : SFZ réels (Karoryfer, ARIA) — #define/#include, commandes par défaut, relâchements, allègement
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSfz, expandSfz, priorityOrder, repairSelection } from '../app/src/main/assets/www/js/sfz.js';

const KIT = `<control> set_cc20=100 default_path=s/
<global> amp_velcurve_127=1 ampeg_release=0.3
<group> amplitude_oncc20=100 key=36 group=1 off_by=2
<region> sample=k1.wav lovel=1 hivel=40 lorand=0 hirand=0.5
<region> sample=k1b.wav lovel=1 hivel=40 lorand=0.5 hirand=1
<region> sample=k2.wav lovel=41 hivel=90
<region> sample=k3.wav lovel=91 hivel=127
<group> amplitude_oncc21=100 key=36
<region> sample=room.wav
<region> sample=rel.wav trigger=release
<group> key=38 pitch_keytrack=0 cutoff=8000 locc64=0 hicc64=63
<region> sample=snare.wav
<curve> curve_index=1 v000=0
<effect> type=fverb`;

test('#define and #include are expanded', async () => {
  const out = await expandSfz('#define $KIT kick\n#include "inc.sfz"\n<region> sample=$KIT.wav', async p => (p === 'inc.sfz' ? '<group> key=40' : ''));
  assert.match(out, /<group> key=40/); assert.match(out, /sample=kick\.wav/);
  await assert.rejects(expandSfz('#include "a.sfz"', async () => '#include "a.sfz"'), /imbriqués/);
});
test('controlled silent layers are preserved with their authored defaults; release limitation and RR remain explicit', () => {
  const r = parseSfz(KIT);
  assert.deepEqual(r.regions.map(x => x.samplePath), ['s/k1.wav', 's/k1b.wav', 's/k2.wav', 's/k3.wav', 's/room.wav', 's/rel.wav', 's/snare.wav']);
  assert.equal(r.dropped.release, 0); assert.equal(r.dropped.silent, 0);
  assert.deepEqual(r.regions.slice(0, 2).map(x => [x.seq, x.rrLength]), [[1, 2], [2, 2]]);
  assert.equal(r.regions[0].volume,0);assert.ok(Math.abs(behaviorGain(r.regions[0].behavior,36,.5)-100/127)<1e-10);assert.equal(behaviorGain(r.regions[4].behavior,36,.5),0);
  assert.equal(r.regions[6].scaleTuning, 0); assert.equal(r.regions[6].filterHz, 8000);
  assert.ok(r.ignored.includes('off_by') && r.ignored.includes('<effect>'));
});
test('only release samples, generated sounds and multiple outputs are still refused', () => {
  assert.throws(() => parseSfz('<region> sample=t.wav trigger=release'));
  assert.throws(() => parseSfz('<region> sample=*sine'));
  assert.throws(() => parseSfz('<region> sample=t.wav output=2'));
});
test('reduction keeps one take per note first, then stretches velocity ranges and renumbers RR', () => {
  const r = parseSfz(KIT).regions;
  const order = priorityOrder(r).map(x => x.samplePath);
  assert.equal(order[order.length - 1], 's/k1b.wav');
  const kept = repairSelection(r.filter(x => !/k1b|k2|room/.test(x.samplePath)).map(x => ({ ...x })));
  const kick = kept.filter(x => x.lokey === 36&&!x.trigger).map(x => [x.lovel, x.hivel, x.rrLength]);
  assert.deepEqual(kick, [[0, 90, 1], [91, 127, 1]]);
});
test('3.17.2: *silence dropped, CC-only layers remain loadable at zero and gates remain explicit, unresolved variables mark a fragment', () => {
  assert.equal(parseSfz('<group> key=36\n<region> sample=*silence\n<region> sample=k.wav').regions.length, 1);
  assert.equal(parseSfz('<group> amplitude_oncc1=100\n<region> sample=a.wav key=48').regions.length, 1);
  assert.equal(parseSfz('<group> locc64=64\n<region> sample=a.wav key=48').regions.length, 1);
  assert.throws(() => parseSfz('<region> sample=$S/a.wav key=48'), e => e.code === 'SFZ_FRAGMENT');
  assert.throws(() => parseSfz('<region> sample=*sine'), /générés/);
});


