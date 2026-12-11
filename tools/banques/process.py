import json, subprocess, os, sys, math, collections
import numpy as np
from multiprocessing import Pool
ROOT = {'vcsl': '/home/claude/sgossner/vcsl/', 'vsco': '/home/claude/sgossner/vsco-2-ce/',
        # instruments libres (CC0) de github.com/sfzinstruments, clonés dans /home/claude/dl-solistes
        'erhu': '/home/claude/dl-solistes/aliexpress-erhu/Samples/', 'cello': '/home/claude/dl-solistes/karoryfer-bigcat.cello/Samples/',
        'lyre': '/home/claude/dl-solistes/cithara-barbarica/Samples/',
        # banques Horreur et Space opéra (Karoryfer Samples, CC0), clonés dans /home/claude/dl-horreur
        'scary': '/home/claude/dl-horreur/karoryfer.scarypiano/Samples/horror/', 'orks': '/home/claude/dl-horreur/karoryfer.272-merry-orks/samples/'}
OUT = sys.argv[1]
SR = 44100
plan = json.load(open('plan.json'))
if len(sys.argv) > 2: plan = [p for p in plan if p['name'] in sys.argv[2].split(',')]

def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()

def onset(a):
    pk = np.max(np.abs(a)) or 1
    idx = np.argmax(np.abs(a) > pk * 0.02)
    return max(0, idx - 30)

def pitch(a):
    st = onset(a)
    seg = a[st + int(0.08 * SR): st + int(0.08 * SR) + 16384]
    if len(seg) < 4096: seg = a[st: st + 16384]
    if len(seg) < 2048: return None
    seg = seg * np.hanning(len(seg))
    n = 1 << 17
    sp = np.abs(np.fft.rfft(seg, n))
    freqs = np.fft.rfftfreq(n, 1 / SR)
    hps = sp.copy()
    for h in (2, 3, 4):
        d = sp[::h]
        hps[:len(d)] *= d
        hps[len(d):] = 0
    lo, hi = np.searchsorted(freqs, 25), np.searchsorted(freqs, 4200)
    f = freqs[lo + np.argmax(hps[lo:hi])]
    if f <= 0: return None
    return 69 + 12 * math.log2(f / 440)

def write(a, path, dur, gain, bitrate='40k'):
    st = onset(a)
    seg = a[st: st + int(dur * SR)] * gain
    seg = np.clip(seg, -0.99, 0.99)
    fade = min(int(0.18 * SR), len(seg) // 3)
    if fade > 0: seg[-fade:] *= np.linspace(1, 0, fade)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libopus', '-b:a', bitrate, '-vbr', 'on', '-application', 'audio', path], input=seg.astype(np.float32).tobytes(), check=True)

def run(sp):
    name = sp['name']; log = []
    items = sp['items']
    auds = {i: load(ROOT[sp['repo']] + it['loud']) for i, it in enumerate(items)}
    softs = {i: load(ROOT[sp['repo']] + it['soft']) for i, it in enumerate(items) if it.get('soft')}
    man = {}
    if sp['kind'] == 'pitched':
        det = {i: pitch(a) for i, a in auds.items()}
        offs = [round((det[i] - it['note']) / 12) * 12 for i, it in enumerate(items) if it['note'] is not None and det[i] is not None]
        off = collections.Counter(offs).most_common(1)[0][0] if offs else 0
        if 'offset' in sp: off = sp['offset']
        keys = {}
        for i, it in enumerate(items):
            k = it['note'] + off if it['note'] is not None else (round(det[i]) if det[i] else None)
            if k is None or k in keys.values() or not (0 <= k <= 127): continue
            keys[i] = k
        log.append(f'offset {off:+d} (votes {collections.Counter(offs).most_common(2)})')
        miss = [(items[i]['note'] + off, round(det[i], 1)) for i in keys if items[i]['note'] is not None and det[i] and abs(det[i] - items[i]['note'] - off) > 0.6]
        if miss: log.append(f'écarts de hauteur {miss[:6]}')
    else:
        keys = {i: it['key'] for i, it in enumerate(items)}
    pk = [np.max(np.abs(auds[i])) for i in keys]
    g = 0.5 / (sum(pk) / len(pk))
    for i, k in keys.items():
        gi = min(g, 0.89 / np.max(np.abs(auds[i])))
        write(auds[i], f'{OUT}/{name}/{k}.ogg', sp['dur'], gi)
    ks = sorted(keys.values())
    man[name] = {'keys': ks, 'decay': bool(sp.get('decay')) or sp['kind'] == 'fixed', 'dur': sp['dur']}
    if sp['kind'] == 'fixed' and not sp.get('transpose'): man[name]['fixed'] = True
    sk = {i: k for i, k in keys.items() if i in softs}
    if sk:
        pks = [np.max(np.abs(softs[i])) for i in sk]
        gs = 0.35 / (sum(pks) / len(pks))
        for i, k in sk.items():
            write(softs[i], f'{OUT}/{name}__p/{k}.ogg', sp['dur'], min(gs, 0.89 / np.max(np.abs(softs[i]))))
        man[name + '__p'] = {**man[name], 'keys': sorted(sk.values())}
        man[name]['soft'] = True
    log.append(f'{len(ks)} notes {ks[0]}–{ks[-1]}' + (f', {len(sk)} douces' if sk else ''))
    return name, man, log

if __name__ == '__main__':
    with Pool(8) as p:
        res = p.map(run, plan)
    manifest = {}
    for name, man, log in res:
        manifest.update(man)
        print(f'{name:14}', ' | '.join(log))
    path = f'{OUT}/manifest_new.json'
    old = json.load(open(path)) if os.path.exists(path) else {}
    old.update(manifest)
    json.dump(old, open(path, 'w'), separators=(',', ':'))


