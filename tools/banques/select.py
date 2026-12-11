import re, json, collections
from specs import SPECS
files = {'vcsl': open('/tmp/vcsl_files.txt').read().split('\n'), 'vsco': open('/tmp/vsco_files.txt').read().split('\n')}
NOTE = re.compile(r'(?:^|[_\s-])([A-Ga-g]#?)(-?\d)(?=[_.\s-])')
PC = {'C':0,'C#':1,'D':2,'D#':3,'E':4,'F':5,'F#':6,'G':7,'G#':8,'A':9,'A#':10,'B':11}
def rrscore(b):
    s = 0
    for tok in ['rr1', 'RR1', '_1.', '_1_', '_01', 'var1', 'var2']:
        if tok in b: s -= 1
    return s
plan = []
fetch = collections.defaultdict(set)
for sp in SPECS:
    base = sp['folder'] + '/'
    cands = [f for f in files[sp['repo']] if f.startswith(base) and f.lower().endswith('.wav') and 'Legacy' not in f[len(base):] and 'Releases' not in f[len(base):]]
    byname = {f.rsplit('/', 1)[1]: f for f in cands}
    if sp['kind'] == 'fixed': byname = {f.rsplit('/', 1)[1]: f for f in files[sp['repo']] if f.startswith(base) and (f.lower().endswith('.wav') or f.lower().endswith('.mp3'))}
    if sp['kind'] == 'fixed':
        items = []
        for i, fn in enumerate(sp['files']):
            assert fn in byname, (sp['name'], fn)
            p = byname[fn]
            s = sp['soft'][i] if sp.get('soft') else None
            if s: assert s in byname, (sp['name'], s)
            sp_ = byname[s] if s else None
            items.append({'key': [60, 62, 64, 65, 67, 69, 71][i], 'loud': p, 'soft': sp_})
            fetch[sp['repo']].add(p)
            if sp_: fetch[sp['repo']].add(sp_)
        plan.append({**sp, 'items': items}); continue
    if sp.get('must'): cands = [f for f in cands if sp['must'] in f]
    groups = collections.defaultdict(list)
    for f in cands:
        b = f.rsplit('/', 1)[1]
        m = NOTE.search(b)
        if m: k = ('n', m.group(1).upper(), int(m.group(2)))
        else:
            k = ('g', re.sub(r'_(v|vl)\d.*$', '', b))
        groups[k].append(b)
    items = []
    for k, bs in groups.items():
        def pick(tokens):
            if tokens is None: return None
            for tok in tokens:
                c = [b for b in bs if tok in b]
                if c: return sorted(c, key=lambda b: (rrscore(b), b))[0]
            return None
        lo = pick(sp['loud']); so = pick(sp['soft']) if sp['soft'] else None
        if not lo: continue
        if so == lo: so = None
        note = (PC[k[1]] + 12 * (k[2] + 1)) if k[0] == 'n' else None  # convention Do4 = 60, corrigée par la détection
        items.append({'note': note, 'group': k[1] if k[0] == 'g' else None, 'loud': byname[lo], 'soft': byname[so] if so else None})
        fetch[sp['repo']].add(byname[lo])
        if so: fetch[sp['repo']].add(byname[so])
    items.sort(key=lambda x: (x['note'] is None, x['note'] or 0, x['group'] or ''))
    if sp.get("step"):
        kept = []
        for it in items:
            if it["note"] is None: continue
            if not kept or it["note"] - kept[-1]["note"] >= sp["step"]: kept.append(it)
        items = kept
    items = [it for it in items if it["note"] is None or sp["lo"] <= it["note"] <= sp["hi"]]
    plan.append({**sp, "items": items})
    print(f"{sp['name']:14} {len(items):3} notes  {sum(1 for i in items if i['soft']):3} douces  ex: {items[0]['loud'].rsplit('/',1)[1] if items else '-'}")
json.dump(plan, open('plan.json', 'w'), indent=1)
for r, s in fetch.items(): open(f'fetch_{r}.txt', 'w').write('\n'.join(sorted(s)) + '\n'); print(r, len(s), 'fichiers')


