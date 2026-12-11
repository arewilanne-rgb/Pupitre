from pathlib import Path
import zipfile,json,io,wave,hashlib,numpy as np,sys
r=Path(__file__).resolve().parents[2];inp=Path(sys.argv[1]);references={};compatibility=[]
def reference(data):
 with wave.open(io.BytesIO(data)) as w:frames=w.getnframes();ch=w.getnchannels();rate=w.getframerate();width=w.getsampwidth();raw=w.readframes(frames)
 if width==2:f=np.frombuffer(raw,'<i2').astype(np.float32)/np.float32(32768)
 elif width==3:
  b=np.frombuffer(raw,np.uint8).reshape(-1,3);v=b[:,0].astype(np.int32)|(b[:,1].astype(np.int32)<<8)|(b[:,2].astype(np.int32)<<16);v=np.where(v&0x800000,v-0x1000000,v);f=v.astype(np.float32)/np.float32(8388608)
 else:raise RuntimeError('Unexpected native PCM width')
 planar=f.reshape(-1,ch).T.copy().astype('<f4').tobytes();return{'frames':frames,'channels':ch,'sampleRate':rate,'bits':width*8,'float32PlanarSHA256':hashlib.sha256(planar).hexdigest()}
fields=['id','root','art','lovel','hivel','seq','sampleRate','bitDepth','channels']
for file in inp.glob('Pupitre-Cinematic-*.zip'):
 with zipfile.ZipFile(file) as old,zipfile.ZipFile(r/'Cinematic-Banks-FLAC'/(file.stem+'-FLAC.zip')) as new:
  a=json.loads(old.read('pupitre-pack.json'));b=json.loads(new.read('pupitre-pack.json'));assert [i['id'] for i in a['instruments']]==[i['id'] for i in b['instruments']]
  for name,e in a['manifest'].items():
   assert len(e['regions'])==len(b['manifest'][name]['regions'])
   for x,y in zip(e['regions'],b['manifest'][name]['regions']):
    assert all(x.get(k)==y.get(k) for k in fields),(name,x['id']);references[name+'/'+x['id']]=reference(old.read('samples/'+x['file']))
  compatibility.append({'bank':a['id'],'instrumentIDsAndMusicalRegionsUnchanged':True,'regions':sum(len(e['regions']) for e in a['manifest'].values())})
with zipfile.ZipFile(r/'Cinematic-Banks-FLAC/Pupitre-Cinematic-Violoncelle-solo-Karoryfer-FLAC.zip') as z:
 m=json.loads(z.read('pupitre-pack.json'))
 for name,e in m['manifest'].items():
  for x in e['regions']:references[name+'/'+x['id']]=reference((r/'source-cache-cello'/x['blob']).read_bytes())
(r/'reports/native-pcm-references.json').write_text(json.dumps(references,indent=2))
with zipfile.ZipFile(Path(sys.argv[2])) as z:
 original=[n for n in z.namelist() if '/assets/www/samples/' in n and n.endswith('.ogg')]
 for n in original:assert z.read(n)==(r/Path(n).relative_to('Pupitre-Cinematic')).read_bytes(),n
(r/'reports/compatibility-3.11.0.json').write_text(json.dumps({'legacyOpusFilesByteIdentical':len(original),'existingBanks':compatibility,'nativePCMReferences':len(references)},indent=2));print('References',len(references),'legacy unchanged',len(original),flush=True)


