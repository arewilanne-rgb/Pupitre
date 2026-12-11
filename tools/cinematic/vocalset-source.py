"""Selective original VocalSet download + contiguous PCM extraction, CC BY 4.0.
Requires numpy/scipy/ffmpeg. Only 84 selected official ZIP entries are downloaded.
No lossy previews, resampling, peak normalization or destructive fades.
"""
from pathlib import Path
import json,hashlib,urllib.request,struct,zlib,binascii,os,concurrent.futures,time,wave,io,numpy as np
from scipy.signal import correlate,resample_poly
ROOT=Path(__file__).resolve().parents[2];C=Path(os.environ.get('VOCALSET_SOURCE',str(ROOT/'source-cache-vocalset')));C.mkdir(exist_ok=True);OUT=ROOT/'build/vocal-extracted';OUT.mkdir(parents=True,exist_ok=True)
URL='https://zenodo.org/api/records/1193957/files/VocalSet.zip/content'
def net(url,start=None,count=None):
 for retry in range(4):
  try:
   req=urllib.request.Request(url,headers={'Range':f'bytes={start}-{start+count-1}'} if start is not None else {});r=urllib.request.urlopen(req,timeout=45)
   if start is not None:assert r.status==206 and r.headers.get('Content-Range','').startswith(f'bytes {start}-')
   b=r.read();assert count is None or len(b)==count;return b
  except Exception:
   if retry==3:raise
   time.sleep(1)
meta=C/'record.json'
if not meta.exists():meta.write_bytes(net('https://zenodo.org/api/records/1193957'))
j=json.loads(meta.read_text());assert j['metadata']['license']['id']=='cc-by-4.0';size=j['files'][0]['size']
if not (C/'entries.json').exists():
 tail=net(URL,size-65557,65557);pos=tail.rfind(b'PK\x05\x06');n,offset=struct.unpack_from('<II',tail,pos+12);data=net(URL,offset,n);pos=0;entries=[]
 while pos<len(data):
  assert data[pos:pos+4]==b'PK\x01\x02';method=struct.unpack_from('<H',data,pos+10)[0];crc,compressed,raw=struct.unpack_from('<III',data,pos+16);n,x,c=struct.unpack_from('<HHH',data,pos+28);off=struct.unpack_from('<I',data,pos+42)[0];name=data[pos+46:pos+46+n].decode();entries.append(dict(name=name,method=method,crc=crc,compressed=compressed,raw=raw,offset=off));pos+=46+n+x+c
 (C/'entries.json').write_text(json.dumps(entries,indent=2))
entries=json.loads((C/'entries.json').read_text());import re
jobs=[r for r in entries if re.match(r'FULL/(?:female[123]|male[123])/',r['name']) and r['name'].endswith('.wav') and (re.search(r'/(?:slow_piano|slow_forte)/.*_scales_[cf]_slow_(?:piano|forte)_[au]\.wav$',r['name']) or re.search(r'/long_tones/(?:pp|straight|forte)/.*_[au]\.wav$',r['name']))]
def fetch(r):
 p=C/r['name'];p.parent.mkdir(parents=True,exist_ok=True)
 if not p.exists():
  b=net(URL,r['offset'],r['compressed']+4096);assert b[:4]==b'PK\x03\x04';n,x=struct.unpack_from('<HH',b,26);raw=b[30+n+x:30+n+x+r['compressed']];raw=zlib.decompress(raw,-15) if r['method']==8 else raw;assert len(raw)==r['raw'] and binascii.crc32(raw)&0xffffffff==r['crc'];p.write_bytes(raw)
 raw=p.read_bytes();assert len(raw)==r['raw'] and binascii.crc32(raw)&0xffffffff==r['crc'];return dict(r,sha256=hashlib.sha256(raw).hexdigest())
print('Selected original audio',len(jobs),'files',flush=True)
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
 selected=[]
 for i,r in enumerate(pool.map(fetch,jobs)):selected.append(r);print('Fetched',i+1,flush=True)
(C/'selected.json').write_text(json.dumps(selected,indent=2));tracks={};proof=[]
def track(pcm,sr):
 x=resample_poly(pcm.astype(float)/32768,1,4);s=sr/4;hop=round(s*.01);N=1024;out=[]
 for at in range(0,len(x)-N,hop):
  a=x[at:at+N];a=a-a.mean();ac=correlate(a,a,mode='full',method='fft')[N-1:];cs=np.r_[0,np.cumsum(a*a)];taus=np.arange(1,224);d=cs[N-taus]+cs[N]-cs[taus]-2*ac[taus];cm=d*taus/np.maximum(np.cumsum(d),1e-15);candidates=[t for t in range(10,222) if cm[t-1]<.18 and cm[t-1]<cm[t-2] and cm[t-1]<=cm[t]];f=None;q=0;rms=float(np.sqrt(np.mean(a*a)))
  if candidates and rms>.004:
   tau=candidates[0];k=tau-1;y0,y1,y2=cm[k-1:k+2];den=y0-2*y1+y2;period=tau+(.5*(y0-y2)/den if den else 0);f=float(69+12*np.log2(s/period/440));q=float(1-cm[k])
  out.append((float(at/s+N/2/s),f,q,rms))
 return out
for item in selected:
 name=item['name']
 with wave.open(str(C/name)) as w:
  assert w.getsampwidth()==2 and w.getnchannels()==1;sr=w.getframerate();pcm=np.frombuffer(w.readframes(w.getnframes()),'<i2').copy()
 p=C/'analysis'/Path(name).with_suffix('.json');p.parent.mkdir(parents=True,exist_ok=True)
 if not p.exists():p.write_text(json.dumps(track(pcm,sr)))
 data=json.loads(p.read_text());tracks[name]=(sr,pcm,np.array([x[0] for x in data]),np.array([x[1] if x[1] is not None else np.nan for x in data]),np.array([x[3] for x in data]))
def runs(mask):
 p=np.flatnonzero(np.diff(np.r_[False,mask,False].astype(int)));return list(zip(p[::2],p[1::2]))
index={r['name']:r for r in selected}
def cut(name,start,end,root,**extras):
 sr,pcm,ts,fs,rms=tracks[name];a=max(0,round(start*sr));b=min(len(pcm),round(end*sr));part=pcm[a:b]
 if len(part)<sr*.15 or np.max(np.abs(part.astype(float)))>=32767:return None
 r=dict(root=int(root),art='sus',lovel=0,hivel=127,seq=1,sampleRate=sr,bitDepth=16,channels=1,lokey=int(root),hikey=int(root),attack=.008,release=.08,hold=0,decay=0,delay=0,sustain=1,tune=0,volume=-10,pan=0,offset=0,end=None,frames=len(part),loopMode='no_loop',loopStart=0,loopEnd=0,source=name,sourceStartFrame=a,sourceEndFrame=b,**extras)
 buf=io.BytesIO()
 with wave.open(buf,'wb') as w:w.setframerate(sr);w.setnchannels(1);w.setsampwidth(2);w.writeframes(part.astype('<i2').tobytes())
 proof.append(dict(source=name,sourceSHA256=index[name]['sha256'],startFrame=a,endFrame=b,pcmSHA256=hashlib.sha256(part.astype('<i2').tobytes()).hexdigest()));return r,buf.getvalue()
longs={};notes={};intervals={}
for name,(sr,pcm,ts,fs,rms) in tracks.items():
 if '/long_tones/' not in name:continue
 singer=Path(name).name.split('_')[0];vowel=Path(name).stem[-1];dynamic='soft' if '/pp/' in name else 'strong' if '/forte/' in name else 'straight';base=60 if singer[0]=='f' else 48;roots=[base,base+12,base+17];energy=rms>max(.001,float(np.percentile(rms,85))*.10);labels=np.full(len(ts),-1,int)
 for i,f in enumerate(fs):
  if np.isfinite(f) and energy[i]:
   root=min(roots,key=lambda n:abs(n-f))
   if abs(root-f)<.9:labels[i]=root
 for root in roots:
  mask=labels==root
  for a,b in runs(~mask):
   if a and b<len(mask) and b-a<16 and labels[a-1]==root and labels[b]==root:mask[a:b]=True
  for a,b in runs(mask):
   vals=fs[a:b];vals=vals[np.isfinite(vals)]
   if b-a<90 or len(vals)<.8*(b-a) or np.mean(abs(vals-root)<.9)<.93:continue
   error=float(np.median(vals))-root
   if abs(error)>.6:continue
   result=cut(name,ts[a]-.04,ts[b-1]+.04,root,singer=singer,vowel=vowel,dynamic=dynamic)
   if result:result[0]['tune']=round(-error*100,3);longs.setdefault((singer,vowel,dynamic,root),[]).append(result)
for name,(sr,pcm,ts,fs,rms) in tracks.items():
 if '/scales/' not in name or not (Path(name).name.startswith(('f1_','m1_')) and name.endswith('_a.wav')):continue
 singer=Path(name).name.split('_')[0];soft='/slow_piano/' in name;base=(60 if singer[0]=='f' else 48)+(5 if '_scales_f_' in name else 0);melody=np.array([0,2,4,5,7,9,11,12,14,12,11,9,7,5,4,2,0])+base;valid=np.flatnonzero((rms>max(.001,float(np.percentile(rms,85))*.10))&np.isfinite(fs));start=max(0,int(valid[0])-3);stop=min(len(ts),int(valid[-1])+4);pitch=fs[start:stop];N=len(pitch);J=len(melody);L=15;cost=np.minimum((pitch[None,:]-melody[:,None])**2,16);cost[:,~np.isfinite(pitch)]=2;prefix=np.c_[np.zeros(J),np.cumsum(cost,axis=1)];D=np.full((J+1,N+1),np.inf);B=np.zeros((J+1,N+1),int);D[0,0]=0
 for j in range(1,J+1):
  for t in range(j*L,N+1):
   prev=np.arange(max((j-1)*L,t-220),t-L+1);scores=D[j-1,prev]+prefix[j-1,t]-prefix[j-1,prev];best=int(np.argmin(scores));D[j,t]=scores[best];B[j,t]=prev[best]
 if not np.isfinite(D[J,N]):continue
 bounds=[N];t=N
 for j in range(J,0,-1):t=B[j,t];bounds.append(t)
 bounds=bounds[::-1];segments=[]
 for j,(a,b) in enumerate(zip(bounds,bounds[1:])):
  a+=start;b+=start;vals=fs[a+3:b-3];vals=vals[np.isfinite(vals)];median=float(np.median(vals)) if len(vals) else float('nan');segments.append((a,b,median))
  if len(vals)>=10 and abs(median-melody[j])<.6:
   clip=cut(name,ts[a]+.035,ts[b-1]-.025,int(melody[j]),singer=singer,vowel='a',dynamic='soft' if soft else 'strong')
   if clip:clip[0]['tune']=round(-(median-melody[j])*100,3);notes.setdefault((singer,soft,int(melody[j])),[]).append(clip)
 for j in range(1,J):
  a,b,center=segments[j];pa,pb,previous=segments[j-1];to=int(melody[j]);frm=int(melody[j-1]);boundary=ts[a];end=min(ts[b-1]-.025,boundary+.38);begin=boundary-.075;energy=rms[(ts>begin)&(ts<boundary+.1)];ref=float(np.median(rms[pa:pb]))
  if not np.isfinite(center) or not np.isfinite(previous) or abs(center-to)>.45 or abs(previous-frm)>.45 or end-boundary<.18 or not len(energy) or min(energy)<max(.001,ref*.25):continue
  clip=cut(name,begin,end,to,singer=singer,vowel='a',dynamic='soft' if soft else 'strong',fromNote=frm,transitionSeconds=round(boundary-begin,5),recordedInterval=True)
  if clip:clip[0].update(art='rleg',tune=round(-(center-to)*100,3));intervals.setdefault((singer,soft,frm,to),[]).append(clip)
meta={}
for category,d in [('longs',longs),('scaleNotes',notes),('solos',intervals)]:
 rows=[]
 for key,items in d.items():
  for r,data in items:
   p=OUT/(category+'-'+str(len(rows))+'.wav');p.write_bytes(data);rows.append(dict(key=key,region=r,wav=str(p.relative_to(ROOT))))
 meta[category]=rows
(OUT/'index.json').write_text(json.dumps(meta,indent=2));(ROOT/'reports/vocal-extraction-proof.json').write_text(json.dumps(dict(record='1193957',license='CC-BY-4.0',sourceArchiveChecksumNotFullyVerified=True,entryCRCVerified=True,contiguousPCMExcerpts=proof),indent=2));print({k:len(v) for k,v in meta.items()},flush=True)
