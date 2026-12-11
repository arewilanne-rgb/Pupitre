import json, os, sys, zipfile
OUT = sys.argv[1]
m = json.load(open('out/manifest_new.json'))
gains = json.load(open('gains.json')) if os.path.exists('gains.json') else {}
W = {'kind': 'winds', 'att': 0.02, 'rel': 0.2, 'lvl': 0.4}
B = {'kind': 'brass', 'att': 0.015, 'rel': 0.24, 'lvl': 0.4}
STR = {'kind': 'strings', 'att': 0.03, 'rel': 0.35, 'lvl': 0.42}
SHORT = {'kind': 'ring', 'att': 0.002, 'rel': 0.25, 'lvl': 0.44}
RING = {'kind': 'ring', 'att': 0.002, 'rel': 1.2, 'lvl': 0.42}
DRUM = {'kind': 'drum', 'att': 0.001, 'rel': 1.2, 'lvl': 0.5}
PROF = {'pk_hn_solo': B, 'pk_tu_solo': B, 'pk_tp_straight': B, 'pk_tb_vib': B, 'pk_cl_solo': W, 'pk_fl_droit': W, 'pk_picc_solo': W, 'pk_recbass': W, 'pk_saxello': W, 'pk_harmchrom': W,
        'pk_cb_solo': STR, 'pk_tb_marc': SHORT, 'pk_vln_spic': SHORT, 'pk_vln_pizz': SHORT, 'pk_mbira': RING, 'pk_harpsilute': RING,
        'pk_vln_trem': STR, 'pk_cb_pizz': SHORT, 'pk_cb_spic': SHORT, 'pk_strumstick': RING, 'pk_dantranh_trem': W, 'pk_recalto': W, 'pk_psaltpluck': RING, 'pk_kawai': {'kind': 'piano', 'att': 0.002, 'rel': 0.3, 'lvl': 0.45}}
def hits(n): return [60, 62, 64, 65, 67, 69, 71][:n]
I = lambda **k: k
R = lambda h: [60, 60 + {1:0,2:2,3:4,4:5,5:7,6:9,7:11}[len(h)]]
instruments = [
  I(id='pk_corsolo', nom='Cor solo', court='Cor s.', fam='cuivres', comfort=[41, 72], range=[34, 77], weight=1.6, preset='horn', gm=60, pan=-0.1, sample='pk_hn_solo', nouveau=True, role='Un seul cor, rond et noble : appel dans la forêt, thème héroïque intime'),
  I(id='pk_tubasolo', nom='Tuba solo', court='Tu. s.', fam='cuivres', comfort=[33, 58], range=[28, 65], weight=2, preset='tuba', gm=58, pan=0.2, sample='pk_tu_solo', nouveau=True, role='Grave chaleureux et un peu comique, ou menace sourde'),
  I(id='pk_tpsourdine', nom='Trompette sourdine sèche', court='Tp. sd.', fam='cuivres', comfort=[58, 81], range=[55, 84], weight=1.4, preset='trumpet', gm=59, pan=0.15, sample='pk_tp_straight', nouveau=True, role='Sourdine droite : piquante, lointaine, film noir et suspense'),
  I(id='pk_tbretro', nom='Trombone vibrato', court='Tb. v.', fam='cuivres', comfort=[43, 65], range=[40, 70], weight=2, preset='trombone', gm=57, pan=0.25, sample='pk_tb_vib', stacSample='pk_tb_marc', nouveau=True, role='Trombone chantant au vibrato des années 30 (staccato : notes marcato)'),
  I(id='pk_tbmarcato', nom='Trombone marcato', court='Tb. m.', fam='cuivres', comfort=[43, 65], range=[40, 70], weight=2.5, preset='trombone', gm=57, pan=0.25, sample='pk_tb_marc', nouveau=True, role='Notes courtes et appuyées : marche, action, coups de théâtre'),
  I(id='pk_clsolo', nom='Clarinette solo', court='Cl. s.', fam='bois', comfort=[52, 86], range=[50, 91], weight=1, preset='clarinet', gm=71, pan=-0.05, sample='pk_cl_solo', nouveau=True, role='Clarinette seule, souple et boisée : tendresse, nostalgie, conte'),
  I(id='pk_fldroite', nom='Flûte sans vibrato', court='Fl. d.', fam='bois', comfort=[60, 93], range=[60, 96], weight=0.9, preset='flute', gm=73, pan=-0.12, sample='pk_fl_droit', nouveau=True, role='Son pur et immobile : mystère, enfance, musique de film minimaliste'),
  I(id='pk_piccsolo', nom='Piccolo solo', court='Picc. s.', fam='bois', comfort=[74, 103], range=[74, 108], weight=0.8, preset='piccolo', gm=72, pan=-0.15, sample='pk_picc_solo', nouveau=True, role='Le plus aigu de l\'orchestre : oiseau, fifre, éclat de lumière'),
  I(id='pk_flbecbasse', nom='Flûte à bec basse', court='Fl.b.b.', fam='bois', comfort=[53, 77], range=[53, 79], weight=0.8, preset='flute', gm=74, pan=0.1, sample='pk_recbass', nouveau=True, role='Grave, doux et ancien : Moyen Âge, forêt enchantée'),
  I(id='pk_saxello', nom='Saxello', court='Saxl.', fam='bois', comfort=[58, 87], range=[56, 88], weight=1.2, preset='reed', gm=64, pan=0.08, sample='pk_saxello', nouveau=True, role='Saxophone soprano courbé, voix chaude et nasale : jazz ancien, ballade'),
  I(id='pk_cbsolo', nom='Contrebasse solo', court='Cb. s.', fam='cordes', comfort=[28, 60], range=[28, 62], weight=1.6, preset='strings', gm=43, pan=0.25, sample='pk_cb_solo', stacSample='pk_cb_spic', nouveau=True, role='Une seule contrebasse à l\'archet, avec vibrato : mélancolie profonde'),
  I(id='pk_vlnspic', nom='Violon solo spiccato', court='Vln s.sp.', fam='cordes', comfort=[55, 93], range=[55, 96], weight=0.8, preset='strings', gm=40, pan=-0.2, sample='pk_vln_spic', nouveau=True, role='Archet rebondi d\'un seul violon : espièglerie, poursuite, danse'),
  I(id='pk_vlnpizz', nom='Violon solo pizzicato', court='Vln s.pz.', fam='cordes', comfort=[55, 88], range=[55, 93], weight=0.7, preset='strings', gm=45, pan=-0.2, sample='pk_vln_pizz', nouveau=True, role='Cordes pincées d\'un violon seul : malice, horloge, pas de souris'),
  I(id='pk_clavecinluth', nom='Clavecin (jeu de luth)', court='Clav.L.', fam='claviers', comfort=[36, 84], range=[34, 88], weight=1, preset='guitar', gm=6, pan=-0.1, sample='pk_harpsilute', nouveau=True, role='Registre feutré qui imite le luth : intime, baroque, mélancolique'),
  I(id='pk_mbira', nom='Mbira (Zimbabwe)', court='Mbira', fam='monde', comfort=[46, 85], range=[46, 88], weight=0.8, preset='celesta', gm=108, pan=0.1, sample='pk_mbira', nouveau=True, role='Lames de métal pincées, bourdonnantes : transe, rêve, Afrique'),
  I(id='pk_harmochrom', nom='Harmonica chromatique', court='Harm.c.', fam='monde', comfort=[48, 93], range=[48, 96], weight=1.1, preset='reed', gm=22, pan=0.05, sample='pk_harmchrom', nouveau=True, role='Toutes les notes, son velouté : jazz, nostalgie urbaine'),
  I(id='pk_bruitmetal', nom='Bruitages métalliques', court='Métal', fam='rares', comfort=[60, 71], range=[60, 71], weight=0.8, preset='bells', gm=0, drum=0, pan=0, sample='pk_fxmetal', preview='coup', nouveau=True, hits=['Coup de métal', 'Coup sourd', 'Gros impact', 'Chaîne raclée', 'Cymbale sur gong', 'Cymbale sur timbale', 'Brique raclée'], role='Usine, prison, monstre mécanique, tension de film d\'horreur'),
  I(id='pk_scifi', nom='Sons de science-fiction', court='Sci-fi', fam='rares', comfort=[60, 71], range=[60, 71], weight=0.6, preset='bells', gm=0, drum=0, pan=0, sample='pk_fxscifi', preview='coup', nouveau=True, hits=['Alien', 'Alien grave', 'Zap', 'Zap long', 'Bulles', 'Verre brisé', 'Métal qui chante'], role='Créatures, lasers, laboratoire, monde sous-marin'),
  I(id='pk_nepal', nom='Clochettes népalaises', court='Népal', fam='monde', comfort=[60, 67], range=[60, 67], weight=0.6, preset='bells', gm=0, drum=0, pan=0.15, sample='pk_nepal', preview='coup', nouveau=True, hits=['Tintement', 'Tintement clair', 'Tintement doré', 'Cascade', 'Longue résonance'], role='Temple dans la montagne, méditation, apparition'),
  I(id='pk_geant', nom='Tambour géant', court='Géant', fam='epique', comfort=[60, 67], range=[60, 67], weight=1, preset='taiko', gm=0, drum=35, pan=0, sample='pk_giant', preview='coup', nouveau=True, hits=['Mailloche, fort', 'Mailloche, moyen', 'Main, fort', 'Main, doux', 'Frotté'], role='Énorme tambour ethnique : rituel, armée qui approche, épopée'),
  I(id='pk_fente', nom='Tambour à fente', court='Fente', fam='monde', comfort=[60, 65], range=[60, 65], weight=0.6, preset='marimba', gm=115, drum=0, pan=-0.1, sample='pk_slitdrum', preview='rythme', nouveau=True, hits=['Grave', 'Médium', 'Aigu', 'Très aigu'], role='Bois creux résonnant : jungle, île, aventure'),
  I(id='pk_tambourancien', nom='Tambour d\'époque', court='Tamb.', fam='percu', comfort=[60, 64], range=[60, 64], weight=0.8, preset='snare', gm=0, drum=38, pan=0.1, sample='pk_ropesnare', preview='rythme', nouveau=True, hits=['Avec timbre', 'Sans timbre', 'Timbre serré'], role='Tambour à cordes des armées d\'autrefois : fifres et tambours, révolution'),
  I(id='pk_congas', nom='Congas et bongos', court='Congas', fam='monde', comfort=[60, 71], range=[60, 71], weight=0.8, preset='taiko', gm=0, drum=63, pan=-0.1, sample='pk_afro', preview='rythme', nouveau=True, hits=['Conga', 'Conga étouffée', 'Tumba (grave)', 'Quinto (aigu)', 'Bongo aigu', 'Bongo grave', 'Roulement de bongo'], role='Rythmes afro-cubains : salsa, fête, danse'),
  I(id='pk_cajon', nom='Cajón', court='Cajón', fam='monde', comfort=[60, 64], range=[60, 64], weight=0.6, preset='taiko', gm=0, drum=36, pan=0.1, sample='pk_cajon', preview='rythme', nouveau=True, hits=['Grave', 'Claqué', 'Aigu'], role='Caisse en bois du flamenco et de l\'acoustique'),
  I(id='pk_vlntrem', nom='Violon solo trémolo', court='Vln s.tr.', fam='cordes', comfort=[55, 93], range=[55, 96], weight=0.8, preset='strings', gm=44, pan=-0.2, sample='pk_vln_trem', nouveau=True, role='Un violon seul qui frémit : angoisse, attente, nuit'),
  I(id='pk_cbpizz', nom='Contrebasse solo pizzicato', court='Cb. pz.', fam='cordes', comfort=[28, 55], range=[28, 60], weight=1.2, preset='strings', gm=32, pan=0.25, sample='pk_cb_pizz', nouveau=True, role='Cordes graves pincées : walking bass de jazz, pas furtifs'),
  I(id='pk_kawai', nom='Grand piano de concert', court='Pno C.', fam='claviers', comfort=[36, 96], range=[21, 108], weight=1.6, preset='piano', gm=0, pan=0.05, sample='pk_kawai', nouveau=True, role='Un autre grand piano à queue (Kawai), deux nuances : brillant et ample'),
  I(id='pk_strumstick', nom='Strumstick', court='Strum.', fam='pincees', comfort=[50, 81], range=[50, 84], weight=0.8, preset='guitar', gm=15, pan=0.12, sample='pk_strumstick', nouveau=True, role='Petit dulcimer des Appalaches : folk, voyage, feu de camp'),
  I(id='pk_psalterion', nom='Psaltérion pincé', court='Psal.p.', fam='pincees', comfort=[70, 90], range=[67, 93], weight=0.6, preset='harp', gm=15, pan=-0.1, sample='pk_psaltpluck', nouveau=True, role='Cithare médiévale pincée, cristalline : château, conte, ménestrel'),
  I(id='pk_flbecalto', nom='Flûte à bec alto', court='Fl.b.a.', fam='bois', comfort=[65, 88], range=[65, 91], weight=0.7, preset='flute', gm=74, pan=-0.08, sample='pk_recalto', nouveau=True, role='La flûte à bec des sonates baroques, avec vibrato : douce et chantante'),
  I(id='pk_dantrem', nom='Đàn tranh trémolo', court='Đàn tr.', fam='monde', comfort=[47, 83], range=[47, 86], weight=0.8, preset='harp', gm=107, pan=0.1, sample='pk_dantranh_trem', nouveau=True, role='Cithare vietnamienne en trémolo : eau qui scintille, Asie, mélancolie'),
  I(id='pk_dtgliss', nom='Đàn tranh : glissandos', court='Đàn gl.', fam='monde', comfort=[60, 71], range=[60, 71], weight=0.6, preset='harp', gm=107, drum=0, pan=0.1, sample='pk_dtfx', preview='coup', nouveau=True, hits=['Glissando montant', 'Glissando descendant', 'Glissando ondulé montant', 'Glissando ondulé descendant', 'Effet', 'Effet frotté', 'Effet métallique'], role='Cascades de cordes pincées : transition, rêve, ouverture'),
  I(id='pk_sifflets', nom='Sifflets', court='Siffl.', fam='rares', comfort=[60, 69], range=[60, 69], weight=0.5, preset='bells', gm=0, drum=71, pan=0, sample='pk_whistles', preview='coup', nouveau=True, hits=['Sifflet de train', 'Train qui s\'éloigne', 'Double sifflet', 'Sifflet court', 'Sifflet d\'arbitre long', 'Sifflet d\'arbitre court'], role='Train à vapeur, départ, dessin animé, coup de sifflet'),
]
man = {}
for n, e in m.items():
    base = n.replace('__p', '')
    e = dict(e)
    if base in PROF: e['profile'] = PROF[base]
    elif e.get('fixed') or base in ('pk_giant', 'pk_ropesnare'): e['profile'] = DRUM; e['hit'] = True
    if base in gains: e['gain'] = gains[base]
    man[n] = e
used = {I_['sample'] for I_ in instruments} | {I_.get('stacSample') for I_ in instruments}
assert all(u in man for u in used if u), [u for u in used if u and u not in man]
pack = {'format': 'pupitre-pack', 'id': 'solistes-spectacle', 'version': '1.0', 'nom': 'Solistes et effets spectaculaires',
        'description': 'Solistes enregistrés (cor, tuba, clarinette, contrebasse, violon…), percussions du monde, bruitages et sons de science-fiction. Enregistrements VSCO 2 CE et VCSL de Versilian Studios, domaine public (CC0).',
        'instruments': instruments, 'manifest': man}
with zipfile.ZipFile(OUT, 'w', zipfile.ZIP_STORED) as z:
    z.writestr('pupitre-pack.json', json.dumps(pack, ensure_ascii=False, indent=1))
    z.writestr('LISEZMOI.txt', 'Banque de sons pour Pupitre.\nInstallation : Pupitre > Réglages > Banques de sons > Choisir un fichier .zip, puis sélectionne ce fichier sans le décompresser.\n\nSons : VSCO 2 Community Edition et Versilian Community Sample Library (VCSL), Versilian Studios, CC0 1.0 (domaine public).\n')
    for n, e in m.items():
        for k in e['keys']: z.write(f'out/{n}/{k}.ogg', f'samples/{n}/{k}.ogg')
print(OUT, os.path.getsize(OUT) // 1024, 'Ko', len(instruments), 'instruments')


