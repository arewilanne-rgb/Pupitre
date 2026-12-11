"""Update JS-only APK releases while retaining verified native classes/resources."""
from pathlib import Path
import json,hashlib,zipfile,struct,os,subprocess
R=Path(__file__).resolve().parents[2];BASE=R.parent/'pupitre-3.24.1/build/cinematic/Pupitre-Cinematic-3.24.1-test.apk';SRC=R.parent/'pupitre-3.24.1/build/Pupitre-3.24.1-Sources-IA.zip';O=R/'build/cinematic';O.mkdir(parents=True,exist_ok=True)
BT=Path(os.environ['BUILD_TOOLS']);old=json.loads((R/'reports/delivery-3.24.1-verification.json').read_text());assert hashlib.sha256(BASE.read_bytes()).hexdigest()==old['apk']['sha256']
run=lambda *a:subprocess.check_output([str(x)for x in a],stderr=subprocess.STDOUT).decode()
cert=run(BT/'apksigner','verify','--print-certs',BASE);assert old['apk']['certSHA256'] in cert
native={}
with zipfile.ZipFile(SRC)as z:
 for p in (R/'tools/apk-sans-gradle/src').rglob('*.java'):
  rel=p.relative_to(R).as_posix();assert p.read_bytes()==z.read(rel);native[rel]=hashlib.sha256(p.read_bytes()).hexdigest()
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
    if s=='3.24.1-cinematic-test':
     v='3.25.0-cinematic-test'.encode(encoding);assert len(v)==n*width;b[p:p+len(v)]=v;name=True
  elif typ==0x102:
   tag=struct.unpack_from('<I',b,at+20)[0]
   if strings[tag]=='manifest':
    astart,asize,count=struct.unpack_from('<HHH',b,at+24)
    for i in range(count):
     a=at+16+astart+i*asize;idx=struct.unpack_from('<I',b,a+4)[0]
     if strings[idx]=='versionCode':assert struct.unpack_from('<I',b,a+16)[0]==87;struct.pack_into('<I',b,a+16,88);code=True
  at+=size
 assert code and name;return bytes(b)
assets=R/'app/src/main/assets';kept={}
with zipfile.ZipFile(BASE)as src,zipfile.ZipFile(O/'unsigned.apk','w')as dst:
 for info in src.infolist():
  n=info.filename
  if n.startswith('META-INF/')or n.startswith('assets/'):continue
  body=src.read(n)
  if n=='AndroidManifest.xml':body=manifest_version(body)
  if n in ['classes.dex','resources.arsc']:kept[n]=hashlib.sha256(body).hexdigest()
  dst.writestr(info,body)
 for p in sorted(assets.rglob('*')):
  if p.is_file() and not any(part.startswith('.') for part in p.relative_to(assets).parts):
   compression=zipfile.ZIP_STORED if p.suffix in ['.ogg','.wav','.woff2','.pseg','.flac']else zipfile.ZIP_DEFLATED
   dst.write(p,'assets/'+p.relative_to(assets).as_posix(),compress_type=compression)
run(BT/'zipalign','-f','-p','4',O/'unsigned.apk',O/'aligned.apk')
final=O/'Pupitre-Cinematic-3.25.0-test.apk'
run(BT/'apksigner','sign','--ks',R/'tools/cinematic/test-signing.keystore','--ks-pass','pass:android','--key-pass','pass:android','--out',final,O/'aligned.apk')
print(run(BT/'apksigner','verify','--verbose','--print-certs',final));print(run(BT/'aapt2','dump','badging',final).splitlines()[0]);run(BT/'zipalign','-c','4',final)
(O/'native-reuse.json').write_text(json.dumps({'inputSHA256':old['apk']['sha256'],'sourceJavaSHA256':native,'unchangedEntries':kept,'method':'JS/assets update; native bytecode and resources retained from verified 3.24.1; binary manifest version updated; aligned and signed again'},indent=2))
print('Repacked frontend APK',final.stat().st_size)


