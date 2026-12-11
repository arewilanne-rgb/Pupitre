# Livraison 3.29.42 (interface seule ; .so et DEX de 3.29.40)

Lire Pupitre-3.29.42-fidelite-moteur.md. Même procédure qu'en 3.29.41 (release-32925.py ; DEX inchangé). Correctifs issus d'un audit Google AI Studio, revérifiés ici dans le vrai moteur (tests/filters-real-32942-browser.cjs).

# Livraison 3.29.41 (interface seule ; .so et DEX de 3.29.40)

Lire Pupitre-3.29.41-notes-muettes.md. Même procédure qu'en 3.29.40 (release-32925.py, DEX de dex-32940.py inchangé).

# Livraison 3.29.40 (interface + bibliothèque native + DEX)

Lire Pupitre-3.29.40-son-et-plan.md. DEX : tools/cinematic/dex-32940.py (base 3.29.25 + smali de tools/cinematic/dex/).

# Livraison 3.29.39 (interface + bibliothèque native, DEX de 3.29.38)

Lire Pupitre-3.29.39-feuilles-de-route.md. Même procédure de livraison qu'en 3.29.38.

# Livraison 3.29.38 (interface + bibliothèque native + DEX corrigé)

Lire Pupitre-3.29.38-feuilles-de-route.md. `python3 tools/cinematic/release-32925.py <APK 3.29.25>` (la .so vient de native-prebuilt, reconstruite par tools/native-engine/reconstructed/build-so.sh ; empreintes dans native-prebuilt/sources-sha256.json).

# Livraison 3.29.37 (interface seule)

Lire Pupitre-3.29.37-projet-portable.md. `python3 tools/cinematic/release-32925.py <APK 3.29.25>`.

# Livraison 3.29.36 (interface seule)

Lire Pupitre-3.29.36-liaisons.md. `python3 tools/cinematic/release-32925.py <APK 3.29.25>`.

# Livraison 3.29.35 (interface seule)

Lire Pupitre-3.29.35-debogage.md. `python3 tools/cinematic/release-32925.py <APK 3.29.25>`.

# Livraison 3.29.34 (interface seule)

Lire Pupitre-3.29.34-mixage-automatique.md. `python3 tools/cinematic/release-32925.py <APK 3.29.25>`.

# Livraison 3.29.33 (interface seule)

Lire Pupitre-3.29.33-export-wav.md. `python3 tools/cinematic/release-32925.py <APK 3.29.25>`.

# Livraison 3.29.32 (interface seule)

Lire Pupitre-3.29.32-renfort-banques.md. `python3 tools/cinematic/release-32925.py <APK 3.29.25>`.

# Livraison 3.29.31 (interface seule)

Lire Pupitre-3.29.31-panneau-instrument.md. `python3 tools/cinematic/release-32925.py <APK 3.29.25>`.

# Livraison 3.29.30 (interface seule)

Lire Pupitre-3.29.30-mise-a-jour-copies.md. `python3 tools/cinematic/release-32925.py <APK 3.29.25>`.

# Livraison 3.29.29 (interface seule)

Lire Pupitre-3.29.29-mise-a-jour-automatique.md. `python3 tools/cinematic/release-32925.py <APK 3.29.25>`.

# Livraison 3.29.28 (interface seule)

Lire Pupitre-3.29.28-mise-a-jour-banques.md. `python3 tools/cinematic/release-32925.py <APK 3.29.25>`.

# Livraison 3.29.27 (interface seule)

Lire Pupitre-3.29.27-fidelite-auteur.md. Seuls les assets changent : `python3 tools/cinematic/release-32925.py <APK 3.29.25>`.

# Livraison 3.29.26 (interface seule)

Lire Pupitre-3.29.26-presets-instruments.md. Seuls les assets changent : `python3 tools/cinematic/release-32925.py <APK 3.29.25>` reprend la bibliothèque native de native-prebuilt (empreintes vérifiées) et signe avec la clé de test.

# Livraison 3.29.25 (bibliothèque native recompilée)

Lire Pupitre-3.29.25-natif-scene-banques.md. Le NDK officiel n'étant pas disponible, la bibliothèque native se construit avec `tools/native-engine/reconstructed/` (setup.sh puis build-so.sh vers native-prebuilt/arm64-v8a/), puis `python3 tools/cinematic/release-32925.py <APK de base>` (signature v2+v3 par tools/cinematic/apksign.py). Avec le vrai NDK, `tools/native-engine/build-android.py` reste valable pour le C++ et le Java.

# Livraison 3.28.1 (interface seule)

Lire README-BANQUES-3.28.1.md. Quand seuls les fichiers de `app/src/main/assets/www` changent, construire avec `tools/cinematic/release-328x.py` à partir d'une APK native existante (aucun SDK requis).

# Construction de la livraison native 3.28.0

Pour l’APK Cinematic native livrée, lire README-BANQUES-3.28.0.md puis README-NATIF-3.27.4.md et utiliser tools/native-engine/build-android.py. Cette variante utilise tools/apk-sans-gradle/src (Java), pwa_android.cpp et le moteur pwa. La procédure Gradle/Kotlin historique décrite ci-dessous ne construit pas cette variante native.

# Pupitre — instructions pour Claude Code

Application Android d'apprentissage de la composition orchestrale (français).
Coque native Kotlin minimale + interface web locale dans `app/src/main/assets/www`.

## Compiler
- Prérequis : JDK 17, Android SDK (platform 36, build-tools 35+), AGP 8.9.1 / Gradle 8.11.1. Si `local.properties`
  manque, le créer avec `sdk.dir=<chemin du SDK>` (Windows : `C:\\Users\\<nom>\\AppData\\Local\\Android\\Sdk`,
  macOS : `~/Library/Android/sdk`, Linux : `~/Android/Sdk`).
- APK de test : `./gradlew assembleDebug` → `app/build/outputs/apk/debug/app-debug.apk`
- Installer sur un téléphone branché (débogage USB activé) : `./gradlew installDebug`
- Play Store : cible obligatoire Android 16 (`targetSdk = 36`) depuis le 31 août 2026 ; chaque envoi exige un `versionCode` plus grand.
  - Clé d'importation (Play App Signing) : `pupitre-upload.jks`, alias `upload`, jamais versionnée. Remplir `keystore.properties`
    (storeFile, storePassword, keyAlias, keyPassword), puis `./gradlew bundleRelease` → `app/build/outputs/bundle/release/app-release.aab`.
  - En ligne : workflow GitHub « Bundle Play Store » (`.github/workflows/play-store.yml`, secrets `UPLOAD_KEYSTORE_BASE64`, `UPLOAD_KEYSTORE_PASSWORD`).
  - Sans Gradle : `tools/apk-sans-gradle/build.sh` puis `build_aab.sh` (aapt2 en protobuf + bundletool + jarsigner).
  - Fiche du Store, captures, bannière : `store/` ; politique de confidentialité : `docs/confidentialite.html` (GitHub Pages).
- Android 16 : retour par `OnBackInvokedCallback` (coque Java) / `OnBackPressedDispatcher` (Kotlin), `enableOnBackInvokedCallback="true"` ;
  le paysage forcé sur tablette tient grâce à `PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY` (ignorée quand la cible passera à 37 :
  il faudra alors que le studio s'affiche aussi en portrait sur tablette).

## Architecture
- `MainActivity.kt` : WebView servie par `WebViewAssetLoader` (origine https://appassets.androidplatform.net,
  nécessaire pour les modules ES et localStorage). Pont JS `AndroidBridge` : `vibrate(ms)`,
  `saveFile(base64, nom, mime)` → Téléchargements/Pupitre, `shareFile(...)` → feuille de partage.
  Retour Android → `window.pupitreBack()` ; mise en pause → `window.pupitrePause()`.
- `www/js/` (JavaScript pur, aucun build) :
  - `theory.js` tonalités, accords, orthographe des notes, conduite des voix (Do4 = MIDI 60)
  - `audio.js` synthèse orchestrale WebAudio + réverbération + transport à anticipation
  - `render.js` génération musicale (boucles, couches, arrangement), `midi.js` export SMF
  - `analysis.js` analyses ; `challenges.js` 45 défis × 3 paliers ; `hints.js` un indice par palier ; `state.js` stockage local
  - `audio.js` contient aussi `renderOffline` + `encodeWav` (export WAV via OfflineAudioContext)
  - `fx.js` chaîne d'effets (EQ, filtre, saturation, chorus, delay, réverb IR générée, compresseur) et presets ; `fxui.js` la console (feuille « Effets »). Réglages stockés dans `project.fx`, presets perso dans `settings.userFx`
  - `instruments.js` instruments + `VARIANTS` (variantes de son, programme GM) ; `sons.js` la feuille « Sons » ; variantes stockées dans `project.variants`, couleurs cinéma dans `section.extras`
  - Pistes : piste 1 = `melody`/`melodyInst`/`melodyOct`/`melodyDyn`/`melodyStack`/`melodyMute`, pistes 2-4 dans `project.tracks` ; helpers `trackList`, `setTrack`, `tracksEvents` dans `render.js`. Superpositions des couches : `layers.<id>.extra`
  - Suggestions : `suggestChords` et `harmonizeMelody` (Viterbi) dans `theory.js`. Mixeur : `project.mix = { inst: { vol, mute } }`, bus par instrument dans `audio.js` (`setMix`), onglet Volumes de la feuille Sons
  - Échantillons HD : `samples/<nom>/<midi>.ogg` (Ogg Opus mono 40 kb/s) + `samples/manifest.json` ; `samples.js` (chargement à la demande, correspondance instrument/variante → échantillon) ; `audio.js` `trySample` puis repli sur la synthèse ; `preload(events)` avant lecture. Réglage `settings.engine` ('hd' | 'synth')
  - Historique annuler/rétablir dans `state.js` (`undo`, `redo`). Enregistreur audio : `recorder.js` + `startCapture`/`stopCapture` dans `audio.js`. Gammes et harmonisation : `SCALES`, `scaleNotes`, `harmonizeLine` dans `theory.js`
  - `app.js` : écran unique (le studio), réglages, banques de sons, carnet « Mes versions » (`window.pupitreOpenCarnet`). L'École (ateliers, défis, indices) a été retirée en 2.9 ; `render.js` et `parts.js` restent pour `songFromProject` et le Compositeur.
  - Sauvegarde complète : `backup.js` (`backupBytes`, `restoreBackup` ; format `pupitre-backup` v1 = projet en cours + carnet + sons + presets perso), fusion dans le carnet par `importBackup` (`state.js`). Boutons dans la feuille « Mes versions ».
  - Tutoriel : `daw/tutorial.js` (`startTutorial`), affiché si `settings.tutorialDone` est faux (nouvel utilisateur).
  - Mode économie : `perf.js` (`applyLowPower`, `settings.lowPower` = auto | on | off ; classe `body.lowpower`, `setVoiceLimit`).
  - Mesure et tempo : `song.meter` ('3/4', '6/8'… absent = 4/4) et `METERS` dans `song.js` ; `BEATS_PER_BAR` est une valeur vivante (`export let`), mise à jour par `syncMeter(song)` (appelé par `render`, le changement d'état, `buildScore`). Tempo : `project.bpm` + `song.tempo` = [{ bar, bpm, ramp }] ; `daw/tempo.js` (`tempoPoints`, `timeMap` → { bt, tb }, `tempoAt`) ; le transport (`audio.js`) convertit temps ↔ secondes par `secOf`/`beatOf`/`locate` (carte passée par `playSong`, `mapFactory` pour changer le tempo de départ en lecture) ; `renderOffline(…, map)`, `songTimeMap` (`engine.js`). Feuille `openTempoSheet` (`daw.js`), repères `.tempo-mark`/`.tempo-ramp` sur la règle.
  - Partition : `daw/score.js` (`buildScoreModel` : quantification à la double croche, 2 voix par portée, liaisons, `spell` orthographe, nuances, `writtenShift` octaviants), `daw/abcscore.js` (`scoreToAbc`), `daw/musicxml.js` (`scoreToMusicXML`), `daw/scoreview.js` (`openScoreView`, `musicXmlOf`) ; rendu par abcjs 6.4.4 (`www/vendor/`, chargé à la demande, hors conversion esbuild).
  - Notes allumées pendant la lecture : `heardPosition()` (`engine.js`, retard de sortie `outputDelay()` compensé) ; piano roll `lightPlaying` (classes `.pr-key.play-on`, `.pr-note.playing`) ; studio `lightKeyboard` → `keyboardEl.markPlay`/`clearPlay` (`keys.js`, classe `.pk.play-on`).
  - Export MIDI : feuille `exportMidi` → `writeMidi(mode, base)` ; `KS_ARTS` (ordre des keyswitches), `buildMidi` accepte `meter`, `tempos`, `ks`, `text` ; `parseMidi` renvoie `meter` et `tempos`, repris par `songFromMidi`.
  - Accords tout faits : `daw/chordpads.js` (`CHORD_STYLES`, `chordPadsView` ; relâcher écouté sur `window` par `pointerId`, notes courtes suivies dans `pending` et toujours relâchées à leur fin, pas de reconstruction des pavés pendant un appui ; `activeVoices()` d'`audio.js` pour les tests), mode « Accords » de `keyboardui.js` (`settings.kbMode`, `settings.chordStyle`, `settings.chordBank`). Familles d'accords : `daw/chordbanks.js` (`CHORD_BANKS`, `bankChords(id, key)`, `CHORD_SHAPES` ; accords décrits par distance à la tonique, type, chiffre romain, fonction et étiquette, en majeur et en mineur).
  - `daw/` le studio :
    - `daw.js` écran principal (timeline virtualisée : seuls les clips visibles sont construits) ;
    - `song.js` modèle (pistes, clips, automation, import MIDI) ; `engine.js` lecture et bus ;
    - `pianoroll.js`, `mixer.js`, `keyboardui.js` / `keys.js` clavier tactile ; `midiin.js` claviers MIDI.
  - Banque d'instruments : chaque instrument de `INSTRUMENTS` peut déclarer `sample` (jeu MusyngKite utilisé), `voice` (retouche bright / att / rel / gain), `preview` ('rythme' | 'coup'), `nouveau`. Les synthèses rares (theremin, ondes, glass, saw, waterphone, tamtam, anvil) sont dans `PRESETS` de `audio.js`.
  - Ambiances : `daw/ambiances.js` (catalogue par groupe de timbre + presets signature), `daw/toneui.js` (feuille Ambiance).
    - Données de piste : `track.tone` = { low, mid, high, cut, drive, rev, dly, att, rel, bright, gain }, `track.preset`, `track.presetName`, `track.art` (mode de jeu par défaut).
    - `audio.js` `setTrackTone(id, tone)` crée les inserts et les envois (réverb et écho partagés) seulement si nécessaire.
    - Presets perso : `settings.instPresets[instId]`.
  - Gammes : `daw/scaleview.js`.
    - La gamme est rangée dans `song.scale` = { id, root }, l'affichage dans `settings.scaleView` = { show, labels, hide, snap }.
    - `SCALES` et `scalePcs` sont dans `theory.js`.
  - Banques : `samples/<jeu>/` MusyngKite (noms GM), `vs_*` VSCO 2 CE, `vc_*` VCSL (CC0).
    - Un suffixe `__p` désigne la couche douce, choisie par `layerName(name, vel, midi)` quand la vélocité est inférieure à 0,5.
    - Les percussions à plusieurs sons sont listées dans `HIT_SETS` (`samples.js`) : le son est choisi selon la note (Do, Ré, Mi…) ; si le manifeste porte `fixed`, il n'est pas transposé.
    - Les étiquettes affichées viennent de `hits` dans `INSTRUMENTS` (`hitLabel`).
    - Le staccato s'écrit `art: 'stac'` sur une note ou sur la piste ; la table `STAC` est dans `samples.js`, `artsOf(id)` dans `instruments.js`.
    - Les pipelines de sélection et de conversion des échantillons (pas de hauteur, détection d'octave) ne sont pas inclus : ils ont été lancés une fois.
  - Effets d'insert : `fxrack.js` (`EFFECTS`, `defaultParams`, `createEffect(ctx, type, params, env)` → `{ input, output, set, retime, stop }`) ; feuille `daw/fxrackui.js` (`openFxRackSheet({ trackId })`, sans `trackId` = master).
    - Données : `track.fx` et `song.masterFx` = [{ id, type, on, params }]. `audio.js` : `setTrackFx`, `setMasterFx` ; le rack de piste se place entre les inserts de couleur et l'automation, celui du master entre `masterIn` et la chaîne `fx.js`.
  - Roue de modulation : `daw/keyboardui.js` (`.kbw`), `audio.js` `setBusMod(id, v, mode)` / `setTrackModMode` (`MOD_MODES` : nuance, vibrato, filtre). `track.modMode`, automation `auto.mod` (CC1).
  - Instruments superposés : `stack: [{ inst, shift | midi, gain, variant, opts }]` dans `INSTRUMENTS` ; `playNote` renvoie `{ group }`, `preload` développe les membres (`expandStacks`). Famille `epique` (couleur `--epique`).
  - Sélection de plusieurs pistes (`daw.js`) : `multi` (Set d'identifiants ou null), `trackTap`, `trackPress` (appui long), `multiTools`, `openMultiSheet`, `duplicateTracks`, `deleteTracks`. Export piste par piste : `exportStems(ids)`. Raccourcis clavier : `shortcuts`. Décompte : `countInThenPlay` (`settings.countIn`).
  - Sortie audio : `configureOutput({ mode, route })` / `outputInfo()` dans `audio.js` (tampon « playback » en Bluetooth), `settings.audioOut`, pont natif `audioRoute()` + `window.pupitreAudioRoute(route)`. Limiteur de sécurité en fin de chaîne.
    - 3.26.4 : Préparer = `prepareMix` (daw/freeze.js) : rendu d'export unique rangé sur une piste audio porteuse (`track.prepared.sig` = `preparedSignature`) ; `engine.listenSong` (idempotent, `__listen`) joue la porteuse seule si `setPreparedCheck` la valide, sinon les pistes ; appliqué dans `syncBuses`, `buildScore`, `playSong`. `sourceSongForExport` retire la porteuse. Diagnostic : `device-check.js` (`checkDevice`, `describeCheck`, `cleanOrphans`).
    - 3.26.3 : `displayTime()` (audio.js) lisse l'horloge pour la tête de lecture (jamais en arrière).
    - 3.26.2 : sur Android, les catégories de `latencyHint` donnent ≤ 21 ms (`interactive` = rafale matérielle ≈ 4 ms, `balanced` ≈ 20 ms, `playback` ≈ 21 ms). `js/output-buffer.js` (`chooseLatencyHint`) demande une durée : 0,1 s en Automatique, 0,17 s en Stable ou Bluetooth (plafond Chromium 8192 trames) ; `rapide` = `interactive`. `bufferLookAhead` ajoute la taille du tampon à l'avance de programmation. `configureOutput({ platform: 'android' })` force le profil dans les tests. Charge du moteur : mesurée dans `pupitre-limiter` (garde-fou, dernier nœud ; message `'load'`), `renderLoad()`, événement `audio-overload` (> 90 % pendant 4 s de lecture, un par lecture), `injectRenderLoadForTests`. Mesurer le coût du moteur en temps réel (temps CPU du fil « Realtime AudioWorklet » dans /proc pendant `playSong`) : les rendus hors ligne branchent toutes les voix dès le début et surestiment le coût des notes.
  - Banques de sons ajoutées : `packs.js` (lecture .zip, IndexedDB, `loadPacks` au démarrage, `installPack`, `removePack`, `packSample`). Instruments `pk_*` enregistrés par `registerInstrument` ; échantillons fusionnés par `addManifest` (`samples.js`), avec `profile`, `gain`, `hit` lus par `audio.js` (`sampleMeta`). Instrument absent → piano de remplacement (`inst`). Format et outils : `tools/banques/`.
  - Modes de jeu du moteur : `EXPR_ARTS` (`song.js`) → `opts.art` ; `audio.js` : enveloppes dans `shapeEnvelope` (accent, marc, fp, spic, mute, leg, cresc, swell, sfz, fall, doit), durée et appoggiature/trille dans `playNote`, hauteur (scoop, fall, doit, bend, vib), filtres (pont, tasto, mute) et frullato dans `playSampleVoice`. Textes et catégories : `ART_INFO` / `ART_CATS` (`instruments.js`), disponibilité par instrument : `artsOf`. Feuille « Mode de jeu » du piano roll groupée par catégorie.
  - Accords sur n'importe quelle gamme : `scaleChords`, `freeChord` (id `x:<pc>:<type>`), `chordFitsScale`, fonction `X` = Couleur (`theory.js`). Piste d'accords : `openChordHelp`, `previewChord` (`daw.js`).
  - Sections : `song.sections` = [{ id, name, start, len (mesures), color }] ; opérations dans `daw/sections.js` (`duplicateSection`, `deleteSection`, `moveSection`, `splitAt`…) ; interface `selectSection`, `sectionTools`, `openNewSection`, `openEditSection`.
  - Enregistrement : `settings.recBeats` (arrêt automatique, 0 = libre), `settings.countIn`/`countBars` ; feuille `openRecSheet` (appui long sur ●). Sans boucle, la lecture s'arrête au dernier clip ; pendant un enregistrement, `setRecordReach(temps)` (`engine.js`) la prolonge (durée choisie + 1 mesure, ou 256 mesures en libre), remis à 0 à l'arrêt ; le morceau s'allonge de 4 mesures quand la prise atteint sa fin.
  - Sauvegarde (`state.js`) : projet sérialisé en cache (`projCache`), écriture différée (700 ms + temps libre), carnet dans la clé `pupitre.v1.carnet`. `window.pupitreFlushSave` force l'écriture. Le studio ne se redessine pas pendant le piano roll (`pianoRollOpen`, `dawDirty`) ; muet/solo/sélection passent par `quick`/`patchTracks`.
  - Batteries à une touche par son : manifeste `drumMap` + `drumNames` sur l'instrument (`hitKey`, `hitLabel`) ; la banque Rock (`pk_batterie`) reçoit la batterie des MIDI importés (`drumTarget`).
  - Performances : `MAX_VOICES` (vol de voix) dans `audio.js`, `CACHE_CAP` (cache d'échantillons) dans `samples.js`.
    - Piano roll : `els`/`stalks` (Map note → élément), `placeNote`/`placeStalk` n'écrivent que ce qui change, `drawNotes`/`drawVel` réconcilient ; positions en `--t`/`--d` × `--ppb` (CSS) ; `applyZoom` (zoom sans reconstruire) ; pincement : `transform` pendant le geste, `endPinch` au lâcher ; mouvements regroupés par `requestAnimationFrame` (`flushMove`) ; fantômes = un SVG (`drawGhosts`) ; `drawTools` reconstruit seulement si sa signature change.
    - Studio : `clipEls` (clip → élément réutilisé, contenu refait si son HTML change), aperçu des notes en un seul `<path>` (`buildClipSvg`), `patchSel` pour la sélection, clavier gardé si `_sig` identique (`drawBottom`). Mesures : processeur ralenti ×4 dans Chromium (CDP `Emulation.setCPUThrottlingRate`).
- Pont Android supplémentaire : `setOrientation('landscape'|'portrait'|'auto')` (les tablettes restent en paysage), `keepAwake(bool)`, `midiCount()`. Claviers MIDI via `MidiManager` + `MidiStreamParser.kt` → `window.pupitreMidi(statut, d1, d2)`.
- Compatibilité : `tools/apk-sans-gradle/build.sh` convertit le JavaScript pour Chrome 61 avec esbuild (`npm i esbuild`) ; avec Gradle, lancer la même commande sur une copie de `assets/www/js` si l'on vise d'anciennes WebView.
- Tester l'interface sans téléphone : `cd app/src/main/assets/www && python3 -m http.server 8000`
  puis ouvrir http://localhost:8000 dans Chrome (vue mobile).

  - Clips superposés (3.5) : `clipLayers(clips)` (`song.js`) → Map id → { row, rows } ; `.clip.layered` + variables `--cr`/`--cn` ; `layerClip`, `mergeLayers` (`daw.js`) ; `mergeRecorded(track, notes, grid, preferId)` ne fusionne pas les couches ; fantômes de la même piste (`.pr-layer`) dans le piano roll.
  - Mastering (3.5) : effets `meq`, `glue`, `mbcomp`, `exciter`, `tape`, `imager`, `mlimit` (`fxrack.js`, `MASTER_ORDER`) ; `song.mastering` = { on, preset, target, fx } ; `audio.js` `setMastering` (chaîne entre la console `chain` et `master`), limiteur de sécurité relâché à 0 dBFS si `mlimit` présent (`applySafety`), `loudnessMeter()` (pondération K, momentané / court terme / intégré, crête), `renderOffline(..., { mastering, raw })`, `masterBuffer(buffer, chaîne)` ; `daw/automaster.js` (`analyzeBuffer` BS.1770 + crête vraie ×4 + équilibre, `proposeChain`, `autoMaster(renderRaw, process, cible)` vérifié sur 8 extraits de 4 s, `MASTER_PRESETS`, `TARGETS`) ; feuille `daw/masteringui.js` (`openMasteringSheet`, `window.pupitreOpenMastering`).
  - Performances téléphone (3.5) : tête de lecture par Web Animations (`daw/playhead.js`, `songPositionAhead`) recalée ~4 fois/s, boucles à ~12 passages/s en lecture et ~6 au repos (studio et piano roll), aucune lecture de mise en page dans ces boucles ; vu-mètres en `scaleY` à 30 images/s ; `makeIR` en cache ; salle partagée créée au premier envoi (`loadSendIR`) ; `openPanel` ne redessine pas la timeline ; `updateQuiet` (sans étape d'annulation) pour la création du morceau. Mode économie : `setLowPowerAudio` (tampon « balanced », avance de programmation 0,3 s). Lecture : démarrage après les ~6 premières secondes (`playSong`), le reste en arrière-plan ; notes en retard < 0,15 s jouées. Voix : enveloppe portée par `v.out` (un nœud de moins), filtre de timbre seulement sous 12 kHz, `POLY` = 24 notes par piste.
  - Stockage (3.5) : `store.js` (IndexedDB `pupitre-store`, `kvGet/kvSet`) ; carnet dans la base (`writeCarnet`, `loadCarnet`, migration depuis localStorage), copie du projet à chaque sauvegarde (`mirrorProject`), reprise au démarrage si plus récente (`initStore`, attendu avant le premier dessin, 2,5 s au plus) ; `writeSavedState` libère les copies de secours si localStorage est plein.
  - Construction : `tools/apk-sans-gradle/build.sh` réunit le JavaScript en `js/pupitre.js` (esbuild `--bundle --minify`, cible Chrome 61) ; `SPLIT=1` garde les modules séparés (tests qui importent un module). Les workflows GitHub font de même.

  - Son pas encore chargé (3.5.1) : `trySample` attend `loadSample` (note jouée à la main ≤ 0,8 s, partition ≤ 0,35 s) au lieu de la synthèse ; synthèse (`synth` de `playNote`) seulement si l'échantillon manque ; `v.cancelled` (arrêt, vol de voix, polyphonie) et `v.releasedAt` (touche relâchée) ; `dropVoice`. `preloadInstrument(inst, variante)` (tessiture complète, 2 chargements à la fois) à l'ouverture du piano roll et du clavier.

  - Sélections (3.6) : `barSel` { from, to } (mesures, toutes pistes ; `selectBars`, `barTools`, `placeBarBand`, `.bar-band`) ; geste dans `scrubRuler` (double appui, appui long 450 ms puis glisser). Opérations dans `sections.js` : `copyBars`, `clearBars`, `insertBars`, `deleteBars`, `pasteBars(mode 'insert'|'replace')`, `transposeBars`. `clipMulti` (Set ; appui long sur un clip dans `clipPointer`, `clipMultiTools`, `moveClipGroup`, `pasteClips`, `.clip.msel`). Presse-papiers `barClipboard` / `clipClipboard` hors de `renderDaw`. `autoSel` { trackId, param, bs } (points choisis par position ; `autoTools`), plage par appui long dans `autoRow`. Zoom : `setZoom` / `zoomBy` (`updateQuiet`), pincement (événements tactiles du `.daw-scroll`), Ctrl + molette ; `settings.autoHeight` (1 à 3) multiplie `AUTO_H`. Les outils du bas ignorent les boutons `null` (`tools.append` filtré).

  - Rythmes (3.7, refait en 3.7.1) : `daw/rhythm.js`. Motif = { v: 2, bars (1|2|4), res (pas par noire : 2, 3, 4, 6, 8), lines } ; ligne = { id, role, roles, label, src ({ kind: 'hit', midi } | { kind: 'bass'|'chord'|'top'|'arp', oct } | { kind: 'note', midi }), vol, nudge (ms), len (boucle propre, 0 = grille), gate, mute, solo, vel [0..1], prob?, rat? }. `soundChoices(inst)`, `instrumentKind`, `defaultLines`, `applyStyle` (styles par rôles kick/snare/hat…, 'bin' | '3' | 'ter'), `setBars`, `setResolution`, `copyFirstBar`, `fillLine`, `setEuclid`, `shiftLine`, `vary`, `withFill(p, bar, seed, temps)`, `surprise`, `lineNotesAt(p, ligne, pasAbsolu, ctx)` (chance, swing, placement, jeu humain, répétitions, arpège), `patternEvents` (variations / roulements tous les N mesures, crash), `writeRhythm` (le clip garde `clip.rhythm` = motif + réglages + `sig` des notes), `patternFromClip` (motif exact si `notesSig` identique, sinon relu depuis les notes), `packPattern` / `unpackPattern` (Mes rythmes : `settings.userRhythms`, ancien format accepté), `sanitizePattern` (fichier projet). Feuille `daw/rhythmui.js` (`openRhythmSheet({ trackId, startBar, bars, clipId })` : modes Coups / Force / Chance / Répétitions, panneau de ligne, écoute pas à pas par `audioCtx()` + `playNote`, « En direct », annuler local, `.sheet-wide`). Accès dans `daw.js` : `openRhythm`, outils de piste, `barTools`, outils de clip (« Grille rythmique »), feuille de piste, `openGenerate`.
  - Rythme adapté du Composer (3.7.2) : `composition.js` `RHYTHM_FEELS` (suit, repond, pulse, energie, calme), `RHYTHM_PICKS` / `rhythmPicks()`, `suggestRhythmInst`, `phraseChords` (piste d'accords ou accord deviné par mesure), `adaptiveRhythm(song, keyId, clip, inst, feel, bpm)` (profil d'attaques de la phrase replié sur une mesure, styles par famille d'instrument et mesure, allègement si densité > 2 notes/temps ou tempo > 150, une seule note pour percussions accordées et basses ; `syncMeter` sur le morceau puis restauré), `rhythmPlan`, `orchestrationPlan(…, style, rhythm, bpm)` (`rhythm` undefined = selon le style, null = aucun, { instId, feel }). `rhythm.js` : `voiceChord`, options `harm`, `fillLast`, `crashStart` de `patternEvents` ; taikos = deux frappes (grave, aigu). Interface : section `rhythm` et `instChips` de `composerui.js`.
  - Son (3.8) : `www/worklets/pupitre-dsp.js` (AudioWorklet, copié tel quel hors esbuild) : `pupitre-limiter` (anticipation 5 ms, file monotone du gain demandé, lissage sur 5 ms, relâchement exponentiel ; paramètres `ceiling` linéaire, `release` s) et `pupitre-leveler` (volume pondéré K mesuré 1 échantillon sur 4, gain lent borné +maxBoost / −maxCut vers `target` LUFS). `audio.js` : `loadDsp(ctx)` (une fois par contexte, attendu dans `renderOffline` et `masterBuffer`, sinon `upgradeOutput` quand le module arrive), `makeSafety()` (garde-fou −1 dBFS, −0,1 dBFS derrière un `mlimit`), sortie `master → outBus → [haut-parleur] → safety → destination` (`wireOutput`), `setSpeakerMode('auto'|'on'|'off')` / `speakerActive()` (`makeSpeaker` : coupe-bas 150 Hz, grave suggéré par redressement + passe-bande, corps 420 Hz, air, compression douce ; jamais hors ligne), finition `setFinish` / `FINISH` / `rackList` (meq + glue + effet interne `level` quand le mastering est vide et sans `masteringOverride` ; 3.18.1 : à l'export, `level` est retiré et remplacé par un gain constant mesuré sur tout le morceau, `loudnessOf` (BS.1770) puis `finishRender` (garde-fou) ; en lecture, `pupitre-leveler` suit les passages les plus forts, +4 dB au plus : les nuances sont gardées), `updateHeavy` (≥ 3 modules de mastering → tampon « balanced » en automatique), `audioStats().late` (notes abandonnées). `fxrack.js` : `mlimit` en worklet sinon repli, `level` interne, `mbcomp` sans passe-tout, `meq` branche seulement ses filtres non nuls, exciteur / bande en courbes ±4 suréchantillonnées ×2. `automaster.js` : `PLR_FLOOR` et `capped`. Mixage : `daw/automix.js` (`ROLES`, `guessRoles`, `measureTracks` rendu 16 kHz de chaque piste sur ses 4 mesures les plus chargées, `proposeMix`, `applyMix`) et `daw/automixui.js` (`openAutoMix`, bouton « Mixage auto » de `mixer.js`). Lecture : préchargement des 2 premières secondes (`playSong`). Réglages : `settings.finish`, `settings.speakerBoost`.

  - Accords (3.9) : `chordbanks.js` ajoute les formes 9e/13e/altérées/quartes/cluster, les familles `jazz` et `sombre`, `PROGRESSIONS` (suites célèbres par mode, `progressionsFor`, `progressionChords`), `normChord` (tout accord → { rootPc, ivals }), `shapeOf`, `CHORD_COLORS` + `colorChord` (7e, 9e, sus, add9 prises dans la gamme ; vii°7 sur la sensible, iiø7 sinon), `nextScore` / `rankNext` (mouvement de basse, résolutions de dominante, sensible, suspension, emprunts, fonctions, notes communes, mélodie des autres pistes pondérée sur les notes de base), `diverseTop` (une fondamentale d'abord), `allBankChords`, `chordEntry` (accord → { id, ext } de la piste d'accords). `chordpads.js` : banques `suite` (★ Suite, 8 meilleurs accords après le dernier joué, refaite au relâcher) et `suites` (pavés numérotés, `step-next`, « Écrire sur la piste d'accords » → `onWriteChords`), enchaînement doux (`bestUpper` : voix qui bougent le moins, `prevUpper`, remise à zéro après 6 s), `BASS_MODES` (fondamentale, chantante, pédale ; nom avec basse « Do/Mi »), couleurs sur la banque Gamme, conseils (`cp-next`, `cp-next1`, ligne d'aide « accord · notes → ensuite… ») calculés après le départ du son ; sur écran bas, le style passe dans `.cp-style-sel`. `daw.js` fournit `currentChord`, `scale`, `context` (notes des autres pistes dans la mesure) et `onWriteChords` ; réglages dans `settings.chordPad` = { bass, color, smooth, prog }. Attention : la classe globale `.next` existe (carte d'accueil), d'où `cp-next`.
  - Calcul audio (3.9) : `fx.js` `createChain` ne branche que les étages actifs (`rewire`, débranchement différé de 180 ms pour les départs écho/chorus/réverb) ; `audio.js` : chaîne de la roue de modulation créée seulement quand elle agit (`modChain(b, wantVib)`, `modNeutral`), filtre de nuance des notes seulement sous 6 kHz (`voiceLowpass` ; IIRFilterNode essayé : plus lent dans le moteur réel), écho partagé relié au premier envoi (`sendDlyOn`, sauvegardé par `renderOffline`), avance de programmation adaptative (`laExtra`, `trackTickGap` : jusqu'à +0,6 s quand le fil principal prend du retard). `perf.js` : `probeSpeed` (rendu hors ligne d'1 s de 48 voix, ~4 % sur l'ordinateur de test), `scheduleSpeedProbe` (6 s après le démarrage, une fois par `PROBE_V`), `settings.speedProbe`, mode économie automatique au-delà de `SLOW_PCT`.

  - Son et effets (3.16, voir NOUVEAUTES-3.16.0.md) : legato de jeu `track.legato` ('leg' | 'port') → `opts.legato` (`songEvents`, `noteDown`) ; `audio.js` `linkLegato` (historique par contexte et par bus:instrument:variante, accords exclus, note répétée liée, 60 ms de marge sur la partition), `legatoPlan` (courbe de hauteur commune P, centre du fondu `tc`, creux, réglages `LEG` par famille ; portamento qui se pose sur le temps) puis `legatoCommit` (glissé et fondu de l'ancienne note, entrée de la nouvelle ; loi du fondu selon la corrélation), `alignJoin` (raccord en phase, `v.pos` = modèle de position ; `posOf`/`rateAt` reproduisent la vitesse « k-rate » de Chrome, lue au début de chaque bloc de 128 échantillons : toute source à vitesse automatisée doit partir avec `.value` = sa vitesse de départ), `legatoEntry` + `spanEntry` (point d'entrée), `flattenProfile` (aplanissement, +12 dB au plus), `legatoPlan` règle tout sur l'écart entre attaques (`ioi`, 3.17.6 : pas de portamento sous 0,28 s), `tuneOf` (justesse, manifeste `tn`, toutes les notes tenues), jeu expressif 3.17.7 (`track.expr`, `expressive(t)` et `phrasing(t)` dans `song.js` → `opts.expr`, `opts.taper`, vélocité ; `vibratoOf`/`vibDepth`, `v.vibMult` gardé pendant la liaison et inclus dans `v.pos`), pupitres de cordes 3.17.8 (`stringSection(t)` dans `song.js`, `setTrackSection` appelé par `syncBuses`, `wireSection` : deux copies retardées et modulées sur le bus, `b.section`), `levelNorm` (lignes liées homogènes d'après `lv` du manifeste ; `levelTable` dans `samples.js`), timbre et zone nasale intégrés une fois à l'échantillon décodé (3.18.0 : `bakeTone`, `NASAL` dans `samples.js`, d'après `tg`, `tf`, `tl` ; pas de filtre par note), couche douce/forte choisie d'après la nuance écrite (`opts.velK` posé par le phrasé), `legatoDebug(on, mute)` (journal des transitions pour les tests), `stats.legato`, `stats.legatoAligned`, `stats.legatoMs`. Jeu naturel : `setVariation`, `repeatAlt` + `altKey` (`samples.js`, voisin préchargé par `preloadEvents` pour les notes répétées), `noteHash` (déterministe). Boucles : `bakeLoop` / `loopPointsFor` (`samples.js`, `loopBaked`). Scène : `stageDepthOf`, `setTrackStage` (appelé par `syncBuses`), `setStage`, `b.stage` = { shelf, sends, d } entre le panoramique et `dryBus` ; 3.18.1 : premières réflexions par zone de scène (`STAGE_ZONES` devant / milieu / fond, calculées par sources images dans une salle « boîte à chaussures » ; `stageZone` partagée par contexte, réflexions en mono, absentes en mode économie pendant la lecture ; `stageWeights` répartit une piste entre deux zones ; départ de la queue de salle propre à chaque zone ; `setStageReflections` pour les tests). Moteur d'expression 3.18.1 : `expressionCurve`, `phrasesOf`, `writtenDynamics`, `EXPR_SCALE` (par famille : volume, brillance selon la phrase et la nuance écrite, bornes, fréquence de l'étagère) et `autoEvents` (`song.js`) → paramètres de bus `xg` (gain), `xb` (étagère d'aigus), `xf` (sa fréquence) ; `exprNodes` (`audio.js`, entre `ae` et `ce`) en « k-rate » (en « a-rate », un filtre automatisé recalcule ses coefficients à chaque échantillon : 5 à 7 fois plus cher) ; jeu expressif activé d'office pour cordes, bois, cuivres, voix, sons épiques (`expressive`) ; pas de pupitre pour les contrebasses ; gain propre de la voix mis à zéro avant tout départ (`playSampleVoice`, `playMappedVoice`, `playRecordedTransition` : un départ entre deux échantillons laissait passer un échantillon au gain 1, une impulsion au début de chaque note liée). Fondre les deux couches enregistrées (douce et forte) a été mesuré et écarté : deux prises de la même note battent jusqu'à 6,6 dB. Réglages `settings.variation`, `settings.stage`. Effets `shimmer`, `transient`, `gate` (`fxrack.js`, `GATE_PATTERNS`, `fxEnv.origin`, `retimeRacks()` au départ du transport) ; worklets `pupitre-transient`, `pupitre-pitch`. Interface : `openDoubleSheet` (daw.js), tempo tapé et `TERMS` dans `openTempoSheet`, menus déroulants pour les réglages à plus de 4 choix (`rackCard`). Tests : `tests/dsp-unit.mjs`, `tests/v316-browser.cjs`, `tests/legato-browser.cjs` (3.17.5 à 3.18.1). Coût de calcul : surveiller avec un rendu hors ligne d'un morceau dense (3.18.0 : ~39 % du temps réel sur l'ordinateur de test, dont ~36 % pour les salles ; 3.18.1 : +3 % en moyenne. Toujours comparer en alternance avec la version précédente : l'ordinateur de test varie de ±10 % d'un rendu à l'autre).


  - Ambiances profondes (3.19.0, voir NOUVEAUTES-3.16.0.md) : `daw/ambx.js` (signatures `AMB_SIG` par ambiance, `STYLE_PRESETS`, `TEMPLATE_STYLE`, `adaptAx`, intensité `scaleTone`/`scaleAx`/`scaleFx`, `trackSegments` + `ambiancePlan` (structure commune des sections, valeurs effectives), `layersFor`, `describeAx`), `js/spaces.js` (`SPACES`, `MAX_SPACES`, scène `stageDepthFor`/`stageZoneWeights`), `daw/ambbright.js` (brillance de chaque instrument, `tools/ambiances/brightness.cjs` ; plancher du filtre des presets `cutFloor` dans `presetsFor`), `daw/ambtrim.js` (recalage du volume : clés de groupe de timbre et `@instrument`, référence = Neutre joué avec le même mode de jeu ; `tools/ambiances/calibrate.cjs [passes] [groupes|modes|instruments]`, les instruments après les groupes). Données : `track.ax` (signature du preset), `track.int` (intensité), `track.trim` (recalage du volume, dB, sur `b.tap` ; `trimFor`/`trackTrim` pour les anciennes pistes), `section.amb[idPiste]` (preset de la section), `section.ambK`. `ambiances.js` : `presetsFor` (signature, `desc`, recalage), `axForTrack` (anciens projets), `refreshAmbiance(t, song)` (piste qui change d'instrument, copie d'ambiance : signature et recalage repris pour l'instrument), `trackPlan`, `ambBypass` (A/B). `engine.js` : `syncBuses` (plan → `setTrackAmbiance`, `setTrackTone`, effets du preset dans `setTrackAmbiance` (fx), `setTrackStage(id, inst, profondeur)`), `setAmbianceAB`, `liveAmbOpts` (doublures et bruits au clavier). `song.js` : notes `opts.layer` / `opts.life` / `opts.toneAt`, événements `opts.reverse`, automations `amb` et `xr` (`swellPoints`). `audio.js` : prise `b.tap` après le panoramique (scène, pupitre, envois, vu-mètre), effets de l'ambiance `wireAmbFx`/`b.ambRack` entre le panoramique et la prise, `wireTone`/`wireSends`/`sendParams` (envois après `b.xr` vers salle commune, écho, salles `spaceIn`, résonance `resoIn`), `applyAmbAt`/`resetAmbiance` (changements programmés, paramètres notés dans `trackAmb[id].touched`), `stageParams`, saturation `DRIVE_K`, `playReverseVoice`, `lifeNoise` (bruit filtré d'avance `lifeBuf` ; en direct une voix `auxActive` par note, à l'export `lifeQueue` puis `flushLife` : une source par piste et par sorte de bruit), `busInfo` (tests). `fxrack.js` : `scheduleSet` (réglage programmé), effets internes `breathe`, `tremor`, `drift`, `spread` (transparents au réglage nul). Worklet `pupitre-resonator`. Tests : `tests/ambiance-browser.cjs`.

## Conventions
- Textes de l'interface en français, ton direct, tutoiement.
- Couleurs uniquement via les variables CSS de `css/app.css`.


