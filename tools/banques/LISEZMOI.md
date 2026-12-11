# Créer une banque de sons pour Pupitre

Une banque est un fichier `.zip` **non compressé** (`zip -0`) qui contient :

- `pupitre-pack.json` : la description de la banque ;
- `samples/<jeu>/<note MIDI>.ogg` : les échantillons (Ogg Opus mono, 40 kb/s conseillé).

L'utilisateur l'ajoute depuis **Réglages → Banques de sons → Choisir un fichier .zip**. Les sons sont copiés
dans le stockage de l'appli (IndexedDB) et restent disponibles hors ligne. Une banque peut faire jusqu'à 400 Mo.

## pupitre-pack.json

```json
{
  "format": "pupitre-pack", "id": "ma-banque", "version": "1.0", "nom": "Ma banque", "description": "…",
  "instruments": [
    { "id": "pk_corsolo", "nom": "Cor solo", "court": "Cor s.", "fam": "cuivres", "comfort": [41, 72], "range": [34, 77],
      "weight": 1.6, "preset": "horn", "gm": 60, "pan": -0.1, "sample": "pk_hn_solo", "stacSample": "pk_hn_stac",
      "nouveau": true, "role": "Description courte" },
    { "id": "pk_bruits", "nom": "Bruitages", "fam": "rares", "comfort": [60, 64], "range": [60, 64], "preset": "bells",
      "gm": 0, "drum": 0, "sample": "pk_fx", "hits": ["Coup", "Raclement", "Chute"], "preview": "coup" }
  ],
  "manifest": {
    "pk_hn_solo": { "keys": [36, 40, 43], "dur": 2.7, "decay": false, "soft": true, "gain": 1,
                    "profile": { "kind": "brass", "att": 0.015, "rel": 0.24, "lvl": 0.4 } },
    "pk_hn_solo__p": { "keys": [36, 40, 43], "dur": 2.7, "decay": false },
    "pk_fx": { "keys": [60, 62, 64], "fixed": true, "hit": true, "decay": true, "dur": 4,
               "profile": { "kind": "drum", "att": 0.001, "rel": 1.2, "lvl": 0.5 } }
  }
}
```

- Les identifiants d'instruments et de jeux commencent par `pk_`.
- `__p` : couche douce, jouée quand la nuance est faible (`soft: true` sur le jeu principal).
- `fixed` + `hit` : percussion à plusieurs sons, Do = 1er son, Ré = 2e… (étiquettes dans `hits`).
- `profile.kind` : `strings`, `winds`, `brass`, `choir`, `pad`, `organ`, `piano`, `ring` (résonne), `drum`.
- Familles : `cordes`, `bois`, `cuivres`, `percu`, `pincees`, `claviers`, `voix`, `synthe`, `monde`, `rares`, `epique`.

## Outils (Python 3, numpy, ffmpeg)

1. `specs_exemple.py` → `specs.py` : liste des jeux à extraire (dossiers des banques VSCO 2 CE / VCSL).
2. `select.py` choisit une note sur quatre et les couches de nuance → `plan.json`.
3. `process.py out` détecte l'octave (à vérifier : forcer `offset` dans `plan.json` si besoin), coupe, normalise
   et encode en Opus.
4. `build_pack.py banque.zip` assemble la description, les gains (`gains.json`) et les sons.

Avant `select.py`, cloner les banques (`git clone --filter=blob:none --sparse https://github.com/sgossner/VCSL` et
`…/VSCO-2-CE`) et lister leurs fichiers : `git ls-tree -r --name-only HEAD > /tmp/vcsl_files.txt` (idem `vsco_files.txt`).
Les fichiers retenus sont listés dans `fetch_vcsl.txt` / `fetch_vsco.txt` : `git sparse-checkout add --stdin < fetch_vcsl.txt`
(chemins préfixés par `/`). Chemins des clones : variable `ROOT` dans `process.py`.

## Banque « Solistes de l'émotion »

Sources CC0 clonées depuis github.com/sfzinstruments (`karoryfer-bigcat.cello`, `aliexpress-erhu`, `cithara-barbarica`), chemins dans `ROOT` de `process.py` (`cello`, `erhu`, `lyre`).
Le plan (`plan.json`) liste pour chaque jeu les fichiers forts / doux et la note lue dans le nom ; `process.py` corrige l'octave (violoncelle +12, erhu −12).
`build_solistes.py Pupitre-Banque-Solistes-emotion.zip` assemble la banque (7 instruments, environ 2 Mo).

## Banques « Horreur » et « Space opéra »

Sources CC0 clonées dans `/home/claude/dl-horreur` (github.com/sfzinstruments/karoryfer.scarypiano et karoryfer.272-merry-orks), plus VSCO 2 CE et VCSL.
1. `plan_horreur.py` écrit `plan.json`, puis `process.py out` extrait les sons enregistrés.
2. `synth_horreur_space.py out` crée les sons synthétisés (bouclage sans couture : chaque composante est périodique sur la boucle de l'appli, 4,6 s) et les sons inversés.
3. `build_horreur_space.py` assemble `Pupitre-Banque-Horreur.zip` (15 instruments) et `Pupitre-Banque-Space-opera.zip` (12 instruments), niveaux dans `gains_hs.json`. Les instruments « mélanges » sont des superpositions (`stack`) d'instruments de l'appli.


