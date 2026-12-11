# Plan d'extraction des sons enregistrés des banques « Horreur » et « Space opéra » (tous CC0)
# - Scarypiano (Karoryfer Samples) : github.com/sfzinstruments/karoryfer.scarypiano
# - 272 Merry Orks (Karoryfer Samples) : github.com/sfzinstruments/karoryfer.272-merry-orks
# - VSCO 2 CE « Miscellania » (Versilian Studios) : bruitages
# Usage : python3 plan_horreur.py  (écrit plan.json, puis python3 process.py out)
import os, re, json
PC = {'c': 0, 'd': 2, 'e': 4, 'f': 5, 'g': 7, 'a': 9, 'b': 11}
def midi(n):
    l, acc, o = re.match(r'([a-gA-G])([b#]?)(-?\d)$', n).groups()
    return 12 * (int(o) + 1) + PC[l.lower()] + (-1 if acc == 'b' else 1 if acc == '#' else 0)
R = {'scary': '/home/claude/dl-horreur/karoryfer.scarypiano/Samples/horror/'}
def scary(folder_loud, folder_soft=None, lo=24, hi=96):
    def scan(folder):
        out = {}
        for f in os.listdir(R['scary'] + folder):
            m = re.match(r'([A-G]b?\d)-', f)
            if m: out[midi(m.group(1))] = folder + '/' + f
        return out
    L = scan(folder_loud); S = scan(folder_soft) if folder_soft else {}
    ks = [k for k in sorted(L) if lo <= k <= hi and k % 3 == 0]
    return [{'note': k, 'loud': L[k], 'soft': S.get(k)} for k in ks]
def fixed(names, start=60):
    return [{'key': start + i, 'loud': n} for i, n in enumerate(names)]
plan = [
  {'name': 'pk_hpiano', 'repo': 'scary', 'kind': 'pitched', 'dur': 5.0, 'decay': True, 'offset': 0, 'items': scary('piano loud', 'piano soft')},
  {'name': 'pk_hpiano_alt', 'repo': 'scary', 'kind': 'pitched', 'dur': 5.0, 'decay': True, 'offset': 0, 'items': scary('alt loud')},
  {'name': 'pk_hpiano_pos', 'repo': 'scary', 'kind': 'pitched', 'dur': 5.0, 'decay': True, 'offset': 0, 'items': scary('alt med')},
  # voix de monstre : rugissement, râle, hurlement, plainte, souffle, cri, grondement
  {'name': 'pk_demon', 'repo': 'orks', 'kind': 'fixed', 'transpose': True, 'dur': 2.6, 'items': fixed([
    'misc/argh_rr1.wav', 'misc/ugh_rr1.wav', 'vowels/a_from_car_rr1.wav', 'vowels/oo_from_good_rr1.wav', 'misc/inhale_rr1.wav', 'misc/ay_rr2.wav', 'misc/oh_rr1.wav'])},
  # bruitages : chaînes, raclement, verre brisé, métal ×3, gong frotté
  {'name': 'pk_bruits', 'repo': 'vsco', 'kind': 'fixed', 'dur': 4.5, 'items': fixed([
    'Miscellania Raw/Misc 1/chain_grind.wav', 'Miscellania Raw/Misc 1/brick_scrape.wav', 'Miscellania Raw/Misc 1/glass_break.wav',
    'Miscellania Raw/Misc 1/metal_hit1.wav', 'Miscellania Raw/Misc 1/metal_hit5.wav', 'Miscellania Raw/Misc 1/metal_hit10.wav', 'Miscellania Raw/Misc 1/cymb_gong.wav'])},
  # signaux extraterrestres : deux appels, deux décharges, bulles
  {'name': 'pk_alien', 'repo': 'vsco', 'kind': 'fixed', 'dur': 4.0, 'items': fixed([
    'Miscellania Raw/Misc 1/alien1.wav', 'Miscellania Raw/Misc 1/alien4.wav', 'Miscellania Raw/Misc 1/zap1.wav', 'Miscellania Raw/Misc 1/zap5.wav', 'Miscellania Raw/Misc 1/bubbles.wav'])},
]
for p in plan: print(p['name'], len(p['items']), 'douces' if any(i.get('soft') for i in p['items']) else '')
json.dump(plan, open('plan.json', 'w'), indent=1)


