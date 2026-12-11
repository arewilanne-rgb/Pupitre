# Matrice d'audit opcode par opcode — SFZ, SF2 et Decent Sampler (3.29.42)

Ce document récapitule l'état de chaque opcode demandé par `@import-sfz-sf2` et `@import-decent` en distinguant :
- **Lecture moteur (`audio.js`, `bank-import.js`, `bank-program.js`, `bank-behavior.js`, `bank-config-ui.js`)** : présente dans `02-web-interface-partie1`, auditée ligne par ligne.
- **Parseurs d'import (`sfz.js`, `sf2.js`, `decent-staged.js`, `import-region-bounds.js`, `samples.js`)** : absents des 5 archives fournies (partie 2+ de l'interface), à vérifier sur le dépôt complet via le protocole ci-dessous.

## 1. SFZ et SF2 (`@import-sfz-sf2`)

| Opcode / mécanisme | Côté moteur (`audio.js` / `bank-import.js`) | Côté parseur (partie 2 absente) | Statut 3.29.42 |
|---|---|---|---|
| `lokey` / `hikey`, `lovel` / `hivel` | Consommé via `regionPool` (`samples.js`) ; `makeForeignPack` calcule `lo`/`hi` | À vérifier dans `sfz.js`, `sf2.js`, `samples.js` (`regionPool`) | Vérifié côté pack/moteur ; parseur à contrôler sur dépôt |
| `tune`, `transpose`, `pitch_keycenter`, `scaleTuning` | `playMappedVoice` & `performOffline` utilisent `((midi - r.root) * (r.scaleTuning ?? 100) + (r.tune || 0)) / 1200` | Vérifier conversion `fineTune`/`coarseTune`/`overridingRootKey` (`sf2.js`) et `transpose` (`sfz.js`) | Exact côté moteur (`±0 cent` hors arrondi flottant) |
| Boucles (`loop_mode`, `loop_start`, `loop_end`, fondu) | `no_loop`, `one_shot`, `loop_continuous`, `loop_sustain` gérés ; `smpl` WAV borné dans `waveInfo` (3.29.42) ; `loop_sustain` + glide corrigé (3.29.42) | Vérifier `loop_crossfade` / `bakeLoop` dans `samples.js` et `sfz.js`/`sf2.js` (inclusion +1 de `loop_end`) | **Corrigé** (`waveInfo` `smpl`, `loop_sustain` glide, `one_shot` export) |
| Enveloppes ADSR (`ampeg_*`, `volEnv*`) | `mappedAmplitude` + `zoneProgram` (`attack`, `hold`, `decay`, `sustain`, `release`, `delay`) ; `performOffline` inclut `sampleDelay` + `delay` + `cRel` (3.29.42) | Vérifier conversion timecents SF2 (`2^(tc/1200)`) et unités SFZ dans `sf2.js`/`sfz.js` | **Corrigé** côté export (`releaseTail`) |
| Filtres (`cutoff`, `resonance`, `fil_type`, `fil_veltrack`, `initialFilterFc`/`Q`) | 1 pôle LP/HP avec `vf` conservé, 2 pôles LP/HP/BP/Notch, 4 pôles SFZ/SF2 via `resonance4pQdB(R)` (±0,01 dB jusqu'à 30 dB) | Vérifier mapping `fil_type` (`lpf_1p`, `lpf_2p`, `lpf_4p`, `hpf_1p`, `hpf_2p`, `hpf_4p`, `bpf_2p`, `brf_2p`) dans `sfz.js` | **Corrigé** (4 défauts filtres dans `audio.js`) |
| `pan` | `StereoPannerNode`, désormais borné dans `[−1, 1]` (3.29.42) | Vérifier conversion `−100..+100` (SFZ) et `−500..+500` dixièmes % (SF2) | **Corrigé** (bornage) |
| `volume`, `amplitude`, `initialAttenuation` | `10**((r.volume || 0) / 20)` ; `suggestLevel` corrigé (`console: false` + crête quadratique +6,20 dB) | Vérifier facteur 0,4 cB/atténuation SF2 (note : SoundFont 2.04 = 0,4 × 0,1 dB selon FluidSynth) dans `sf2.js` | **Corrigé** (`suggestLevel`) ; vérifier constante SF2 sur dépôt |
| `amp_veltrack` | `t ∈ [−1, 1]` : `t ≥ 0` quadratique `1 − t + t·v²`, `t < 0` inversé `1 + t − t·(1 − v)²` borné `[0, 1]` | Vérifier que `sfz.js` ne borne pas `amp_veltrack` à `≥ 0` lors du parsing | **Corrigé** dans `audio.js` |
| Round-robin (`seq_position`, `seq_length`, `lorand`/`hirand`) | `resetRoundRobin()` appelé avant chaque `performOffline` | À vérifier dans `sfz.js` et `samples.js` (état déterministe par groupe) | Déterminisme export vérifié ; parseur à contrôler sur dépôt |
| Release triggers (`trigger=release`, `release_key`, `rt_decay`) | `playMappedVoice` + `releaseTriggerVersion === 1` ; crash `NaN` sur `r.offset` absent corrigé (3.29.42) | Vérifier `rt_decay` (atténuation dB/s selon durée tenue) dans `sfz.js` / `audio.js` | **Corrigé** (crash `NaN` export) |
| Groupes et coupures (`group` / `off_by`, `off_mode`) | Géré via `polyphony` / étouffement dans `audio.js` | Vérifier `off_mode=fast` vs `normal` dans `sfz.js` et `sf2.js` (`exclusiveClass`) | À tester via `fidelity-reference-32942-browser.cjs` |
| Keyswitches (`sw_lokey`, `sw_hikey`, `sw_last`, `sw_default`) | `makeForeignPack` déclare `ART_INFO[art]` et `defaultArt` | Vérifier persistance d'état keyswitch sur changement de piste/export dans `sfz.js`/`audio.js` | Vérifié côté manifeste |

## 2. Decent Sampler (`@import-decent`)

| Mécanisme Decent Sampler | Côté moteur (`audio.js`, `bank-import.js`, `bank-program.js`) | Côté parseur (`decent-staged.js`, absent) | Statut 3.29.42 |
|---|---|---|---|
| `<groups>` & héritage groupe → `<sample>` | `zoneProgram`, `r.groupFx`, `r.ctl`, `r.sends` pris en charge par voix | Vérifier héritage `ampVelTrack`, `volume`, `pan`, `tuning`, `loopEnabled` dans `decent-staged.js` | Moteur vérifié |
| `tags`, `silencingMode`, `silencingDecay`, `glide` | `decentChoke` (`normal` et `fast` via valeur exacte enveloppe) ; glissé monophonique prolongé sur `tail` `loop_sustain` (3.29.42) | Vérifier `tags` multiples séparés par virgules et `polyphony` de groupe | **Corrigé** (`loop_sustain` glide) |
| Enveloppes (`attack`, `decay`, `sustain`, `release`, courbes) | Défauts Decent `DECENT_CURVES = [-100, 100, 100]` + `linearRelease` ; `regionControls.release` pris en compte dans `performOffline` (3.29.42) | Vérifier `attackCurve`, `decayCurve`, `releaseCurve`, `ampEnvEnabled="false"` | **Corrigé** (`releaseTail` contrôleur) |
| Boucles (`loopEnabled`, `loopStart`, `loopEnd`, `loopCrossfade`) | Fallback sur `smpl` WAV dans `makeForeignPack` (corrigé dans `waveInfo`) | Vérifier `loopCrossfadeMode="equal_power"|"linear"` dans `decent-staged.js` | **Corrigé** (`waveInfo` `smpl` + PCM24) |
| Filtres (`lowpass_1pl`, `lowpass_2pl`, `lowpass_4pl`, `highpass`, `bandpass`, `notch`) | **Corrigé** : 4 pôles Decent (`filterLinearQ`) désormais en cascade 2×2 pôles, 1 pôle conservé avec `vf`, types HP/BP/Notch honorés | Vérifier `filterPoles = 4` et `filterType` émis par `decent-staged.js` pour `lowpass_4pl` / `highpass` | **Corrigé** côté moteur |
| Velocity layers & `ampVelTrack` | Mode linéaire `1 - t + t·v` + mise à jour live via `AMP_VEL_TRACK` ; `suggestLevel` respecte `tMax` linéaire | Vérifier `loVel`/`hiVel` 0..127 et `seqMode` (`round_robin`, `random`, `true_random`, `always`) | **Corrigé** (`suggestLevel`) |
| WAV PCM24 mono / AIFF / FLAC | `waveInfo` : PCM24 mono à octet nul final corrigé ; FLAC 16/24 bits `total_samples=0` décodé à fréquence native | Vérifier `aiff.js` sur AIFF-C `sowt` / `NONE` | **Corrigé** (`waveInfo`) |

## 3. Contrôles complémentaires à exécuter sur le dépôt complet (partie 2)

Lorsque les fichiers absents (`sfz.js`, `sf2.js`, `decent-staged.js`, `samples.js`) seront disponibles dans le dépôt complet, vérifier en priorité ces 5 points :
1. **`sfz.js`** : vérifier que `amp_veltrack` négatif (`-100..0`) n'est pas clampé à `0` au parsing.
2. **`sfz.js` & `decent-staged.js`** : vérifier que `fil_type=hpf_*|bpf_2p|brf_2p` et Decent `highpass`/`bandpass`/`notch`/`lowpass_4pl` renseignent bien `r.filterType` et `r.filterPoles`.
3. **`sf2.js`** : vérifier l'échelle de `initialAttenuation` (facteur `0,04 dB` par unité selon FluidSynth / SoundFont 2.04 vs `0,1 dB`) et `initialFilterQ` (`0,1 dB` par unité, sans le décalage de −3,01 dB déjà absorbé par `resonanceQdB`).
4. **`samples.js`** : vérifier `bakeLoop` (fondu de boucle avant `loopStart`, continuité < −60 dBFS) sur des échantillons avec saut de niveau.
5. **`tests/fidelity-reference-32942-browser.cjs`** : lancer sur au moins 1 banque SFZ, 1 SF2 et 1 Decent réelles pour valider `±0,5 dB` par bande de 1/3 d'octave jusqu'à 16 kHz et `±2 cents`.


