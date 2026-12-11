# Reprise actuelle — 3.29.42

Base exacte 3.29.41, code 182. Lire Pupitre-3.29.42-fidelite-moteur.md. audio.js : filtre SFZ 4 pôles à bosse exacte (resonance4pQdB), 1 pôle conservé avec fil_veltrack, compensation d'interpolation sur voix fusionnée sans voicecomp et sur la 2e couche du fondu CC1, glissé Decent continu sur la suite loop_sustain, releaseTail d'export fini (zone release sans offset) et exact pour les notes transposées. bank-config-ui.js : réglage de niveau mesuré hors console. bank-import.js : WAV PCM24 mono à octet de bourrage. Code mort volontairement laissé : filterType et filterPoles Decent n'existent dans aucun importeur ; amp_veltrack négatif est borné à 0 par sfz.js.

# Reprise actuelle — 3.29.41

Base exacte 3.29.40, code 181. Lire Pupitre-3.29.41-notes-muettes.md. Changements JS et manifeste seulement : performancePool (performance.js) et regionPool (samples.js) comblent les trous entre prises tenues encadrant la note (≤ 7 demi-tons), le détaché absent retombe sur le tenu ; performanceSource (performance-routing.js) mesure la distance aux prises de l'articulation jouée ; pr_violins performanceLevel 0,72 → 1,2. Garde-fou : tests/silent-notes-32941-browser.cjs (WWW=… pour rejouer une ancienne version).

# Reprise actuelle — 3.29.40

Base exacte 3.29.39, code 180. Lire Pupitre-3.29.40-son-et-plan.md. Nouveau : js/interp-comp.js (plateau aigu par voix qui compense l'interpolation linéaire ; VoiceNode params 5/6 + attribut 13, capacité « voicecomp »), garde-fou retiré de la liste des compresseurs dans Engine::forget, MIDI regroupé dans le DEX (smali dex/midi-queue-32940.smali). Toute modification Java passe par dex-32940.py.

# Reprise actuelle — 3.29.39

Base exacte 3.29.38, code 179. Lire Pupitre-3.29.39-feuilles-de-route.md (verdicts code_7 / code_8). Nouveau : NodeType::Limiter (17, capacité « limiter », portage exact de PupitreLimiter, banc tools/native-engine/limtest.cpp + tests/native-limiter-32939-unit.mjs : toute modification du worklet doit être reportée en C++), fin audible −120 dBFS, js/compat.js chargé avant les modules, boucles de tenue alignées en phase, défauts d'enveloppe Decent, Q SFZ/SF2 exact (resonanceQdB), fondu de boucle avant loopStart.

# Reprise actuelle — 3.29.38

Base exacte 3.29.37, code 178. Lire Pupitre-3.29.38-feuilles-de-route.md : tableau des verdicts des feuilles de route (appliqué/amélioré/rejeté/reporté). Moteur natif modifié (sources orphelines, liste des compresseurs, commandes périmées ignorées, borne 384 Mio, coupure −100 dB) : .so reconstruite, test tools/native-engine/graphtest.cpp. Lots IndexedDB dans packs.js (packFile vide le lot en cours). Points rejetés = parité Chromium voulue : ne pas les « corriger ». DEX : native-prebuilt/classes.dex = DEX de la base patché en smali (tools/cinematic/dex-32938.py ; related + jsString) ; toute autre modification Java doit passer par ce script (nouveau fragment smali), pas par une recompilation.

# Reprise actuelle — 3.29.37

Base exacte 3.29.36, code 177. Lire Pupitre-3.29.37-projet-portable.md : relinkBanks (daw/projectarchive.js) relie les banques d'une archive de projet aux banques installées de même contentHash (instrument par suffixe _iN) ; scanner : archives de projet reprises après les banques. Test project-relink-32937. Vitrine ASHVÁR : tools/ashvar/vitrine.cjs.

# Reprise actuelle — 3.29.36

Base exacte 3.29.35, code 176. Lire Pupitre-3.29.36-liaisons.md : étouffement des banques Decent monophoniques par la valeur exacte de l'enveloppe (plus de cancelAndHoldAtTime pendant un relâchement : clic), tolérance de liaison 60 ms, l'ancienne note suit le glissé, vibrato LFO à montée progressive et continu dans une phrase liée. Test legato-mapped-32936. Instrument original ASHVÁR : tools/ashvar/build_ashvar.py (--variant=sifflement|spectre|abime).

# Reprise actuelle — 3.29.35

Base exacte 3.29.34, code 175. Lire Pupitre-3.29.35-debogage.md : duplication de piste via track-copy.js, mise à jour de banque qui garde source/licence (clés de réglages), messages d'import, curseurs pour ≤ 2 boutons. Échecs de tests restants classés (identiques en 3.29.26).

# Reprise actuelle — 3.29.34

Base exacte 3.29.33, code 174. Lire Pupitre-3.29.34-mixage-automatique.md : daw/automix.js (analyzeSong par mesure et bandes, rides → t.mixRide joué par le gain « mx », findMasking → peq am_, plans d'orchestre SEATINGS, t.stageDepth, volume de banque), automixui.js (progression, annulation, détails). Test automix-32934.

# Reprise actuelle — 3.29.33

Base exacte 3.29.32, code 173. Lire Pupitre-3.29.33-export-wav.md : export WAV masterisé réel (daw.js exportWav/runWavExport, chaîne du morceau passée en mastering), suivi par étapes (performOffline onProgress), mémoire d'export 384 Mio. Test wav-export-32933.

# Reprise actuelle — 3.29.32

Base exacte 3.29.31, code 172. Lire Pupitre-3.29.32-renfort-banques.md : renfort par banque (bank-config.js bankBoost, audio.js bankDestination : compresseur + limiteur + écrêtage doux), suggestLevel mesure sans réglages et active le renfort au lieu de brider le gain, DB_RANGE 36. Test bank-boost-32932.

# Reprise actuelle — 3.29.31

Base exacte 3.29.30, code 171. Lire Pupitre-3.29.31-panneau-instrument.md : daw/inst-panel.js (panneau rangé par défaut, cartes de couches par ligne de l'interface auteur, sections par rôle), vues Panneau/Liste/Plan de l'auteur dans daw.js instrumentControls.

# Reprise actuelle — 3.29.30

Base exacte 3.29.29, code 170. Lire Pupitre-3.29.30-mise-a-jour-copies.md : mise à jour non bloquée par une copie réimportée (packs.js), copie ancienne prioritaire (decent-staged.js). Test bank-duplicate-32930 (OLD_WWW = 3.29.26, MID_WWW = 3.29.27).

# Reprise actuelle — 3.29.29

Base exacte 3.29.28, code 169. Lire Pupitre-3.29.29-mise-a-jour-automatique.md. packs.js : « Déjà à jour » = mêmes sons ET même description. decent-staged.js legacyDecentFiles : table des sons retrouvée pour les banques d'avant 3.29.28 (zones + réglages de couche, jamais de devinette). Tests bank-legacy-32928 (OLD_WWW = sources 3.29.26) et bank-update-32928.

# Reprise actuelle — 3.29.28

Base exacte 3.29.27, code 168. Lire Pupitre-3.29.28-mise-a-jour-banques.md. Mise à jour en place des banques Decent : decent-staged.js (DECENT_READER, decentSignature, decentOutdated, storedDecentArchive, updateDecentPack, options replaceId/update), packs.js installStagedBank(…,{replace}) + replacedMeta/stableControlIds/commitReplacement, bank-manager-ui.js (boutons), folder-scan.js (mode mise à jour). Test bank-update-32928-browser.

# Reprise actuelle — 3.29.27

Base exacte 3.29.26, code 167. Lire Pupitre-3.29.27-fidelite-auteur.md et reports/3.29.27/. Assets seulement. Decent : envois par couche (foldSendBuses + r.sends + dfx sendInput), effets de groupe (groupVoiceEffects), vibrato LFO, courbes d'enveloppe, cases de couche (LAYER_ON), glissement (GLIDE), fiche de fidélité (I.fidelity), interface de l'auteur (I.ui, daw/author-panel.js, validAuthorUi). audio.js : voix fusionnées des couches simples importées (fusedMapped) ; séquenceur à longue avance natif (6 s masqué, ≤ 3 s après gel, transport.rewindTo / cancelTransportAfter, sequencerInfo). APK : python3 tools/cinematic/release-32925.py <APK 3.29.25>.

# Reprise actuelle — 3.29.26

Base exacte 3.29.25, code 166. Lire Pupitre-3.29.26-presets-instruments.md et reports/3.29.26/. Assets seulement (moteur natif, Java, sons inchangés) : fx-presets.js (TARGETS, targetsOf, INST : 137 presets par instrument, TAGS sur les anciens, ids inchangés), daw/fxrackui.js (groupes <optgroup> par piste, INST_RECIPES, recipesFor), send-room-ui.js (liste de salle partagée inchangée : !byInstrument). Felt & Fog : decent-buses.js foldSendBuses (bus d'envoi convolution/delay → effets d'instrument), decent.js layerToggles (cases de couche), filtre de couche lié seulement à un passe-bas, decent-staged.js salles absentes retirées du menu. APK : python3 tools/cinematic/release-32925.py <APK 3.29.25>.

# Reprise actuelle — 3.29.25

Base exacte 3.29.24, code 165. Lire Pupitre-3.29.25-natif-scene-banques.md et reports/3.29.25/. Points 2, 3, 5, 9, 10 de la liste du 18/11/2026. Bibliothèque native recompilée SANS NDK officiel : chaîne reconstruite dans tools/native-engine/reconstructed (setup.sh puis build-so.sh ; bionic + libc++ 19 __ndk1 + Oboe 1.9.3, stubs API 24 et -z defs, construction reproductible). Java/DEX inchangés ; signature v2+v3 par tools/cinematic/apksign.py ; APK par tools/cinematic/release-32925.py (vérifie les empreintes de native-prebuilt/sources-sha256.json).

Natif : nœud Voice (16) = source + filtre de nuance + gain, aussi GainNode pour son entrée ; arrêt sous −90 dBFS (Buffer::audibleEnd, Param::fadingToZero) ; compresseurs endormis après 3 s de silence (réveil à l'état réglé) ; vu-mètres groupés (commande 17, engineAnalyser(-1)) ; caps « voice,meters,sleep » dans engineState. JS : voiceOut crée createPupitreVoice si caps voice ; playSampleVoice fusionne les chaînes simples (setFusedVoices pour comparer) ; avance 0,5 s en natif. Fondu de couches CC1 (opts.layerCurve, layerPartner) et doublures (doublingOf). Scène « Salle mesurée » (MAIR St Paul's Hall, CC BY 4.0, www/halls/stpauls) par défaut et active en écoute fidèle ; « Calculée » = ancienne scène. Sons vs_*/vc_* réencodés depuis les WAV CC0 (tools/banques/reencode-32925.py, stéréo 96 kb/s, même extrait/niveau, −3 dB pour la loi du panoramique).

Tests : 203 unitaires ; voice-32925, idle-32925 (PWA_RENDER_OLD = moteur hôte 3.29.24), stage-32925 ; régressions listées dans les notes. live-32920, projects-32922, stability, dropouts, performance-voice-3265, native-load-guard-3295 échouent ici aussi avec les sources 3.29.24. Aucun essai tablette, écoute humaine ou MIDI physique. Prochain tour prévu : séquenceur natif, fusion des voix « présence » et des banques importées. Les sections suivantes sont historiques.

# Reprise actuelle — 3.29.24

Base exacte 3.29.23 restaurée, code 164. Lire Pupitre-3.29.24-auteurs-expression-performances.md et reports/author-3.29.24/. Bouton commandes conseillées (routage seulement, annulation), MIDI configuré même panneau fermé, releases SFZ/Decent et distinction key-up/pédale, décroissance/durée de tenue, releaseCurve=0 explicite et ampEnvEnabled=false honorés sur nouveaux imports. Pas d’approximation présentée comme courbe non linéaire exacte. Réimport nécessaire pour fichiers anciennement écartés. Boucles de release non bornées et banques uniquement de releases refusées.

Optimisations : plans live en WeakMaps, cache de candidats par bandes de vélocité (512 entrées/65 536 références supplémentaires par banque), groupes RR précompilés avec contrôleurs évalués à chaque note, nettoyage des états au retrait de banque. Aucun PCM copié pour ces caches. Tests : 203 unitaires disponibles, 8 scénarios dédiés et mesures avant/après exactes 3.29.23, 9 lecteur/5 fidélité/5 expression, projets et audit 41 programmes/157 intégrés. Trois rendus réels intégrés identiques. Deux anciens tests dépendant de WAV Mark absents exclus. Aucun essai tablette, écoute humaine ou MIDI physique. Les gains sont ceux des microbenchmarks sur ordinateur, pas une mesure globale de CPU tablette.

Restaurer les médias de l’APK24 exacte avec tools/performance/restore-audio.py ; construire avec tools/cinematic/release-328x.py et signer.jar ; vérifier via tools/banques/verify-32924.py contre APK23. Nouvelle révision des rendus préparés 32924 ; pistes gelées à dégeler pour bénéficier de la lecture corrigée. Les sections suivantes sont historiques.

# Reprise actuelle — 3.29.23

Base 3.29.22, code 163 ; lire Pupitre-3.29.23-expression-fidele-guide-validation.md et reports/expression-3.29.23/. Points demandés 1–7, 9, 11 ; pas de nouvelles fonctions 8/10/12. Couleur adaptée retirée (API inerte pour anciens champs, aucun DSP), sources manquantes sans oscillateur de secours en HD fidèle. Expression principale choisie parmi commandes réelles/gain pur, profil MIDI borné/inversible, reprise douce, pad relatif/retour optionnel, fidélité explicitée et registres par articulation. Commandes auteur couplées présentées comme telles. Arrêt manuel relâche les voix présentes, annule les futures/retardées, garde les one-shots déjà commencés ; urgence séparée. Legato historique fidèle sans creux artificiel, saut d’attaque ni recherche de phase ; transitions enregistrées conservées. Préchargement tient compte articulation/force et peut retenter une préparation incomplète.

193 tests unitaires disponibles passent ; deux fichiers dépendant des WAV Mark absents restent exclus. 5 scénarios expression-32923-browser.cjs, audit 41 programmes source (un refus Mark attendu), 157 intégrés ; régressions lecteur 9/fidélité 5, projets 32922. Aucun test matériel ou écoute humaine. Limites : releases SFZ non importées, courbes ADSR exactes non reproduites, quelques effets/scripts absents, fichiers Slinky/sons importés absents. Sources exactes et natifs/protégés inchangés. Tests historiques de couleur 32921 décrivent une fonction désormais retirée ; utiliser les tests 32923 pour sa compatibilité inerte.

Restaurer médias : python3 tools/performance/restore-audio.py /chemin/APK23.apk. Construire : UBER_SIGNER=/chemin/signer.jar python3 tools/cinematic/release-328x.py /chemin/APK23.apk. Vérifier avec tools/banques/verify-32923.py et APK22 comme base. Les rapports suivants sont historiques.

# Reprise actuelle — 3.29.22

Base 3.29.21, code 162. Lire Pupitre-3.29.22-HP-projets-guide-validation.md et reports/speaker-3.29.22/. Gestion par identité conservatrice, suppression persistante avec confirmation, conservation dernière version, poids logique JSON/audio partagé. Aucun projet réel supprimé. Haut-parleurs : Source transparent par défaut ; Clarté manuelle 330 Hz Q .7, 0 à −4 dB, sortie seulement, ni casque ni export. Ancien DSP haut-parleur non linéaire supprimé ; réglages utilisateur/mastering conservés. Natifs et cinq fichiers protégés inchangés.

186 tests unitaires disponibles ; deux fichiers dépendants de WAV Mark absents exclus. Tests navigateur : projects-32922-browser.cjs, speaker-32922-browser.cjs, speaker-ui-32922-browser.cjs, régressions lecteur 32918 et fidélité 32916. Aucun essai physique tablette. Restaurer les médias de l’APK22 avec tools/performance/restore-audio.py ; compiler via tools/cinematic/release-328x.py ; vérifier via tools/banques/verify-32922.py (base APK21). Les sections suivantes sont historiques.

# Reprise actuelle — 3.29.21

Base réelle 3.29.20, code 161, même paquet/certificat. Lire Pupitre-3.29.21-Timbre-et-pad-guide-validation.md et reports/timbre-3.29.21/. Repérage des couleurs par véritables liaisons, choix mémorisé par piste. À défaut, Couleur adaptée explicitement distincte des commandes auteur : deux shelves 350/3500 Hz, ±3 dB opposés, centre neutre/bypass après 200 ms, mouvement 20 ms. Réglage statique exporté ; gestes de couleur adaptés non enregistrés. Zéro coloration supplémentaire par défaut. Audio.js modifié pour ce bus optionnel, natif inchangé.

Pad : clavier conservé connecté pendant les commits, défilement stable quatre fois avant/après. 180 tests unitaires disponibles ; deux anciens fichiers nécessitent des WAV Mark absents. Huit scénarios live, neuf contrôles de lecteur, 25 presets source, 157 instruments intégrés analysés. Huit rendus d’échantillons intégrés ; neutralité avant/après mesurée à écart nul. Aucun test matériel Android, MIDI physique ou nouvelle écoute des banques importées dans Decent.

Restaurer les médias intégrés depuis l’APK 3.29.21 exacte : tools/performance/restore-audio.py, reçu reports/release-verification.json. Reconstruction asset-only avec tools/cinematic/release-328x.py et UBER_SIGNER. Voir les outils verify-32921.py/report-32921.py. Les sections suivantes sont historiques.

# Reprise actuelle — 3.29.20

Base réelle 3.29.19 ; APK Cinematic code 160, même certificat. Lire Pupitre-3.29.20-Jeu-live-guide-et-validation.md. Clavier → Jeu live : curseurs auteur, gain pur de secours, XY, trois positions utilisateur, apprentissage MIDI par piste/instrument, articulations déclarées et courbes de couches enregistrées pour lecture/export audio. Timbre/effets : direct seulement ; reprise Touch d’une ancienne courbe de couche non complète. Pas de nouveau DSP ; audio.js et natif identiques à 3.29.19. Aucun essai physique Android/MIDI.

174 tests unitaires disponibles réussis ; deux fichiers de tests dépendent des WAV Mark absents (voir guide et unit.log). Sept scénarios live répétés avec/sans décompte, dix contrôles navigateur de régression, six rendus sur sons intégrés. Résultats courants dans reports/live-3.29.20/main, count-in, real-samples.json et validation-summary.json. Les anciens rapports sont historiques.

Restaurer les médias : python3 tools/performance/restore-audio.py /chemin/Pupitre-Cinematic-3.29.20-natif-test-arm64.apk. Reconstruction : UBER_SIGNER=/chemin/signer.jar python3 tools/cinematic/release-328x.py /chemin/APK-3.29.20.apk. Toute modification native exige la vraie chaîne Android.

# Reprise actuelle — 3.29.19

Correctif Auras Lair basé sur la 3.29.18, APK code 159, même paquet et certificat. Lire Pupitre-3.29.19-Auras-Lair-correctif-et-limites.md et reports/auras-3.29.19/. Import des21 presets réel et rendus avec les FLAC originaux vérifiés sur ordinateur ; aucun essai physique. XY devient deux contrôles de piste, ciblage des tags de samples et index UI officiels. Dynamics/wave_shaper reste non reproduit, CC1 réservé sans modulation de remplacement. Réimport complet du .dslibrary nécessaire, sans modifier les projets existants. Aucun média Auras dans l’APK.

176 tests unitaires,7 scénarios Auras,5 suites de régression. Test Auras : CHROMIUM_PATH=... AURAS_LIBRARY=/chemin/original.dslibrary node tests/auras-32919-browser.cjs. Résultats bruts conservés. Pour reproduire le rapport : python3 tools/banques/report-32919.py /chemin/original.dslibrary.

Restaurer les sons intégrés depuis l’APK 3.29.19 exacte avec tools/performance/restore-audio.py, reçu reports/release-verification.json. Reconstruction asset-only : UBER_SIGNER=/chemin/uber-signer.jar python3 tools/cinematic/release-328x.py /chemin/APK-3.29.19.apk. Natif inchangé ; modifications natives exigent la chaîne Android complète.

Les sections suivantes sont historiques.

# Reprise actuelle — 3.29.18

Base réelle 3.29.17 ; APK Cinematic code 158, même paquet et certificat. Lire Pupitre-3.29.18-rapport-et-limites.md et Registres-et-alternatives-Pupitre-3.29.18.md. Les sections suivantes sont historiques.

Restaurer les médias exacts avec tools/performance/restore-audio.py et l’APK 3.29.18 correspondant au reçu reports/release-verification.json. Reconstruction : UBER_SIGNER=/chemin/uber-apk-signer-1.3.0.jar python3 tools/cinematic/release-328x.py /chemin/APK-3.29.18.apk. Sources Java/C++ inchangées ; toute modification native exige une compilation native complète.

176 tests unitaires, 68 contrôles navigateur, deux comparaisons C++ hôte et 54 rendus sur échantillons intégrés. Résultats dans reports/bank-reader-3.29.18/. Aucun appareil Android, MIDI physique ou WAV original importé validé. La compatibilité de comportements est déclarative et bornée, sans interpréteur de scripts arbitraires. Les anciens SFZ doivent être réimportés pour récupérer des couches auparavant perdues, sans retirer ceux référencés dans les projets. Les pistes gelées doivent être dégelées et recalculées pour changer leur audio.

# Historique — 3.29.17

Base 3.29.16 réelle ; APK Cinematic code 157, même certificat. Lire Rapport-fidelite-Pupitre-3.29.17.md, Inventaire-banques-Pupitre-3.29.17.md et Instruments-a-revoir-Pupitre-3.29.17.md. Les sections plus bas sont historiques.

Restaurer les médias exacts : python3 tools/performance/restore-audio.py /chemin/Pupitre-Cinematic-3.29.17-natif-test-arm64.apk

Reconstruction sans SDK : UBER_SIGNER=/chemin/uber-apk-signer-1.3.0.jar python3 tools/cinematic/release-328x.py /chemin/APK-3.29.17.apk (ou APK 3.29.16 de base). Même clé de test incluse, Java requis. Ne pas utiliser le vieux build.sh à version fixe. Toute modification Java/C++ nécessite la vraie compilation native.

Tests : npm test ; CHROMIUM_PATH vers Chromium headless pour tests/fidelity-32917-browser.cjs et tests/banks-32917-render.cjs. Pour tests/fidelity-32917-native.cjs, compiler tools/native-engine/render.cpp et les six fichiers C++ pwa (voir CMakeLists.txt), puis définir PWA_RENDER si nécessaire. Les rapports 3.29.17 attestent uniquement Linux/Chromium/C++ hôte, aucun appareil physique.

Dernière livraison : **3.29.15 / code 155**, base 3.29.14. Lire `README-BOWED-FINS-3.29.15.md` et `reports/bowed-tails-3.29.15/`. Fin naturelle de transport ne coupe plus les releases ; Stop manuel conservé. Fins liées est optionnel, Air auteur/min35% + salle12%, aucun WAV/preset existant modifié. Réverbération par note déjà présente sur le banc ; pas de preuve de la cause exacte sur tablette. Aucune réimportation requise.

Dernière livraison : **3.29.14 / code 154**, basée sur 3.29.13. Lire `README-EPHARUS-AUTEUR-3.29.14.md` et `reports/epharus-3.29.14/`. Audit d’un preset original Epharus seulement, pas des dix ni des réglages tablette. CC1 sans bus et CC2/Q pendant tenue corrigés ; random conservé à réimporter ; contrôle par défaut identique avec sons de test. Sources natives inchangées, aucun essai physique.

Dernière livraison : **3.29.13 / code 153**, basée sur 3.29.12. Lire `README-FIDELITE-BANQUES-3.29.13.md` et `reports/banks-3.29.13/`. Strands nécessite réimport complet pour six IR et filtre 1 pôle ; Slinky inchangé, testé. Aucun essai tablette ni WAV auteur. Les correctifs Bowed et transport natif restent conservés.

Dernière livraison : **3.29.12 / code 152**, basée sur 3.29.11. Lire `README-CORRECTIF-3.29.12.md` et `reports/transport-3.29.12/`. Ne pas repartir de la version précédente.

# Livraison courante — Pupitre 3.29.11 / améliorations sélectionnées

Lire README-SELECTION-3.29.11.md. Base réelle 3.29.10. Pressure et Vibrate modifient les voix tenues selon leurs liaisons importées ; CC1 conservé, timestamp partagé par geste. Diagnostic passif noteLifecycle dans l’export complet. Aucun changement de CC1 initial, enveloppes, micros, couches, IR, voix physiques ou cache disque. Préchauffage réduit déjà fonctionnel, delay Strands 500 ms à 120 vérifié. 152 tests Node, 6 dédiés et régressions réussis ; comparaison statique écart maximal 9,313e-10, pas bit-exacte. Aucun test physique ni original Bowed. APK code151, reçu mis à jour ; aucun réimport nécessaire pour les banques récentes.

---
# Livraison courante — Pupitre 3.29.10 / revue du patch Claude

Lire README-BOWED-3.29.10.md et reports/review-claude-3.29.10. Base réelle 3.29.9, pas de poursuite de l’audit des autres banques. Tampons de boucles continues avec fondu réduits ; recalage PCM corrigé pour conserver sampleDelay et la queue sustain ; stop avant start retiré dans cette branche ; noteOff mis à jour au relâchement. 151 tests Node, 20 comparaisons PCM bit-exactes, 5 scénarios de revue, 12 scénarios de cycle de vie réussis. Aucun essai tablette ni WAV original Bowed. APK code150, certificat inchangé, aucun réimport nécessaire pour ce patch. Médias restaurables depuis l’APK 3.29.10 vérifiée.

---
# Livraison courante — Pupitre 3.29.9 / APK code 149

Lire README-LIVRAISON-3.29.9.md. APK signée avec le même certificat que 3.29.7, alignement et signature v2/v3 vérifiés. Assets candidats 3.29.9 identiques dans l’APK, sons intégrés et natifs inchangés. Médias restaurables depuis l’APK 3.29.9 selon le reçu désormais mis à jour. Les rapports candidats précédents sont historiques. Aucun essai physique Android. Les nouvelles fonctions Bowed nécessitent un nouvel import de la banque complète, sans suppression automatique des anciens imports.

---
# Reprise courante — fidélité Bowed 3.29.9 candidate

Lire README-FIDELITE-BOWED-3.29.9.md et reports/fidelity-bowed-3.29.9/report.pdf. Base 3.29.8 conservée. Import des modes auteur leg/nonleg, étouffements transactionnels par tags, douze IR sélectionnables, conservation de l’IR en économie, XML sources persistés. Pas de promesse d’équivalence sonore complète : Drift/Wow/Flutter, courbes, commandes pendant tenue et état CC1 initial restent à traiter/mesurer contre Decent. Huit tests de fidélité et régressions réussis sur ordinateur seulement. Aucune APK compilée. Les anciennes banques nécessiteront réimport avec 3.29.9. Médias restaurables depuis l’APK 3.29.7 explicitement passée au script.

---
# Reprise courante — audit Pupitre 3.29.8 candidat

Lire README-AUDIT-BOWED-3.29.8.md et reports/audit-bowed-3.29.8/report.pdf. Base réelle 3.29.7 fusionnée utilisateur, préservation vérifiée. Correctifs chargement annulé, partage des boucles, travail coopératif et préchargement initial borné. Aucun APK compilé, aucun essai tablette. Le préchargement de partition entière après démarrage reste ouvert. Médias restaurables depuis l’APK 3.29.7 explicitement passée au script.

---
# Reprise courante — Pupitre 3.29.7

Lire README-BOWED-3.29.7.md. Base 3.29.6 fusionnée utilisateur. Corrige la perte de l’état touche tenue entre chargement du fichier et transfert natif. Marqueur liveHeld porté par holdNote, durée provisoire conservée, vérification du contexte et du relâchement avant reprise. Premier appui maintenu reproduit muet en 3.29.6 puis audible en 3.29.7 avec deux attentes simulées. Relâchement pendant attente sans note fantôme. 143 tests Node, 17 Bowed, garde de charge réussis. Aucun essai physique ni WAV original. Code 147.

---
# Reprise courante — Pupitre 3.29.6

Base autoritaire — archive 3.29.5 envoyée par l’utilisateur, dont le rapport est README-MOTEUR-3.29.5.md. La 3.29.5 livrée précédemment par cette conversation était sur une base trop ancienne. Lire README-FUSION-3.29.6.md et reports/fusion-3.29.6. Fusion à trois voies des correctifs Bowed dans audio.js, plus dfx-runtime.js. Les fichiers de transferts natifs, cache, tampon et comparaison de la base utilisateur sont inchangés. Leurs empreintes sont contrôlées. 143 tests Node, moteur sans recréation, cinq gardes de charge, seize Bowed, quatre clavier/presets et comparaison native IR réussis. Tests ordinateur uniquement. Aucun WAV original Bowed. Version Android 146. Médias restaurables depuis l’APK 3.29.6 livrée avec ces sources.

---
Historique de la base utilisateur

# Reprise courante — Pupitre 3.29.5

Lire README-MOTEUR-3.29.5.md. Base 3.29.4. Le moteur audio n'est plus recréé pour le clavier ni au retour d'arrière-plan (natif) ; transferts natifs adaptés ; notes sur son non transféré sans blocage ; garde de charge native ; cache PCM 768 Mio. Le profil clavier 32 ms est retiré du mode Automatique. Tests ordinateur uniquement.

---
Historique :

# Reprise courante — Pupitre 3.29.4

Lire README-BOWED-CLAVIER-3.29.4.md et reports/keyboard-bowed-3.29.4. Base 3.29.3. Vingt presets Bowed : douze pour 01–04, huit pour Swarm/pads. Détection du nom de banque et des contrôles ; réglages de piste et scènes ip_ réversibles. Le mode Automatique demande 32 ms avec clavier ouvert ou MIDI connecté, y compris en Bluetooth ; explicite Stable prioritaire. L’ancien autoStable ne force plus 170 ms pendant le jeu. Préparation de treize notes centrées, vélocité courante, transfert natif borné à 64 Mio, sans toucher aux épingles de partition. Repli clavier 100 ms au repos après coupures mesurées. Changements de sortie différés pendant voix/lecture/enregistrement. Les mises à jour audio-reset réchauffent les sons sans reconfigurer récursivement le profil.

Comparaison ordinateur : le code 3.29.3 reproduit sept retards initiaux de partition ; une avance de deux tampons + 10 ms (minimum 100 ms), distincte du jeu direct, les supprime. Le décompte partage cette avance. 143 tests Node, huit scénarios dédiés, cinq sortie, 36 combinaisons C++, six préparation native, cinq récupération native, onze Bowed et sept WAV réussis. Aucun test physique Android/Bluetooth, aucun original audio Bowed : presets validés sur XML réels et rendus synthétiques seulement. Le 32 ms est une réserve demandée, pas un délai touche-son mesuré. DLL/DEX et médias inchangés. Version code144 ; conserver les correctifs WAV/import précédents. Le rapport et la preuve APK sont dans le ZIP de sources.

---
Historique :

# Reprise courante — Pupitre 3.29.3

Lire README-IMPORT-3.29.3.md et reports/import-3.29.3. Base 3.29.2 + validation WAV partagée. Relevé réel de 595 WAV PCM24 reçu ; au moins 24 exemples mono48 déclarent un octet de trop dans data, à la fin physique du RIFF. Compatibilité strictement limitée à un octet nul terminal de PCM24 mono. Les WAV sont copiés tels quels, seuls les échantillons complets sont décodés. Vérifier le dernier octet ; ne pas arrondir arbitrairement toutes les longueurs. Import et décodage partagent cette règle. Les anciennes hypothèses autour du float64 ne décrivaient pas cette banque.

Version 3.29.3/code143. Signée avec le même certificat ; médias et moteur Android natif inchangés. 141 tests Node, sept scénarios dédiés, contrôle PCM bit-exact dans le moteur C++ hôte, régressions d’import et de préparation natives réussies. Originaux audio non fournis et aucun test physique sur tablette ; attendre confirmation utilisateur. Les trois variantes polyphoniques et les limites Drift/Wow/Flutter de 3.29.2 restent affichées. Le compteur du petit outil de diagnostic est corrigé pour les fichiers de même fmt mais de longueurs différentes.

---
Historique :

# Reprise courante — Pupitre 3.29.2

Lire README-IMPORT-3.29.2.md et reports/import-3.29.2. Base 3.29.1. Diagnostic réel Bowed Effigy reçu : neuf DSPRESET XML, archive annoncée 3 022 258 227 octets ; aucun enregistrement audio. Correction des bus micros et filtres, vélocité → filtre, vibrato retardé et mélange CC1 pendant la note. Trois presets à chokes sont importés avec les groupes nonleg explicites, nommés « polyphonique ». Drift/Wow/Flutter restent indisponibles : ils étaient inactifs dans les états sauvegardés. Les limites s’affichent avant l’import. Aucune exécution de script externe ; les XML reçus n’ont pas de section scripts. Ne pas confondre le legato par tags avec des intervalles enregistrés ou du JavaScript externe.

Tests ordinateur : vrais XML en pré-vérification, audio synthétique pour l’installation et la lecture ; comparaison du nouveau graphe C++ hôte / Chromium. Aucun test sur tablette physique ni écoute des vrais sons Bowed Effigy. APK native ARM64, code 142 ; sons intégrés, presets protégés, DEX et bibliothèques natives inchangés. Sources compactes : restaurer les médias depuis l’APK 3.29.2 dont l’empreinte figure dans reports/release-verification.json.

---
Historique :

# Reprise courante — Pupitre 3.29.1

Lire README-IMPORT-3.29.1.md et reports/import-3.29.1. Base 3.29.0. Échec d’import silencieux corrigé ; pré-vérification des presets et sélection des compatibles ; export diagnostic borné sans audio. Bowed Effigy réel non fourni : le legato scripté reste à analyser avec le fichier original. Ne pas prétendre que son import complet a été validé. Tests ordinateur seulement.

---
Historique :

# Reprise courante — Pupitre 3.29.0

Lire README-BANQUES-3.29.0.md et reports/quality-3.29.0. Base sources 3.28.1, moteur ARM64 conservé. Boucles préparées gérées par le cache des échantillons ; dynamique à quatre nuances ; catégorie réversible À revoir et prises acoustiques. Tests ordinateur seulement. Les enregistrements complets de Spellsinger et des banques personnelles ne sont pas fournis. Restaurer les sons depuis l’APK 3.29.0 livrée, pas une ancienne version.

---
Historique :

# Reprise courante — Pupitre 3.28.1 (banques)

Lire README-BANQUES-3.28.1.md. Base : archive 3.28.0 de l'utilisateur ; moteur natif inchangé (APK construite par
`tools/cinematic/release-328x.py` à partir de son APK 3.28.0, interface seule remplacée). Ajouts : réglages par banque
(famille, volume, réverbération, pistes), mise au niveau des banques, réverbérations de banque à la demande et salle
partagée en lecture légère, chœurs Présence réunis, études retirées du choix, 12 scènes Spellsinger. Low Whistle toujours
absent (retiré à la demande de l'utilisateur en 3.27.0). Tests sur ordinateur uniquement.

---
Historique :

# Reprise courante — Pupitre 3.27.4 natif

Utilisateur : 3.27.3 fonctionne, demande ajustements. Rapport réel reçu : flux natif actif, horloge saine, pic 48 voix, 1 décrochage en 84,8 s, aucune note manquée signalée, tick max 598 ms. Ne pas confondre la charge relevée à zéro voix avec la charge au pic. 3.27.4 prépare les copies natives par petits morceaux avant lecture et enrichit le suivi pendant le jeu ; conserve le tampon stable/adaptatif. Lire README-NATIF-3.27.4.md et reports/native-3.27.4. Cette nouvelle version n’a que des tests sur ordinateur.

---
Historique :

# Reprise courante — Pupitre 3.27.3 natif

Lire README-NATIF-3.27.3.md et reports/native-3.27.3. Signalement réel : Coupures répétées du flux natif. Correction du profil LowLatency forcé en Stable/Auto, réservation de capacité avant ouverture, agrandissement borné du tampon avant repli et mesures du rappel. Pas de test physique sur la tablette ni de rapport utilisateur donnant encore sa capacité/charge réelles. Base 3.27.2.

---
Historique :

# Reprise courante — Pupitre 3.27.2 natif

Lire README-NATIF-3.27.2.md et reports/native-3.27.2 : correction des replis sur compteurs cumulés, convolution répartie sur deux fils FIFO, motif et compteurs persistés. Tests sur ordinateur uniquement. Aucun rapport utilisateur ne confirme encore la cause exacte du repli sur sa tablette. Base sources/APK 3.27.1.

---
Historique :

# Reprise courante — Pupitre 3.27.1 natif

Correction du faux arrêt immédiat « sortie audio désynchronisée » : lire README-NATIF-3.27.1.md et reports/native-3.27.1. Horloge échantillonnée et timestamp natif appariés, aucune extrapolation WebView. Reproduction avant/après, 10 tests de transport, 119 unitaires, 7 intégrations et 48 comparaisons audio réussis sur ordinateur. Pas d’exécution tablette ici.

---
Historique :

# Reprise courante — Pupitre 3.27.0 natif

Le moteur de graphe natif est intégré à la coque Java et compilé en ARM64. Lire README-NATIF-3.27.0.md et reports/native-3.27.0. Base 3.26.32, aucun ajout Low Whistle. Ne pas reprendre les anciens points d’arrêt ci-dessous comme l’état courant. APK native construite ; essais sur ordinateur uniquement, pas d’exécution Android physique. Le moteur est demandé par défaut, avec réglage de retour à WebAudio et repli automatique.

---
Historique :

# Reprise courante — Pupitre 3.26.32

3.26.8 : lecture légère 24 voix. 3.26.9 : fil natif par défaut sur Android. 3.26.10 : import Decent tolérant (XML JUCE, volumes par défaut, ._ ignorés) et classement des instruments (Récents, Favoris, Mes banques, tri). Voir Pupitre-3.26.10-Import-et-classement.md. Chromium de test : /opt/pw-browsers/chromium_headless_shell-1243/… 3.26.19 : effets d’origine des banques Decent (IR, réverb, écho), ménage automatique des sons, 74 rythmes de départ. Voir Pupitre-3.26.19-Effets-menage-rythmes.md.

# Reprise 3.26.7

3.26.7 : fil de calcul natif (sans AudioWorklet en direct) à tester sur la tablette ; diagnostic 3.26.6 : horloge à 75 % dès 20 voix (`Pupitre-3.26.7-Fil-natif.md`).

# Reprise 3.26.6

3.26.6 : lecture légère (`Pupitre-3.26.6-Lecture-legere.md`), écoute seulement, automatique au-delà de 80 %.

# Reprise 3.26.5

3.26.5 : voix « Réalisme & émotion » allégées sans changer le son (`Pupitre-3.26.5-Voix-allegees.md`). Mesures temps réel avec les vrais sons : extraire assets/www/samples de l’APK (≈ 1 point de CPU par voix).

# Reprise 3.26.4

Lire `Pupitre-3.26.4-Preparer-et-verification-tablette.md` puis `Pupitre-3.26.3-Tampon-de-sortie-et-tests.md`.
3.26.4 : Préparer = un seul mixage (piste porteuse `track.prepared`, `engine.listenSong`), vérification de la vitesse
de la tablette et nettoyage des sons inutilisés dans le Diagnostic. APK construite par `tools/cinematic/release-326x.py`
à partir de l'APK 3.26.1 de l'utilisateur (sons non inclus dans les sources compactes), signée avec uber-apk-signer
(`UBER_SIGNER`) faute de SDK Android. Les sections suivantes sont historiques.

# Reprise courante — Pupitre 3.26.3

Lire `Pupitre-3.26.3-Tampon-de-sortie-et-tests.md` (3.26.3 : horloge d’affichage lissée, sinon identique). Cause des grésillements et du retard rattrapé identifiée côté
tampon de sortie : sur Android, `interactive` ≈ 4 ms, `balanced` ≈ 20 ms, `playback` ≈ 21 ms (Chromium
audio_latency.cc) ; la 3.26.2 demande 0,1 s (0,17 s en Stable/Bluetooth) via `js/output-buffer.js`, avance de
programmation agrandie d'autant, et mesure la charge du moteur dans le garde-fou (`renderLoad`, diagnostic, message au-delà
de 90 %). Son, effets, presets, polyphonie inchangés. Tests Linux/Chromium uniquement, aucun essai tablette. Prochaine
étape : diagnostic de la tablette avec `baseLatencyMs` (≈ 100 attendu) et la charge mesurée ; si la charge reste ≥ 90 %,
le projet dépasse la puissance de la tablette en direct (Préparer, ou alléger les salles d'ambiance : ≈ 8 points de
CPU chacune sur l'ordinateur de test). Les sections suivantes sont historiques.

# Contrôle Slinky complémentaire — même APK 3.25.5

SFZ exact reçu : tests/fixtures/Slinky-Violin-user.sfz, 84 régions. Les tests slinky-user-browser.cjs et slinky-user-unit.mjs reproduisent l’ancien refus puis valident import général/dédié, deux micros/deux nuances, boucles et réouverture. WAV générés uniquement ; longueurs originales non mesurées. Aucun changement de moteur ni d’APK : 3.25.5 déjà compatible avec ces cas EOF. Tester le ZIP original sur tablette ; si échec, demander le nouveau message détaillé puis seulement le WAV identifié. Sources et rapport complétés, 65 scénarios navigateur et 102 tests unitaires. Ne plus demander le SFZ déjà reçu.

# Reprise courante — Pupitre 3.25.5

Lire README-3.25.5.md et Pupitre-3.25.5-Mark-Slinky-et-tests.md. Mark progressif implémenté : 8 articulations, boucles avec fondu borné explicitement, convolution IR réelle, réverbération adaptée, CC1/CC11, commandes de piste et automation. 3 WAV réels reçus et utilisés ; banque complète non disponible. Slinky : corrections génériques de découpe livrées, fichier réel Slinky Violin.sfz encore nécessaire pour confirmer la cause. Ne pas déclarer Slinky entièrement corrigé. APK compilée, tests Linux/Chromium uniquement. Préserver les quatre éléments protégés et le cache 3.25.4. Les sections suivantes sont historiques.

# Reprise courante — Pupitre 3.25.4

Lire README-3.25.4.md et Pupitre-3.25.4-Chargements-et-tests.md. Cache natif et maintien partiel des tampons après rendu finalisés, APK compilée et vérifiée, tests Linux/Chromium uniquement. Aucun essai tablette. Préserver les quatre éléments protégés. Mark : conversion statique conservée ; boucles/fondu/effets/CC1 à développer, trois WAV/IR reçus dans les fichiers utilisateur. Slinky : SFZ réel encore nécessaire. Les sections suivantes sont historiques.

# Reprise courante — Pupitre 3.25.3

Lire README-3.25.3.md et Pupitre-3.25.3-Import-Mark-et-tests.md. Import statique explicite du preset fourni ; reproduction complète des boucles/effets/crossfade CC1 non réalisée. Les WAV et IR de l’utilisateur manquent pour continuer ce dernier objectif. Slinky reste bloqué en attendant son SFZ. Base audio 3.25.2 conservée. Les sections ci-dessous sont historiques.

# Reprise courante — Pupitre 3.25.2

Lire README-3.25.2.md, Pupitre-3.25.2-Stabilite-et-tests.md et reports/session-3.25.2-summary.json. Base exacte 3.25.1, imports Decent conservés, appareil Tab S8 Ultra 8 Go. Aucun essai Android physique. Les sections ci-dessous sont historiques.

# Version courante : Pupitre 3.25.0 — Travaux bloquants et ressources

Lire README-3.25.0.md, Pupitre-3.25.0-Stabilite-et-tests.md et reports/saturation-3.25.0-summary.json. Base 3.24.1. Cible Tab S8 Ultra 8 Go. Aucun nettoyage des quatre éléments protégés ni baisse de qualité/polyphonie. Validation sur tablette encore nécessaire. Les sections suivantes sont historiques.

# Version courante : Pupitre 3.23.1 — Chargements et sessions prolongées

Lire README-3.23.1.md et reports/stability-3.23.1-summary.json. Base 3.23.0. Décodages bornés/priorisés, cache FLAC LRU, minuterie progressive partagée et libération explicite des effets Studio. Échantillons et réglages artistiques inchangés. Les sections suivantes sont historiques.

# Version courante : Pupitre 3.23.0 — Optimisations sans réduction audio

Lire README-3.23.0.md et reports/optimization-3.23.0-summary.json. Base : 3.22.0. Son, presets et échantillons préservés ; compteurs et caches optimisés. Les sections ci-dessous restent historiques.

# Version courante : Pupitre 3.22.0 — Effets Studio

Lire d’abord README-3.22.0.md et reports/effects-3.22.0-summary.json. Cette livraison poursuit la 3.21.0, sans nettoyage des quatre éléments protégés. Les améliorations concernent les effets et leurs presets ; les échantillons et le code Java sont inchangés. Le script de restauration audio attend maintenant l’APK 3.22.0 et vérifie son empreinte. Les preuves et instructions plus anciennes ci-dessous restent historiques.

# Reprise IA — Pupitre 3.19.1

Base réelle : archive utilisateur `Pupitre-3.19.0-Reprise-IA.zip`. Cette livraison poursuit cette branche (ambiances profondes) ; ne pas repartir des sources 3.15.1. Lire ce fichier, `README-3.19.1.md`, `reports/integration-3.19.1.md`, puis `CLAUDE.md` pour l'architecture. UI et échanges en français, tutoiement, couleurs par variables CSS.

## Modifications réalisées

- Version 3.19.1, versionCode 77. APK autonome `fr.pupitre.atelier.cinematic`, même certificat de test public que les livraisons Cinematic précédentes.
- Duplication de pistes centralisée dans `js/daw/track-copy.js`, utilisée par les deux boutons de duplication. Copie profonde des ambiances par section, nouveaux identifiants de piste/clips. Une piste gelée garde ses médias partagés mais sa sauvegarde MIDI d'origine reçoit les bons identifiants : copie, sauvegarde/réouverture et dégel vérifiés dans le navigateur.
- `duplicateSection` copie aussi les effets imbriqués de l'ambiance, sans référence commune entre sections.
- `packs.js` comparait encore minimumEngine à 3.14.0 : corrigé en 3.19.1 ; un pack futur reste refusé sans import partiel.
- Les modèles Épique, Féerie et Saga révélaient trois écarts de niveau liés à des variantes. `ambvariant.js` ajoute une correction ciblée au bus : cor/epique/sty_zimmer −9,4 dB, nappe/cristal/sty_coker +1,3 dB, vc/solo/sty_saga −1,2 dB. Ni `ambtrim.js` ni les échantillons n'ont été recalibrés globalement. Les ambiances de section, les presets personnels, A/B et intensité zéro évitent la double correction (tests dédiés).
- Outils d'écoute/conditionnement portables. FLAC 24 bits sans perte à la place du MP3 pour les nouvelles écoutes ; `package.sh` n'efface plus les rapports et ne dépend plus de `/home/claude`.

Les 14 fonctions d'ambiance existaient déjà dans la 3.19.0 reçue : salles, effets et mouvement par preset, fins de phrase, scène, intensité, A/B, descriptions, résonance, doublures, souffle anticipé, bruits de jeu, ambiances par section et styles. Elles ont été contrôlées ici ; ne pas les attribuer toutes à la 3.19.1.

## Preuves et limites

`reports/tests-3.19.1-summary.json` donne les suites réellement exécutées et leurs rapports ; `reports/ambiance-3.19.1-final.json` assemble les contrôles d'ambiance avec leur provenance. Certains tests gardent leur nom historique 3.16/3.17.5/3.19.0, mais leurs dates et journaux indiquent la nouvelle exécution. Les échecs intermédiaires sont conservés, pas remplacés par des résultats inventés.

Les contrôles sont sur Chromium/Linux, pas sur Android physique. Un résultat de niveau intermittent nappe/cin_space a échoué dans une série concurrente puis repassé toute la série nappe isolée ; cause non établie. Ne pas le présenter comme une correction démontrée. Validation Tab S8 Ultra (installation/mise à jour, écoute, charge, latence et décrochages) encore nécessaire. Les essais de coût de rendu de bureau ne mesurent pas le CPU ou la batterie Android.

Les 1 876 Ogg intégrés sont conservés octet pour octet. Ce sont des sources historiques compressées avec perte ; exporter en 24 bits ne recrée pas leur résolution originale. Aucun nouvel enregistrement de chœur ou de transition legato n'a été ajouté ici. Le legato de jeu/portamento synthétisé ne devient pas un legato enregistré. Les banques optionnelles et projets personnels de la tablette ne sont pas présents dans l'archive reçue.

## Points à préserver

- Identifiants d'instruments, projets et ressources ; pas de suppression de banques existantes.
- `samples.js` : les anciens WAV natifs peuvent ne pas avoir `region.frames`. L'absence est acceptée, une métadonnée présente mais fausse reste refusée. Voir `CORRECTIF-NATIFS-3.15.1.md`.
- Import Decent Sampler XML statique partiel ; effets/bindings/scripts/triggers spéciaux et formats protégés non interprétés. Kontakt NKI/NKM protégé non pris en charge. Ne jamais promettre que toutes les banques fonctionnent sans tester leurs fichiers réels.
- Scanner : projets et banques reconnus, doublons distingués des erreurs ; structures stack sans sample propre acceptées, cycles refusés.
- `ambtrim.js` et `ambbright.js` viennent de la 3.19.0 ; ne pas relancer toute la calibration sans échec mesuré ciblé.
- Au plus cinq salles propres simultanées, repli explicite en mode économie ; souffle anticipé seulement en lecture/export, pas au clavier direct.

## Archive légère

Ce ZIP contient les sources, les sons intégrés, le wrapper Gradle, la clé publique de test, les tests et les rapports courants. Pas d'APK dans le ZIP. `FICHIERS-EXCLUS-3.19.1.json` détaille les omissions de conditionnement ; `FICHIERS-EXCLUS.json` garde les omissions antérieures. Les fixtures ou banques externes nécessaires aux suites historiques doivent être restaurées légalement avant de relancer ces suites. Les manifests, licences et scripts de construction sont conservés.

Prochaine étape utile : validation de cette version sur la tablette et transmission des fichiers réellement défaillants pour reproduire un éventuel défaut d'import/son. Ne pas prétendre avoir effectué cette étape ici.


