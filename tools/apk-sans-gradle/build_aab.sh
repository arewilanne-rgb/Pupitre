#!/bin/bash
# App Bundle (.aab) pour le Play Store, sans Gradle. À lancer après build.sh (réutilise out/).
#   UPLOAD_KS=chemin/vers/pupitre-upload.jks UPLOAD_PW=motdepasse bash build_aab.sh
# Outils : aapt2 (ressources au format protobuf), bundletool (https://github.com/google/bundletool), jarsigner.
set -e
cd "$(dirname "$0")"
BT=/usr/lib/android-sdk/build-tools/debian
RESJAR=/tmp/ap/android-34/android.jar
BUNDLETOOL=${BUNDLETOOL:-/home/claude/bt/bundletool.jar}
UPLOAD_KS=${UPLOAD_KS:?indiquer la clé d\'importation (UPLOAD_KS)}
UPLOAD_PW=${UPLOAD_PW:?indiquer son mot de passe (UPLOAD_PW)}
UPLOAD_ALIAS=${UPLOAD_ALIAS:-upload}
VCODE=$(grep -o 'version-code [0-9]*' build.sh | cut -d' ' -f2)
VNAME=$(grep -o 'version-name [0-9.]*' build.sh | cut -d' ' -f2)
OUT=out; A=$OUT/aab; rm -rf $A; mkdir -p $A/base/manifest $A/base/dex
[ -f $OUT/classes.dex ] && [ -f $OUT/res.zip ] || { echo "lancer build.sh d'abord"; exit 1; }
# 1. ressources au format protobuf (exigé dans un bundle)
$BT/aapt2 link --proto-format -o $A/proto.zip -I $RESJAR --manifest AndroidManifest.xml \
  -A $OUT/assets --min-sdk-version 24 --target-sdk-version 36 \
  --version-code $VCODE --version-name $VNAME $OUT/res.zip
# 2. module « base » : manifest/, dex/, res/, assets/, resources.pb
(cd $A/base && unzip -q ../proto.zip && mv AndroidManifest.xml manifest/)
cp $OUT/classes.dex $A/base/dex/
(cd $A/base && zip -q -r -D ../base.zip .)
# 3. bundle : les échantillons .ogg restent non compressés (lecture directe, déjà compressés)
cat > $A/config.json <<'EOF'
{ "compression": { "uncompressedGlob": ["assets/**/*.ogg", "assets/**/*.woff2"] } }
EOF
java -jar $BUNDLETOOL build-bundle --modules=$A/base.zip --config=$A/config.json --output=$A/Pupitre.aab --overwrite
# 4. signature avec la clé d'importation (Play App Signing re-signe ensuite avec la clé de Google)
jarsigner -sigalg SHA256withRSA -digestalg SHA-256 -keystore "$UPLOAD_KS" -storepass "$UPLOAD_PW" \
  $A/Pupitre.aab "$UPLOAD_ALIAS" >/dev/null
jarsigner -verify $A/Pupitre.aab | tail -1
java -jar $BUNDLETOOL validate --bundle=$A/Pupitre.aab | head -5
cp $A/Pupitre.aab $OUT/Pupitre-$VNAME.aab
ls -la $OUT/Pupitre-$VNAME.aab


