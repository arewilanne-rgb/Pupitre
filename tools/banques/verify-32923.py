from pathlib import Path
import zipfile,hashlib,json,difflib,sys
R=Path(__file__).resolve().parents[2];base=Path(sys.argv[1]);apk=R/'build/cinematic/Pupitre-Cinematic-3.29.23-natif-test-arm64.apk';O=R/'reports/expression-3.29.23';protected=['performance.js','fx-presets.js','fx-studio-catalog.js','performance-catalog.js','daw/ambiances.js'];changes=[];patch=[]
with zipfile.ZipFile(base) as a,zipfile.ZipFile(apk) as b:
 assert b.testzip() is None
 for n in a.namelist():
  if n=='classes.dex' or n=='resources.arsc' or n.startswith('lib/') or n.startswith('assets/www/samples/'):assert a.read(n)==b.read(n),n
 for n in protected:assert a.read('assets/www/js/'+n)==b.read('assets/www/js/'+n),n
 checked=0
 for p in sorted((R/'app/src/main/assets/www').rglob('*')):
  if not p.is_file() or any(s.startswith('.') for s in p.relative_to(R).parts):continue
  n='assets/www/'+p.relative_to(R/'app/src/main/assets/www').as_posix();assert p.read_bytes()==b.read(n),n;checked+=1
  if n not in a.namelist() or a.read(n)!=b.read(n):
   changes.append(n)
   if p.suffix in ['.js','.css']:patch+=list(difflib.unified_diff(a.read(n).decode().splitlines(True) if n in a.namelist() else [],b.read(n).decode().splitlines(True),fromfile='3.29.22/'+n,tofile='3.29.23/'+n))
 audio=sum(n.startswith('assets/www/samples/') and n.endswith(('.ogg','.wav','.flac','.pseg')) for n in a.namelist())
sig=(O/'signature.log').read_text();assert 'signature verified [v2, v3]' in sig and 'zipalign verified' in sig and '74c6e91a80cf86097a1ceee8f7c81fd9a740cff792d9e9e713881cb804a88a54' in sig
report={'version':'3.29.23','code':163,'base':'3.29.22','apkSHA256':hashlib.sha256(apk.read_bytes()).hexdigest(),'assetsMatchSource':checked,'integratedAudioUnchanged':audio,'nativeAndroidUnchanged':True,'protectedFilesUnchanged':protected,'changedAssets':changes,'sameCertificate':True,'signatureV2V3':True,'alignmentVerified':True,'physicalAndroid':False}
(O/'apk-verification.json').write_text(json.dumps(report,indent=2));(O/'changes.patch').write_text(''.join(patch));print(json.dumps(report,indent=2))


