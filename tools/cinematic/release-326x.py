"""3.26.2 : mise à jour JS de l'APK 3.26.1 (classes natives et ressources conservées).

Usage : BUILD_TOOLS=<Android SDK>/build-tools/35.0.0 python3 tools/cinematic/release-3262.py Pupitre-Cinematic-3.26.1-test.apk
Différence avec release-3261.py : les sources compactes n'ont pas besoin d'être complétées. Chaque entrée assets/ de
l'APK de base est reprise, sauf si le même fichier existe dans app/src/main/assets (le fichier des sources l'emporte) ;
les fichiers présents seulement dans les sources sont ajoutés.
"""
from pathlib import Path
import json,hashlib,zipfile,struct,os,subprocess,re
import sys
R=Path(__file__).resolve().parents[2]
BASE=Path(sys.argv[1])
O=R/'build/cinematic'
O.mkdir(parents=True,exist_ok=True)
BT=Path(os.environ['BUILD_TOOLS']) if os.environ.get('BUILD_TOOLS') else None
UBER=os.environ.get('UBER_SIGNER') # sans SDK : uber-apk-signer (zipalign + apksig intégrés)
basehash=hashlib.sha256(BASE.read_bytes()).hexdigest()
print('APK de base',BASE.name,basehash)
TARGET=json.loads((R/'package.json').read_text())['version']
CODE=int(re.search(r'versionCode = (\d+)',(R/'app/build.gradle.kts').read_text()).group(1))
print('Cible',TARGET,CODE)
run=lambda *a:subprocess.check_output([str(x) for x in a],stderr=subprocess.STDOUT).decode()
native={}
def manifest_version(data):
 b=bytearray(data);strings=[];at=8;code=False;name=False
 while at<len(b):
  typ,hs,size=struct.unpack_from('<HHI',b,at);assert size>=hs and size>0
  if typ==1:
   count,styles,flags,start=struct.unpack_from('<IIII',b,at+8);utf8=bool(flags&256)
   for i in range(count):
    p=at+start+struct.unpack_from('<I',b,at+hs+i*4)[0]
    def length(pos,wide=False):
     if wide:
      n=struct.unpack_from('<H',b,pos)[0];return (((n&32767)<<16)|struct.unpack_from('<H',b,pos+2)[0],pos+4)if n&32768 else(n,pos+2)
     n=b[pos];return (((n&127)<<8)|b[pos+1],pos+2)if n&128 else(n,pos+1)
    n,p=length(p,not utf8)
    if utf8:n,p=length(p)
    encoding='utf-8'if utf8 else'utf-16le';width=1 if utf8 else 2;s=bytes(b[p:p+n*width]).decode(encoding);strings.append(s)
    if s in('3.26.1-cinematic-test','3.26.1-cinematic'):
     v=(s.replace('3.26.1-cinematic',TARGET+'-cinemaHD') if len(TARGET)==7 else s.replace('3.26.1',TARGET)).encode(encoding);assert len(v)==n*width;b[p:p+len(v)]=v;name=True
  elif typ==0x102:
   tag=struct.unpack_from('<I',b,at+20)[0]
   if strings[tag]=='manifest':
    astart,asize,count=struct.unpack_from('<HHH',b,at+24)
    for i in range(count):
     a=at+16+astart+i*asize;idx=struct.unpack_from('<I',b,a+4)[0]
     if strings[idx]=='versionCode':assert struct.unpack_from('<I',b,a+16)[0]==99;struct.pack_into('<I',b,a+16,CODE);code=True
  at+=size
 assert code and name;return bytes(b)
assets=R/'app/src/main/assets';kept={};fromTree=set();fromBase=0
STORED=['.ogg','.wav','.woff2','.pseg','.flac']
tree={('assets/'+p.relative_to(assets).as_posix()):p for p in sorted(assets.rglob('*')) if p.is_file() and not any(part.startswith('.') for part in p.relative_to(assets).parts)}
with zipfile.ZipFile(BASE)as src,zipfile.ZipFile(O/'unsigned.apk','w')as dst:
 for info in src.infolist():
  n=info.filename
  if n.startswith('META-INF/'):continue
  if n.startswith('assets/'):
   if n in tree:continue
   dst.writestr(info,src.read(n));fromBase+=1;continue
  body=src.read(n)
  if n=='AndroidManifest.xml':body=manifest_version(body)
  if n in ['classes.dex','resources.arsc']:kept[n]=hashlib.sha256(body).hexdigest()
  dst.writestr(info,body)
 for n,p in tree.items():
  dst.write(p,n,compress_type=zipfile.ZIP_STORED if p.suffix in STORED else zipfile.ZIP_DEFLATED);fromTree.add(n)
print('Assets repris de la base :',fromBase,'· depuis les sources :',len(fromTree))
final=O/('Pupitre-Cinematic-'+TARGET+'-test.apk')
KS=R/'tools/cinematic/test-signing.keystore'
if BT:
 run(BT/'zipalign','-f','-p','4',O/'unsigned.apk',O/'aligned.apk')
 run(BT/'apksigner','sign','--ks',KS,'--ks-pass','pass:android','--key-pass','pass:android','--out',final,O/'aligned.apk')
 print(run(BT/'apksigner','verify','--verbose','--print-certs',final));print(run(BT/'aapt2','dump','badging',final).splitlines()[0]);run(BT/'zipalign','-c','4',final)
else:
 assert UBER,'BUILD_TOOLS ou UBER_SIGNER requis'
 signed=O/'signed';signed.mkdir(exist_ok=True)
 print(run('java','-jar',UBER,'-a',O/'unsigned.apk','--ks',KS,'--ksAlias','cinematic','--ksPass','android','--ksKeyPass','android','-o',signed,'--verbose'))
 out=[p for p in signed.glob('*.apk')];assert len(out)==1,out;out[0].replace(final)
(O/'native-reuse.json').write_text(json.dumps({'inputSHA256':basehash,'sourceJavaSHA256':native,'unchangedEntries':kept,'method':'JS/assets update; native bytecode and resources retained from 3.26.1 base; binary manifest version updated; aligned and signed again'},indent=2))
print('Repacked frontend APK',final.stat().st_size)


