import json,subprocess,concurrent.futures,hashlib,math
from pathlib import Path
import numpy as np
R=Path(__file__).resolve().parents[2];B=R/'app/src/main/assets/www/samples'
def one(p):
 i=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-of','json',str(p)]))['streams'][0];a=np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',str(p),'-f','f32le','-']),np.float32)
 return {'file':str(p.relative_to(B)),'bytes':p.stat().st_size,'codec':i['codec_name'],'sampleRate':int(i['sample_rate']),'channels':i['channels'],'originalBitDepth':None,'frames':len(a)//i['channels'],'peak':float(np.max(abs(a))),'rms':float(np.sqrt(np.mean(a.astype(float)**2))),'nonFinite':int((~np.isfinite(a)).sum()),'atOrAbove0dB':int((abs(a)>=1).sum())}
with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:rows=list(ex.map(one,sorted(B.rglob('*.ogg'))))
(R/'reports/legacy-sample-measurements.json').write_text(json.dumps(rows,indent=2));print('Measured',len(rows),flush=True)


