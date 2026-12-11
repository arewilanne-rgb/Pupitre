# Banques « Horreur » et « Space opéra ».
# Sons : Karoryfer Samples (Scarypiano, 272 Merry Orks), Versilian Studios (VSCO 2 CE, VCSL), tous CC0,
# et sons synthétisés pour Pupitre (synth_horreur_space.py), CC0 eux aussi.
# Usage : (dans le dossier de travail qui contient out/) python3 build_horreur_space.py
import json, os, zipfile
m = json.load(open('out/manifest_new.json'))
DRUM = {'kind': 'drum', 'att': 0.001, 'rel': 1.2, 'lvl': 0.5}
RING = {'kind': 'ring', 'att': 0.002, 'rel': 1.4, 'lvl': 0.46}
BOX = {'kind': 'ring', 'att': 0.002, 'rel': 1.0, 'lvl': 0.42}
BEEP = {'kind': 'ring', 'att': 0.002, 'rel': 0.12, 'lvl': 0.36}
PAD = {'kind': 'pad', 'att': 0.5, 'rel': 1.6, 'lvl': 0.38}
I = lambda **k: k
HIT = dict(preview='coup', pan=0, weight=3)

horreur = [
  I(id='pk_pianohante', nom='Piano hanté', court='Pno h.', fam='claviers', comfort=[36, 96], range=[24, 100], weight=2, preset='piano', gm=0, pan=0.05, sample='pk_hpiano', nouveau=True,
    role='Piano passé dans un transformateur de voix de monstre : chaque note gronde et résonne comme dans une maison abandonnée'),
  I(id='pk_pianopossede', nom='Piano possédé', court='Pno p.', fam='claviers', comfort=[48, 96], range=[24, 100], weight=2, preset='piano', gm=0, pan=-0.05, sample='pk_hpiano_pos', nouveau=True,
    role='La version la plus déformée : un râle presque sans note dans le grave, une plainte dans l\'aigu'),
  I(id='pk_pianoinverse', nom='Piano à l\'envers', court='Pno inv.', fam='claviers', comfort=[36, 88], range=[33, 91], weight=1.5, preset='piano', gm=0, pan=0, sample='pk_pinverse', nouveau=True,
    role='Notes de piano jouées à l\'envers : le son enfle pendant 2 secondes et coupe net. Commence la note une mesure avant le moment voulu'),
  I(id='pk_boitehantee', nom='Boîte à musique hantée', court='B.m.h.', fam='claviers', comfort=[60, 96], range=[60, 100], weight=0.6, preset='celesta', gm=10, pan=0.15, sample='pk_boite', nouveau=True,
    role='Mécanisme fatigué, lames un peu fausses, hauteur qui vacille : la berceuse de la poupée maudite'),
  I(id='pk_bourdon', nom='Bourdon des abysses', court='Bourd.', fam='synthe', comfort=[24, 60], range=[21, 64], weight=2.5, preset='pad', gm=95, pan=0, sample='pk_bourdon', nouveau=True,
    role='Grondement grave qui respire lentement : sous-sol, menace qui approche. Tiens une note longue'),
  I(id='pk_vent', nom='Vent fantôme', court='Vent', fam='synthe', comfort=[48, 88], range=[45, 91], weight=1, preset='pad', gm=99, pan=0.1, sample='pk_vent', nouveau=True,
    role='Souffle qui siffle sur une note, par rafales : couloir désert, présence invisible'),
  I(id='pk_demon', nom='Voix de démon', court='Démon', fam='voix', comfort=[36, 71], range=[24, 83], preset='choir', gm=54, sample='pk_demon', nouveau=True, **HIT,
    hits=['Rugissement', 'Râle', 'Hurlement', 'Plainte', 'Souffle', 'Cri', 'Grondement'],
    role='Cris et grognements de monstre (Do = rugissement, Ré = râle, Mi = hurlement…). Plus tu joues grave, plus la voix devient monstrueuse'),
  I(id='pk_bruits', nom='Bruitages de l\'effroi', court='Bruit.', fam='rares', comfort=[60, 71], range=[36, 96], preset='impact', gm=119, sample='pk_bruits', nouveau=True, **HIT,
    hits=['Chaînes', 'Raclement', 'Verre brisé', 'Métal', 'Métal 2', 'Métal 3', 'Gong frotté'],
    role='Vrais bruits enregistrés : chaînes traînées, pierre raclée, verre qui éclate, métal frappé'),
  I(id='pk_coeur', nom='Battement de cœur', court='Cœur', fam='percu', comfort=[60, 65], range=[36, 96], preset='taiko', gm=116, sample='pk_coeur', nouveau=True,
    preview='rythme', pan=0, weight=2, hits=['Battement', 'Battement fort', 'Battement étouffé', 'Battement rapide'],
    role='Un battement par note : écris-les au rythme de la peur, de plus en plus serrés'),
  I(id='pk_inverse', nom='Cymbales inversées', court='Cym. inv.', fam='percu', comfort=[60, 65], range=[36, 96], preset='cymbal', gm=119, sample='pk_inverse', nouveau=True, **HIT,
    hits=['Cymbale inversée', 'Cymbale inversée longue', 'Gong inversé', 'Cymbale à l\'archet'],
    role='Le son aspiré qui monte jusqu\'au choc (commence la note avant le temps) et la cymbale frottée à l\'archet qui grince'),
  I(id='pk_cluster', nom='Cluster de cordes', court='Clust.', fam='cordes', comfort=[55, 88], range=[49, 96], weight=4, preset='strings', gm=44, pan=-0.1, nouveau=True,
    stack=[{'inst': 'vln1', 'gain': 0.6, 'opts': {'art': 'pont'}}, {'inst': 'vln2', 'shift': 1, 'gain': 0.6, 'opts': {'art': 'trem'}}, {'inst': 'vla', 'shift': -1, 'gain': 0.5, 'opts': {'art': 'pont'}}, {'inst': 'vla', 'shift': 2, 'gain': 0.4, 'opts': {'art': 'trem'}}],
    role='Quatre notes collées à un demi-ton, près du chevalet et en trémolo : l\'angoisse pure. Une seule note suffit'),
  I(id='pk_chute', nom='Cordes qui s\'effondrent', court='Chute', fam='cordes', comfort=[55, 88], range=[50, 96], weight=4, preset='strings', gm=48, pan=-0.1, nouveau=True,
    stack=[{'inst': 'vln1', 'gain': 0.7, 'opts': {'art': 'fall'}}, {'inst': 'vln2', 'shift': -1, 'gain': 0.7, 'opts': {'art': 'fall'}}, {'inst': 'vla', 'shift': -12, 'gain': 0.5, 'opts': {'art': 'fall'}}],
    role='Les cordes tiennent la note puis glissent vers le grave en s\'éteignant : malaise, chute, fin tragique'),
  I(id='pk_spectre', nom='Chœur spectral', court='Ch. spect.', fam='voix', comfort=[48, 77], range=[43, 79], weight=3, preset='choir', gm=53, pan=0, nouveau=True,
    stack=[{'inst': 'choeur', 'variant': 'ooh', 'gain': 0.85}, {'inst': 'vibarchet', 'shift': 12, 'gain': 0.3}, {'inst': 'pk_vent', 'gain': 0.3}],
    role='Voix « ooh » lointaines, halo de métal frotté et souffle : des fantômes qui chantent'),
  I(id='pk_glas', nom='Glas', court='Glas', fam='percu', comfort=[60, 77], range=[55, 77], weight=2, preset='bells', gm=14, pan=-0.1, nouveau=True,
    stack=[{'inst': 'cloches', 'shift': -12, 'gain': 0.9}, {'inst': 'cloches', 'gain': 0.45}],
    role='Cloche d\'église grave doublée à l\'octave : enterrement, malédiction, minuit qui sonne'),
  I(id='pk_terreur', nom='Coup de terreur', court='Terreur', fam='rares', comfort=[60, 62], range=[36, 84], preset='impact', gm=55, nouveau=True, **HIT, hits=['Coup'],
    stack=[{'inst': 'vln1', 'midi': 89, 'gain': 0.7, 'opts': {'art': 'sfz'}}, {'inst': 'vln2', 'midi': 90, 'gain': 0.7, 'opts': {'art': 'sfz'}},
           {'inst': 'vla', 'midi': 78, 'gain': 0.6, 'opts': {'art': 'sfz'}}, {'inst': 'braam', 'midi': 41, 'gain': 0.8},
           {'inst': 'tamtam', 'midi': 62, 'gain': 0.7}, {'inst': 'pk_bruits', 'midi': 65, 'gain': 0.5}],
    role='Le sursaut : violons stridents, cuivres graves, tam-tam et métal d\'un seul coup'),
]

space = [
  I(id='pk_epee', nom='Épée d\'énergie', court='Épée', fam='synthe', comfort=[60, 69], range=[36, 96], preset='pad', gm=125, sample='pk_epee', nouveau=True, **HIT,
    hits=['Allumage', 'Bourdonnement', 'Mouvement', 'Mouvement vif', 'Choc', 'Extinction'],
    role='Lame d\'énergie qui bourdonne : allumage, mouvements, choc des lames, extinction (Do, Ré, Mi…)'),
  I(id='pk_laser', nom='Tirs laser', court='Laser', fam='synthe', comfort=[60, 67], range=[36, 96], preset='impact', gm=127, sample='pk_laser', nouveau=True, **HIT,
    hits=['Tir', 'Tir aigu', 'Rafale', 'Canon lourd', 'Ricochet'],
    role='Tirs de pistolet laser, rafale, canon de vaisseau et ricochet'),
  I(id='pk_robot', nom='Petit robot', court='Robot', fam='synthe', comfort=[60, 67], range=[36, 96], preset='celesta', gm=80, sample='pk_robot', nouveau=True, **HIT,
    hits=['Joyeux', 'Question', 'Inquiet', 'Alerte', 'Bavard'],
    role='Un petit robot qui parle en sifflements et en bips : content, curieux, inquiet, en alerte'),
  I(id='pk_vaisseau', nom='Vaisseaux spatiaux', court='Vaiss.', fam='synthe', comfort=[60, 67], range=[36, 96], preset='impact', gm=125, sample='pk_vaisseau', nouveau=True, **HIT,
    hits=['Passage', 'Passage rapide', 'Vrombissement', 'Saut dans l\'hyperespace', 'Explosion'],
    role='Vaisseau qui passe en trombe, moteur qui gronde, saut vers la vitesse lumière, explosion'),
  I(id='pk_alien', nom='Signaux extraterrestres', court='Alien', fam='rares', comfort=[60, 67], range=[36, 96], preset='theremin', gm=103, sample='pk_alien', nouveau=True, **HIT,
    hits=['Appel', 'Appel 2', 'Décharge', 'Décharge 2', 'Bulles'],
    role='Appels venus d\'ailleurs, décharges électriques et bulles étranges (enregistrements VSCO)'),
  I(id='pk_console', nom='Bips d\'ordinateur', court='Bips', fam='synthe', comfort=[60, 96], range=[55, 100], weight=0.6, preset='celesta', gm=80, pan=0.1, sample='pk_console', nouveau=True,
    role='Bips courts d\'un poste de pilotage : écris des motifs rapides pour un ordinateur de bord qui calcule'),
  I(id='pk_nappe', nom='Nappe stellaire', court='N. stell.', fam='synthe', comfort=[36, 84], range=[33, 88], weight=1.8, preset='pad', gm=89, pan=0, sample='pk_nappe', nouveau=True,
    role='Cordes de synthé larges et scintillantes : l\'espace infini, une planète qui apparaît'),
  I(id='pk_fanfare', nom='Fanfare galactique', court='Fanf.', fam='epique', comfort=[60, 82], range=[55, 86], weight=6, preset='trumpet', gm=56, pan=0.1, nouveau=True,
    stack=[{'inst': 'tp', 'gain': 0.9}, {'inst': 'cor', 'variant': 'epique', 'shift': -12, 'gain': 0.8}, {'inst': 'tb', 'shift': -24, 'gain': 0.45}],
    role='Trompettes en tête, cors et trombones aux octaves graves : le grand thème héroïque d\'un space opéra'),
  I(id='pk_tyran', nom='Marche du tyran', court='Tyran', fam='epique', comfort=[40, 62], range=[34, 67], weight=6, preset='trombone', gm=57, pan=0.2, nouveau=True,
    stack=[{'inst': 'tb', 'gain': 0.9}, {'inst': 'cor', 'variant': 'sourdine', 'shift': 12, 'gain': 0.5}, {'inst': 'tu', 'shift': -12, 'gain': 0.75}, {'inst': 'vc', 'gain': 0.45}],
    role='Trombones, tuba, violoncelles et cors bouchés : la marche menaçante du grand méchant. Joue-la marcato, en rythme pointé, en mineur'),
  I(id='pk_etoiles', nom='Poussière d\'étoiles', court='Étoiles', fam='epique', comfort=[60, 88], range=[55, 93], weight=2, preset='celesta', gm=8, pan=-0.15, nouveau=True,
    stack=[{'inst': 'celesta', 'gain': 0.6}, {'inst': 'hp', 'gain': 0.5}, {'inst': 'glock', 'shift': 12, 'gain': 0.28}, {'inst': 'fl', 'gain': 0.25}],
    role='Célesta, harpe, glockenspiel et flûte ensemble : magie, mystère, ciel étoilé. Idéal en arpèges'),
  I(id='pk_poursuite', nom='Ostinato de poursuite', court='Poursuite', fam='cordes', comfort=[36, 62], range=[33, 69], weight=4, preset='strings', gm=48, pan=0.25, nouveau=True,
    stack=[{'inst': 'vc', 'gain': 1.4, 'opts': {'art': 'spic'}}, {'inst': 'cb', 'shift': -12, 'gain': 1.2, 'opts': {'art': 'spic'}}, {'inst': 'vla', 'shift': 12, 'gain': 0.8, 'opts': {'art': 'spic'}}],
    role='Cordes graves en notes courtes et rebondies, sur trois octaves : la course-poursuite dans l\'astéroïde. Écris des doubles croches répétées'),
  I(id='pk_tutti', nom='Tutti du générique', court='Tutti', fam='epique', comfort=[60, 82], range=[55, 86], weight=7, preset='brass', gm=61, pan=0, nouveau=True,
    stack=[{'inst': 'tp', 'gain': 0.8}, {'inst': 'cor', 'variant': 'epique', 'shift': -12, 'gain': 0.7}, {'inst': 'tb', 'shift': -24, 'gain': 0.5},
           {'inst': 'vln1', 'shift': 12, 'gain': 0.55}, {'inst': 'vln2', 'gain': 0.5}, {'inst': 'vla', 'shift': -12, 'gain': 0.45}],
    role='Cuivres et cordes ensemble sur trois octaves : le générique d\'ouverture qui fait décoller la salle'),
]

PROF = {'pk_hpiano': RING, 'pk_hpiano_pos': RING, 'pk_pinverse': DRUM, 'pk_boite': BOX, 'pk_bourdon': PAD, 'pk_vent': {**PAD, 'att': 0.6, 'rel': 1.5},
        'pk_demon': DRUM, 'pk_bruits': DRUM, 'pk_coeur': {**DRUM, 'lvl': 0.55}, 'pk_inverse': DRUM,
        'pk_epee': DRUM, 'pk_laser': DRUM, 'pk_robot': DRUM, 'pk_vaisseau': DRUM, 'pk_alien': DRUM, 'pk_console': BEEP, 'pk_nappe': {**PAD, 'att': 0.35, 'lvl': 0.34}}
HITS = {'pk_demon', 'pk_bruits', 'pk_alien', 'pk_coeur', 'pk_inverse', 'pk_epee', 'pk_laser', 'pk_robot', 'pk_vaisseau'}
GAIN = json.load(open('gains_hs.json')) if os.path.exists('gains_hs.json') else {}

CREDITS_H = """Sons : licence CC0 1.0 (domaine public), aucune obligation.
- Piano hanté et piano possédé : Scarypiano, Karoryfer Samples, d'après les pianos de l'Université de l'Iowa (github.com/sfzinstruments/karoryfer.scarypiano).
- Voix de démon : 272 Merry Orks, Karoryfer Samples (github.com/sfzinstruments/karoryfer.272-merry-orks).
- Bruitages : VSCO 2 Community Edition, Versilian Studios.
- Piano à l'envers, cymbales et gong inversés, cymbale à l'archet : Versilian Community Sample Library (VCSL), Versilian Studios.
- Boîte à musique hantée, bourdon, vent fantôme, battements de cœur : sons créés pour Pupitre (CC0).
- Cluster, cordes qui s'effondrent, chœur spectral, glas, coup de terreur : mélanges des instruments déjà présents dans Pupitre.
"""
CREDITS_S = """Sons : licence CC0 1.0 (domaine public), aucune obligation.
- Épée d'énergie, tirs laser, petit robot, vaisseaux, bips d'ordinateur, nappe stellaire : sons créés pour Pupitre (CC0).
- Signaux extraterrestres : VSCO 2 Community Edition, Versilian Studios.
- Fanfare galactique, marche du tyran, poussière d'étoiles, ostinato de poursuite, tutti du générique : mélanges des instruments déjà présents dans Pupitre.
"""

def build(out, pid, nom, desc, instruments, credits, liste):
    man = {}
    used = {x['sample'] for x in instruments if x.get('sample')}
    for n, e in m.items():
        base = n.replace('__p', '')
        if base not in used: continue
        e = dict(e)
        e['profile'] = PROF[base]
        if base in HITS: e['hit'] = True
        if base in GAIN: e['gain'] = GAIN[base]
        man[n] = e
    missing = [u for u in used if u not in man]
    assert not missing, missing
    pack = {'format': 'pupitre-pack', 'id': pid, 'version': '1.0', 'nom': nom, 'description': desc, 'instruments': instruments, 'manifest': man}
    readme = f"Pupitre — banque « {nom} »\n\nAjout : Réglages → Banques de sons → Choisir un fichier .zip, puis choisir ce fichier.\n\nInstruments : {liste}\n\n{credits}"
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_STORED) as z:
        z.writestr('pupitre-pack.json', json.dumps(pack, ensure_ascii=False, separators=(',', ':')))
        z.writestr('LISEZMOI.txt', readme)
        for n in sorted(man):
            for k in man[n]['keys']: z.write(f'out/{n}/{k}.ogg', f'samples/{n}/{k}.ogg')
    print(out, os.path.getsize(out), 'octets,', len(instruments), 'instruments')

build('Pupitre-Banque-Horreur.zip', 'horreur', 'Horreur',
      'Piano hanté et possédé, piano à l\'envers, boîte à musique hantée, bourdon des abysses, vent fantôme, voix de démon, bruitages, battements de cœur, cymbales inversées, cluster de cordes, cordes qui s\'effondrent, chœur spectral, glas et coup de terreur. Sons libres (CC0) : Karoryfer Samples, Versilian Studios et sons créés pour Pupitre.',
      horreur, CREDITS_H, ', '.join(x['nom'] for x in horreur) + '.')
build('Pupitre-Banque-Space-opera.zip', 'space-opera', 'Space opéra',
      'Épée d\'énergie, tirs laser, petit robot, vaisseaux spatiaux, signaux extraterrestres, bips d\'ordinateur, nappe stellaire, fanfare galactique, marche du tyran, poussière d\'étoiles, ostinato de poursuite et tutti du générique. Sons libres (CC0) : Versilian Studios et sons créés pour Pupitre.',
      space, CREDITS_S, ', '.join(x['nom'] for x in space) + '.')


