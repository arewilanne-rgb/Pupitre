#!/bin/bash
# Construction de l'APK sans Gradle : aapt2 (ressources), javac, dx (dex), zipalign, apksigner.
set -e
cd "$(dirname "$0")"
PROJ=${PROJ:-$(cd ../.. && pwd)}
BT=/usr/lib/android-sdk/build-tools/debian
JAR=/tmp/ap/android-35/android.jar
RESJAR=/tmp/ap/android-34/android.jar
OUT=out; rm -rf $OUT; mkdir -p $OUT/gen $OUT/classes $OUT/res
# 0. interface : copie des fichiers web, code JavaScript converti pour les anciennes WebView (Chrome 61+)
ESBUILD=${ESBUILD:-$(command -v esbuild || echo /home/claude/tools-esb/node_modules/.bin/esbuild)}
cp -r $PROJ/app/src/main/assets $OUT/assets
W=$OUT/assets/www
if [ -x "$ESBUILD" ]; then
  # Un seul fichier minifié au lieu de ~70 modules : démarrage plus rapide et APK plus léger sur téléphone.
  # SPLIT=1 garde les modules séparés (convertis), pour les tests qui importent un module précis.
  if [ "${SPLIT:-0}" = 1 ]; then
    (cd $PROJ/app/src/main/assets/www && "$ESBUILD" $(find js -name "*.js") --outdir=$OLDPWD/$W/js --target=chrome61 --format=esm --log-level=warning)
  else
    (cd $PROJ/app/src/main/assets/www && "$ESBUILD" js/app.js --bundle --minify --format=esm --target=chrome61 --outfile=$OLDPWD/$W/js/pupitre.js --log-level=warning)
    # 3.29.38 : les Web Workers sont chargés par URL (new URL('./…-worker.js', import.meta.url)) et non importés :
    # chacun est construit à part, à côté de pupitre.js, sinon le nettoyage ci-dessous les supprimait (calculs de
    # salles et de boucles renvoyés sur le fil principal sans message).
    WORKERS=$(cd $PROJ/app/src/main/assets/www && ls js/*-worker.js)
    for w in $WORKERS; do
      (cd $PROJ/app/src/main/assets/www && "$ESBUILD" "$w" --bundle --minify --format=esm --target=chrome61 --outfile=$OLDPWD/$W/$w --log-level=warning)
    done
    find $W/js -name "*.js" ! -name pupitre.js ! -name '*-worker.js' -delete; find $W/js -type d -empty -delete
    for w in $WORKERS; do test -s $W/$w || { echo "worker manquant : $w"; exit 1; }; done
    sed -i 's#js/app.js#js/pupitre.js#' $W/index.html
  fi
else
  echo "esbuild absent : code JavaScript copié tel quel (WebView récente requise)"
fi
# 1. ressources
$BT/aapt2 compile --dir $PROJ/app/src/main/res -o $OUT/res.zip
$BT/aapt2 link -o $OUT/base.apk -I $RESJAR --manifest AndroidManifest.xml --java $OUT/gen \
  -A $OUT/assets -0 ogg -0 mp3 -0 woff2 --min-sdk-version 24 --target-sdk-version 36 \
  --version-code 182 --version-name 3.29.42 $OUT/res.zip
# 2. code Java (cible Java 8 pour dx)
javac -nowarn -source 8 -target 8 -bootclasspath $JAR -d $OUT/classes $(find src $OUT/gen -name "*.java") 2>&1 | grep -v "warning\|^Note" || true
# 3. dex
java -jar $BT/lib/dx.jar --dex --min-sdk-version=24 --output=$OUT/classes.dex $OUT/classes
# 4. assemblage, alignement, signature
cp $OUT/base.apk $OUT/unsigned.apk
(cd $OUT && zip -q -0 unsigned.apk classes.dex)
$BT/zipalign -f -p 4 $OUT/unsigned.apk $OUT/aligned.apk
[ -f pupitre.keystore ] || keytool -genkeypair -keystore pupitre.keystore -storepass pupitre -keypass pupitre -alias pupitre -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Pupitre, O=Pupitre, C=FR" >/dev/null 2>&1
$BT/apksigner sign --ks pupitre.keystore --ks-pass pass:pupitre --key-pass pass:pupitre --ks-key-alias pupitre --min-sdk-version 24 --out $OUT/Pupitre.apk $OUT/aligned.apk
$BT/apksigner verify --print-certs $OUT/Pupitre.apk | head -3
ls -la $OUT/Pupitre.apk


