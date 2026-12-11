"""Pinned CC0 source downloads, unchanged WAV files, Pupitre native packs."""
import urllib.request,urllib.parse,json,hashlib,zipfile,concurrent.futures,re,os
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'Cinematic-Banks';OUT.mkdir(exist_ok=True);CACHE=ROOT/'source-cache';CACHE.mkdir(exist_ok=True)
SPECS=[('violins','VSCO-2-CE','Strings/Violin Section/',{'susVib':'sus','Spic':'stac','Pizz':'pizz','Trem':'trem'},'Violons natifs','cordes','strings'),('cellos','VSCO-2-CE','Strings/Cello Section/',{'susvib':'sus','spic':'stac','pizzT':'pizz','trem':'trem'},'Violoncelles natifs','cordes','strings'),('horn','VSCO-2-CE','Brass/F Horn/',{'sus':'sus','stac':'stac','mute':'mute'},'Cor natif','cuivres','brass'),('flute','VSCO-2-CE','Woodwinds/Flute/',{'susvib':'sus','stac':'stac'},'Flûte native','bois','winds'),('piano','VCSL','Chordophones/Zithers/Grand Piano, Kawai/Sustains/',None,'Kawai Cinematic Grand','claviers','piano'),('bassdrum','VCSL','Membranophones/Struck Membranophones/Bass Drum 1/',None,'Grosse caisse Dynamic RR','percu','drum')]
def get(u):
 for n in range(4):
  try:return urllib.request.urlopen(u,timeout=50).read()
  except Exception:
   if n==3:raise

def main():
 trees={r:json.loads(get(f'https://api.github.com/repos/sgossner/{r}/git/trees/master?recursive=1')) for r in ['VCSL','VSCO-2-CE']}
 inventory=[]
 for bank,repo,prefix,arts,name,fam,kind in SPECS:
  tree=trees[repo];jobs=[];ident='pk_cin_'+bank
  for e in tree['tree']:
   p=e['path'];f=p.rsplit('/',1)[-1]
   if not p.startswith(prefix) or not p.endswith('.wav'):continue
   art=arts.get(p[len(prefix):].split('/')[0]) if arts else 'sus'
   if not art or (bank=='piano' and not re.search(r'_(C|E|G#)[-0-9]+_',f)):continue
   jobs.append({**e,'art':art})
  def fetch(e):
   f=CACHE/e['sha'];data=f.read_bytes() if f.exists() else get(f'https://raw.githubusercontent.com/sgossner/{repo}/{tree["sha"]}/'+urllib.parse.quote(e['path']))
   assert hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest()==e['sha'];f.write_bytes(data);return data
  with concurrent.futures.ThreadPoolExecutor(max_workers=10) as pool:blobs=list(pool.map(fetch,jobs))
  regions=[];measure=[]
  import subprocess,struct,numpy as np
  for i,(e,b) in enumerate(zip(jobs,blobs)):
   fn=e['path'].rsplit('/',1)[-1];m=re.search(r'_([A-G])([#b]?)(-?\d+)_',fn)
   root=12*(int(m[3])+2)+dict(C=0,D=2,E=4,F=5,G=7,A=9,B=11)[m[1]]+{'':0,'#':1,'b':-1}[m[2]] if m else 60
   info=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-of','json',str(CACHE/e['sha'])]))['streams'][0]
   raw=subprocess.check_output(['ffmpeg','-v','error','-i',str(CACHE/e['sha']),'-f','f32le','-']);a=np.frombuffer(raw,np.float32)
   # Reject native recordings with full-scale samples, rather than claiming to repair source clipping.
   if np.any(abs(a)>=1):measure.append({'source':e['path'],'excluded':'source reaches full scale','count':int((abs(a)>=1).sum())});continue
   v=int(re.search(r'_v(\d+)',fn)[1]);rr=re.search(r'_rr(\d+)',fn,re.I)
   r={'id':'r'+str(i),'root':root,'file':ident+'/r'+str(i)+'.wav','art':e['art'],'velocity':v,'seq':int(rr[1]) if rr else 1,'sampleRate':int(info['sample_rate']),'bitDepth':int(info.get('bits_per_raw_sample') or info.get('bits_per_sample') or 16),'channels':info['channels'],'sha256':hashlib.sha256(b).hexdigest(),'source':e['path'],'blob':e['sha']};regions.append(r)
   measure.append({'source':e['path'],'region':r['id'],'peak':float(abs(a).max()),'rms':float(np.sqrt(np.mean(a.astype(float)**2))),'bytes':len(b),'sampleRate':r['sampleRate'],'bitDepth':r['bitDepth'],'channels':r['channels'],'conversion':'none'})
  for r in regions:
   levels=sorted(set(x['velocity'] for x in regions if x['art']==r['art'] and x['root']==r['root']));i=levels.index(r['velocity']);r['lovel']=round(i*128/len(levels));r['hivel']=round((i+1)*128/len(levels))-1
  keys=sorted(set(r['root'] for r in regions));cat={'cordes':'Orchestral Strings','cuivres':'Brass','bois':'Woodwinds','percu':'Epic Percussion','claviers':'Cinematic Piano'}[fam]
  entry={'keys':keys,'regions':regions,'format':'wav','fixed':bank=='bassdrum','decay':bank in ['bassdrum','piano'],'maxTranspose':4,'source':repo+' / Versilian Studios','license':'CC0-1.0','profile':{'kind':kind,'att':.003,'rel':.5,'lvl':.55},'bytes':sum(len(blobs[int(r['id'][1:])]) for r in regions)}
  inst={'id':ident,'nom':name,'court':name[:8],'fam':fam,'cinematic':cat,'comfort':[min(keys),max(keys)],'range':[max(0,min(keys)-2),min(127,max(keys)+2)],'sample':ident,'preset':{'winds':'flute','brass':'horn','drum':'taiko'}.get(kind,kind),'gm':0,'weight':1,'pan':0,'source':entry['source'],'license':'CC0-1.0','arts':sorted(set(r['art'] for r in regions)-{'sus'})+['accent','cresc','swell'],'role':'WAV natifs stéréo, nuances enregistrées ; sans legato enregistré'}
  meta={'format':'pupitre-pack','version':2,'id':ident,'nom':'CINEMATIC · '+name,'instruments':[inst],'manifest':{ident:entry}}
  license=get(f'https://raw.githubusercontent.com/sgossner/{repo}/{tree["sha"]}/LICENSE')
  with zipfile.ZipFile(OUT/(bank+'.pupitre.zip'),'w',compression=zipfile.ZIP_STORED) as z:
   z.writestr('pupitre-pack.json',json.dumps(meta,ensure_ascii=False));z.writestr('LICENSE.txt',license);z.writestr('SOURCES.json',json.dumps({'repo':repo,'commit':tree['sha'],'files':jobs,'measurements':measure},indent=2))
   for r in regions:z.writestr('samples/'+r['file'],blobs[int(r['id'][1:])])
  (OUT/(bank+'.json')).write_text(json.dumps(meta,ensure_ascii=False,indent=2));inventory.append({'bank':bank,'zones':len(regions),'bytes':entry['bytes'],'measurements':measure});print(bank,len(regions),entry['bytes'],flush=True)
 (ROOT/'reports/native-inventory.json').write_text(json.dumps(inventory,indent=2))
if __name__=='__main__':main()


