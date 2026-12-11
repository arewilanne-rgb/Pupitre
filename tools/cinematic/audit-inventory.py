import json,csv,collections
from pathlib import Path
R=Path('scanner-work/Pupitre-Cinematic');W=R/'app/src/main/assets/www';base=W/'samples';manifest=json.loads((base/'manifest.json').read_text());rows=[]
measure=json.loads((R/'reports/legacy-sample-measurements.json').read_text());by=collections.defaultdict(list)
for r in measure:by[r['file'].split('/')[0]].append(r)
for name,m in manifest.items():
 samples=by[name];rows.append({'sampleSet':name,'keys':m['keys'],'files':len(samples),'bytes':sum(x['bytes'] for x in samples),'decodedBytes':sum(x['frames']*x['channels']*4 for x in samples),'decodedRates':sorted(set(x['sampleRate'] for x in samples)),'codec':sorted(set(x['codec'] for x in samples)),'peak':max((x['peak'] for x in samples),default=0),'rmsMin':min((x['rms'] for x in samples),default=0),'rmsMax':max((x['rms'] for x in samples),default=0),'clippedSamples':sum(x['atOrAbove0dB'] for x in samples),'nonFinite':sum(x['nonFinite'] for x in samples),'softLayer':bool(m.get('soft')),'fixed':bool(m.get('fixed')),'decay':bool(m.get('decay')),'sourceBitDepth':'unknown after prior lossy conversion','noiseFloor':'not separately measurable from musical samples'})
(R/'reports/sample-set-inventory.json').write_text(json.dumps(rows,indent=2))
print('Audited',len(rows),'legacy sample sets,',sum(r['files'] for r in rows),'files')


