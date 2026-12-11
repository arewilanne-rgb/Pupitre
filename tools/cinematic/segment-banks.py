"""WAV PCM -> guarded, independent FLAC blocks. Every decoded PCM byte is verified.
PUPFLAC1 container: 8-byte magic, uint32 LE JSON size, UTF-8 JSON index, FLAC payloads.
Native sample rate, channels and 16/24-bit PCM preserved; no normalization/dither.
"""
from pathlib import Path
import zipfile,json,struct,subprocess,hashlib,io,wave,concurrent.futures,sys
ROOT=Path(__file__).resolve().parents[2];SRC=Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/'Cinematic-Banks';OUT=ROOT/'Cinematic-Banks-FLAC';OUT.mkdir(exist_ok=True)
def strip_flac_metadata(data):
 # Each independent block needs STREAMINFO only. Remove encoder padding/tags,
 # retaining the complete STREAMINFO (including PCM MD5) and audio frames.
 if data[:4]!=b'fLaC':raise ValueError('Not FLAC')
 pos=4;info=None
 while True:
  kind=data[pos]&127;last=data[pos]&128;size=int.from_bytes(data[pos+1:pos+4],'big');body=data[pos+4:pos+4+size];pos+=4+size
  if len(body)!=size:raise ValueError('Truncated FLAC metadata')
  if kind==0:
   if size!=34 or info is not None:raise ValueError('Invalid STREAMINFO')
   info=body
  if last:break
 if info is None:raise ValueError('Missing STREAMINFO')
 return b'fLaC\x80\x00\x00\x22'+info+data[pos:]
def pcm_info(data):
 with wave.open(io.BytesIO(data),'rb') as w:return w.getframerate(),w.getnchannels(),w.getsampwidth(),w.readframes(w.getnframes())
def convert(job):
 r,data=job;rate,ch,width,pcm=pcm_info(data);frames=len(pcm)//(ch*width);parts=[];payload=[];at=0
 for start in range(0,frames,rate):
  n=min(rate,frames-start);pre=min(64,start);post=min(64,frames-start-n);raw=pcm[(start-pre)*ch*width:(start+n+post)*ch*width]
  fmt='s16le' if width==2 else 's24le'
  cmd=['ffmpeg','-v','error','-threads','1','-f',fmt,'-ar',str(rate),'-ac',str(ch),'-i','pipe:0','-c:a','flac','-compression_level','8','-f','flac','pipe:1']
  encoded=strip_flac_metadata(subprocess.run(cmd,input=raw,stdout=subprocess.PIPE,check=True).stdout)
  decoded=subprocess.run(['ffmpeg','-v','error','-threads','1','-i','pipe:0','-f',fmt,'pipe:1'],input=encoded,stdout=subprocess.PIPE,check=True).stdout
  if decoded!=raw:raise RuntimeError('PCM mismatch '+r['file'])
  parts.append({'s':start,'n':n,'pre':pre,'post':post,'o':at,'bytes':len(encoded)});payload.append(encoded);at+=len(encoded)
 head=json.dumps({'rate':rate,'channels':ch,'bits':width*8,'frames':frames,'parts':parts},separators=(',',':')).encode()
 body=b'PUPFLAC1'+struct.pack('<I',len(head))+head+b''.join(payload)
 return r,body,{'region':r['id'],'originalBytes':len(data),'containerBytes':len(body),'frames':frames,'sampleRate':rate,'bitDepth':width*8,'channels':ch,'pcmSHA256':hashlib.sha256(pcm).hexdigest(),'originalSHA256':hashlib.sha256(data).hexdigest(),'blocks':len(parts),'decodedPCMBinaryEqual':True}
reports=[]
for file in sorted(SRC.glob('Pupitre-Cinematic-*.zip')):
 with zipfile.ZipFile(file) as z:
  meta=json.loads(z.read('pupitre-pack.json'));jobs=[(r,z.read('samples/'+r['file'])) for e in meta['manifest'].values() for r in e['regions']]
  with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:results=list(pool.map(convert,jobs))
  output=OUT/(file.stem+'-FLAC.zip');rows=[]
  with zipfile.ZipFile(output,'w',zipfile.ZIP_STORED) as new:
   for r,data,report in results:
    old=r['sha256'];r['file']=r['file'].rsplit('.',1)[0]+'.pseg';r['sourceSHA256']=old;r['sha256']=hashlib.sha256(data).hexdigest();r['pcmSHA256']=report['pcmSHA256'];r['storageFormat']='FLAC segmented';new.writestr('samples/'+r['file'],data);rows.append(report)
   meta['version']=3;meta['minimumEngine']='3.11.0';meta['description']='FLAC sans perte, blocs progressifs à fréquence et résolution natives. Même instrument, mêmes nuances.'
   for e in meta['manifest'].values():e['format']='pupflac1';e['bytes']=sum(r['containerBytes'] for r in rows)
   new.writestr('pupitre-pack.json',json.dumps(meta,ensure_ascii=False));
   for name in z.namelist():
    if not name.startswith('samples/') and name!='pupitre-pack.json':new.writestr(name,z.read(name))
   new.writestr('CONVERSION.json',json.dumps({'tool':'ffmpeg','version':subprocess.check_output(['ffmpeg','-version']).decode().splitlines()[0],'codec':'FLAC level 8','metadata':'STREAMINFO retained; encoder padding/tags removed, audio frames unchanged','chunkSeconds':1,'guardFrames':64,'normalization':False,'resampling':False,'dither':False,'verification':'Every block decoded and compared to original native integer PCM','files':rows},indent=2))
  reports.append({'file':output.name,'id':meta['id'],'regions':len(rows),'oldZIPBytes':file.stat().st_size,'newZIPBytes':output.stat().st_size,'oldInstalledBytes':sum(x['originalBytes'] for x in rows),'newInstalledBytes':sum(x['containerBytes'] for x in rows),'verification':rows});print(output.name,output.stat().st_size,flush=True)
(ROOT/'reports/flac-conversion.json').write_text(json.dumps(reports,indent=2))


