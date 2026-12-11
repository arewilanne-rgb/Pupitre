#!/bin/bash
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
SDK=${ANDROID_SDK_ROOT:?Set ANDROID_SDK_ROOT};BT=${BUILD_TOOLS:-$SDK/build-tools/36.0.0};JAR=$SDK/platforms/android-36/android.jar;OUT=$ROOT/build/cinematic
mkdir -p "$OUT/classes" "$OUT/gen" "$OUT/src"
cp -r "$ROOT/tools/apk-sans-gradle/src/." "$OUT/src/"
python3 - "$ROOT" "$OUT" <<'PY'
from pathlib import Path
import sys
r,o=map(Path,sys.argv[1:]);s=(r/'tools/apk-sans-gradle/AndroidManifest.xml').read_text().replace('package="fr.pupitre.atelier"','package="fr.pupitre.atelier.cinematic"').replace('android:name=".MainActivity"','android:name="fr.pupitre.atelier.MainActivity"').replace('android:name=".FilesProvider"','android:name="fr.pupitre.atelier.FilesProvider"').replace('fr.pupitre.atelier.files','fr.pupitre.atelier.cinematic.files').replace('android:versionCode="45"','android:versionCode="99"').replace('android:versionName="3.9.0"','android:versionName="3.26.1-cinematic-test"').replace('android:label="@string/app_name"','android:label="Pupitre Cinematic"');(o/'AndroidManifest.xml').write_text(s)
for p in (o/'src').rglob('*.java'):p.write_text(p.read_text().replace('package fr.pupitre.atelier;','package fr.pupitre.atelier;\nimport fr.pupitre.atelier.cinematic.R;').replace('fr.pupitre.atelier.files','fr.pupitre.atelier.cinematic.files'))
PY
"$BT/aapt2" compile --dir "$ROOT/app/src/main/res" -o "$OUT/res.zip"
"$BT/aapt2" link -o "$OUT/base.apk" -I "$JAR" --manifest "$OUT/AndroidManifest.xml" --java "$OUT/gen" -A "$ROOT/app/src/main/assets" -0 ogg -0 wav -0 woff2 -0 pseg -0 flac --min-sdk-version 24 --target-sdk-version 36 "$OUT/res.zip"
find "$OUT/src" "$OUT/gen" -name '*.java' > "$OUT/sources.txt"
if command -v javac >/dev/null 2>&1; then
  javac -source 8 -target 8 -bootclasspath "$JAR" -d "$OUT/classes" @"$OUT/sources.txt"
elif java --list-modules 2>/dev/null | rg -q "^jdk.compiler@"; then
  java com.sun.tools.javac.Main -source 8 -target 8 -bootclasspath "$JAR" -d "$OUT/classes" @"$OUT/sources.txt"
else
  java -jar "${ECJ_JAR:?Set ECJ_JAR if javac is unavailable}" -source 8 -target 8 -bootclasspath "$JAR" -d "$OUT/classes" @"$OUT/sources.txt"
fi
find "$OUT/classes" -name '*.class' > "$OUT/classes.txt"
bash "$BT/d8" --lib "$JAR" --min-api 24 --output "$OUT" @"$OUT/classes.txt"
cp "$OUT/base.apk" "$OUT/unsigned.apk"
(cd "$OUT" && zip -q -0 unsigned.apk classes.dex)
"$BT/zipalign" -f -p 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"
KEY=$ROOT/tools/cinematic/test-signing.keystore
[ -f "$KEY" ] || keytool -genkeypair -keystore "$KEY" -storepass android -keypass android -alias cinematic -keyalg RSA -keysize 2048 -validity 10000 -dname 'CN=Pupitre Test' >/dev/null 2>&1
# Publish only a complete archive after all checks succeed.
FINAL="$OUT/Pupitre-Cinematic-3.26.1-test.apk"
STAGED="$OUT/Pupitre-Cinematic-staged.apk"
"$BT/apksigner" sign --ks "$KEY" --ks-pass pass:android --key-pass pass:android --out "$STAGED" "$OUT/aligned.apk"
"$BT/apksigner" verify --verbose --print-certs "$STAGED"
"$BT/zipalign" -c -v 4 "$STAGED" > "$OUT/zipalign-verification.log"
python3 - "$STAGED" <<'VERIFY'
import sys,zipfile,struct
p=sys.argv[1]
with zipfile.ZipFile(p) as z:
    if z.testzip() is not None: raise SystemExit('APK CRC verification failed')
    for n in ['AndroidManifest.xml','classes.dex','resources.arsc']: z.getinfo(n)
    i=z.getinfo('resources.arsc')
    with open(p,'rb') as f:
        f.seek(i.header_offset);h=f.read(30)
    size,extra=struct.unpack_from('<HH',h,26)
    if i.compress_type!=0 or (i.header_offset+30+size+extra)%4:raise SystemExit('resources.arsc not mmap-compatible')
print('APK ZIP, CRC, required entries and resources alignment verified')
VERIFY
mv -f "$STAGED" "$FINAL"
ls -l "$FINAL"


