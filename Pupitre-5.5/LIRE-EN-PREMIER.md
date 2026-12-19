# Pupitre 5.0.0 pour Android ARM64

Code 210 · fr.pupitre.atelier.cinematic

## Émotion

Sur une piste instrument, ouvrir Clavier puis Jeu live et Curseurs. Choisir l’une des neuf interprétations. Si le curseur est à zéro, un changement de scène le place à 58 %. Pour comparer au son habituel, décocher Activer Émotion. Les anciens morceaux conservent leur rendu tant que la commande reste à zéro sans courbe.

- Pour DK Solo Cello, commencer avec Tragédie vers 40 %. Tenir la première note et enchaîner des notes proches. Monter à 75 % sur la dernière. Pour une fin plus large, essayer Apothéose.
- Pour Bowed Effigie, essayer Obscurité puis Cathédrale sur une note longue. La résonance prolonge la fin. Elle ne reconstitue pas un échantillon tronqué.
- Pour une ligne discrète, comparer Richter et Fragilité. Pour les bois et les cuivres, essayer Émerveillement, Épopée nordique et Héroïque.
- Pour enregistrer, armer le clavier et lancer la lecture. Déplacer Émotion pendant le jeu. La courbe Émotion est modifiable dans les automations de piste. Le bouton MIDI… sous le curseur permet de l’attribuer à la molette. Le pad XY peut aussi piloter Émotion. La scène et les interrupteurs se mémorisent par piste.
- Frisson aux sommets ouvre la scène et peut ajouter un violoncelle discret à l’octave inférieure. En direct, la détection utilise les écarts de vélocité. Dans le morceau, elle utilise aussi la densité des pistes audibles. Ces deux interprétations peuvent différer.

Le moteur simule une section avec deux à six copies retardées et modulées. Il partage la phase du vibrato entre les échantillons de la piste. La couleur dépend de la famille et de la scène. Les premières pistes activées bénéficient du traitement le plus complet. En mode économique ou à partir de la cinquième piste traitée, le moteur conserve deux copies et les premières réflexions, sans la réverbération FDN dédiée ni le générateur d’harmoniques. Le renfort grave peut disparaître sous forte charge. Aucune nouvelle prise orchestrale n’est fournie.

La 5.0.0 réutilise le DEX et les bibliothèques natives de la 4.5.2. Les nouveaux modules JavaScript pilotent le graphe audio. Les 2 863 fichiers d’échantillons du paquet restent identiques. Les signatures et la reconstruction hors ligne ont été contrôlées sur ordinateur avec les APK complets 4.0.0, 4.5.1 et 4.5.2. La 4.5.0 est prévue par le fichier de mise à jour et n’a pas été retestée ici.

Le test de dix pistes à 128 voix avec Émotion au maximum n’a détecté aucun bloc silencieux sur le canal mesuré. Sur un signal mono de contrôle, le niveau RMS est passé de 0,164 à 0,153 et la crête de 0,326 à 0,455. L’élargissement et la queue sont mesurables. Cela ne garantit pas l’absence de saturation sur toutes les banques. Le panneau a été testé avec un DOM simulé. Il reste à vérifier le son, la latence et l’ergonomie sur la tablette.

## Protections des banques importées conservées depuis la 4.5.2

Le gain demandé, manuel ou automatique, est plafonné à la lecture selon les crêtes disponibles, le renfort de banque, le gain de l’EQ automatique et les gains du compresseur de bus et du limiteur de mastering. Les niveaux enregistrés dans le projet restent intacts. Le renfort natif des banques importées utilise le compresseur Pro avec une compensation de 2 dB. Un limiteur à anticipation agit sur le bus de banque à −4 dB avant le fader. Certaines pistes peuvent donc sonner moins fort. Le vibrato, le jeu lié, la réverbération et le Drive restent réglables.

Après deux alertes pour la même région, le lecteur essaie de préparer son PCM en arrière-plan pour les déclenchements suivants. Une note déjà lancée conserve sa source. Le budget de sélection est de 80 Mio pour les régions ordinaires et de 128 Mio au total avec les reprises. Une région prioritaire peut atteindre 48 Mio. Les copies, le cache et le moteur utilisent de la mémoire supplémentaire. Le disque reste disponible en cas d’échec.

Pour vérifier un passage, lire le morceau jusqu’au défaut, puis exporter le diagnostic. Dans audio.importProtection, banks liste le gain demandé et appliqué en dB. Si sourcePeakDb est nul au sens JSON, une marge prudente est utilisée. Pour les fichiers sur disque, la mesure se limite au début du son. repairs liste les changements de source. Dans audio.stagePeaks, les champs id correspondent aux pistes du projet. Les valeurs sont des maxima échantillonnés par canal puis regroupés, avant et après les inserts, à la sortie de l’ambiance et aux étapes du master. overWindows compte les fenêtres qui atteignent ou dépassent 0 dBFS. Les fenêtres se recouvrent. Un dépassement en virgule flottante ne prouve pas une distorsion audible.

Les essais utilisent des signaux synthétiques. Le test tools/accord-452.mjs attend PWA_RENDER pointant sur tools/render.cpp compilé avec les sources C++ de pwa. La vérification à l’écoute de DK Solo Cello Spurs sur la tablette reste nécessaire.

## Installation

Sauvegarder ses projets avec les sons importés avant l’installation. Ouvrir Pupitre-5.0.0-COMPLET-signe-arm64.apk puis choisir « Mettre à jour ». Conserver l’installation existante en cas de refus. Les signatures v2 et v3 ont été vérifiées et le certificat est identique à la 4.0.0 fournie. La migration sur la tablette reste à tester.

Le fichier HTML de mise à jour s’ouvre localement dans Chrome récent. Il réutilise le fichier APK complet 4.0.0, 4.5.0, 4.5.1 ou 4.5.2 original et vérifie le SHA-256 avant de proposer le téléchargement. Il ne peut pas récupérer les échantillons depuis la seule application installée.

SHA-256 du paquet 5.0.0 signé

    11de8d54871e121c0ff2fc56d3861cc1fac0ea812ec0e9b51febc91f624053f6

## Où écouter les changements

- Dans la console, ouvrir « Sculpter » pour régler le filtre ZDF et le modèle court de caisse. Choisir le type puis augmenter le dosage à partir de zéro. Les modèles sont synthétisés. Les échantillons originaux restent inchangés.
- Dans une section, activer le compresseur, choisir VCA ou Opto et ajuster son filtre de détection. La valeur initiale est de 110 Hz. Monter l’envoi de salle pour comparer les modèles 1 (studio, 0,45 s), 2 (scène boisée, 1 s) et 3 (grande salle, 2,4 s). St Paul’s reste disponible. Les deux salles courtes sont des modèles FDN. Les deux nouvelles réponses mesurées à quatre canaux restent à fournir.
- Dans les effets Studio, essayer Réverbération FDN et Égaliseur dynamique. Le moteur natif remplace la réverbération Studio synthétique et le mode standard d’Espace infini. Les réglages spéciaux, le gel et les très longues durées d’Espace infini conservent le moteur historique.
- Relancer le mixage automatique avec le démasquage et l’égalisation activés pour créer les liaisons dynamiques. Vérifier les rôles. La voix ou la mélodie pilote une atténuation maximale de 2,5 dB à 2,2 kHz sur l’accompagnement. La grosse caisse pilote 3 dB à 70 Hz sur la basse. Les liaisons manuelles de ducking ont priorité.
- Dans le limiteur de mastering, choisir « Doux −1,5 dB » pour les crêtes isolées. Air latéral ajoute jusqu’à 2 dB à 10 kHz et un léger arrondi sur les côtés. Le mode fidèle laisse le traitement de couleur coupé par défaut. Le master affiche une estimation de corrélation. Vérifier en mono si elle reste négative.
- Pour les morceaux longs, choisir WAV PCM 24 bits, mixage ou master, sans normalisation LUFS. À partir de 65 secondes, le transfert Android passe par blocs, avec un fichier temporaire privé et une mesure des crêtes sur tout le rendu. Prévoir environ 440 Mo libres pour dix minutes à 48 kHz, en plus de la mémoire nécessaire aux banques et au projet. La limite technique est de vingt minutes, queues comprises, et 1 Gio pour le fichier final. Le mode brut, le gel et la normalisation LUFS utilisent encore le parcours en mémoire.

## Validation

Les tests ont été exécutés sur ordinateur. 92 tests JavaScript réussis et 210 modules liés. Lancer `npm test`, `node --experimental-vm-modules tools/check-modules.cjs` et `bash tests/check-native.sh`.

Le test à 128 voix ne détecte aucun bloc silencieux sur la période mesurée. Les tests couvrent la réponse à Nyquist à 44,1 et 48 kHz, la stabilité FDN, le filtre du détecteur à 60 Hz, l’EQ dynamique, les changements de fondamentale sous pédale et WSOLA. Le noyau sinc utilise 64 coefficients au lieu des 8 proposés pour tenir le rejet demandé. Le maximum mesuré entre 18 et 24 kHz à 48 kHz et vitesse ×1,5 est de −78,95 dB. Le coût sur la tablette reste à mesurer.

Un rendu C++ de quatre minutes sur signal synthétique continu donne 69 120 000 octets PCM 24 bits et une crête reconstruite de −1,06 dBTP après correction. Un test indépendant simule le pont Android et vérifie l’en-tête WAV, les crédits et les blocs partiels. Ces tests ne garantissent pas la parité avec Oboe, la stabilité mémoire avec de grosses banques, le niveau maximal sur tout contenu ni l’absence de grésillements sur appareil. Les profils d’écoute ne sont pas calibrés au microphone sur cette tablette.

## Reconstruire

Cette archive source exclut les échantillons et la clé privée. À la racine, exécuter `python tools/import-samples.py Pupitre-5.0.0-COMPLET-signe-arm64.apk`. Puis utiliser JDK 17, Android SDK 36, NDK 28.2.13676358 et CMake 3.22.1. Pour le test, exécuter `bash gradlew clean :app:assembleDebug` ou `gradlew.bat clean :app:assembleDebug` sous Windows. Pour une mise à jour signée, configurer localement keystore.properties avec la clé d’origine et compiler assembleRelease. Vérifier le résultat avec tools/check-apk.py et apksigner. Ne jamais publier les clés ni les mots de passe.
