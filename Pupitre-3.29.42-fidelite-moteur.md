# Pupitre 3.29.42 — fidélité des filtres et de l'export

Base : 3.29.41 (code 181) → 3.29.42 (code 182). Seul le code JS change ; la bibliothèque native et le DEX sont ceux de 3.29.40. Les correctifs viennent d'un audit fait dans Google AI Studio (statique, sans pouvoir exécuter quoi que ce soit). Je les ai appliqués sur le vrai dépôt et je ne garde que ce qui est prouvé dans le vrai moteur.

## Corrigé et mesuré (région SFZ réelle, bruit blanc, rendu hors ligne)

| Cas | 3.29.41 | 3.29.42 |
|---|---|---|
| SFZ passe-bas 4 pôles, résonance 12 dB : bosse mesurée | 7,6 dB | 12,8 dB |
| SFZ passe-bas 1 pôle avec `fil_veltrack` : niveau à 4×fc (attendu −12,3 dB) | −24,5 dB | −12,1 dB |
| Zone `release` sans `offset` : export | échec (0 trame) | rendu fini |

- **4 pôles.** Le premier étage Butterworth écrasait la bosse du second. Un calcul exact du Q du second étage (`resonance4pQdB`) rétablit la bosse demandée.
- **1 pôle.** Dès que `fil_veltrack` était présent, le filtre 6 dB/oct devenait un 2 pôles. La coupure étant fixe pendant la note, le 1 pôle est maintenant conservé.
- **Export.** `releaseTail` valait NaN quand une zone de relâchement n'avait pas d'`offset`, et l'export plantait. Il est maintenant toujours fini. Il tient aussi compte du relâchement Decent, des délais et des `one_shot`, et la durée des sons résonants est divisée par la vitesse réelle de lecture : une note transposée une octave plus bas n'est plus coupée.

## Corrigé d'après le code, sans mesure dans le moteur

- **Compensation d'interpolation.** Une voix fusionnée native sans la capacité `voicecomp` perdait sa compensation d'aigus : elle retombe maintenant sur le filtre standard. La deuxième couche d'un fondu CC1 n'était pas compensée : elle l'est.
- **Glissé Decent.** La suite d'une note `loop_sustain` relâchée en plein glissé repartait à la hauteur finale (saut de hauteur). La rampe est poursuivie.
- **Réglage automatique du niveau.** La marge de crête des banques SFZ/SF2 utilisait la courbe linéaire (+3,1 dB) au lieu de la courbe quadratique réelle (+6,2 dB) : le gain proposé pouvait faire écraser les attaques fortes par le limiteur.
- **WAV PCM 24 bits mono avec octet de bourrage.** Le nombre de trames n'était pas entier ; les boucles `smpl` dégénérées sont aussi écartées.

## Retiré après vérification

- **Option `console: false` dans la mesure du niveau.** Elle ne changeait pas le gain proposé (+22,5 dB dans les deux versions), mais déplaçait la cible (−21,5 → −25,3 LUFS) et faisait échouer `bank-boost-32932-browser`. Je l'ai retirée.
- **Deux tests fournis par AI Studio**, défaillants : `builtin-banks-sweep-32942` (mauvais chemin, puis saturation mémoire ; `silent-notes-32941` couvre déjà ce balayage) et `fidelity-reference-32942` (pack refusé à l'installation).

## Code ajouté mais sans effet aujourd'hui

- Filtres `highpass`/`bandpass`/`notch` et 4 pôles Decent : aucun importeur ne renseigne `filterType`, et seul `sfz.js` renseigne `filterPoles`. Le code reste prêt si un importeur les remplit.
- `amp_veltrack` négatif : `sfz.js` borne la valeur à 0 à l'import, donc la courbe inversée n'est jamais atteinte. Pour que les SFZ à valeur négative sonnent correctement, il faudrait aussi lever cette borne dans `sfz.js` et dans la validation de `packs.js`, et les banques déjà installées gardent la valeur bornée. À décider.

## À décider (inchangé, repris de l'audit)

1. **Courbe de vélocité intégrée** (environ 8 dB de pp à ff) : statu quo, courbe étendue pour les nouveaux projets seulement, ou remplacement global.
2. **Niveau des anciens ensembles vocaux** (15 à 25 dB sous le chœur actuel) : statu quo, ou badge « niveau bas » par piste.
3. **Violons « classiques » mono par défaut** : statu quo, ou `pr_violins` stéréo pour les nouveaux projets.
4. **Filtre 1 pôle côté natif.** Le moteur natif expose `createIIRFilter`, donc la parité avec l'export est assurée sans recompilation.

## Tests

- Nouveau test réel : `tests/filters-real-32942-browser.cjs` (`WWW=<ancien www>` pour rejouer l'ancienne version).
- `tests/fidelite-moteur-32942-unit.mjs` recalcule les formules de son côté : il ne prouve pas le moteur. Dans `tests/fidelite-moteur-32942-browser.cjs`, seuls les contrôles 1 et 2 sont réels ; les contrôles 3 à 7 passent à vide, faute de crochet d'injection.
- Node : 246 tests, 242 réussis (4 échecs `quality-356` connus). Balayage navigateur : voir `reports/3.29.42/echecs-vs-3.29.41.txt`.


