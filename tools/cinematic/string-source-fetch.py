from pathlib import Path
import json,urllib.request,struct,zlib,binascii,concurrent.futures
P=Path(__file__).resolve().parents[2]/'source-cache-strings';P.mkdir(exist_ok=True);meta=P/'fsd50k-record.json'
if not meta.exists():meta.write_bytes(urllib.request.urlopen('https://zenodo.org/api/records/4060432',timeout=45).read())
j=json.loads(meta.read_text());files={x['key']:x for x in j['files']}
def net(u,s,n):
 r=urllib.request.urlopen(urllib.request.Request(u,headers={'Range':f'bytes={s}-{s+n-1}'}),timeout=45);assert r.status==206;b=r.read();assert len(b)==n;return b
for split,wanted in [('dev',{'429671.wav'}),('eval',{'242160.wav'})]:
 f=files['FSD50K.'+split+'_audio.zip'];u=f['links']['self'];size=f['size'];b=net(u,size-65557,65557);at=b.rfind(b'PK\x05\x06');n,off=struct.unpack_from('<II',b,at+12);b=net(u,off,n);pos=0;rows=[]
 while pos<len(b):
  assert b[pos:pos+4]==b'PK\x01\x02';method=struct.unpack_from('<H',b,pos+10)[0];crc,compressed,raw=struct.unpack_from('<III',b,pos+16);a,x,c,disk=struct.unpack_from('<HHHH',b,pos+28);offset=struct.unpack_from('<I',b,pos+42)[0];name=b[pos+46:pos+46+a].decode();rows.append(dict(name=name,method=method,crc=crc,compressed=compressed,raw=raw,offset=offset,disk=disk));pos+=46+a+x+c
 (P/('fsd50k-'+split+'-entries.json')).write_text(json.dumps(rows))
 for r in rows:
  if Path(r['name']).name not in wanted:continue
  fi=files['FSD50K.'+split+'_audio.'+('zip' if r['disk']==(5 if split=='dev' else 1) else 'z'+str(r['disk']+1).zfill(2))];data=net(fi['links']['self'],r['offset'],r['compressed']+512);assert data[:4]==b'PK\x03\x04';a,x=struct.unpack_from('<HH',data,26);raw=data[30+a+x:30+a+x+r['compressed']];raw=zlib.decompress(raw,-15) if r['method']==8 else raw;assert len(raw)==r['raw'] and binascii.crc32(raw)&0xffffffff==r['crc'];(P/Path(r['name']).name).write_bytes(raw);print('Fetched',r,flush=True)

# Pitch analysis only; audio stays in the original PCM resolution.
import ast,numpy as np,wave
from scipy.signal import correlate,resample_poly
source=(P.parent/'tools/cinematic/vocalset-source.py').read_text();fun=next(n for n in ast.parse(source).body if isinstance(n,ast.FunctionDef) and n.name=='track');exec(compile(ast.Module(body=[fun],type_ignores=[]),'track','exec'))
for id in ['429671','242160']:
 with wave.open(str(P/(id+'.wav'))) as w:
  assert w.getsampwidth()==2 and w.getnchannels()==1 and w.getframerate()==44100;pcm=np.frombuffer(w.readframes(w.getnframes()),'<i2').copy();sr=w.getframerate()
 (P/(id+'-pitch.json')).write_text(json.dumps(track(pcm,sr)))


