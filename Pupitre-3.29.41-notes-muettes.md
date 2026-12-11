# Pupitre 3.29.41 — notes muettes et violons trop bas

Base : 3.29.40 (code 180) → 3.29.41 (code 181). Seuls le code JS et le manifeste changent ; la bibliothèque native et le DEX sont ceux de 3.29.40.

## Ce qui a été cherché

Toutes les notes de toutes les tessitures ont été rendues, pour chacun des 115 instruments jouables, avec de vraies pistes (bus, panoramique, scène) et le rendu hors ligne de l'export. Chaque note a été contrôlée trois fois :

- est-elle muette ?
- s'éteint-elle avant la fin de la note tenue ?
- quel est son niveau tenu, comparé aux autres instruments ?

Les articulations tenu, détaché, pizzicato, trémolo et accent ont été contrôlées sur les instruments Présence.

## Corrigé

### 1. Notes muettes des instruments Présence

Les prises enregistrées sont parfois espacées de plus de deux fois la transposition permise (4 demi-tons). Les notes situées entre deux prises ne trouvaient alors aucun échantillon et ne sonnaient pas.

| Instrument | Notes muettes avant | Cause |
|---|---|---|
| Cor natif, tenu et détaché | 65 à 69 (fa3–la3, notation française) | prises tenues 60 puis 74 |
| Piano Kawai | 29–31, 41–43, 89–91, 101–103 | prises tous les 12 demi-tons aux extrêmes |
| Flûte native, détaché | 58 à 64 | détaché enregistré à partir de 69 seulement |

Correction :

- la prise tenue la plus proche joue la note, transposée de 7 demi-tons au plus, uniquement quand une prise existe de chaque côté ;
- un détaché absent à cette hauteur est joué par la prise tenue, comme c'était déjà le cas quand l'articulation manque partout.

Fichiers : `performance.js` (sélection Présence) et `samples.js` (même règle hors mode Présence).

### 2. Cor d'origine envoyé vers une prise inexistante

Quand un cor ou une flûte d'origine passe par les prises natives, la distance était mesurée à toutes les prises, sourdine comprise. Une note tenue proche d'une prise en sourdine était donc envoyée vers les prises natives, qui ne la jouaient pas.

La distance est maintenant mesurée aux prises de l'articulation jouée. Pour ces notes, c'est le cor d'origine qui joue, avec son propre échantillon proche, plutôt qu'une prise native transposée. Fichier : `performance-routing.js`.

### 3. Pupitre de violons natifs 6 à 7 dB trop bas

Niveau tenu médian sur la tessiture commune, comparé à l'instrument d'origine équivalent :

| Instrument Présence | Écart |
|---|---|
| Violoncelles natifs | −0,7 dB |
| Cor natif | −1,3 dB |
| Flûte native | −0,6 dB |
| Violons natifs, avant | **−7,2 dB** |
| Violons natifs, maintenant | −2,8 dB |

Les violons étaient enterrés sous les violoncelles dans un tutti. Leur niveau Présence passe de 0,72 à 1,2 (+4,4 dB) dans `samples/manifest.json`. Le timbre ne change pas.

## Vérifié sans défaut

- Après correction, aucune note muette sur les 115 instruments ni dans les articulations testées.
- Les fins de notes signalées ne concernent que des sons qui s'éteignent naturellement (piano aigu, harpe, xylophone, guitare…).

## À décider (non modifié)

1. **Écart pp → ff des instruments d'origine.** La courbe intégrée donne environ 8 dB entre pp et ff, et 15 dB sur toute l'étendue, sans changement de timbre en mode fidèle. Les instruments Présence ont, eux, 27 à 32 dB et de vraies nuances enregistrées. Élargir la courbe rendrait les nuances plus crédibles, mais changerait l'équilibre de tous les projets existants. À valider avant d'y toucher.
2. **Anciens ensembles vocaux et legato vocal enregistré.** Ce sont des instruments retirés : ils restent jouables dans les anciens projets, mais ne sont plus proposés. Ils jouent 15 à 25 dB sous le chœur réel, car les fichiers VocalSet sont enregistrés très bas (crête −35 dBFS). Le bouton « remplacer » des anciens projets reste la bonne voie. Les relever changerait le mixage de projets déjà réglés.
3. **Legato vocal masculin, nuance forte, mi2–fa♯2.** La seule prise forte dure 0,27 s : une note tenue s'arrête donc tôt. La couverture est déjà annoncée comme « partielle, prises finies ».
4. **Violons « classiques » (échantillon GM mono)** restent le réglage par défaut, conformément au choix fait en 3.20.1.

## Tests

- Nouveau : `tests/silent-notes-32941-browser.cjs`. Avec 3.29.40 (`WWW=<ancien www>`), les 7 contrôles échouent ; avec 3.29.41, ils réussissent tous.
- Node : 241 tests réussis. Les 4 échecs de `quality-356` viennent de fichiers WAV tiers absents des sources (`tests/fixtures/mark`) et n'ont aucun lien avec ces changements.
- Balayage navigateur complet (4 tests en parallèle) : 61 échecs, contre 63 en 3.29.40. Cinq tests réussissent désormais. Trois échouent sous charge mais réussissent lancés seuls (`external-browser`, `fidelity-ui-32916`, `speaker-32922-browser`). Détails dans `reports/3.29.41/echecs-vs-3.29.40.txt`.


