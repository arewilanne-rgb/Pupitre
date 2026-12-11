from pathlib import Path
import json,re
R=Path(__file__).resolve().parents[2];O=R/'reports/live-3.29.20'
main=json.loads((O/'main/browser.json').read_text());count=json.loads((O/'count-in/browser.json').read_text());real=json.loads((O/'real-samples.json').read_text());apk=json.loads((O/'apk-verification.json').read_text())
assert main['success'] and count['success']
unit=(O/'unit-available.log').read_text();assert 'fail 0' in unit
passed=int(re.search(r'pass (\d+)',unit)[1])
for f in ['reader-regression.log','midi-regression.log']:assert 'FAIL' not in (O/f).read_text() and 'AssertionError' not in (O/f).read_text()
checks=sum((O/f).read_text().count('PASS ') for f in ['reader-regression.log','midi-regression.log'])
summary={'version':'3.29.20','base':'3.29.19','availableUnitTestsPassed':passed,'newLiveChecks':len(main['tests'])+len(count['tests']),'regressionBrowserChecks':checks,'realSampleRenders':6,'physicalAndroid':False,'physicalMIDI':False,'nativeCodeChanged':False,'audioJSChanged':False,'missingUnitMedia':['tests/fixtures/mark/Aggressive Bows/Aggressive Bows G3.wav','tests/fixtures/mark/Aggressive Bows/Ex. Aggressive Bows G3.wav','tests/fixtures/mark/IRs/A Bit Roomy 2.wav']}
(O/'validation-summary.json').write_text(json.dumps(summary,indent=2))
t='''# Pupitre 3.29.20 — Jeu live

Base réelle : **3.29.19**, version Android **160**, même paquet Cinematic et même certificat de signature. Sources exactes et résultats fournis. Aucun appareil Android n’a été utilisé ici.

## Pour jouer immédiatement

1. Installer l’APK par-dessus la version actuelle, **sans désinstaller**. Les banques déjà installées n’ont pas besoin d’un nouvel import pour ouvrir cette vue.
2. Choisir une piste instrument, ouvrir **Clavier → Jeu live**. Le clavier reste jouable ; le panneau n’est pas une fenêtre modale.
3. **Curseurs** : Expression, Nuance/matière et Timbre auteur selon les contrôles réellement disponibles. La force des prochaines notes est distincte de l’expression des notes déjà tenues.
4. **Pad XY** : choisir les deux axes puis glisser. Les banques comme Auras Lair retrouvent par défaut leurs axes X/Y d’origine. L’axe Y augmente vers le haut.
5. **Positions** : régler le son, puis utiliser **Mémoriser** sous Retenu, Ouvert ou Intense. Le bouton nommé rappelle ensuite cette position en environ 240 ms. Ces emplacements démarrent vides : aucun gain ou effet spectaculaire prédéfini n’est imposé.
6. Pour le sustain tactile, utiliser **Tenir les notes**, dans la navigation du clavier. CC64 reste réservé à la pédale MIDI ; arrêter le sustain ou Couper le son permet de libérer les notes.

**MIDI…** permet de choisir une commande puis de bouger un contrôleur. L’apprentissage et ses valeurs sont conservés pour cette piste et cet instrument. Les affectations s’appliquent lorsque Jeu live est ouvert. Les CC auteur reconnus agissent directement ; CC11 pilote un gain simple en l’absence de commande d’expression propre à la banque. Un CC1 dépourvu de nuance auteur n’ajoute pas de filtre ou vibrato dans ce mode. Le premier message d’apprentissage affecte le contrôleur sans déplacer brutalement le son ; le suivant joue la commande.

## Ce que chaque commande peut faire

| Commande | Comportement | Fidélité et portée |
|---|---|---|
| Expression | Commande CC11 auteur si disponible, sinon gain de 0 à 1 du bus de piste existant | Pas de compresseur, normalisation, égaliseur, harmonique ou réverbération supplémentaire. |
| Nuance / matière | CC1 déclaré, ou mélange de volume de couches compatible | Si la banque ne fournit pas ce contrôle : indication de la vélocité au déclenchement ; aucune couche inventée. |
| Timbre auteur | Filtre déclaré par le preset, lorsqu’il est compatible | Pas de filtre supplémentaire proposé sur une banque qui n’en a pas. La disponibilité ne certifie pas une équivalence DSP avec le lecteur original. |
| Force des notes | Vélocité des notes suivantes, tactile ou MIDI, lorsque l’utilisateur choisit explicitement cette force | **Suivre le clavier** retire cet écrasement. Une position mémorisée sans réglage de force conserve ce mode et la vélocité MIDI. |
| Pad XY | Deux commandes choisies parmi les contrôles compatibles et gain/vélocité | Les valeurs et lois de mélange viennent du preset ; aucun gonflement automatique au centre. |
| Articulations | Boutons des articulations distinctes déclarées dans la cartographie de ce même instrument | Changent les prochaines notes ; ne transforment pas une note déjà tenue. Aucun instrument de projet remplacé. Les articulations séparées dans d’autres instruments restent accessibles par les liens et sélecteurs existants. |
| Positions | Trois réglages mémorisés par piste, liés à l’instrument, transition lissée | Les noms n’appliquent aucune esthétique sonore automatique. |

Les commandes indiquent **Pendant la tenue**, **Prochaine attaque**, **enregistrable** ou **direct seulement**. Un curseur indisponible n’a pas de faux traitement de remplacement. La limitation Dynamics/waveshaper d’Auras Lair demeure explicitement signalée.

## Enregistrement et relecture

Le bouton **● Gestes et notes** utilise l’enregistrement du studio et son décompte. Il enregistre les notes et les gestes suivants :

- Expression par gain, dans la courbe Expression existante.
- Mélanges de couches Decent à gain linéaire/dB, y compris les deux axes Auras, et contrôles SFZ de gain/fondu de CC compatibles, dans des courbes liées à l’instrument.
- Articulation choisie au déclenchement de chaque note, conservée avec la prise.

Les courbes de couches sont relues dans les événements de notes, donc reprises par la lecture directe, les rendus préparés, le gel et l’export **audio**. Les points sont quantifiés à 1/48 de temps, les gestes sont filtrés à l’entrée et chaque courbe est bornée à 50 000 points. Une nouvelle prise conserve les données hors de son intervalle et les autres contrôleurs. Les anciennes courbes et projets restent présents ; les courbes de couches ne sont actives que pour l’instrument correspondant.

**Limites de cette livraison :** les mouvements de filtre, ADSR, vibrato et effets sont utilisables en direct lorsqu’ils sont déjà compatibles, mais leur enregistrement/relecture arbitraire n’est pas ajouté. L’éditeur de courbes générales reste celui du studio ; les nouvelles courbes de couches sont enregistrées en jouant. L’export MIDI standard ne restitue pas ces courbes de contrôles internes. La reprise en mode Touch d’une courbe de couche déjà programmée sur une note en cours n’est pas complète : pour une nouvelle interprétation, repartir d’une prise sans cette courbe en lecture. Aucune prétention de compatibilité universelle avec les automations d’un autre lecteur.

Un garde au lancement évite aussi de désarmer l’enregistrement pendant que le transport ou le décompte se prépare. Les sons continuent d’utiliser les mécanismes existants de préchargement et de libération.

## Vérifications exécutées

'''
t+=f'- **{passed} tests unitaires disponibles réussis**, dont six nouveaux sur les commandes, les valeurs liées à l’instrument, les articulations et la fusion des prises.\n'
t+=f'- **{len(main["tests"])} scénarios dans l’application complète sans décompte**, puis les mêmes **{len(count["tests"])} avec décompte** : ouverture, notes tenues, pad, apprentissage MIDI injecté, positions, enregistrement/export, différentes dimensions et réouverture.\n'
t+=f'- **{checks} contrôles de régression navigateur** : lecteur de banques et routage MIDI auteur, tous réussis.\n'
t+='- Sur fixture à quatre prises différentes : sources tenues inchangées pendant le mouvement ; au voisinage d’un coin, gains ≈0,9104 / 0,0256 / 0,0622 / 0,0018. Le point exact reste déterminé par la position du doigt.\n'
move=main['tests'][4]['result'];t+=f'- Export de la prise : **{move["points"]} points sur l’axe X**, courbe présente dans les notes ; différence maximale avec le même rendu tenu à une position fixe : **{move["movementDifference"]:.8f}**. Cette différence confirme que le geste modifie réellement le rendu, pas seulement l’affichage.\n'
t+='- Interfaces contrôlées à 1280×800, 800×1280 et 480×850 sur navigateur : clavier et panneau restent accessibles. Contrôle visuel interne effectué ; aucune capture d’écran présentée comme validation Android.\n'
t+='- **Six rendus sur les véritables échantillons intégrés** : violons I, violoncelles et piano, trois notes/nuances, gain 1 puis 0,5, 48 kHz stéréo. Pas de normalisation compensatoire.\n\n'
t+='| Instrument | Pic au gain 1 | Écart maximal avec exactement la moitié du signal | Calcul rendu 1 / 0,5, ms |\n|---|---:|---:|---:|\n'
for row in real['rows']:t+=f'| {row["id"]} | {row["peak"]:.6f} | {row["halfGainMaximumError"]:.3g} | {row["renderMs"][0]:.1f} / {row["renderMs"][1]:.1f} |\n'
t+='''
Ces temps sont des calculs hors ligne sur ordinateur, avec des états de cache différents : ils ne constituent pas une comparaison de performances avant/après, une mesure de latence ou un budget de charge temps réel sur tablette.

La tentative de suite unitaire complète est conservée dans `unit.log` : trois comparaisons PCM et le chargement de `quality-356.mjs` échouent parce que les trois fichiers WAV Mark nécessaires ne sont pas présents dans l’archive compacte récupérée. Ces médias n’ont pas été fabriqués pour faire passer les tests. La suite disponible, dans `unit-available.log`, exclut les deux fichiers de tests qui les requièrent ; ses 174 tests passent. Les validations sonores de la nouvelle vue utilisent des fixtures identifiées et les six rendus d’échantillons intégrés ci-dessus. Auras Lair originale n’a pas été réécoutée ou comparée à Decent dans cette livraison ; son audit 3.29.19 reste historique.

## Préservation et performances

- **audio.js et les bibliothèques natives restent identiques à 3.29.19**. Aucun nouveau traitement sonore, changement de fréquence, réduction de stéréo, de couches ou de qualité n’est ajouté à la chaîne.
- Les fichiers artistiques protégés, les enregistrements intégrés et leur manifeste sont identiques. Le nouveau code pilote les paramètres et graphes existants.
- Pas de copie de PCM ou décodage ajouté lors d’un geste. La description des commandes est calculée à l’ouverture ; la liste des contrôles enregistrables est mise en cache par métadonnées de banque.
- La sauvegarde complète du projet se fait au relâchement, à la fin d’un rappel ou après un court silence des messages MIDI, pas sur chaque déplacement. Les rappels de positions sont bornés à environ 30 mises à jour par seconde.
- Les paramètres live s’ajoutent aux projets existants ; aucune migration automatique ni suppression de banque. Les pistes déjà gelées conservent leur audio. Il faut les dégeler et les recalculer pour modifier ce rendu ; leurs sources restent conservées.
- Révision des rendus préparés : **32920**, pour que les écoutes antérieures ne masquent pas les nouveaux gestes ou réglages.

## À vérifier sur la tablette

Installation réelle sur Samsung Galaxy Tab S8 Ultra **8 Go**, toucher multipoint et confort en plein écran, clavier/pédale MIDI physiques, usage prolongé, mémoire/chauffe/sous-alimentations audio, haut-parleurs et casque filaire/Bluetooth. Aucun de ces essais matériels n’est déclaré effectué ici. La latence propre au Bluetooth reste indépendante de l’accès simplifié aux commandes.

Les sources compactes et tests correspondent à l’APK ; les médias intégrés se restaurent sans conversion avec `tools/performance/restore-audio.py` à partir de cette APK exacte. Son empreinte est conservée dans `reports/release-verification.json`. Les résultats validés de cette livraison sont dans `reports/live-3.29.20/main/`, `count-in/`, `real-samples.json`, `reader-regression.log`, `midi-regression.log` et `unit-available.log`.
'''
(R/'Pupitre-3.29.20-Jeu-live-guide-et-validation.md').write_text(t);print(json.dumps(summary,indent=2))


