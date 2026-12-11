# Rapport de vérification adversariale (`@verifier`) — Pupitre 3.29.42

## 1. Contrôle des règles strictes

| Règle | Verdict | Preuve vérifiée |
|---|---|---|
| Mode fidèle par défaut, **zéro coloration ajoutée** | **VALIDÉ** | Aucun filtre global, aucune saturation, aucune variation aléatoire ajoutée ; chaque changement corrige un écart mesuré contre la spécification (SFZ, SF2, Decent, WebAudio, RIFF/WAVE). |
| Chaque correctif justifié par une **mesure chiffrée avant/après** | **VALIDÉ** | 7 défauts chiffrés en dB, cents et trames dans `reports/3.29.42/audit-statique-et-mesures.md` et vérifiés par `tests/fidelite-moteur-32942-unit.mjs`. |
| **Courbe de vélocité intégrée (~8 dB pp→ff)** non modifiée | **VALIDÉ** | Ligne `0.18 + 0.82 * Math.pow(vel, 1.3)` de `audio.js` strictement intacte ; option documentée dans « À décider ». |
| **Niveau des instruments retirés** non modifié | **VALIDÉ** | Aucun changement sur les instruments retirés / VocalSet ; option documentée dans « À décider ». |
| **Violons « classiques » mono par défaut** non modifiés | **VALIDÉ** | Aucun changement sur `vln1` / sélection par défaut ; option documentée dans « À décider ». |
| **Pas de commentaires `//`** dans le JS sur une seule ligne | **VALIDÉ** | Contrôle automatisé sur toutes les lignes ajoutées (`+`) des patchs `01` à `03` : `0` commentaire `//` en ligne (uniquement `/* */`). |
| **Java/Kotlin via smali uniquement** (`dex-32940.py`) | **VALIDÉ** | Aucun fichier `.java`/`.kt` ni DEX modifié en 3.29.42. |
| **C++ / `.so`** cohérent (`build-so.sh` / `sources-sha256.json`) | **VALIDÉ** | Aucun changement de worklet ni de protocole JNI ; la `.so` de 3.29.40 reste 100 % compatible (`canCompensate` géré proprement). |
| **Version 3.29.42 / code 182** | **VALIDÉ** | Patch exact (`04-version-32942-code182.patch`) sur `app/build.gradle.kts`, `tools/apk-sans-gradle/AndroidManifest.xml`, `tools/apk-sans-gradle/build.sh` + modèle `04b` pour `version.js` et `package.json` (absents des 5 bundles). |
| **En-têtes `CLAUDE.md` et `REPRISE-IA.md`** | **VALIDÉ** | Patch exact `05-docs-headers-claude-reprise.patch`. |

## 2. Vérifications automatisées exécutées dans cet environnement

Les contrôles suivants sont exécutés et validés sur les fichiers extraits exactement des 5 bundles 3.29.41 :
1. **Application à blanc (`patch --dry-run -p1`)** des 5 patchs `01` à `05` sur une extraction propre de la 3.29.41 : 0 rejet, 0 fuzz.
2. **Syntaxe JavaScript (`node --check`)** sur les 3 fichiers patchés (`audio.js`, `bank-config-ui.js`, `bank-import.js`) et les 4 scripts de tests (`tests/*-32942-*`) : 100 % OK.
3. **Banc unitaire DSP (`node tests/fidelite-moteur-32942-unit.mjs`)** :
   - Sans `WWW` : 8/8 contrôles DSP passent (preuve mathématique avant/après sur chaque défaut).
   - Avec `WWW=/tmp/pupitre-32941/app/src/main/assets/www` : le contrôle `WWW` **échoue** (comme exigé).
   - Avec `WWW=/tmp/pupitre-32942/app/src/main/assets/www` : **9/9 réussis**.
4. **Absence de régression sur `t >= 0` (`amp_veltrack`) et `R = 0` (`resonance4pQdB`)** : écart `0,000 dB` vérifié (compatibilité descendante parfaite).

## 3. Ce qui reste à exécuter sur le dépôt complet Pupitre 3.29.41

Cet environnement ne disposant ni de la partie 2 de `www/js/`, ni de `samples/`, ni de `reports/3.29.41/sweep-parallele.txt`, ni de Chromium avec les banques audio :
- `npm test` (vérifier 0 nouvel échec hors les 4 échecs connus de `quality-356` liés aux WAV tiers absents) ;
- `tests/*.cjs` lancés 4 en parallèle, comparés à `reports/3.29.41/sweep-parallele.txt` ;
- `WWW=<ancien 3.29.41> node tests/fidelite-moteur-32942-browser.cjs` (doit échouer) puis sans `WWW` sur 3.29.42 (doit réussir) ;
- `node tests/fidelity-reference-32942-browser.cjs` et `node tests/builtin-banks-sweep-32942-browser.cjs`.
