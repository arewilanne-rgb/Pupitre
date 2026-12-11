# Guide d'application et de validation sur le dépôt Pupitre 3.29.41 → 3.29.42

## 1. Sauvegarder la base 3.29.41 pour la preuve avant/après (`WWW=…`)

```bash
cp -a app/src/main/assets/www /tmp/pupitre-www-32941
```

## 2. Appliquer les patchs 3.29.42

```bash
for p in \
  patches/3.29.42/01-audio-fidelite-filtres-veltrack-comp-glide-export.patch \
  patches/3.29.42/02-bank-config-ui-level-peak-console.patch \
  patches/3.29.42/03-bank-import-wav-pcm24-smpl.patch \
  patches/3.29.42/04-version-32942-code182.patch \
  patches/3.29.42/05-docs-headers-claude-reprise.patch; do
  git apply --check "$p" && git apply "$p"
done
```

Mettre ensuite à jour les deux fichiers absents des bundles (`version.js` et `package.json`) d'après `patches/3.29.42/04b-version-js-and-package-json.template.patch` :
- `app/src/main/assets/www/js/version.js` → `3.29.42` / `182`
- `package.json` → `"version": "3.29.42"`

Copier les notes, rapports et nouveaux tests dans le dépôt :
- `Pupitre-3.29.42-fidelite-moteur.md`
- `reports/3.29.42/*`
- `tests/fidelite-moteur-32942-unit.mjs`
- `tests/fidelite-moteur-32942-browser.cjs`
- `tests/fidelity-reference-32942-browser.cjs`
- `tests/builtin-banks-sweep-32942-browser.cjs`

## 3. Vérification avant/après (condition de fin)

```bash
# A. Banc unitaire DSP : doit échouer sur WWW 3.29.41 et réussir sur 3.29.42
WWW=/tmp/pupitre-www-32941 node tests/fidelite-moteur-32942-unit.mjs   # échec attendu sur contrôle WWW
WWW=app/src/main/assets/www node tests/fidelite-moteur-32942-unit.mjs  # 9/9 PASS

# B. Test navigateur de non-régression : doit échouer sur 3.29.41, réussir sur 3.29.42
CHROMIUM_PATH=/usr/bin/chromium WWW=/tmp/pupitre-www-32941 node tests/fidelite-moteur-32942-browser.cjs
CHROMIUM_PATH=/usr/bin/chromium node tests/fidelite-moteur-32942-browser.cjs

# C. Suite Node complète (hors 4 échecs connus quality-356 WAV tiers absents)
npm test

# D. Balayage navigateur complet (4 en parallèle, comparer à reports/3.29.41/sweep-parallele.txt)
ls tests/*.cjs | xargs -P 4 -I {} sh -c 'CHROMIUM_PATH=/usr/bin/chromium node "{}" >/tmp/log-$(basename "{}").txt 2>&1 && echo "PASS {}" || echo "FAIL {}"' | tee reports/3.29.42/sweep-parallele.txt

# E. Fidélité de référence sur banques importées (SFZ, SF2, Decent)
CHROMIUM_PATH=/usr/bin/chromium BANK_FILE=/chemin/banque.zip REPORT_OUT=reports/3.29.42/fidelity-reference.json node tests/fidelity-reference-32942-browser.cjs

# F. Balayage des 115+ banques intégrées et Présence
CHROMIUM_PATH=/usr/bin/chromium REPORT_OUT=reports/3.29.42/builtin-sweep.json node tests/builtin-banks-sweep-32942-browser.cjs
```

## 4. Construction de l'APK 3.29.42 (code 182)

Même procédure qu'en 3.29.40/3.29.41 (interface seule ; `.so` et DEX de 3.29.40 inchangés) :

```bash
python3 tools/cinematic/release-32925.py /chemin/Pupitre-3.29.25.apk
```


