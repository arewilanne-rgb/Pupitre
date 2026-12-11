"""Audit actual bundled media. No score of perceived realism is inferred from codec alone."""
from pathlib import Path
import json,subprocess,statistics,concurrent.futures,hashlib
R=Path(__file__).resolve().parents[2]
WWW=R/'app/src/main/assets/www';BASE=R/'build/base-assets';OUT=R/'reports/quality-3.29.0';OUT.mkdir(parents=True,exist_ok=True)
manifest=json.loads((WWW/'samples/manifest.json').read_text())
def local(rel):
    return next((p for p in [WWW/'samples'/rel,BASE/'samples'/rel] if p.is_file()),None)
paths={}
for name,e in manifest.items():
    if e.get('regions'):continue
    for k in e.get('keys',[]):
        rel=f"{name}/{k}.{e.get('format','ogg')}";paths[rel]=local(rel)
def probe(item):
    rel,p=item
    if not p:return rel,{'missing':True}
    r=subprocess.run(['ffprobe','-v','error','-show_entries','stream=codec_name,channels,sample_rate,bits_per_raw_sample:format=duration','-of','json',str(p)],capture_output=True,text=True)
    if r.returncode:return rel,{'error':r.stderr[:150]}
    d=json.loads(r.stdout);s=d['streams'][0]
    return rel,{'codec':s.get('codec_name'),'channels':s.get('channels'),'sampleRate':int(s.get('sample_rate',0)),'duration':float(d.get('format',{}).get('duration',0)),'bytes':p.stat().st_size}
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:media=dict(ex.map(probe,paths.items()))
samples={};missing=[];hashed={}
for name,e in manifest.items():
    regions=e.get('regions',[])
    if regions:
        durations=[r['frames']/r['sampleRate'] for r in regions if r.get('frames') and r.get('sampleRate')]
        absent=[]
        for r in regions:
            rel=r.get('file');p=local(rel) if rel else None
            if not p:absent.append(rel)
            elif r.get('sha256'):
                if rel not in hashed:hashed[rel]=hashlib.sha256(p.read_bytes()).hexdigest()
                if hashed[rel]!=r['sha256']:absent.append('SHA256:'+rel)
        samples[name]={'regions':len(regions),'codec':e.get('format','WAV'),'channels':sorted(set(r.get('channels',0) for r in regions)),'medianDuration':statistics.median(durations) if durations else None,'minDuration':min(durations) if durations else None,'maxDuration':max(durations) if durations else None,'velocityLayers':len(set((r.get('lovel',0),r.get('hivel',127)) for r in regions if r.get('art','sus')=='sus')),'recordedLegato':bool(e.get('recordedLegato')),'missing':sorted(set(absent)),'legacyLimited':False}
    else:
        rows=[media[f"{name}/{k}.{e.get('format','ogg')}"] for k in e.get('keys',[])]
        ok=[r for r in rows if r.get('duration')]
        median=statistics.median(r['duration'] for r in ok) if ok else 0
        channels=sorted(set(r['channels'] for r in ok));codecs=sorted(set(r['codec'] for r in ok))
        samples[name]={'regions':0,'files':len(rows),'codec':','.join(codecs),'channels':channels,'medianDuration':median,'minDuration':min((r['duration'] for r in ok),default=0),'maxDuration':max((r['duration'] for r in ok),default=0),'missing':[str(i) for i,r in enumerate(rows) if r.get('missing') or r.get('error')],'legacyLimited':bool(ok and not e.get('decay') and not e.get('hit') and channels==[1] and median<=3.1 and all(c in ['opus','vorbis'] for c in codecs))}
    if samples[name]['missing']:missing.append(name)
payload={'version':'3.29.0','scope':'bundled sample files only; personal imported banks are not supplied','physicalAndroid':False,'sampleEntries':len(samples),'probedLegacyFiles':len(media),'hashedNativeFiles':len(hashed),'missingOrMismatchedEntries':missing,'samples':samples}
(WWW/'quality-audit.json').write_text(json.dumps(payload,ensure_ascii=False,separators=(',',':')))
(OUT/'source-audit.json').write_text(json.dumps(payload,ensure_ascii=False,indent=2))
(OUT/'media-probes.json').write_text(json.dumps(media,indent=2))
print(json.dumps({k:v for k,v in payload.items() if k!='samples'},indent=2))
if missing:raise SystemExit('Missing or mismatched bundled samples')


