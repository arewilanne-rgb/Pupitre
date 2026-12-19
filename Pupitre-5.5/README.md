# Pupitre • Passation de la 5.0.0 vers la 5.5

**Commencer par le [cahier des charges](Pupitre-5.5-Cahier-des-charges.txt), lot 0.** Reproduire et corriger les coupures de notes en legato, en portamento et dans les autres modes de jeu. Valider la continuité sur les sons secs avant de travailler les effets, l’orchestration et le mixage.

La base de développement est [Pupitre-5.0.0-sources.zip](Pupitre-5.0.0-sources.zip), code Android 210. Les fichiers à la racine du dépôt proviennent de la branche historique 3.29.42. Extraire cette archive dans un répertoire vide pour éviter de mélanger les deux versions. La 5.5 désigne le travail prévu.

## Reproduire les observations

Depuis le dossier contenant ce guide, avec Node.js 22, unzip et les outils GNU sous Linux, exécuter les commandes suivantes.

```bash
sha256sum -c SHA256SUMS.txt
unzip -q Pupitre-5.0.0-sources.zip -d travail-5.0.0
cp probe-notes.mjs travail-5.0.0/
cd travail-5.0.0
node probe-notes.mjs
npm test
node --experimental-vm-modules tools/check-modules.cjs
```

Le [script de contrôle](probe-notes.mjs) reprend l’annexe du cahier. Il simule les commandes d’enveloppe sans produire de son. Sur la base 5.0.0, les valeurs à mi-relâchement sont de −24,08 dB pour la partition et de −13,03 dB pour le clavier. Dans le deuxième cas, la prise sortante s’arrête quand la nouvelle attaque linéaire est à −15,56 dB. Ces résultats orientent le diagnostic. Confirmer les causes sur un rendu audio avant de conclure.

Les 92 tests JavaScript de référence passent et les 210 modules se lient. Ajouter des tests de non-régression sur les raccords. Avec Bash et un compilateur C++17, lancer aussi `bash tests/check-native.sh` dans le dossier extrait.

## Contexte utile

- [Guide de la 5.0.0](LIRE-EN-PREMIER.md) — paramètres Émotion, limites connues, préparation des échantillons et compilation Android.
- [Audit historique de Bowed Effigie](contexte/README-AUDIT-BOWED-3.29.8.md) — points à revérifier sur les banques réelles.
- [Historique des liaisons Decent Sampler](contexte/Pupitre-3.29.36-liaisons.md) — pistes de régression à tester sur la 5.0.0.

Le ZIP exclut les banques d’instruments, les projets personnels et les clés de signature. Les échantillons intégrés peuvent être restaurés localement depuis un APK complet compatible suivant le guide. Garder les ressources privées hors du dépôt public.
