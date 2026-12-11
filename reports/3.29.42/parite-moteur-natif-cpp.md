# Audit de parité du moteur natif C++ (`@moteur-natif`) — Pupitre 3.29.42

## 1. Sources natives auditées (`03-moteur-natif`)

Les bancs de test hôtes et scripts présents dans `03-moteur-natif` ont été relus intégralement :
- `tools/native-engine/limtest.cpp` (portage C++ de `PupitreLimiter`, 3.29.39)
- `tools/native-engine/graphtest.cpp` (graphe, sources orphelines, coupure −100 dB, 3.29.38)
- `tools/native-engine/convolver-async-test.cpp` (convolution asynchrone, fondu sans clic)
- `tools/native-engine/render.cpp` (rendu hors ligne hôte C++ pour parité WebAudio)
- `tools/native-engine/streamtest.cpp` & `output-buffer-test.cpp` (tampon, latence, xruns)
- `tools/native-engine/reconstructed/build-so.sh` (reconstruction `.so` + mise à jour `native-prebuilt/sources-sha256.json`)

Les sources `app/src/main/cpp/*.cpp` et le binaire `native-prebuilt/arm64-v8a/libpupitre_audio.so` n'étaient pas inclus dans les 5 archives.

## 2. Impact des correctifs 3.29.42 sur le moteur natif (`.so` de 3.29.40)

| Aspect | Impact 3.29.42 | Recompilation `.so` requise ? |
|---|---|---|
| **Worklet `pupitre-dsp.js` / `PupitreLimiter` C++** | Aucune modification du limiteur ni du leveler | Non (parité 3.29.39/3.29.40 inchangée) |
| **Compensation d'interpolation `interpComp` / `voicecomp`** | `playSampleVoice` vérifie désormais `(!compS || !!v.out.canCompensate)` avant de fusionner la voix, exactement comme `playMappedVoice`. Sur `.so` 3.29.40 (`canCompensate === true`), la voix reste fusionnée ; sur une ancienne `.so` sans `voicecomp`, elle bascule proprement sur `compShelf` au lieu de perdre la compensation. | Non (rétrocompatible) |
| **Seconde couche de fondu CC1 (`xf.src`)** | En cas de fondu CC1 (`xfReady === true`), `fused` est déjà `false` : la 2e couche utilise un `BiquadFilterNode` `highshelf` (`compShelf`), pris en charge nativement par `NodeType::BiquadFilter`. | Non |
| **Filtres 1 pôle (`createIIRFilter`)** | `audio.js` garde la garde `&& ctx.createIIRFilter`. **Point d'attention parité C++** : vérifier dans le pont `native-audio.js` / `Engine.cpp` si le contexte natif expose `createIIRFilter` ; s'il ne l'expose pas, la branche `else` bascule en `BiquadFilterNode` 2 pôles (écart `−5,4 dB` à `2×fc` entre natif temps réel et export Chromium `OfflineAudioContext`). | Non bloquante en 3.29.42 ; **recommandé** d'ajouter `NodeType::OnePoleIIR` en C++ dans une future passe native |
| **Filtres 4 pôles (`resonance4pQdB` et Decent 4p)** | Deux `BiquadFilterNode` standard en série (`lowpass` / `highpass`), déjà supportés bit-pour-bit par le moteur natif C++. | Non |
| **Convolution, latence, xruns** | Aucune modification de graphe de convolution ou de politique de tampon (`output-buffer.js` : 0,1 s Auto / 0,17 s Stable & Bluetooth). | Non |

## 3. Protocole de contrôle de parité à exécuter sur le dépôt complet

1. Vérifier que le worklet `app/src/main/assets/www/worklets/pupitre-dsp.js` n'a pas divergé de `app/src/main/cpp/` :
   ```bash
   node tests/native-limiter-32939-unit.mjs
   ```
2. Compiler et exécuter les bancs hôtes C++ existants :
   ```bash
   # Dans le dépôt complet contenant app/src/main/cpp/
   g++ -O2 -std=c++17 tools/native-engine/limtest.cpp -o /tmp/limtest && /tmp/limtest
   g++ -O2 -std=c++17 tools/native-engine/graphtest.cpp -o /tmp/graphtest && /tmp/graphtest
   ```
3. Comparer un rendu C++ hôte (`tools/native-engine/render.cpp`) au rendu Chromium (`OfflineAudioContext`) sur les cas 3.29.42 (4 pôles résonant `R = 12 dB`, fondu CC1 avec `interpComp`, `amp_veltrack = −100 %`).
4. Si un futur correctif ajoute `createIIRFilter` (1 pôle) dans `app/src/main/cpp/` :
   - reconstruire la `.so` avec `bash tools/native-engine/reconstructed/build-so.sh` ;
   - vérifier la mise à jour des empreintes dans `native-prebuilt/sources-sha256.json`.


