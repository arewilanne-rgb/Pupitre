"""Rebuild the delivery audit from actual 3.29.17 results; no listening claims."""
from pathlib import Path
import json, statistics, re, hashlib, difflib
from xml.etree import ElementTree as ET

R=Path(__file__).resolve().parents[2]
O=R/'reports/fidelity-3.29.17'
read=lambda p:json.loads(p.read_text())
manifest=read(R/'app/src/main/assets/www/samples/manifest.json')
inventory=read(O/'instrument-inventory.json')
tests=read(O/'browser.json')
matrix=read(O/'render-matrix.json')
suites=read(O/'regression-suites.json')
assert tests['success'] and matrix['success'] and all(x['exitCode']==0 for x in suites)
affected={n for n,m in manifest.items() if any(abs(g)>=.6 and f>0 for g,f in zip(m.get('tg',[]),m.get('tf',[]))) or re.fullmatch(r'(string_ensemble_[12]|vs_vln_sus|vs_vla_sus)(__p)?',n)}
rows=tests['tests'][-1]['result']['rows'];byname={r['name']:r for r in rows}
def cell(v):return str(v or '—').replace('|','/').replace('\n',' ')

originals=[]
for p in [*sorted((R/'tests/fixtures/bowed-effigy').glob('*.dspreset')),*[R/'tests/fixtures'/n for n in ['epharus-001.dspreset','strands-ensemble.dspreset','spellsinger.dspreset','fragile-violins-free.dspreset']]]:
    xml=p.read_text(); repaired=re.sub(r'&(?!#\d+;|#x[\da-fA-F]+;|amp;|lt;|gt;|quot;|apos;)','&amp;',xml)
    try:
        root=ET.fromstring(repaired)
        originals.append({'file':str(p.relative_to(R)),'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'parserEscapedBareAmpersands':repaired!=xml,'groups':[x.attrib for x in root.iter('group')],'sampleAttributes':[x.attrib for x in root.iter('sample')],'effects':[x.attrib for x in root.iter('effect')],'controls':[{'attributes':x.attrib,'bindings':[c.attrib for c in x.iter('binding')]} for x in root.iter('control')],'scripts':[x.attrib for x in root.iter('script')]})
    except ET.ParseError as e:originals.append({'file':str(p.relative_to(R)),'parseError':str(e)})
(O/'original-presets-audit.json').write_text(json.dumps(originals,ensure_ascii=False,indent=2))

lines=['# Pupitre 3.29.17 — inventaire vérifiable','',f'{len(manifest)} jeux d’échantillons intégrés ; {len(inventory)} entrées du catalogue. Un jeu n’est pas nécessairement une banque commerciale : les couches douces et articulations peuvent avoir leur propre entrée. Les imports présents uniquement sur la tablette ne sont pas visibles ici.','',
'## Chaque jeu intégré','', 'Validation : un échantillon réel représentatif par jeu, pas chaque note ni une écoute subjective. Le pic est celui du buffer décodé/préparé, avant les gains de piste et le master.','',
'| Jeu | Notes disponibles | Zones | Décodage représentatif | Pic linéaire | Modification de timbre au chargement |','|---|---:|---:|---|---:|---|']
for name,m in manifest.items():
    t=byname[name]; keys=m.get('keys',[])
    lines.append('| '+ ' | '.join(map(cell,[name,', '.join(map(str,keys)),len(m.get('regions',[])),str(t.get('key',''))+' ; '+str(t.get('rate',''))+' Hz / '+str(t.get('channels',''))+' canaux',f"{t['peak']:.6f}" if 'peak' in t else '—','EQ/gain implicites supprimés' if name in affected else 'PCM conservé ; pas de correction spécifique démontrée']))+' |')
lines+=['','## Catalogue et instruments à revoir','', 'Les statuts décrivent les limites déjà documentées des sources ; ils ne constituent pas une nouvelle notation d’écoute. Aucun instrument n’est supprimé.','', '| ID | Nom | Source/jeu | Statut | Motif |','|---|---|---|---|---|']
for i in inventory:lines.append('| '+' | '.join(map(cell,[i['id'],i['name'],i.get('sample'),i['label'],i['reason']]))+' |')
lines+=['','## Presets originaux examinables','', 'Les valeurs complètes par groupe, sample, effet et contrôleur sont dans `reports/fidelity-3.29.17/original-presets-audit.json`. Les XML restent inchangés.','', '| Preset | Groupes XML | Zones XML avant sélection des modes | Effets | Contrôleurs |','|---|---:|---:|---:|---:|']
for x in originals:lines.append('| '+' | '.join(map(cell,[Path(x['file']).name,len(x.get('groups',[])),len(x.get('sampleAttributes',[])),len(x.get('effects',[])),len(x.get('controls',[]))]))+' |')
lines+=['','Slinky : le SFZ original de 84 zones est conservé dans `tests/fixtures/Slinky-Violin-user.sfz`. Le test actuel vérifie 276 sélections note/vélocité, deux micros et les boucles avec des WAV de contrôle. Aucun WAV original Slinky n’a été retrouvé.']
(R/'Inventaire-banques-Pupitre-3.29.17.md').write_text('\n'.join(lines)+'\n')

limited=[i for i in inventory if i['status']=='review']
lines=['# Pupitre 3.29.17 — instruments à revoir','',f'{len(limited)} entrées conservées dans le catalogue, sans modification de leurs identifiants ni des projets.','',
'| Instrument | Défaut / conditions | Cause et limite | Corrigeable ici | Besoin restant |','|---|---|---|---|---|']
for i in limited:
    lines.append('| '+' | '.join(map(cell,[i['name'],i['cause'],i['reason'],'Lecture, raccords, cache ; aucune nouvelle prise inventée',i['remaining']]))+' |')
lines+=['','## Validation incomplète, à distinguer d’une banque défectueuse','',
'| Banque | Incertitude restante | Nécessaire pour conclure |','|---|---|---|',
'| Bowed Effigy et neuf presets source | Courbes d’enveloppe et convolution non certifiées identiques à Decent ; Drift/Wow/Flutter non reproduits. Pas d’intervalles acoustiques enregistrés inventés. | WAV/IR originaux et exports Decent de référence. |',
'| Epharus | Un preset sur les dix annoncés ; pas de WAV/IR originaux. Le caractère électronique est voulu par l’auteur. | Dix presets complets et quelques rendus de référence. |',
'| Strands | Preset Ensemble seulement ; courbes internes de Decent non certifiées ; certaines commandes restent évaluées au départ de note. | Autres presets, médias et référence Decent. |',
'| Spellsinger | Programmation XML disponible ; voix d’église originales absentes. | Médias originaux et référence ; vérifier séparément drones, boucles et phrases aiguës. |',
'| Slinky | Un SFZ de base seulement ; les cinq variantes commerciales ne sont pas déduites de ce seul fichier. | Variantes originales, WAV, IR du format Decent si utilisés. |',
'| Mark Nowa Taylor / autres imports personnels | État d’installation et médias utilisateur non accessibles. | Archive complète ou dossier avec chemins conservés ; aucun fichier remplacé silencieusement. |']
(R/'Instruments-a-revoir-Pupitre-3.29.17.md').write_text('\n'.join(lines)+'\n')

before,after=matrix['rows'][:9],matrix['rows'][9:]
performance=['| Instrument | 3.29.16, ms | 3.29.17, ms | Pic avant / après |','|---|---:|---:|---|']
for a,b in zip(before,after):
    performance.append(f"| {a['id']} | {statistics.median(x['elapsedMs'] for x in a['runs'][1:]):.1f} | {statistics.median(x['elapsedMs'] for x in b['runs'][1:]):.1f} | {a['runs'][1]['peak']:.4f} / {b['runs'][1]['peak']:.4f} |")
pcm=tests['tests'][0]['result']
control_count=sum(len(re.findall(r'^PASS', (O/(s['suite']+'.log')).read_text(),re.M)) for s in suites)
summary={'version':'3.29.17','unitTests':164,'browserRegressionChecks':control_count,'newChecks':len(tests['tests']),'realSampleSetsDecoded':len(rows),'realRenderScenarios':len(matrix['rows']),'renders':sum(len(x['runs']) for x in matrix['rows']),'authorImportedOriginalAudioAvailable':False,'physicalAndroid':False,'headphonesWired':False,'bluetooth':False,'speakers':False,'destructiveEQRemovedFromSets':len(affected),'hardwarePerformanceNonRegressionEstablished':False}
(O/'validation-summary.json').write_text(json.dumps(summary,indent=2))
report=f'''# Pupitre 3.29.17 — restitution fidèle et audit

Version de correction construite à partir de la **3.29.16 réelle**, code Android **157**. Recherche des versions et des banques effectuée le 14 novembre 2026. Aucune version plus récente que 3.29.16 n’a été retrouvée avant ce travail. Les modules JavaScript de cette base ont été comparés à son APK : aucun écart. Les changements de l’autre assistant déjà intégrés dans cette base sont conservés.

**Ce travail ne certifie pas le rendu de toutes les banques sur tablette.** Il apporte des corrections démontrées du moteur, contrôle les médias intégrés disponibles et vérifie les presets originaux disponibles. Les WAV importés Bowed/Epharus/Strands/Slinky/Spellsinger, leurs références Decent et la tablette ne sont pas accessibles ici. Aucune écoute subjective ou validation matérielle n’est revendiquée.

## Installer et conserver ses projets

Installer `Pupitre-Cinematic-3.29.17-natif-test-arm64.apk` par-dessus la version Cinematic actuelle, **sans désinstaller**. Même paquet et même certificat que 3.29.16 ; code de version augmenté. La signature v2/v3 et l’alignement sont vérifiés. L’installation sur l’appareil reste à vérifier.

Laisser **Réglages → Écoute fidèle des instruments → Activée**. Aucun projet, preset personnel, import, réglage MIDI ou fichier audio utilisateur n’est réécrit. Le choix d’écoute fidèle modifie le rendu global de manière réversible ; le désactiver restaure les chemins créatifs conservés. L’ancienne égalisation destructrice au décodage est supprimée définitivement : des métadonnées historiques `tg/tf/tl` ne peuvent pas la réactiver. Si un ancien mix compensait cette coloration, corriger son EQ explicitement après comparaison.

Les effets d’auteur, les effets de piste/master choisis, les ambiances choisies et les articulations explicites restent actifs. La protection finale n’est pas renforcée pour cacher les défauts. Les cinq fichiers artistiques protégés restent identiques à la base.

## Corrections et preuves

| Problème | Cause confirmée | Correction | Fidélité / résultat vérifié |
|---|---|---|---|
| Timbre modifié même en écoute fidèle | `bakeTone` réécrivait le PCM après décodage : shelf jusqu’à ±4,5 dB, gain compensatoire, EQ −2 dB à 1,6 kHz sur certains pupitres. Aucune provenance auteur de ces corrections. | Suppression de cette fonction, de ses coefficients, de ses boucles de calcul et de son appel. Diagnostic historique conservé à zéro. | {len(affected)} jeux concernés selon le manifeste. Sur un véritable alto VSCO, écart PCM maximal {pcm['before']['peakError']:.6f} avant, **0 après**, sur 12 000 trames comparées avant la zone de boucle. Buffer réutilisé à chaud. Pas une preuve de supériorité subjective. |
| Vibrato, désaccordage et variations de gain ajoutés automatiquement | LFO et variations déterministes des lecteurs Performance et ancien, indépendants des prises. | Contournés en écoute fidèle. Vibrato demandé explicitement et commandes MIDI conservés. | Source Performance de contrôle : un oscillateur automatique par voix devient zéro ; articulation vibrato explicite crée encore son oscillateur. |
| Résonances de piano, filtre de cordes et renforcement des impacts imposés | Résonateurs et passe-haut créés dans le lecteur Performance, multiplicateur de gain pour les frappes. | Contournés en écoute fidèle ; lecture originale sans ces ajouts. | Fixture piano : trois filtres de résonance deviennent zéro ; fixture cordes : un passe-haut devient zéro. Aucun enregistrement de release supprimé. |
| Chorus automatique des pupitres | Deux copies mono retardées, quatre oscillateurs et mélange additionnel créés sur la piste. | Contourné en écoute fidèle, sans toucher aux chorus explicitement placés dans un rack. | Quatre oscillateurs avant, zéro après ; rack chorus utilisateur toujours présent ; désactivation de fidélité rétablit le chemin conservé. |
| Salle et EQ de distance appliqués sans choix de piste | Placement automatique par famille. | En écoute fidèle, seuls les placements provenant d’une ambiance explicite restent actifs. | Absence de zones automatiques et présence de zones avec profondeur explicitement choisie vérifiées. |
| Compensation globale des aigus, même pour des sources ne nécessitant pas la même correction | Shelf master jusqu’à +6,25 dB, commun au mélange. Ce correcteur d’interpolation peut être pertinent dans un cas donné, pas comme correction universelle des banques. | Contourné en écoute fidèle ; réglage conservé pour le chemin créatif. | Rendu complet d’une note réelle avec/sans le réglage : différence en 3.29.16, différence exactement nulle en écoute fidèle 3.29.17. |
| Grave artificiellement renforcé, filtre de vélocité et attaque ralentie dans le lecteur historique | Gain ×1,45 dans le grave des cordes, filtre ajouté suivant la vélocité, jusqu’à 120 ms de rampe supplémentaire. | Contournés en écoute fidèle ; variantes de timbre et gestes explicites conservés. | Code ciblé et matrice de rendus réels vérifiés. Ne signifie pas que toutes les attaques enregistrées sont rapides. |
| Réduction silencieuse de couches / remplacement de salles sous charge | Lecture légère automatique. | Aucune activation automatique en écoute fidèle ; le mode léger explicite reste disponible. Racks personnels et IR d’auteur ne sont plus remplacés en écoute fidèle. | Contrôles de mode, racks et IR réussis. Compromis : une session trop lourde exige Préparer/Figer ou un choix explicite ; l’absence de coupure sur tablette n’est pas démontrée. |

Les ajustements d’accordage déjà documentés, les gains de mélange, les mappings, les boucles préparées et les enveloppes de sécurité restent présents. Le mode fidèle ne prétend pas transformer le lecteur historique en moteur de référence de chaque auteur. Les articulations non enregistrées restent des approximations identifiées.

## Tableau des banques demandées

| Banque | Matériel disponible / intention | Problème et cause | Correction / conservation | Validation et limite |
|---|---|---|---|---|
| Bowed Effigy, Ensemble, Ensemble Transposed, Quartet, Swarm, Lunacy, Phase Plant, Pigments, Digitalis | Neuf XML originaux ; micros proches M/S et room, couches, rebows, modes auteur et douze IR. | Anciennes omissions de modes/IR et fins raccourcies déjà corrigées ; ces corrections sont réauditées. Legato de conception scriptée, pas une collection d’intervalles acoustiques inventée. | Modes, offsets, enveloppes, CC1, IR et Air préservés. Fins liées reste sans salle supplémentaire imposée. | Huit contrôles fidélité, cinq fins de notes et quatre clavier/presets passent. Audio de contrôle uniquement. Drift/Wow/Flutter actifs non reproduits ; égalité DSP Decent non certifiée. |
| Epharus | XML 001 : 42 zones, deux couches, CC1, filtre/enveloppe CC2, six IR traduites. L’auteur revendique des textures électroniques traitées. | Les attaques lentes et la coloration de la prise ne sont pas des erreurs en soi. Les corrections de couche silencieuse pilotable, CC2 et séquences aléatoires doivent rester actives. | Toutes conservées, aucune tentative de rendre Epharus artificiellement acoustique. | Sept contrôles auteur passent. Un preset disponible sur dix ; WAV/IR absents. |
| Strands | XML Ensemble : huit zones, attaque ~4,9 s, release 1,5 s, filtres dont un pôle, six IR. | Les réglages lents sont voulus ; remplacement du filtre ou omission des IR serait une erreur du lecteur. | Traductions précédentes conservées, pas de filtre/attaque arbitrairement accéléré. | Six contrôles auteur passent. Autres presets et WAV absents ; pas d’équivalence complète au DSP Decent. |
| Slinky Violin | SFZ fourni : 84 zones, deux micros, deux couches, tessiture 48–93. | Son métallique/résonant intentionnel ; impossible de déduire les cinq variantes du seul SFZ de base. | Accordages, gains, boucles, attaque 0,04 s et release 2 s préservés. | Six contrôles, dont 276 sélections, passent avec WAV de contrôle. Les fichiers originaux restent nécessaires pour l’écoute. |
| Spellsinger | XML : six groupes, 46 zones ; voix distantes d’église, drones, boucles et phrases. | La réverbération enregistrée et les inflexions font partie du son. | Preset source et traitements d’auteur conservés ; scènes Pupitre restent des choix explicites. | Contrôle import/scènes, conservation de l’effet personnel et retour Origine réussis. Audio original absent. |
| Violons/altos historiques VSCO et MusyngKite | Échantillons réels intégrés ; parfois mono/avec perte, peu de couches et pas de vraies transitions. | EQ gravée dans les buffers et embellissements automatiques du lecteur ; limites de prises distinctes. | EQ supprimée, colorations automatiques contournées. | Contrôle PCM réel, décodage représentatif et rendus de notes. Les prises limitées restent signalées. |
| Cordes, piano, flûte, cor et voix Présence | Zones et échantillons sans perte intégrés. | Vibrato, résonances, filtre et variations automatiques pouvaient s’ajouter aux prises. | Mode fidèle réduit les ajouts ; couches enregistrées et round robins authentiques conservés. | Matrice de rendus réels ; parité C++/Chromium sur fixture du chemin modifié. Pas d’écoute de référence de l’auteur. |
| Autres jeux intégrés et imports génériques | 225 jeux intégrés, 157 entrées catalogue ; imports tablette non accessibles. | Aucun défaut spécifique n’est inventé pour justifier une modification. | Corrections communes du lecteur ; pas de transformation uniforme des fichiers sources. | Un son réel décodé par jeu ; inventaire séparé détaillé. Ce contrôle ne couvre pas toutes les notes/articulations. |

## Mesures avant / après

Ordinateur Linux et Chromium headless 131, à 48 kHz. Pour chacun des neuf instruments : 16 événements couvrant trois registres × trois vélocités, une tenue de quatre secondes, trois notes liées/portamento et un accord. Trois rendus de 12 secondes par version ; tableau = médiane des **deux rendus après le premier**. Les deux versions disposent de leur propre cache de lecteur dans le même navigateur. Cache disque/OS et charge de l’hôte influencent les temps. Aucun gain constant d’écoute n’est appliqué à ces mesures brutes ; aucune conclusion de qualité fondée sur le volume.

{chr(10).join(performance)}

Ces temps sont des durées de rendu hors ligne, **pas une mesure de charge temps réel ou de latence tablette**. Certains instruments présentent une hausse dans cette courte série ; elle ne démontre ni une régression durable ni son absence. Le total des médianes vaut {sum(statistics.median(x['elapsedMs'] for x in a['runs'][1:]) for a in before):.1f} ms avant et {sum(statistics.median(x['elapsedMs'] for x in a['runs'][1:]) for a in after):.1f} ms après. Les résultats détaillés incluent tous les premiers rendus, crêtes, RMS, différences entre trames et tailles des caches. Un maximum de différence entre trames n’est pas à lui seul un détecteur de clic.

La suppression des EQ calculées sur le PCM et des nœuds automatiques réduit un travail identifié. Aucun décodage supplémentaire ni traitement audio coûteux n’a été ajouté. Fréquences, canaux, échantillons, couches et articulations intégrés ne sont pas réduits. Le cache PCM reste borné par ses limites existantes ; les tailles mesurées sont celles des buffers suivis, **pas la RAM totale du processus**. Le premier rendu n’équivaut pas forcément à un premier chargement après redémarrage de tablette.

## Tests effectués et couverture restante

- 164 tests unitaires réussis ; {control_count} contrôles navigateur de régression dans dix suites, plus six nouveaux contrôles et un test natif de parité.
- 225 jeux : un échantillon réel représentatif par jeu, décodage non silencieux et fini. **Pas 2 860 écoutes individuelles.**
- 54 rendus réels, soit neuf scénarios par version × trois répétitions ; toutes les sorties sont finies et non silencieuses. Les crêtes données sont des crêtes d’échantillons, pas des mesures de true peak.
- Moteur C++ compilé sur ordinateur : raccord du lecteur modifié comparé à Chromium, écart RMS relatif **−140,2 dB**, crête d’écart 3,35e−8, sur une fixture synthétique. Ce test ne prouve pas l’équivalence à Decent.
- XML/SFZ auteur : mappings, IR, couches pilotées, contrôles pendant la tenue, fins naturelles, arrêt manuel, réimportation/réouverture et refus atomique d’un import incomplet vérifiés selon les suites citées.
- Clavier Bowed : préchauffage borné et zéro copie synchrone du PCM au déclenchement pour le buffer préchauffé testé. Le tout premier chargement à froid d’une banque complète peut encore attendre sa préparation.
- Interface : démarrage, bascule d’écoute fidèle, persistance après rechargement ; effets personnels et retour Origine préservés.

**Non vérifié :** jeu physique avec sustain et molette sur tous les instruments, toutes les combinaisons de pistes, session prolongée sur 8 Go, sous-alimentations matérielles, latence effective, toutes les articulations, export d’un grand projet utilisateur, lecture sur haut-parleurs/prise filaire/Bluetooth de la Tab S8 Ultra. Aucun appareil ni casque de l’utilisateur n’est connecté ici. Les trois sorties ne sont pas déclarées validées. Bluetooth conserve son délai propre.

## Rendus préparés, gel et anciens projets

La révision de restitution passe de 32916 à **32917** dans la signature des écoutes préparées. Une ancienne porteuse ne doit plus masquer les changements ; les pistes sources restent conservées. Le cache d’accompagnement mémoire disparaît au redémarrage et utilise le nouveau contexte de signature. **Les pistes déjà gelées manuellement sont des enregistrements** : elles ne sont pas remplacées ; dégeler puis recalculer pour bénéficier du nouveau lecteur. L’application ne réimporte pas silencieusement les banques installées.

Les anciens imports Bowed/Strands/Epharus peuvent nécessiter un nouvel import complet pour obtenir les métadonnées et les choix d’IR manquant dans leur ancien format. Conserver les anciens imports tant que des projets les référencent. Cette livraison n’invente pas des métadonnées absentes du stockage utilisateur.

## Ce qui reste insuffisant

`Instruments-a-revoir-Pupitre-3.29.17.md` détaille les **34 entrées** déjà signalées : sources historiques limitées, petites tessitures, transitions incomplètes ou prises trop courtes. Elles restent accessibles. Il distingue ces limites des banques dont le rendu n’a simplement pas pu être évalué faute de médias originaux.

Pour terminer la validation : sur la Tab S8 Ultra 8 Go, comparer les mêmes notes et le même projet à gain d’écoute constant, d’abord sans effets personnels puis avec eux, sur chaque sortie disponible. Vérifier première note après redémarrage, sustain, CC1, dernière note, arrêt/reprise, morceau multipiste, réouverture et au moins 30 minutes de jeu. Relever Diagnostic avant/après et fournir les médias ou quelques rendus Decent identifiés pour les banques importées. Aucun réglage de buffer ne peut supprimer la latence intrinsèque Bluetooth.

## Sources et reproductibilité

Les sources exactes, fixtures, rapports bruts, empreintes et outils de vérification sont dans l’archive 3.29.17. Les 2 860 fichiers audio intégrés restent octet pour octet identiques à la 3.29.16 et sont récupérables depuis **cette APK 3.29.17 précise** avec `tools/performance/restore-audio.py`. DEX, ressources et trois bibliothèques arm64 restent identiques. Les modules natifs n’ont pas été modifiés.

Références auteur consultées, sans prétendre avoir écouté leurs démonstrations : [Bowed Effigy](https://www.pianobook.co.uk/packs/bowed-effigy-primal-strings/), [Epharus](https://venustheory.gumroad.com/l/epharus), [Strands](https://venustheory.gumroad.com/l/strands), [Slinky](https://www.decentsamples.com/product/slinky-violin-free/), [Spellsinger](https://www.pianobook.co.uk/packs/the-spellsinger/). L’inventaire des paramètres réellement disponibles et leurs empreintes reste distinct des descriptions commerciales.
'''
(R/'Rapport-fidelite-Pupitre-3.29.17.md').write_text(report)

diff=[]
base=R/'tests/fixtures/baseline32916';now=R/'app/src/main/assets/www/js'
changed=[]
for p in sorted(base.rglob('*.js')):
    rel=p.relative_to(base);q=now/rel
    if q.exists() and p.read_bytes()!=q.read_bytes():
        changed.append(str(rel));diff.extend(difflib.unified_diff(p.read_text().splitlines(True),q.read_text().splitlines(True),fromfile='3.29.16/js/'+str(rel),tofile='3.29.17/js/'+str(rel)))
(O/'changes-from-32916.patch').write_text(''.join(diff))
(O/'changed-runtime-files.json').write_text(json.dumps(changed,indent=2))
print(json.dumps(summary,indent=2))


