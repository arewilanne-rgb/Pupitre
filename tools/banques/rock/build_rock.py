import json, os, sys, zipfile
OUT = sys.argv[1]
m = json.load(open('out/manifest_rock.json'))
plan = json.load(open('plan_rock.json'))
gains = json.load(open('gains_rock.json')) if os.path.exists('gains_rock.json') else {}
RING = {'kind': 'ring', 'att': 0.002, 'rel': 0.35, 'lvl': 0.42}
BASS = {'kind': 'ring', 'att': 0.002, 'rel': 0.22, 'lvl': 0.44}
SUST = {'kind': 'organ', 'att': 0.004, 'rel': 0.18, 'lvl': 0.4}
FRET = {'kind': 'strings', 'att': 0.01, 'rel': 0.2, 'lvl': 0.42}
DRUM = {'kind': 'drum', 'att': 0.001, 'rel': 1.2, 'lvl': 0.5}
PROF = {'pk_egt_clean': RING, 'pk_egt_muted': RING, 'pk_egt_harm': RING, 'pk_ep_rhodes': {'kind': 'piano', 'att': 0.002, 'rel': 0.35, 'lvl': 0.45}, 'pk_clavinet': RING,
        'pk_egt_crunch': SUST, 'pk_egt_dist': SUST, 'pk_org_rock': SUST, 'pk_org_drawbar': SUST, 'pk_lead_saw': SUST,
        'pk_eb_finger': BASS, 'pk_eb_pick': BASS, 'pk_eb_slap': BASS, 'pk_eb_fretless': FRET, 'pk_rockkit': DRUM}
I = lambda **k: dict(k, fam='rock', nouveau=True)
names = {str(d['midi']): d['label'] for d in plan['drums']}
instruments = [
  I(id='pk_batterie', nom='Batterie rock', court='Batt.', comfort=[36, 57], range=[24, 71], weight=1.5, preset='snare', gm=0, pan=0, sample='pk_rockkit', drumNames=names, preview='rythme', role='Batterie complète, une touche par élément comme en General MIDI : Do grosse caisse, Ré caisse claire, Fa♯ charleston, Sol et La toms ; une octave plus haut : crash, ride, fla…'),
  I(id='pk_gtclaire', nom='Guitare électrique claire', court='Gt. cl.', comfort=[40, 84], range=[40, 88], weight=1, preset='guitar', gm=27, pan=-0.2, sample='pk_egt_clean', role='Arpèges et accords limpides : ballade rock, pop, funk (avec la wah)'),
  I(id='pk_gtmute', nom='Guitare étouffée', court='Gt. ét.', comfort=[40, 80], range=[40, 84], weight=1, preset='guitar', gm=28, pan=-0.25, sample='pk_egt_muted', role='Notes sèches étouffées de la paume (palm mute) : rythmique serrée'),
  I(id='pk_gtcrunch', nom='Guitare crunch', court='Gt. cr.', comfort=[40, 84], range=[40, 88], weight=1.4, preset='guitar', gm=29, pan=-0.3, sample='pk_egt_crunch', role='Ampli qui commence à saturer : rock classique, blues'),
  I(id='pk_gtdisto', nom='Guitare saturée', court='Gt. sat.', comfort=[40, 84], range=[40, 88], weight=1.6, preset='guitar', gm=30, pan=0.3, sample='pk_egt_dist', role='Distorsion épaisse : riffs, solos, hard rock'),
  I(id='pk_powerchord', nom='Power chord saturé', court='Power', comfort=[40, 64], range=[40, 72], weight=2, preset='guitar', gm=30, pan=0.3, stack=[{'inst': 'pk_gtdisto', 'gain': 0.65}, {'inst': 'pk_gtdisto', 'shift': 7, 'gain': 0.58}, {'inst': 'pk_gtdisto', 'shift': 12, 'gain': 0.4}], role='Fondamentale, quinte et octave d\'un seul doigt : le son des riffs de rock'),
  I(id='pk_powercrunch', nom='Power chord crunch', court='Pow. cr.', comfort=[40, 64], range=[40, 72], weight=1.8, preset='guitar', gm=29, pan=-0.3, stack=[{'inst': 'pk_gtcrunch', 'gain': 0.55}, {'inst': 'pk_gtcrunch', 'shift': 7, 'gain': 0.48}, {'inst': 'pk_gtcrunch', 'shift': 12, 'gain': 0.33}], role='Power chord moins saturé : rock des années 70, punk'),
  I(id='pk_gtharmo', nom='Harmoniques de guitare', court='Harm.', comfort=[52, 88], range=[52, 92], weight=0.6, preset='celesta', gm=31, pan=0.15, sample='pk_egt_harm', role='Notes cristallines effleurées : intro magique, ponctuation'),
  I(id='pk_bassedoigts', nom='Basse électrique (doigts)', court='Bs. d.', comfort=[28, 55], range=[28, 64], weight=1.6, preset='guitar', gm=33, pan=0, sample='pk_eb_finger', role='Basse ronde jouée aux doigts : rock, pop, soul'),
  I(id='pk_bassemed', nom='Basse au médiator', court='Bs. m.', comfort=[28, 55], range=[28, 64], weight=1.6, preset='guitar', gm=34, pan=0, sample='pk_eb_pick', role='Attaque nette et percutante : punk, rock énergique'),
  I(id='pk_fretless', nom='Basse fretless', court='Bs. fr.', comfort=[28, 57], range=[28, 64], weight=1.4, preset='guitar', gm=35, pan=0, sample='pk_eb_fretless', role='Basse sans frettes qui chante et glisse : jazz-rock, ballade'),
  I(id='pk_slap', nom='Basse slap', court='Slap', comfort=[28, 55], range=[28, 64], weight=1.6, preset='guitar', gm=36, pan=0, sample='pk_eb_slap', role='Cordes frappées et claquées : funk, disco'),
  I(id='pk_orguerock', nom='Orgue rock', court='Org. r.', comfort=[36, 88], range=[36, 96], weight=1.6, preset='organ', gm=18, pan=0.1, sample='pk_org_rock', role='Orgue saturé des années 70 : Deep Purple, The Doors'),
  I(id='pk_hammond', nom='Orgue à tirettes', court='Hammond', comfort=[36, 88], range=[36, 96], weight=1.5, preset='organ', gm=16, pan=0.1, sample='pk_org_drawbar', role='L\'orgue Hammond : gospel, blues, rock'),
  I(id='pk_rhodes', nom='Piano électrique', court='Rhodes', comfort=[36, 88], range=[28, 100], weight=1.3, preset='piano', gm=4, pan=-0.05, sample='pk_ep_rhodes', role='Le piano électrique à lames : soul, ballade, jazz-rock'),
  I(id='pk_clavinet', nom='Clavinet', court='Clav.', comfort=[36, 88], range=[36, 96], weight=1.2, preset='guitar', gm=7, pan=0.05, sample='pk_clavinet', role='Clavier funk percutant (avec la wah, c\'est Stevie Wonder)'),
  I(id='pk_leadsaw', nom='Synthé lead', court='Lead', comfort=[48, 91], range=[48, 96], weight=1.3, preset='pad', gm=81, pan=0, sample='pk_lead_saw', role='Synthé en dents de scie pour les solos et les mélodies rock-électro'),
]
man = {}
for n, e in m.items():
    base = n.replace('__p', '')
    e = dict(e); e['profile'] = PROF[base]
    if base in gains: e['gain'] = gains[base]
    man[n] = e
for I_ in instruments:
    if I_.get('sample'): assert I_['sample'] in man, I_['sample']
pack = {'format': 'pupitre-pack', 'id': 'rock', 'version': '1.0', 'nom': 'Rock et pop',
        'description': 'Batterie rock complète (Virtuosity Drums, CC0), guitares électriques claires, étouffées, crunch et saturées, power chords, basses (doigts, médiator, fretless, slap), orgues, piano électrique, clavinet et synthé lead (Musyng Kite, CC BY-SA 3.0).',
        'instruments': instruments, 'manifest': man}
with zipfile.ZipFile(OUT, 'w', zipfile.ZIP_STORED) as z:
    z.writestr('pupitre-pack.json', json.dumps(pack, ensure_ascii=False, indent=1))
    z.writestr('LISEZMOI.txt', 'Banque de sons « Rock et pop » pour Pupitre.\nInstallation : Pupitre > Réglages > Banques de sons > Choisir un fichier .zip, puis sélectionne ce fichier sans le décompresser.\n\nBatterie : Virtuosity Drums (Versilian Studios / sfzinstruments), CC0 1.0. Micros proches, overhead et salle mixés en mono.\nAutres instruments : soundfont Musyng Kite via midi-js-soundfonts (github.com/gleitz/midi-js-soundfonts), licence Creative Commons BY-SA 3.0 ; fichiers convertis en mono Ogg Opus 40 kb/s, normalisés, une note sur quatre demi-tons. Ces fichiers modifiés restent sous la même licence.\n')
    for n, e in m.items():
        for k in e['keys']: z.write(f'out/{n}/{k}.ogg', f'samples/{n}/{k}.ogg')
print(OUT, os.path.getsize(OUT) // 1024, 'Ko', len(instruments), 'instruments')


