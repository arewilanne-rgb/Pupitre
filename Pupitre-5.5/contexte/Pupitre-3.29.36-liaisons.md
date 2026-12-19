# Pupitre 3.29.36 — liaisons propres des banques monophoniques

Base : 3.29.35. Code de version : 176. Seule l'interface change (assets), pas le moteur natif.

## Le clic à la liaison (corrigé)
**Symptôme**
- Dans une banque Decent monophonique (tags `silencedByTags`, comme Erhu ou ASHVÁR), un clic se fait entendre environ 50 ms après le début de certaines notes liées.
- Il apparaît surtout après une note courte, quand la note écrite s'arrête un peu avant la suivante (98 %).

**Cause**
- La note précédente est déjà dans son relâchement, programmé par `setTargetAtTime`.
- Pour l'étouffer, on appelait `cancelAndHoldAtTime`.
- Sur une courbe `setTargetAtTime`, Chromium retenait une valeur fausse : la note perdait la moitié de son niveau d'un coup, ce qui produisait une bouffée large bande.

**Correction** (`audio.js`, `v.decentSilence`)
- On n'utilise plus `cancelAndHoldAtTime` : on applique `cancelScheduledValues` puis `setValueAtTime(amplitude.valueAt(when))`.
- `amplitude.valueAt(when)` est la valeur exacte de l'enveloppe, calculée par `mapped-envelope.js`.
- Ensuite, la note s'éteint par le fondu de l'auteur (`silencingDecay`).

## La liaison elle-même
- **Tolérance de liaison** : le glissé de l'auteur (GLIDE) se déclenche désormais aussi pour une note écrite qui finit jusqu'à 60 ms avant la suivante (30 ms en relâchement réel), comme le legato de Pupitre depuis la 3.17.5. Avant, la limite était de 20 ms.
- **Glissé suivi par l'ancienne note** : la note étouffée suit le même glissé pendant son fondu. Les deux prises restent à la même hauteur au lieu de battre l'une contre l'autre.
  - Implémentation : `v.mappedSources` et `legatoFollowAt`, compteur `stats.legatoFollows`.
- **Vibrato de l'auteur** (`mapped-vibrato.js`) :
  - Sa profondeur s'installe en 0,28 s après le délai. Avant, elle sautait d'un coup, ce qui faisait un accroc de hauteur à chaque note.
  - Dans une phrase liée, la note suivante reprend la phase et la profondeur du vibrato (paramètre `anchor`, `v.vibAnchor`) au lieu de le recommencer.

## Vérifications
- Nouveau test `tests/legato-mapped-32936-browser.cjs`, sur la banque ASHVÁR (ébauche 3), avec des notes écrites à 98 %.
  - En 3.29.35, il trouve 3 clics (5,554 s, 9,054 s et 10,054 s).
  - En 3.29.36, il n'en trouve aucun, avec 7 glissés et 84 prises qui suivent le glissé.
- Les tests `selective-32911`, `decent-browser` et `legato-browser` donnent exactement les mêmes sous-tests réussis et échoués qu'en 3.29.35 (échecs anciens, déjà classés).
- `bank-reader-32918`, `voice-mapped-32927`, `fidelity-32916`, `fidelity-32917`, `emotion-banks-32926`, `sequencer-32927`, `author-ui-32927` et `bank-boost-32932` réussissent.
- Les 211 tests unitaires réussissent.

## Note
Avec un vibrato et une salle (scène ou réverbération), le niveau ondule un peu au rythme du vibrato : les harmoniques traversent les résonances de la salle. Une vraie salle fait la même chose, donc ce n'est pas un défaut de lecture.
