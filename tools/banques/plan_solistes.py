# Plan d'extraction de la banque « Solistes de l'émotion » (violoncelle, erhu, lyre médiévale, tous CC0)
import os, re, json
PC = {'c': 0, 'd': 2, 'e': 4, 'f': 5, 'g': 7, 'a': 9, 'b': 11}
def midi(n):
    m = re.match(r'([a-gA-G])([b#]?)(-?\d)$', n)
    l, acc, o = m.groups()
    return 12 * (int(o) + 1) + PC[l.lower()] + (-1 if acc == 'b' else 1 if acc == '#' else 0)
R = {'erhu': '/home/claude/dl-solistes/aliexpress-erhu/Samples/', 'cello': '/home/claude/dl-solistes/karoryfer-bigcat.cello/Samples/', 'lyre': '/home/claude/dl-solistes/cithara-barbarica/Samples/'}
def items(repo, folder, pat_loud, pat_soft=None, step=1):
    files = sorted(os.listdir(R[repo] + folder))
    notes = {}
    for f in files:
        m = re.match(pat_loud, f)
        if m: notes.setdefault(midi(m.group(1)), {})['loud'] = folder + '/' + f
        if pat_soft:
            m = re.match(pat_soft, f)
            if m: notes.setdefault(midi(m.group(1)), {})['soft'] = folder + '/' + f
    ks = sorted(k for k, v in notes.items() if 'loud' in v)[::step]
    return [{'note': k, 'loud': notes[k]['loud'], 'soft': notes[k].get('soft')} for k in ks]
plan = [
  {'name': 'pk_vc_solo', 'repo': 'cello', 'kind': 'pitched', 'dur': 3.2, 'decay': False, 'items': items('cello', 'sus', r'([A-G]b?\d)_f_d\.wav', r'([A-G]b?\d)_p_d\.wav')},
  {'name': 'pk_vc_solostac', 'repo': 'cello', 'kind': 'pitched', 'dur': 1.0, 'decay': True, 'items': items('cello', 'staccato', r'([A-G]b?\d)_f_1\.wav', r'([A-G]b?\d)_p_1\.wav')},
  {'name': 'pk_vc_solopizz', 'repo': 'cello', 'kind': 'pitched', 'dur': 2.2, 'decay': True, 'items': items('cello', 'pizzcato', r'([A-G]b?\d)_1\.wav', r'([A-G]b?\d)_4\.wav')},
  {'name': 'pk_erhu', 'repo': 'erhu', 'kind': 'pitched', 'dur': 3.0, 'decay': False, 'items': items('erhu', 'sus', r'erhu_([a-g]b?\d)_sus_rr1\.wav', step=2)},
  {'name': 'pk_erhu_stac', 'repo': 'erhu', 'kind': 'pitched', 'dur': 1.0, 'decay': True, 'items': items('erhu', 'stac', r'erhu_([a-g]b?\d)_stac_rr1\.wav', step=2)},
  {'name': 'pk_erhu_tasto', 'repo': 'erhu', 'kind': 'pitched', 'dur': 3.0, 'decay': False, 'items': items('erhu', 'st', r'erhu_([a-g]b?\d)_st_rr1\.wav', step=2)},
  {'name': 'pk_lyre', 'repo': 'lyre', 'kind': 'pitched', 'dur': 3.5, 'decay': True, 'items': items('lyre', 'finger', r'cithara_([a-g]b?\d)_finger_rr1\.wav')},
  {'name': 'pk_lyre_nail', 'repo': 'lyre', 'kind': 'pitched', 'dur': 3.5, 'decay': True, 'items': items('lyre', 'nail', r'cithara_([a-g]b?\d)_nail_rr1\.wav')},
  {'name': 'pk_lyre_mute', 'repo': 'lyre', 'kind': 'pitched', 'dur': 1.2, 'decay': True, 'items': items('lyre', 'muted_finger', r'cithara_([a-g]b?\d)_muted_finger_rr1\.wav')},
]
for p in plan: print(p['name'], len(p['items']), [i['note'] for i in p['items']][:3], '…', p['items'][-1]['note'] if p['items'] else None, 'douces' if any(i['soft'] for i in p['items']) else '')
json.dump(plan, open('plan.json', 'w'), indent=1)


