# Banque « Solistes de l'émotion » : violoncelle solo (Karoryfer x bigcat), erhu et lyre médiévale (SFZ Instruments).
# Tous sous licence CC0. Usage : (dans le dossier de travail qui contient out/) python3 build_solistes.py Pupitre-Banque-Solistes-emotion.zip
import json, os, sys, zipfile
OUT = sys.argv[1]
m = json.load(open('out/manifest_new.json'))
STR = {'kind': 'strings', 'att': 0.04, 'rel': 0.4, 'lvl': 0.42}
ERHU = {'kind': 'strings', 'att': 0.05, 'rel': 0.35, 'lvl': 0.4}
SHORT = {'kind': 'ring', 'att': 0.002, 'rel': 0.25, 'lvl': 0.44}
PIZZ = {'kind': 'ring', 'att': 0.002, 'rel': 0.6, 'lvl': 0.46}
RING = {'kind': 'ring', 'att': 0.002, 'rel': 1.4, 'lvl': 0.44}
PROF = {'pk_vc_solo': STR, 'pk_vc_solostac': SHORT, 'pk_vc_solopizz': PIZZ, 'pk_erhu': ERHU, 'pk_erhu_stac': SHORT, 'pk_erhu_tasto': ERHU,
        'pk_lyre': RING, 'pk_lyre_nail': RING, 'pk_lyre_mute': SHORT}
I = lambda **k: k
instruments = [
  I(id='pk_vcsolo', nom='Violoncelle solo', court='Vc. s.', fam='cordes', comfort=[43, 76], range=[36, 84], weight=1.3, preset='strings', gm=42, pan=0.15, sample='pk_vc_solo', stacSample='pk_vc_solostac', nouveau=True,
    role='Un seul violoncelle à l\'archet, chaud et tout proche : la voix humaine de l\'orchestre, thème d\'amour, adieu'),
  I(id='pk_vcsolopizz', nom='Violoncelle solo pizzicato', court='Vc. s.pz.', fam='cordes', comfort=[36, 67], range=[36, 72], weight=1, preset='strings', gm=45, pan=0.15, sample='pk_vc_solopizz', nouveau=True,
    role='Cordes graves pincées d\'un violoncelle seul : pas feutrés, confidence, valse lente'),
  I(id='pk_erhu', nom='Erhu', court='Erhu', fam='monde', comfort=[62, 82], range=[60, 86], weight=0.9, preset='strings', gm=110, pan=-0.05, sample='pk_erhu', stacSample='pk_erhu_stac', nouveau=True,
    role='Vièle chinoise à deux cordes, voix plaintive qui chante et glisse : Chine, nostalgie, solitude'),
  I(id='pk_erhudoux', nom='Erhu doux (sul tasto)', court='Erhu d.', fam='monde', comfort=[62, 84], range=[60, 89], weight=0.8, preset='strings', gm=110, pan=-0.05, sample='pk_erhu_tasto', nouveau=True,
    role='L\'erhu joué près de la touche : un souffle voilé, lointain, comme un souvenir'),
  I(id='pk_lyre', nom='Lyre médiévale', court='Lyre', fam='pincees', comfort=[64, 83], range=[60, 88], weight=0.8, preset='harp', gm=46, pan=0.1, sample='pk_lyre', nouveau=True,
    role='Lyre à dix cordes du Moyen Âge, pincée aux doigts : ballade, légende, veillée au coin du feu'),
  I(id='pk_lyreongles', nom='Lyre médiévale (ongles)', court='Lyre o.', fam='pincees', comfort=[64, 83], range=[60, 88], weight=0.8, preset='harp', gm=46, pan=0.1, sample='pk_lyre_nail', nouveau=True,
    role='La même lyre pincée avec les ongles : plus brillante, cristalline, ménestrel'),
  I(id='pk_lyreetouffee', nom='Lyre étouffée', court='Lyre ét.', fam='pincees', comfort=[64, 83], range=[60, 88], weight=0.6, preset='harp', gm=46, pan=0.1, sample='pk_lyre_mute', nouveau=True,
    role='Cordes étouffées de la main : notes sèches et rythmées, marche discrète, mystère'),
]
man = {}
for n, e in m.items():
    base = n.replace('__p', '')
    e = dict(e)
    if base in PROF: e['profile'] = PROF[base]
    man[n] = e
used = {x['sample'] for x in instruments} | {x.get('stacSample') for x in instruments if x.get('stacSample')}
missing = [u for u in used if u not in man]
assert not missing, missing
pack = {'format': 'pupitre-pack', 'id': 'solistes-emotion', 'version': '1.0', 'nom': 'Solistes de l\'émotion',
        'description': 'Violoncelle solo (archet, staccato, pizzicato), erhu chinois et lyre médiévale. Sons libres (CC0) : Karoryfer Samples et bigcat instruments (violoncelle, joué par Kamila Borowiak), projet SFZ Instruments (erhu, lyre).',
        'instruments': instruments, 'manifest': man}
readme = """Pupitre — banque « Solistes de l'émotion »

Ajout : Réglages → Banques de sons → Choisir un fichier .zip, puis choisir ce fichier.

Instruments : violoncelle solo (archet avec staccato, pizzicato), erhu (normal et sul tasto), lyre médiévale (doigts, ongles, étouffée).

Sons : licence CC0 1.0 (domaine public), aucune obligation.
- Violoncelle : Karoryfer x bigcat cello, Karoryfer Samples et bigcat instruments, joué par Kamila Borowiak (github.com/sfzinstruments/karoryfer-bigcat.cello).
- Erhu : github.com/sfzinstruments/aliexpress-erhu
- Lyre (cithara barbarica) : github.com/sfzinstruments/cithara-barbarica
"""
with zipfile.ZipFile(OUT, 'w', zipfile.ZIP_STORED) as z:
    z.writestr('pupitre-pack.json', json.dumps(pack, ensure_ascii=False, separators=(',', ':')))
    z.writestr('LISEZMOI.txt', readme)
    for root, _, files in os.walk('out'):
        for f in sorted(files):
            if not f.endswith('.ogg'): continue
            name = os.path.basename(root)
            if name.replace('__p', '') not in used: continue
            z.write(os.path.join(root, f), f'samples/{name}/{f}')
print(OUT, os.path.getsize(OUT), 'octets,', len(instruments), 'instruments')


