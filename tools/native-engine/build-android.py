#!/usr/bin/env python3
"""Build the ARM64 Cinematic test APK from current Java/JS/C++ and an existing APK's sound assets.
Requires SDK 36/build-tools 36.0.0 and JDK 17+. Full native builds also require NDK r28c and Oboe 1.9.3.
--reuse-native checks source digests and reuses the unchanged libraries from the base APK.
"""
import argparse,hashlib,json,pathlib,re,shutil,subprocess,zipfile
P=pathlib.Path;r=P(__file__).resolve().parents[2]
a=argparse.ArgumentParser(description=__doc__)
for k in ('base','sdk'):a.add_argument('--'+k,required=True,type=P)
for k in ('ndk','oboe'):a.add_argument('--'+k,type=P)
a.add_argument('--reuse-native',action='store_true',help='Reuse verified 3.27.4 libraries only when all native source digests match')
a.add_argument('--build-tools',type=P);x=a.parse_args()
base=x.base.resolve();sdk=x.sdk.resolve();ndk=x.ndk.resolve() if x.ndk else None;bt=(x.build_tools or sdk/'build-tools/36.0.0').resolve();o=r/'build/native-android';o.mkdir(parents=True,exist_ok=True)
def run(*args):subprocess.run([str(v) for v in args],check=True)
version=json.loads((r/'package.json').read_text())['version'];code=int(re.search(r'APP_VERSION_CODE = (\d+)',(r/'app/src/main/assets/www/js/version.js').read_text()).group(1))
assert re.search(r"APP_VERSION = '([^']+)'",(r/'app/src/main/assets/www/js/version.js').read_text()).group(1)==version
assets=o/'assets';shutil.rmtree(assets,ignore_errors=True);assets.mkdir()
with zipfile.ZipFile(base) as z:
 for i in z.infolist():
  if i.filename.startswith('assets/') and not i.is_dir():
   dest=o/i.filename;dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(z.read(i))
shutil.copytree(r/'app/src/main/assets',assets,dirs_exist_ok=True)
lib=o/'lib/arm64-v8a';shutil.rmtree(lib,ignore_errors=True);lib.mkdir(parents=True)
if x.reuse_native:
 expected=json.loads((r/'native-prebuilt/sources-sha256.json').read_text())
 actual={str(p.relative_to(r)) for p in (r/'app/src/main/cpp').rglob('*') if p.is_file()}
 assert actual==set(expected),'Native source file list changed'
 for name,digest in expected.items():
  assert hashlib.sha256((r/name).read_bytes()).hexdigest()==digest,'Native source changed: '+name
 with zipfile.ZipFile(base) as z:
  for name in ('libpupitre_audio.so','liboboe.so','libc++_shared.so'):
   data=z.read('lib/arm64-v8a/'+name)
   assert data==(r/'native-prebuilt/arm64-v8a'/name).read_bytes(),'Prebuilt library differs from base: '+name
   (lib/name).write_bytes(data)
else:
 if not ndk or not x.oboe:a.error('--ndk and --oboe are required without --reuse-native')
 oboe=o/'oboe';shutil.rmtree(oboe,ignore_errors=True)
 with zipfile.ZipFile(x.oboe) as z:z.extractall(oboe)
 llvm=ndk/'toolchains/llvm/prebuilt/linux-x86_64';lib=o/'lib/arm64-v8a';lib.mkdir(parents=True,exist_ok=True)
 run(llvm/'bin/aarch64-linux-android24-clang++','-std=c++17','-O2','-ffp-contract=off','-fPIC','-shared','-pthread','-I'+str(r/'app/src/main/cpp'),'-I'+str(oboe/'prefab/modules/oboe/include'),*sorted((r/'app/src/main/cpp/pwa').glob('*.cpp')),r/'app/src/main/cpp/pwa_android.cpp','-L'+str(oboe/'prefab/modules/oboe/libs/android.arm64-v8a'),'-loboe','-llog','-landroid','-Wl,-z,max-page-size=16384','-Wl,-soname,libpupitre_audio.so','-o',lib/'libpupitre_audio.so')
 shutil.copy(oboe/'prefab/modules/oboe/libs/android.arm64-v8a/liboboe.so',lib);shutil.copy(llvm/'sysroot/usr/lib/aarch64-linux-android/libc++_shared.so',lib)
 for p in lib.glob('*.so'):run(llvm/'bin/llvm-strip','--strip-unneeded',p)
src=o/'src';shutil.rmtree(src,ignore_errors=True);shutil.copytree(r/'tools/apk-sans-gradle/src',src)
for p in src.rglob('*.java'):p.write_text(p.read_text().replace('package fr.pupitre.atelier;','package fr.pupitre.atelier;\nimport fr.pupitre.atelier.cinematic.R;').replace('fr.pupitre.atelier.files','fr.pupitre.atelier.cinematic.files'))
m=(r/'tools/apk-sans-gradle/AndroidManifest.xml').read_text().replace('package="fr.pupitre.atelier"','package="fr.pupitre.atelier.cinematic"').replace('android:name=".MainActivity"','android:name="fr.pupitre.atelier.MainActivity"').replace('android:name=".FilesProvider"','android:name="fr.pupitre.atelier.FilesProvider"').replace('fr.pupitre.atelier.files','fr.pupitre.atelier.cinematic.files').replace('android:versionCode="45"',f'android:versionCode="{code}"').replace('android:versionName="3.9.0"',f'android:versionName="{version}-natif-test"').replace('android:label="@string/app_name"','android:label="Pupitre Cinematic"')
(o/'AndroidManifest.xml').write_text(m);jar=sdk/'platforms/android-36/android.jar'
for d in ('classes','gen'):shutil.rmtree(o/d,ignore_errors=True);(o/d).mkdir()
run(bt/'aapt2','compile','--dir',r/'app/src/main/res','-o',o/'res.zip')
run(bt/'aapt2','link','-o',o/'base.apk','-I',jar,'--manifest',o/'AndroidManifest.xml','--java',o/'gen','-A',assets,'-0','ogg','-0','wav','-0','woff2','-0','pseg','-0','flac','--min-sdk-version','24','--target-sdk-version','36',o/'res.zip')
(o/'sources.txt').write_text('\n'.join(str(p) for d in ('src','gen') for p in sorted((o/d).rglob('*.java'))))
run('java','com.sun.tools.javac.Main','-source','8','-target','8','-bootclasspath',jar,'-d',o/'classes','@'+str(o/'sources.txt'))
(o/'classes.txt').write_text('\n'.join(str(p) for p in sorted((o/'classes').rglob('*.class'))))
run('bash',bt/'d8','--lib',jar,'--min-api','24','--output',o,'@'+str(o/'classes.txt'))
shutil.copy(o/'base.apk',o/'unsigned.apk')
with zipfile.ZipFile(o/'unsigned.apk','a') as z:
 z.write(o/'classes.dex','classes.dex')
 for p in lib.glob('*.so'):z.write(p,'lib/arm64-v8a/'+p.name,compress_type=zipfile.ZIP_STORED)
run(bt/'zipalign','-f','-P','16','4',o/'unsigned.apk',o/'aligned.apk')
final=o/f'Pupitre-Cinematic-{version}-natif-test-arm64.apk'
run(bt/'apksigner','sign','--ks',r/'tools/cinematic/test-signing.keystore','--ks-pass','pass:android','--key-pass','pass:android','--out',final,o/'aligned.apk')
run(bt/'apksigner','verify','--verbose','--print-certs',final);run(bt/'zipalign','-c','-P','16','4',final)
run(bt/'aapt2','dump','badging',final)
with zipfile.ZipFile(base) as old,zipfile.ZipFile(final) as new:
 sounds=[n for n in old.namelist() if n.startswith('assets/www/samples/') and not n.endswith('/')]
 for n in sounds:assert old.read(n)==new.read(n),n
 assert new.testzip() is None
 for p in (r/'app/src/main/assets/www').rglob('*'):
  if p.is_file():assert new.read('assets/www/'+str(p.relative_to(r/'app/src/main/assets/www')))==p.read_bytes()
report={'version':version,'versionCode':code,'baseSHA256':hashlib.sha256(base.read_bytes()).hexdigest(),'apkSHA256':hashlib.sha256(final.read_bytes()).hexdigest(),'soundEntriesIdentical':len(sounds),'sourceAssetsVerified':True,'androidPhysicalDeviceTest':False,'nativeLibrariesReused':x.reuse_native}
(o/'verification.json').write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2));print(final)


