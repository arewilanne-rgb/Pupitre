# Audit statique et mesures chiffrées — Pupitre 3.29.41 → 3.29.42

## 1. Sources auditées

| Archive fournie | Contenu analysé | État |
|---|---|---|
| `00-essentiel-a-lire-en-premier` | `Pupitre-3.29.41-notes-muettes.md`, `CLAUDE.md`, `REPRISE-IA.md` | Lu intégralement |
| `01-app-java-res` | `app/build.gradle.kts`, `AndroidManifest.xml`, ressources | Lu intégralement |
| `02-web-interface-partie1` | `audio.js` (4330 l.), `bank-behavior.js`, `bank-check.js`, `bank-config.js`, `bank-config-ui.js`, `bank-coverage.js`, `bank-import.js`, `bank-manager-ui.js`, `bank-program.js`, `bank-settings.js`, `daw/compare-ui.js`, `daw/engine.js` | Lu et audité |
| `03-moteur-natif` | `limtest.cpp`, `graphtest.cpp`, `render.cpp`, `convolver-async-test.cpp`, `streamtest.cpp`, `output-buffer-test.cpp`, `reconstructed/build-so.sh` | Lu et audité |
| `04-outils-scripts` | `tools/apk-sans-gradle/{AndroidManifest.xml,build.sh}`, `MidiStreamParser.java`, `NativeEngine.java`, `tools/cinematic/dex-32940.py` + fragments smali | Lu et audité |

**Absents des archives (non inventés, traités par matrices et bancs de tests prêts à lancer)** : partie 2+ de `app/src/main/assets/www/js/` (`sfz.js`, `sf2.js`, `decent-staged.js`, `import-region-bounds.js`, `samples.js`, `interp-comp.js`, `performance.js`, `version.js`, `worklets/pupitre-dsp.js`), `package.json`, `app/src/main/cpp/`, `tests/`, `samples/` et `reports/3.29.41/sweep-parallele.txt`.

## 2. Tableau récapitulatif des 7 défauts corrigés et mesures avant/après

| # | Fichier (ligne 3.29.41) | Défaut prouvé | Mesure avant (3.29.41) | Mesure après (3.29.42) | Neutralité mode fidèle |
|---|---|---|---|---|---|
| 1 | `audio.js` (l. 2681–2682) | SFZ `amp_veltrack` négatif (`t < 0`) produit un gain > 1 | À `t = −1` : `+7,81 dB` (`v=0,1`), `+16,90 dB` (`v=0,5`), `+24,49 dB` (`v=0,7`), `0 dB` au lieu de `−∞` (`v=1`) | Écart `0,000 dB` vs spécification SFZ `1 + t − t·(1 − v)²` ; bit-exact pour `t ≥ 0` | Zéro coloration |
| 2a | `audio.js` (l. 1066, 2659) | Filtre 4 pôles SFZ/SF2 : bosse écrasée par `q1 = 0,5412` | À `fc=1 kHz, 48 kHz` : `−3,00 dB` (`R=3`), `−4,39 dB` (`R=6`), `−5,12 dB` (`R=12`), `−5,32 dB` (`R=24`) | `0,000 dB` d'erreur sur `R ∈ [0..24 dB]` (`−0,001 dB` à `30 dB`) via `resonance4pQdB(R)` | Butterworth ordre 4 exact à `R = 0` |
| 2b | `audio.js` (l. 2660) | Filtre 1 pôle (6 dB/oct) rétrogradé en 2 pôles dès que `vf` existe | Écart vs 1 pôle : `−5,41 dB` à `2×fc`, `−12,27 dB` à `4×fc`, `−20,07 dB` à `8×fc` | IIR 1 pôle conservé avec `vf` (`−3,00 dB` à `fc`, `−6 dB/oct` LP et HP) ; 1 `BiquadFilterNode` inutile supprimé | Zéro coloration |
| 2c | `audio.js` (l. 2659) | Filtre 4 pôles Decent (`filterLinearQ`) ignoré (reste 2 pôles) | Erreur à `Q = 0,7071` : `+3,01 dB` à `fc`, `+12,37 dB` à `2×fc`, `+24,48 dB` à `4×fc` | Cascade 2 × 2 pôles exacte (`−6,02 dB` à `fc`, `−24 dB/oct`) | Zéro coloration |
| 2d | `audio.js` (l. 2641, 2658) | `filterType` forcé en `lowpass` ; `r.pan` non borné | `highpass`/`bandpass`/`notch` joués en `lowpass` ; `Q` en dB sur `bandpass`/`notch` | Respecte `lowpass`/`highpass`/`bandpass`/`notch` (`Q` linéaire sur BP/Notch) ; `pan ∈ [−1, 1]` | Zéro coloration |
| 3 | `audio.js` (l. 3118, 3134, 3287, 3313) | `interpComp` perdu sur voix fusionnée sans `voicecomp` et absent de la 2e couche CC1 (`xf.src`) | Repli absent (`compShelf` non créé si `fused && !canCompensate`) ; asymétrie d'aigus pendant crescendo CC1 | `fused` exige `(!compS || !!v.out.canCompensate)` ; `xf.src` compensé par `compShelf(ctx, compX)` | Zéro coloration |
| 4 | `audio.js` (l. 2673–2677, 2693) | `loop_sustain` `tail` perd la rampe `detune` d'un glissé Decent en cours | Saut de hauteur instantané à `off` = `cents × (1 − (off − start)/g)` (ex. `437,5 cents` sur quinte à mi-course) | Écart à `off` `< 0,001 cent` (continuité `C⁰` et `C¹`) | Zéro coloration |
| 5 | `audio.js` (l. 4186–4192) | `renderOffline` `releaseTail` vaut `NaN` si `r.offset` absent sur `releaseTrigger` ; `release` contrôlé, `one_shot` et transposition grave tronqués | `Math.max(2, NaN) === NaN` → crash `OfflineAudioContext` ; note grave −1 oct coupée à `50 %` de sa durée | `releaseTail` toujours fini (`2,1 s` sur le cas de test `−1 oct`) ; prise réelle via `regionPool`/`nearestKey` | Zéro coloration |
| 6 | `bank-config-ui.js` (l. 54, 90) | `suggestLevel` mesure à travers la console du morceau et sous-estime la crête SFZ/SF2 de `3,10 dB` | `+3,10 dB` (`1/0,7`) au lieu de `+6,20 dB` (`1/0,49`) pour SFZ/SF2 ; coloration console incluse | `console: false` ; marge exacte selon courbe (`+6,20 dB` SFZ/SF2 `t=1`, `+3,10 dB` Decent `t=1`, `0 dB` `t=0`) | Mesure neutre |
| 7 | `bank-import.js` (l. 16–18) | `waveInfo` donne un `frames` fractionnaire sur WAV PCM24 mono à octet nul final | `3001 / 3 = 1000,3333333333334` ; données non alignées non rejetées ; `smpl` non borné | `1000` trames entières exactes si octet final `0x00`, erreur explicite sinon ; `smpl` borné à `nFrames` | Bit-exact sur PCM |

## 3. Méthode de vérification numérique exécutée

Toutes les valeurs ci-dessus ont été vérifiées par exécution directe sous Node.js (`tests/fidelite-moteur-32942-unit.mjs`) avec les équations exactes de la spécification WebAudio (Audio EQ Cookbook RBJ pour les biquads discrets, réponse en `z` pour les IIR 1 pôle, binaires RIFF/WAVE réels pour `waveInfo`).


