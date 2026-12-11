from pathlib import Path
import urllib.request,urllib.parse,json,hashlib,re,zipfile,io,wave,concurrent.futures,importlib.util,sys,numpy as np
ROOT=Path(__file__).resolve().parents[2];CACHE=ROOT/'source-cache-cello';CACHE.mkdir(exist_ok=True);repo='sfzinstruments/karoryfer-bigcat.cello';commit='6fd75fbfc1dbb3109bf26220ba1adea46188a18b'
base='https://raw.githubusercontent.com/'+repo+'/'+commit+'/'
def get(path):
 for i in range(3):
  try:return urllib.request.urlopen(base+urllib.parse.quote(path),timeout=30).read()
  except Exception:
   if i==2:raise
j=json.load(urllib.request.urlopen('https://api.github.com/repos/'+repo+'/git/trees/'+commit+'?recursive=1',timeout=30));jobs=[]
for e in j['tree']:
 path=e['path'];m=re.fullmatch(r'Samples/(sus|staccato|pizzcato)/([A-G])([#b]?)([0-4])_(?:(p|mp|mf|f)_)?([dg]|[1-4])\.wav',path)
 if not m:continue
 root=12*(int(m[4])+2)+dict(C=0,D=2,E=4,F=5,G=7,A=9,B=11)[m[2]]+{'':0,'#':1,'b':-1}[m[3]]
 if not 36<=root<=72:continue
 jobs.append((e,m,root))
def download(job):
 e,m,root=job;path=CACHE/e['sha'];data=path.read_bytes() if path.exists() else get(e['path']);assert hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest()==e['sha'];path.write_bytes(data)
 with wave.open(io.BytesIO(data)) as w:rate=w.getframerate();ch=w.getnchannels();bits=w.getsampwidth()*8;pcm=w.readframes(w.getnframes())
 if bits!=24 or ch!=1 or rate!=44100:raise RuntimeError('Unexpected source format')
 a=np.frombuffer(pcm,np.uint8).reshape(-1,3);v=a[:,0].astype(np.int32)|(a[:,1].astype(np.int32)<<8)|(a[:,2].astype(np.int32)<<16);v=np.where(v&0x800000,v-0x1000000,v)
 if np.any(abs(v)>=8388607):return None
 level={'p':0,'mp':1,'mf':2,'f':3}.get(m[5]);rr={'d':1,'g':2}.get(m[6],int(m[6]) if m[6].isdigit() else 1);art={'sus':'sus','staccato':'stac','pizzcato':'pizz'}[m[1]]
 return {'id':'r0','root':root,'art':art,'lovel':level*32 if level is not None else 0,'hivel':level*32+31 if level is not None else 127,'seq':rr,'file':'pk_cin_cello_solo/r0.wav','sampleRate':rate,'bitDepth':bits,'channels':ch,'source':e['path'],'blob':e['sha'],'sha256':hashlib.sha256(data).hexdigest()},data
with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:rows=[x for x in pool.map(download,jobs) if x]
for i,(r,data) in enumerate(rows):r['id']='r'+str(i);r['file']='pk_cin_cello_solo/r'+str(i)+'.wav'
# Reuse the exact verified block encoder without executing its bank-conversion entry point.
source=(ROOT/'tools/cinematic/segment-banks.py').read_text();source=source[:source.index('reports=[]')];env={'__file__':str(ROOT/'tools/cinematic/segment-banks.py'),'sys':sys};exec(compile(source,'segment-banks-functions','exec'),env)
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:encoded=list(pool.map(env['convert'],rows))
ident='pk_cin_cello_solo';regions=[r for r,b,m in encoded];measure=[];keys=sorted({r['root'] for r in regions});entry={'keys':keys,'regions':regions,'format':'pupflac1','maxTranspose':2,'decay':False,'source':'Karoryfer x bigcat cello / Kamila Borowiak, D. Smolken, bigcat','license':'CC0-1.0','profile':{'kind':'strings','att':.003,'rel':.5,'lvl':.5}}
inst={'id':ident,'sample':ident,'nom':'Violoncelle solo Karoryfer','court':'Vc. solo','fam':'cordes','cinematic':'Orchestral Strings','comfort':[min(keys),max(keys)],'range':[min(keys),max(keys)+2],'preset':'strings','gm':42,'weight':1,'pan':0,'arts':['stac','pizz','accent','cresc','swell'],'source':entry['source'],'license':'CC0-1.0','role':'Solo acoustique : quatre nuances, deux directions d’archet et staccatos/pizzicatos enregistrés. Aucun intervalle legato enregistré.'}
meta={'format':'pupitre-pack','version':3,'minimumEngine':'3.11.0','id':ident,'nom':'CINEMATIC · Violoncelle solo Karoryfer','instruments':[inst],'manifest':{ident:entry},'description':'Nouveau solo : nuances enregistrées et prises alternées ; archet, staccato et pizzicato. CC0, FLAC progressif 44,1 kHz / 24 bits mono.'}
file=ROOT/'Cinematic-Banks-FLAC/Pupitre-Cinematic-Violoncelle-solo-Karoryfer-FLAC.zip'
with zipfile.ZipFile(file,'w',zipfile.ZIP_STORED) as z:
 for r,b,m in encoded:
  r['file']=r['file'].replace('.wav','.pseg');r['sourceSHA256']=r['sha256'];r['sha256']=hashlib.sha256(b).hexdigest();r['pcmSHA256']=m['pcmSHA256'];r['storageFormat']='FLAC segmented';z.writestr('samples/'+r['file'],b);measure.append(m)
 entry['bytes']=sum(m['containerBytes'] for m in measure);z.writestr('pupitre-pack.json',json.dumps(meta,ensure_ascii=False));z.writestr('LICENSE.txt',get('LICENSE'));z.writestr('SOURCE-README.txt',get('readme.txt'));z.writestr('SOURCES.json',json.dumps({'repository':repo,'commit':commit,'license':'CC0-1.0','performedBy':'Kamila Borowiak','recording':'D. Smolken / Karoryfer x bigcat','scope':'C2–C5 core range in conventional MIDI numbering; selected original samples, no recorded interval legato','pitchVerification':'C1 named source has C2 fundamental around 65.5 Hz; mapped to MIDI36. Filename octave is one lower than conventional C4=MIDI60.','regions':regions},indent=2));z.writestr('CONVERSION.json',json.dumps(measure,indent=2))
(ROOT/'reports/solo-cello-inventory.json').write_text(json.dumps({'id':ident,'source':repo,'commit':commit,'license':'CC0-1.0','regions':len(regions),'articulations':sorted({r['art'] for r in regions}),'keys':keys,'bankBytes':file.stat().st_size,'measurements':measure},indent=2));print(file.name,len(regions),file.stat().st_size,flush=True)


