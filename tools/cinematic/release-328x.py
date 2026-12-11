"""3.28.x : mise à jour de l'interface (assets/www) d'une APK native Cinematic déjà construite.

Usage : UBER_SIGNER=uber-apk-signer.jar python3 tools/cinematic/release-328x.py Pupitre-Cinematic-3.28.0-natif-test-arm64.apk
Le DEX, les ressources et les trois bibliothèques natives de l'APK de base sont repris octet pour octet (aucun SDK ni
NDK requis). Chaque entrée assets/ de la base est gardée sauf si le même fichier existe dans app/src/main/assets (les
sources l'emportent) ; les fichiers présents seulement dans les sources sont ajoutés. Le manifeste binaire reçoit la
version de js/version.js. Alignement ZIP refait ici (4 octets, 16 Kio pour les .so), signature par uber-apk-signer
avec la clé de test Cinematic. Si le C++ ou le Java changent, utiliser tools/native-engine/build-android.py.
"""
from pathlib import Path
import json,hashlib,zipfile,struct,os,subprocess,re,sys
R=Path(__file__).resolve().parents[2];BASE=Path(sys.argv[1]);O=R/'build/cinematic';O.mkdir(parents=True,exist_ok=True)
UBER=os.environ['UBER_SIGNER'];KS=R/'tools/cinematic/test-signing.keystore'
VJS=(R/'app/src/main/assets/www/js/version.js').read_text()
TARGET=re.search(r"APP_VERSION = '([^']+)'",VJS).group(1);CODE=int(re.search(r'APP_VERSION_CODE = (\d+)',VJS).group(1))
assert json.loads((R/'package.json').read_text())['version']==TARGET
# le Java, le C++ et les ressources doivent être ceux de l'APK de base : sinon l'interface parlerait à un autre moteur
expected=json.loads((R/'native-prebuilt/sources-sha256.json').read_text())
for name,digest in expected.items():assert hashlib.sha256((R/name).read_bytes()).hexdigest()==digest,'Source native modifiée : '+name
run=lambda *a:subprocess.check_output([str(x) for x in a],stderr=subprocess.STDOUT).decode()
def manifest_version(data):
 b=bytearray(data);strings=[];at=8;code=name=False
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
    enc='utf-8'if utf8 else'utf-16le';width=1 if utf8 else 2;s=bytes(b[p:p+n*width]).decode(enc);strings.append(s)
    m=re.fullmatch(r'(\d+\.\d+\.\d+)(-natif-?test)',s)
    if m:
     # 3.29.10 : le pool de chaînes binaire impose la même longueur ; le suffixe s'adapte (3.29.10-natiftest)
     suffix=next((x for x in('-natif-test','-natiftest','-natif-tst','-nattest')if len(TARGET+x)==len(s)),m.group(2))
     v=(TARGET+suffix).encode(enc);assert len(v)==n*width,'Longueur du nom de version différente : '+s;b[p:p+len(v)]=v;name=True
  elif typ==0x102:
   tag=struct.unpack_from('<I',b,at+20)[0]
   if strings[tag]=='manifest':
    astart,asize,count=struct.unpack_from('<HHH',b,at+24)
    for i in range(count):
     a=at+16+astart+i*asize;idx=struct.unpack_from('<I',b,a+4)[0]
     if strings[idx]=='versionCode':old=struct.unpack_from('<I',b,a+16)[0];assert old<=CODE,'Le code de version doit augmenter';struct.pack_into('<I',b,a+16,CODE);code=True
  at+=size
 assert code and name;return bytes(b)
assets=R/'app/src/main/assets';STORED={'.ogg','.wav','.woff2','.pseg','.flac'}
tree={('assets/'+p.relative_to(assets).as_posix()):p for p in sorted(assets.rglob('*')) if p.is_file() and not any(part.startswith('.') for part in p.relative_to(assets).parts)}
def add(dst,name,body,stored):
 info=zipfile.ZipInfo(name,date_time=(2026,1,1,0,0,0));info.compress_type=zipfile.ZIP_STORED if stored else zipfile.ZIP_DEFLATED;info.external_attr=0o644<<16
 if stored:
  align=16384 if name.endswith('.so') else 4;start=dst.fp.tell()+30+len(name.encode());pad=(-start)%align;info.extra=b'\0'*pad
 dst.writestr(info,body)
kept={};fromBase=0;sounds=0
with zipfile.ZipFile(BASE)as src,zipfile.ZipFile(O/'unsigned.apk','w')as dst:
 for i in src.infolist():
  n=i.filename
  if n.startswith('META-INF/') or n.endswith('/') or n in tree:continue
  body=src.read(n)
  if n=='AndroidManifest.xml':body=manifest_version(body)
  if n=='classes.dex' or n=='resources.arsc' or n.startswith('lib/'):kept[n]=hashlib.sha256(body).hexdigest()
  if n.startswith('assets/'):fromBase+=1
  add(dst,n,body,i.compress_type==zipfile.ZIP_STORED)
 for n,p in tree.items():add(dst,n,p.read_bytes(),p.suffix in STORED)
for lib in ('libpupitre_audio.so','liboboe.so','libc++_shared.so'):
 assert kept['lib/arm64-v8a/'+lib]==hashlib.sha256((R/'native-prebuilt/arm64-v8a'/lib).read_bytes()).hexdigest(),'Bibliothèque native différente des précompilés : '+lib
signed=O/'signed'
for p in signed.glob('*.apk') if signed.exists() else []:p.unlink()
signed.mkdir(exist_ok=True)
print(run('java','-jar',UBER,'-a',O/'unsigned.apk','--ks',KS,'--ksAlias','cinematic','--ksPass','android','--ksKeyPass','android','--skipZipAlign','-o',signed).strip().splitlines()[-1])
out=list(signed.glob('*.apk'));assert len(out)==1,out
final=O/f'Pupitre-Cinematic-{TARGET}-natif-test-arm64.apk';out[0].replace(final)
with zipfile.ZipFile(BASE)as old,zipfile.ZipFile(final)as new:
 assert new.testzip() is None
 for i in new.infolist():
  if i.compress_type==zipfile.ZIP_STORED:
   new.fp.seek(i.header_offset+26);nl,xl=struct.unpack('<HH',new.fp.read(4));data=i.header_offset+30+nl+xl
   assert data%(16384 if i.filename.endswith('.so') else 4)==0,'Entrée mal alignée : '+i.filename
 for n in old.namelist():
  if n.startswith('assets/www/samples/') and not n.endswith('/') and n not in tree:assert old.getinfo(n).CRC==new.getinfo(n).CRC,n;sounds+=1
 for n,p in tree.items():assert new.read(n)==p.read_bytes(),n
 for n,d in kept.items():assert hashlib.sha256(new.read(n)).hexdigest()==d,n
report={'version':TARGET,'versionCode':CODE,'baseSHA256':hashlib.sha256(BASE.read_bytes()).hexdigest(),'apkSHA256':hashlib.sha256(final.read_bytes()).hexdigest(),'method':'interface (assets/www) remplacée ; DEX, ressources et bibliothèques natives repris de la base ; manifeste binaire : version mise à jour ; alignement 4 octets / 16 Kio ; signature clé de test Cinematic','unchangedEntries':kept,'soundEntriesIdentical':sounds,'assetsFromBase':fromBase,'assetsFromSources':len(tree),'androidPhysicalDeviceTest':False}
(O/'verification.json').write_text(json.dumps(report,indent=2));print(json.dumps({k:report[k] for k in('version','versionCode','soundEntriesIdentical','assetsFromBase','assetsFromSources')}));print(final,final.stat().st_size)


