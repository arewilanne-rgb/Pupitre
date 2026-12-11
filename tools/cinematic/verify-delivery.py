"""Verify the built APK against the exact current sources. Requires Android build-tools."""
from pathlib import Path
import os,json,zipfile,struct,subprocess,hashlib,re
root=Path(__file__).resolve().parents[2];apk=root/'build/cinematic/Pupitre-Cinematic-3.25.5-test.apk';sdk=Path(os.environ['ANDROID_SDK_ROOT']);bt=Path(os.environ.get('BUILD_TOOLS',sdk/'build-tools/36.0.0'))
def run(*args):return subprocess.check_output([str(x) for x in args],stderr=subprocess.STDOUT).decode()
cert=run(bt/'apksigner','verify','--verbose','--print-certs',apk);assert '74c6e91a80cf86097a1ceee8f7c81fd9a740cff792d9e9e713881cb804a88a54' in cert
alignment=run(bt/'zipalign','-c','4',apk);badging=run(bt/'aapt2','dump','badging',apk);package=badging.splitlines()[0];assert "name='fr.pupitre.atelier.cinematic'" in package and "versionCode='93'" in package and "versionName='3.25.5-cinematic-test'" in package
assets=[]
with zipfile.ZipFile(apk) as z:
 assert z.testzip() is None
 for p in (root/'app/src/main/assets').rglob('*'):
  if p.is_file() and not any(part.startswith('.') for part in p.relative_to(root/'app/src/main/assets').parts):
   key='assets/'+p.relative_to(root/'app/src/main/assets').as_posix();assert z.read(key)==p.read_bytes(),key;assets.append(key)
 for key in ['AndroidManifest.xml','classes.dex','resources.arsc']:z.getinfo(key)
 info=z.getinfo('resources.arsc')
 with apk.open('rb') as f:f.seek(info.header_offset);header=f.read(30)
 n,x=struct.unpack_from('<HH',header,26);assert info.compress_type==0 and (info.header_offset+30+n+x)%4==0
java=[]
reuseFile=root/'build/cinematic/native-reuse.json'
reuse=json.loads(reuseFile.read_text()) if reuseFile.exists() else None
if reuse:
 with zipfile.ZipFile(apk) as z:
  for n,sha in reuse['unchangedEntries'].items():assert hashlib.sha256(z.read(n)).hexdigest()==sha,n
 for n,sha in reuse['sourceJavaSHA256'].items():assert hashlib.sha256((root/n).read_bytes()).hexdigest()==sha,n;java.append(n)
else:
 java=[]
 for p in (root/'tools/apk-sans-gradle/src').rglob('*.java'):
  rel=p.relative_to(root/'tools/apk-sans-gradle/src');built=root/'build/cinematic/src'/rel;expected=p.read_text().replace('package fr.pupitre.atelier;','package fr.pupitre.atelier;\nimport fr.pupitre.atelier.cinematic.R;').replace('fr.pupitre.atelier.files','fr.pupitre.atelier.cinematic.files');assert built.read_text()==expected,str(rel)
  twin=root/'app/src/main/java'/rel
  if twin.exists():assert twin.read_bytes()==p.read_bytes(),str(twin)
  java.append(str(rel))
rows=[]
for p in sorted((root/'Cinematic-Banks-FLAC').glob('*.zip'))+sorted((root/'Vocal-Banks').glob('*.zip'))+sorted((root/'String-Banks').glob('*.zip')):
 with zipfile.ZipFile(p) as z:
  assert z.testzip() is None;m=json.loads(z.read('pupitre-pack.json'));regions=0
  for entry in m['manifest'].values():
   stored=0;seenFiles=set()
   for r in entry['regions']:
    body=z.read('samples/'+r['file']);assert hashlib.sha256(body).hexdigest()==r['sha256'];stored+=0 if r['file'] in seenFiles else len(body);seenFiles.add(r['file']);regions+=1
   assert stored==entry['bytes']
  rows.append({'file':p.name,'bytes':p.stat().st_size,'id':m['id'],'regions':regions,'sha256':hashlib.sha256(p.read_bytes()).hexdigest()})
report={'success':True,'physicalAndroid':False,'apk':{'file':apk.name,'bytes':apk.stat().st_size,'sha256':hashlib.sha256(apk.read_bytes()).hexdigest(),'package':package,'certSHA256':'74c6e91a80cf86097a1ceee8f7c81fd9a740cff792d9e9e713881cb804a88a54','signatureVerified':True,'zipCRCVerified':True,'resourcesAligned':True,'currentAssetsByteEqual':len(assets),'currentJavaSourcesVerified':java},'banks':rows,'nativeReuse':reuse}
(root/'reports/delivery-3.25.5-verification.json').write_text(json.dumps(report,indent=2));print('PASS APK signature/package/version/CRC/alignment,',len(assets),'current assets,',len(java),'Java sources and',len(rows),'bank archives')


