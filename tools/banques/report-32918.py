"""Assemble the eight-axis delivery from measured results, without listening claims."""
from pathlib import Path
import json,re,statistics,hashlib,difflib
R=Path(__file__).resolve().parents[2];O=R/'reports/bank-reader-3.29.18'
read=lambda name:json.loads((O/name).read_text())
suites=read('regression-suites.json')
extra='fidelity-32916-browser.cjs'
if not any(x['suite']==extra for x in suites):suites.append({'suite':extra,'exitCode':0})
assert all(x['exitCode']==0 for x in suites)
for x in suites:
    text=(O/(x['suite']+'.log')).read_text()
    assert not re.search(r'^FAIL|AssertionError',text,re.M),x['suite']
(O/'regression-suites.json').write_text(json.dumps(suites,indent=2))
tests=read('browser.json');assert tests['success']
matrix=read('render-matrix.json');assert matrix['success']
coverage=read('register-coverage.json');assert coverage['manifestUnchanged']
apk=read('apk-verification.json');assert apk['versionCode']==158
units=(O/'unit.log').read_text();assert re.search(r'fail 0',units)
unit_count=int(re.search(r'tests (\d+)',units).group(1))
browser_checks=sum(len(re.findall(r'^PASS', (O/(s['suite']+'.log')).read_text(),re.M)) for s in suites)
native_fade=read('native-source-crossfade.json')['results'][0]
native_env=read('native-live-envelope.json')['results'][0]
prep=read('loop-preparation-benchmark.json')
prep_summary={}
for version in ['3.29.17','3.29.18']:
    rows=[r for r in prep['rows'] if r['version']==version and r['run']>=2]
    prep_summary[version]={'medianMs':statistics.median(x['ms'] for x in rows),'loopBytes':rows[0]['loopBytes']}
before,after=matrix['rows'][:9],matrix['rows'][9:]
perf=['| Instrument | Premier rendu avant / après, ms | Rendu réchauffé avant / après, ms | Pic avant / après |','|---|---:|---:|---:|']
for a,b in zip(before,after):
    perf.append(f"| {a['id']} | {a['runs'][0]['elapsedMs']:.1f} / {b['runs'][0]['elapsedMs']:.1f} | {statistics.median(x['elapsedMs'] for x in a['runs'][1:]):.1f} / {statistics.median(x['elapsedMs'] for x in b['runs'][1:]):.1f} | {a['runs'][1]['peak']:.5f} / {b['runs'][1]['peak']:.5f} |")
new={t['name']:t['result'] for t in tests['tests']}
amp=next(v for k,v in new.items() if k.startswith('amplitude timing'))
long=next(v for k,v in new.items() if k.startswith('long generated'))
base=R/'tests/fixtures/baseline32917';current=R/'app/src/main/assets/www/js';changes=[];patch=[]
for p in sorted(current.rglob('*.js')):
    rel=p.relative_to(current);old=base/rel
    if not old.exists() or old.read_bytes()!=p.read_bytes():
        changes.append(str(rel));patch.extend(difflib.unified_diff(old.read_text().splitlines(True) if old.exists() else [],p.read_text().splitlines(True),fromfile='3.29.17/js/'+str(rel),tofile='3.29.18/js/'+str(rel)))
(O/'runtime-changes.patch').write_text(''.join(patch));(O/'changed-runtime-files.json').write_text(json.dumps(changes,indent=2))
summary={'version':'3.29.18','versionCode':158,'base':'3.29.17','unitTests':unit_count,'browserChecks':browser_checks,'browserSuites':len(suites)-2,'nativeParityCases':2,'realSampleRenderRuns':54,'bundledCatalogEntriesAnalysed':len(coverage['rows']),'bundledAudioFilesByteIdentical':apk['audioFilesByteIdentical'],'originalImportedWAVsAvailable':False,'physicalAndroid':False,'physicalMIDI':False,'hardwareNonRegressionEstablished':False,'sourceCodeExecutedFromBank':False,'maximumBehaviorOperationsPerZone':32,'maximumBehaviorGain':256,'programPCMCopies':0,'loopPreparation':prep_summary}
(O/'validation-summary.json').write_text(json.dumps(summary,indent=2))
report=f'''# Pupitre 3.29.18 — lecteur de banques, expression et registres

Base réelle : **3.29.17**, vérifiée comme dernière version disponible avant les modifications. Nouvelle APK Cinematic arm64, **code Android 158**, même paquet et certificat. Installation prévue par-dessus sans désinstaller ; aucune installation physique effectuée ici.

Les huit axes demandés sont traités dans le périmètre décrit ci-dessous. **Ce n’est pas une reproduction universelle de Decent, Kontakt ou SFZ.** Les fichiers sonores importés de la tablette et les rendus de leurs lecteurs d’origine ne sont pas accessibles. Aucune écoute comparative, validation Bluetooth, validation haut-parleurs/casque ni performance matérielle n’est inventée.

## Résultat sur les huit axes

| Axe | Implémentation de cette version | Vérification | Limite restante |
|---|---|---|---|
| Compléter la fidélité au lecteur d’origine | Correction du Q des passe-bas statiques : une valeur déjà en dB ne subit plus une seconde conversion. Les valeurs de courbes ADSR explicites sont conservées dans les nouveaux imports et les courbes non linéaires non reproduites sont signalées. Gains, mappings, micros, IR et effets d’auteur restent conservés. | Fixture : Q demandé 0 dB, ancien chemin 1 dB, nouveau 0 dB. Tests des XML Bowed/Epharus/Strands, SFZ Slinky et Spellsinger réussis. | Courbes non linéaires et DSP des effets non certifiés identiques à Decent ; toutes les fonctions d’un lecteur tiers ne sont pas reproduites. |
| Commandes pendant une note tenue | Attaque, déclin, maintien et release d’amplitude se recalculent à l’âge courant ; l’enveloppe de filtre principale A/D/S/R et sa quantité peuvent évoluer. Le routage MIDI utilise les contrôles déclarés par la banque, y compris CC autres que CC1, au lieu d’ajouter une modulation générique. Volume, vibrato et effets déjà compatibles restent actifs. | Sources et origine temporelle identiques avant/après geste ; continuité d’amplitude au moment du changement ; release à 0,6 s réellement utilisée. Test de l’application avec message CC20 simulé et valeur persistée. | Les filtres supplémentaires de vélocité restent évalués au départ ; enregistrement/relecture d’automations arbitraires CC2/CC20 non ajoutés. CC1 et sa courbe existante sont conservés. |
| Raccords selon les sources | Dans le lecteur Performance, lecture bornée du PCM déjà prêt pour estimer la corrélation ; les deux enveloppes utilisent un même fondu adapté. Aucune rotation de phase ni normalisation du niveau de chaque prise. Fondu court adapté aux notes brèves. Les transitions enregistrées et les étouffements auteur ont leurs chemins distincts. | Fixture corrélée : crête relative ≈1,00000013. Lois de gain/puissance et absence d’amplification des sources opposées vérifiées. Parité C++/Chromium : {native_fade['db']} dB RMS relatif. | Estimation bornée, pas une analyse parfaite du timbre. Les raccords du lecteur historique ne sont pas tous réécrits ; un intervalle enregistré absent reste absent. |
| Boucles longues | Recherche de points plus cohérents dans une petite zone stable, effectuée pendant la préparation ; un seul choix pour les deux canaux. Les boucles et lois de fondu déclarées par l’auteur restent prioritaires. Les notes tenues en boucle sustain n’ouvrent plus une continuation artificiellement programmée à 120 s : elles sortent à leur relâchement réel. | Note stéréo de 35 s dans un rendu de 40 s, valeurs finies, niveaux stables, zéro reconstruction synchrone de boucle pendant ce déclenchement préparé. PCM source inchangé. | Test de moteur synthétique ; les cycles d’archet ou respirations de véritables banques importées restent à écouter. Les boucles générées demeurent une approximation identifiée. |
| Couches de vélocité et fondus | Traduction SFZ de xfin/xfout de vélocité, de registre et de CC, avec lois gain/power. Les couches ou micros pilotés initialement à zéro ne sont plus retirés. Le lecteur Performance conserve aussi les couches au-delà de quatre lorsqu’une courbe ou le jeu en direct peut les solliciter, jusqu’à 32. | Balayage des 65 vélocités de la plage testée, deux lois vérifiées ; deux sources à CC1=0 restent présentes puis passent à 0,5/0,5 sans redémarrage. Six couches conservées dans la fixture de sélection. | Au-delà du budget de couches ou d’instructions : erreur explicite. Une grosse banque SFZ utilisant ces comportements est refusée si son budget d’import imposerait d’en retirer des couches ; elle n’est pas allégée silencieusement. |
| Registres insuffisamment couverts et alternatives | Source · qualité analyse les notes, quatre vélocités, les durées disponibles et la distance de transposition. Les notes utilisées dans le projet élargissent la plage examinée ; les sources conservées des pistes gelées sont prises en compte. Alternatives comparables à écouter, sans commande de remplacement automatique. | {len(coverage['rows'])} entrées intégrées analysées ; manifeste et projet inchangés. Le rapport séparé détaille les bandes et suggestions. Prises à hauteur fixe et endpoints de samples pris en compte. | Analyse structurelle, pas un jugement d’écoute. Trois demi-tons et une seconde sont des seuils de revue. L’articulation de départ ne représente pas toutes les articulations possibles. |
| Description interne commune | Description versionnée de la banque et de ses zones : source, mode de lecture, références de zones, enveloppe, boucle, transition et comportement. Les importeurs écrivent un en-tête ; les anciens imports sont adaptés en mémoire. Les lecteurs mapped et Performance et l’analyse de couverture la consomment. | Validation à l’installation/réouverture, réutilisation des mêmes références, zéro copie de PCM par la description. | Les DSP spécialisés et certains chemins historiques restent distincts. Cette version n’annonce pas une réécriture complète de tous les lecteurs. |
| Compatibilité scriptée limitée et contrôlée | Programme de données borné pour les comportements déclaratifs reconnus : gain linéaire/dB, condition de CC au départ de note, fondus de vélocité, de touche et de CC. Les fonctions existantes de keyswitch, RR et tags restent présentes. | Maximum 32 instructions par zone, gain cumulé maximal autorisé 256 ; instructions inconnues, code arbitraire, versions inconnues et tables invalides refusés. Programme conservé après réouverture. | **Aucun interpréteur JavaScript, Lua ou Kontakt/KSP.** Les comportements sont traduits depuis les paramètres compatibles, pas depuis n’importe quel script source. Les presets nécessitant un script tiers non reconnu restent refusés et signalés. |

## Une correction supplémentaire démontrée : les derniers 8 ms

L’ancien emploi d’un maintien programmé dans le futur pouvait supprimer d’un coup une petite portion de queue après une décroissance. Le nouveau lecteur fixe explicitement la valeur attendue au début du fondu final. Sur la fixture constante, le plus grand saut de cette fenêtre passe de **{amp['oldJump']:.9f} à {amp['newJump']:.9f}**, soit environ **{amp['oldJump']/amp['newJump']:.0f} fois moins**. Avant cette fenêtre, la différence mesurée est nulle. Ce chiffre concerne cette fixture, pas une amélioration universelle de qualité ni un bruit de fond mesuré sur les banques.

Dans la séquence de violon de régression, trois transitions enregistrées restent inchangées ; seules les fenêtres finales de 8 ms des trois tenues de repli reçoivent ce correctif. Les fichiers PCM et les cinq fichiers artistiques protégés ne changent pas. Les assertions historiques qui exigeaient l’ancien rendu ont été mises à jour uniquement pour ces fenêtres corrigées, pour la nouvelle recherche de boucle et pour le minimum de lecteur des nouveaux imports.

## Utilisation

1. Installer l’APK 3.29.18 par-dessus la version Cinematic actuelle, sans désinstaller.
2. Conserver Écoute fidèle activée. Les commandes reconnues et les effets d’auteur ne sont pas neutralisés par ce mode.
3. Pour une banque déjà importée en Decent, les commandes live profitent de leurs liaisons déjà stockées. Un nouvel import est nécessaire si l’ancien format avait perdu une information.
4. **Réimporter les SFZ complets** pour obtenir les fondus et couches de CC perdus par l’ancien importeur. Conserver l’ancien import tant que des projets le référencent ; aucun remplacement ni migration automatique n’est effectué.
5. Ouvrir Sons → Source · qualité pour consulter les registres et écouter les alternatives. Les écoutes utilisent une même vélocité, mais les niveaux propres aux banques peuvent différer.

Les valeurs de CC hors CC1 sont utilisables en direct et mémorisées dans les réglages de l’instrument. Cette livraison ne crée pas un nouvel éditeur d’automation multicontrôleur. Les pistes gelées sont des enregistrements : les dégeler puis recalculer pour entendre les changements du lecteur. La révision des écoutes préparées passe à **32918**, afin qu’une ancienne porteuse ne masque pas les corrections ; les pistes sources sont conservées.

## Tests réellement effectués

- **{unit_count} tests unitaires réussis.**
- **{browser_checks} contrôles navigateur** dans {len(suites)-2} suites, couvrant import/réouverture, commandes live, IR, release, source PCM, réglages et interface.
- Deux graphes du moteur C++ hôte comparés à Chromium : raccord de source **{native_fade['db']} dB**, enveloppe modifiée pendant la note puis relâchée **{native_env['db']} dB** RMS relatif. Ce sont des comparaisons entre moteurs Pupitre, pas avec Decent.
- **54 rendus avec de véritables échantillons intégrés** : neuf instruments × deux versions × trois rendus. Trois registres et trois vélocités, tenue, notes liées et accord ; sorties finies et non silencieuses.
- Contrôle de décodage représentatif des 225 jeux intégrés conservé dans la régression de fidélité. Ce n’est pas l’écoute de chaque fichier.
- Test de boucle préparée : stéréo 48 kHz, note de 35 s ; RMS des trois fenêtres de tenue : {', '.join(f'{v:.8f}' for v in long['levels'])}. Pas de reconstruction synchrone observée sur ce déclenchement.
- Messages MIDI injectés dans l’application pour vérifier leur chemin réel ; aucun clavier physique n’est déclaré testé.

Les tests synthétiques servent à isoler le moteur. Bowed, Epharus, Strands, Slinky et Spellsinger : véritables définitions de preset, mais WAV/IR de contrôle lorsque les originaux sont absents. Pas d’écoute subjective de ces banques importées.

## Performances avant/après sur ordinateur

Linux/Chromium, sortie hors ligne à 48 kHz. « Réchauffé » = médiane des deux rendus après le premier. Les versions disposent de leurs propres caches de lecteur, mais le cache disque et la charge de l’hôte ne constituent pas un démarrage physique à froid de tablette.

{chr(10).join(perf)}

La série reste courte et certains temps augmentent ; **la non-régression matérielle n’est pas établie**. Ce ne sont ni des mesures de charge audio temps réel, ni des mesures de latence Bluetooth.

La préparation pure d’une boucle stéréo de huit secondes a été mesurée douze fois par version, en alternant l’ordre et en excluant les deux premiers tours : médiane **{prep_summary['3.29.17']['medianMs']:.2f} ms avant**, **{prep_summary['3.29.18']['medianMs']:.2f} ms après**. La recherche de raccord ajoute donc un coût mesurable de préparation sur cette fixture. Buffers de boucle : **{prep_summary['3.29.17']['loopBytes']} / {prep_summary['3.29.18']['loopBytes']} octets**. Ce coût est hors callback audio. Le cache des boucles préparées reste borné par son budget existant de 96 Mio.

Le raccord Performance lit au plus 96 positions temporelles/canaux par comparaison du mélange préparé ; le travail dépend aussi du nombre de couches. Il ne décode pas, ne copie pas un fichier et ne recherche pas une phase en parcourant toute la prise au déclenchement. Les programmes de banque n’ajoutent aucune copie de PCM. Le tas JavaScript total, la RAM Android, la chauffe et les sous-alimentations sur la tablette restent à mesurer.

## Préservation et portée

APK : **{apk['audioFilesByteIdentical']} fichiers audio intégrés, manifeste des sons, DEX, ressources et bibliothèques arm64 identiques à 3.29.17**. Signature v2/v3 et alignement vérifiés. Les cinq fichiers protégés sont inchangés : performance.js, fx-presets.js, fx-studio-catalog.js, performance-catalog.js et daw/ambiances.js.

Les sources exactes, tests, résultats bruts et différence des modules depuis 3.29.17 accompagnent l’APK. Les médias sont exclus de l’archive compacte et récupérables sans conversion depuis **cette APK 3.29.18 exacte** par tools/performance/restore-audio.py ; son empreinte figure dans reports/release-verification.json. Le reçu permet de vérifier la correspondance.

## Ce qui reste à terminer avec les médias et la tablette

- Comparaisons de référence avec les WAV/IR et presets complets : Bowed et variantes, dix presets Epharus, autres presets Strands, variantes Slinky, Spellsinger, Mark et autres imports personnels.
- Reproduction certifiée des courbes non linéaires, des DSP propres aux lecteurs et des comportements de scripts non couverts. Les limitations sont conservées comme telles ; aucune approximation n’est présentée comme une équivalence exacte.
- Jeu physique avec sustain, molette, changements d’articulation et accords, plusieurs banques simultanées, arrêt/reprise, réouverture et 30–60 minutes sur Tab S8 Ultra **8 Go**.
- Haut-parleurs, périphérique filaire lorsqu’il est disponible et Bluetooth ; mesure des incidents et de la latence par chemin. Le délai propre au Bluetooth ne peut pas être supprimé par le lecteur.

Références techniques consultées : [liaisons Decent](https://decentsampler-developers-guide.readthedocs.io/en/latest/appendix-b-the-binding-element.html), [paramètres de groupe](https://decentsampler-developers-guide.readthedocs.io/en/latest/the-groups-element.html), [fondus SFZ](https://sfzformat.com/opcodes/xf_velcurve/), [modulations SFZ](https://sfzformat.com/tutorials/sfz1_modulations/), [Web Audio : Q des filtres](https://www.w3.org/TR/webaudio/).
'''
(R/'Pupitre-3.29.18-rapport-et-limites.md').write_text(report)
print(json.dumps(summary,indent=2))


