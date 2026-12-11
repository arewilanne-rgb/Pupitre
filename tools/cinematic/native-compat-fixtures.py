"""Restore the six pinned CC0 native WAV test references; no app assets modified."""
from pathlib import Path
from urllib.request import urlopen
import json,hashlib,subprocess,numpy as np
R=Path(__file__).resolve().parents[2];D=R/'tests/fixtures/native-compat'
for ref in json.loads((D/'SOURCES.json').read_text()):
 p=D/(ref['bank']+'.wav')
 if not p.exists():p.write_bytes(urlopen(ref['url'],timeout=45).read())
 assert hashlib.sha256(p.read_bytes()).hexdigest()==ref['sha256']
 raw=subprocess.check_output(['ffmpeg','-v','error','-i',str(p),'-f','f32le','-'])
 planar=np.frombuffer(raw,'<f4').reshape(-1,ref['channels']).T.copy()
 assert hashlib.sha256(planar.tobytes()).hexdigest()==ref['float32PlanarSHA256']
subprocess.run(['ffmpeg','-y','-v','error','-i',str(D/'flute.wav'),'-c:a','flac','-compression_level','8',str(D/'flute.flac')],check=True)
print('Six original WAV SHA256 and native Float32 references verified; lossless FLAC fixture prepared')


