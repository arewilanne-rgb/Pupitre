"""Match the two raw browser renders with constant gain only; do not compress their dynamics."""
from pathlib import Path
import json,re,subprocess
R=Path(__file__).resolve().parents[2];src=R/'reports/quality-3.29.0';out=R/'ecoutes/3.29.0';out.mkdir(parents=True,exist_ok=True);measure={}
def analyse(p):
    a=subprocess.run(['ffmpeg','-hide_banner','-i',str(p),'-af','loudnorm=I=-23:TP=-1:LRA=20:print_format=json','-f','null','-'],capture_output=True,text=True,check=True)
    return json.loads(re.search(r'\{\s*"input_i".*?\}',a.stderr,re.S).group())
for side,fr in [('before','Avant'),('after','Apres')]:
    p=src/f'Violoncelle-crescendo-{side}-raw.wav';d=analyse(p);gain=-23-float(d['input_i']);dest=out/f'Pupitre-3.29.0-Violoncelle-{fr}.wav'
    subprocess.run(['ffmpeg','-y','-hide_banner','-loglevel','error','-i',str(p),'-af',f'volume={gain:.8f}dB','-c:a','pcm_s24le',str(dest)],check=True)
    v=analyse(dest);measure[side]={'rawIntegratedLUFS':float(d['input_i']),'gainDb':gain,'matchedIntegratedLUFS':float(v['input_i']),'truePeakDbTP':float(v['input_tp']),'processing':'constant gain only; no compression, limiter or reverb'}
subprocess.run(['ffmpeg','-y','-hide_banner','-loglevel','error','-i',str(out/'Pupitre-3.29.0-Violoncelle-Avant.wav'),'-i',str(out/'Pupitre-3.29.0-Violoncelle-Apres.wav'),'-filter_complex','[0:a]apad=pad_dur=1[a];[a][1:a]concat=n=2:v=0:a=1[o]','-map','[o]','-c:a','libmp3lame','-b:a','256k',str(out/'Pupitre-3.29.0-Comparaison-avant-apres.mp3')],check=True)
(src/'listening-measurements.json').write_text(json.dumps(measure,indent=2));print(json.dumps(measure,indent=2))


