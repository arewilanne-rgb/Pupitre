from pathlib import Path
import zipfile,json,hashlib,struct,sys
from cryptography.hazmat.primitives.serialization import pkcs7
from cryptography.hazmat.primitives import hashes
R=Path(__file__).resolve().parents[2]
base=Path(sys.argv[1]);archive=Path(sys.argv[2]);new=R/'build/cinematic/Pupitre-Cinematic-3.29.18-natif-test-arm64.apk'
def attributes(b):
    at=8;strings=[]
    while at<len(b):
        typ,hs,size=struct.unpack_from('<HHI',b,at)
        if typ==1:
            count,styles,flags,start=struct.unpack_from('<IIII',b,at+8);utf8=bool(flags&256)
            def length(p):
                n=b[p] if utf8 else struct.unpack_from('<H',b,p)[0];mask=128 if utf8 else 32768;width=1 if utf8 else 2
                if n&mask:return (((n&(mask-1))<<(8 if utf8 else 16))|(b[p+width] if utf8 else struct.unpack_from('<H',b,p+width)[0]),p+2*width)
                return n,p+width
            for i in range(count):
                p=at+start+struct.unpack_from('<I',b,at+hs+i*4)[0];n,p=length(p)
                if utf8:n,p=length(p)
                strings.append(b[p:p+n*(1 if utf8 else 2)].decode('utf-8' if utf8 else 'utf-16le'))
        if typ==0x102 and strings[struct.unpack_from('<I',b,at+20)[0]]=='manifest':
            start,step,count=struct.unpack_from('<HHH',b,at+24);out={}
            for i in range(count):
                a=at+16+start+i*step;name=strings[struct.unpack_from('<I',b,a+4)[0]];raw=struct.unpack_from('<I',b,a+8)[0];data=struct.unpack_from('<I',b,a+16)[0]
                out[name]=strings[raw] if raw!=0xffffffff else strings[data] if b[a+15]==3 else data
            return out
        at+=size
    raise ValueError('Manifest attributes missing')
certs=[]
with zipfile.ZipFile(base) as a,zipfile.ZipFile(new) as b:
    attrs=attributes(b.read('AndroidManifest.xml'));assert attrs['versionCode']==158 and attrs['versionName']=='3.29.18-natiftest' and attrs['package']=='fr.pupitre.atelier.cinematic',attrs
    audio=[n for n in a.namelist() if n.startswith('assets/www/samples/') and not n.endswith('/') and n.rsplit('.',1)[-1] in ['ogg','flac','wav','pseg','mp3']]
    for n in audio:assert hashlib.sha256(a.read(n)).digest()==hashlib.sha256(b.read(n)).digest(),n
    for z in [a,b]:
        n=next(n for n in z.namelist() if n.upper().endswith('.RSA') and n.startswith('META-INF/'))
        certs.append([c.fingerprint(hashes.SHA256()).hex() for c in pkcs7.load_der_pkcs7_certificates(z.read(n))])
    assert certs[0]==certs[1]
    protected=['performance.js','fx-presets.js','fx-studio-catalog.js','performance-catalog.js','daw/ambiances.js']
    with zipfile.ZipFile(archive) as src:
        for n in protected:assert src.read('app/src/main/assets/www/js/'+n)==b.read('assets/www/js/'+n),n
        assert a.read('assets/www/samples/manifest.json')==b.read('assets/www/samples/manifest.json')
    for n in ['classes.dex','resources.arsc','lib/arm64-v8a/libpupitre_audio.so','lib/arm64-v8a/liboboe.so','lib/arm64-v8a/libc++_shared.so']:assert a.read(n)==b.read(n),n
    report={'version':'3.29.18','versionCode':attrs['versionCode'],'apkSHA256':hashlib.sha256(new.read_bytes()).hexdigest(),'apkBytes':new.stat().st_size,'package':attrs['package'],'versionName':attrs['versionName'],'signatureCertificateSHA256':certs[1],'sameSigningCertificateAsBase':True,'audioFilesByteIdentical':len(audio),'sampleManifestByteIdenticalTo32917':True,'nativeAndAndroidCodeByteIdenticalToBase':True,'protectedArtisticFilesByteIdenticalTo32917':protected,'physicalAndroid':False}
(R/'reports/bank-reader-3.29.18/apk-verification.json').write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2))


