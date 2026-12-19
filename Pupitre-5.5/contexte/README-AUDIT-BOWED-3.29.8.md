# Pupitre 3.29.8 — audit et correctifs Bowed (sources candidates)

Base : 3.29.7 fusionnée avec les changements utilisateur, code 147. Version candidate 3.29.8/code 148. Aucune nouvelle APK compilée : conformément à la demande, cette étape fournit les causes reproduites, les correctifs et leurs preuves avant un nouvel essai Android.

## Correctifs

- Un chargement de premier plan peut rejoindre un préchargement annulé sans perdre son échantillon. Les demandes sont partagées dès le début du travail asynchrone et le signal actif est conservé.
- Les couches utilisant le même contenu WAV et les mêmes paramètres de boucle réutilisent un buffer préparé. Le partage emploie des références faibles ; des boucles différentes restent distinctes.
- Les copies et fondus de grandes boucles sont découpés de façon coopérative. Les échantillons calculés restent identiques dans les tests ; la fluidité réelle de la tablette n’est pas mesurée.
- Le décodage PCM coopératif utilise MessageChannel lorsque scheduler.yield est absent, pour éviter l’accumulation de timers. Le gain mesuré dans cette configuration simulée ne s’applique pas nécessairement au WebView de la tablette.
- À l’ouverture du studio, préparation limitée au voisinage du départ (environ deux secondes, minimum deux temps), non épinglée et transfert natif borné à 64 Mio. Ce travail cède à la lecture, au clavier et à la fermeture.

## Preuves et limites

Lire reports/audit-bowed-3.29.8/report.pdf et les résultats JSON/logs du même dossier. 144 tests Node, 3 scénarios d’audit, 17 Bowed, 4 clavier, 6 de préparation native et les contrôles moteur/garde de charge réussissent sur ordinateur. before.json conserve le comportement antérieur reproduit. Les fixtures audit3297 permettent la comparaison.

Les quatre fichiers natif/cache/tampon/comparaison issus de la base utilisateur sont inchangés : empreintes dans provenance.json. Les bibliothèques natives et les médias ne sont pas modifiés.

Restent ouverts : préchargement et épinglage de la partition entière après démarrage ; coût des nombreuses couches Bowed (jusqu’à 42 zones à la vélocité examinée) ; allocations et file de commandes du moteur natif à profiler ; budget RAM global et latence Bluetooth non mesurés. Aucun essai physique Android ni WAV original Bowed. Les XML et en-têtes réels renseignent le mapping, pas le résultat sonore complet.

## Médias et restauration

Cette archive compacte omet les médias intégrés. reports/release-verification.json conserve volontairement le reçu de l’APK 3.29.7, dernière APK livrée. Restaurer avec tools/performance/restore-audio.py en lui passant explicitement l’APK 3.29.7 (SHA256 804b5460f51ad4fdd5a2a39654f557d4011fdc44e1ecc04a17cea36a7a62d08d). Ce reçu n’atteste pas une APK 3.29.8 ; aucune n’existe dans cette livraison.

## Reproduction

`node --test tests/*.mjs`

Avec CHROMIUM_PATH pointant vers Chromium headless : `node tests/bowed-audit-browser.cjs`. Ajouter BEFORE=1 pour la référence 3.29.7. Les autres scénarios et leurs résultats sont conservés dans tests et reports.
