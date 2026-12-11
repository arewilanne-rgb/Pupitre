# Construire l'appli sans Gradle

Cette méthode sert quand les dépôts Google (Gradle, AndroidX) sont inaccessibles. La coque native est réécrite en Java, sans AndroidX (`src/`), et le manifeste est autonome. L'interface web reste celle de `app/src/main/assets` ; son JavaScript est converti pour les WebView anciennes (Chrome 61+) par esbuild s'il est installé (`npm i esbuild`).

Prérequis sous Ubuntu :
- paquets `aapt`, `apksigner`, `zipalign`, `dalvik-exchange`, plus un JDK ;
- `android.jar` des API 34 (pour les ressources) et 35 (pour le code), par exemple depuis le dépôt GitHub Sable/android-platforms ;
- pour le bundle : `bundletool.jar` (https://github.com/google/bundletool/releases).

APK de test : `./build.sh` produit `out/Pupitre.apk` (signé avec une clé locale `pupitre.keystore`, à ne pas utiliser pour le Play Store).

App Bundle pour le Play Store, après `build.sh` :

    UPLOAD_KS=/chemin/pupitre-upload.jks UPLOAD_PW=<mot de passe> BUNDLETOOL=/chemin/bundletool.jar ./build_aab.sh

produit `out/Pupitre-<version>.aab`, signé avec la clé d'importation et vérifié par `bundletool validate`.

Le numéro de version se change à trois endroits : `build.sh` (`--version-code`, `--version-name`), `AndroidManifest.xml` d'ici, et `app/build.gradle.kts`. Chaque envoi sur le Play Store exige un `versionCode` plus grand que le précédent.


