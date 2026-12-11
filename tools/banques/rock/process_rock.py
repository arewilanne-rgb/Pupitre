import json, subprocess, os, sys, math
import numpy as np
from multiprocessing import Pool
SR = 44100
MJS = '/home/claude/rocksrc/mjs/'; VD = '/home/claude/rocksrc/vdrums/'
OUT = 'out'
plan = json.load(open('plan_rock.json'))
def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()
def onset(a):
    pk = np.max(np.abs(a)) or 1
    return max(0, int(np.argmax(np.abs(a) > pk * 0.02)) - 30)
def write(a, path, dur, gain):
    st = onset(a); seg = np.clip(a[st: st + int(dur * SR)] * gain, -0.99, 0.99)
    fade = min(int(0.18 * SR), len(seg) // 3)
    if fade > 0: seg[-fade:] *= np.linspace(1, 0, fade)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libopus', '-b:a', '40k', '-vbr', 'on', '-application', 'audio', path], input=seg.astype(np.float32).tobytes(), check=True)
NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
def mk(item):
    name, sp = item
    auds = {k: load(f"{MJS}MusyngKite/{sp['inst']}-mp3/{NAMES[k % 12]}{k // 12 - 1}.mp3") for k in sp['keys']}
    g = 0.5 / (sum(np.max(np.abs(a)) for a in auds.values()) / len(auds))
    for k, a in auds.items(): write(a, f'{OUT}/{name}/{k}.ogg', sp['dur'], min(g, 0.89 / np.max(np.abs(a))))
    return name, {'keys': sp['keys'], 'dur': sp['dur'], 'decay': sp['decay']}
def mix(files):
    parts = [(load(VD + f) * w) for f, w in files.values()]
    n = max(len(p) for p in parts); out = np.zeros(n, dtype=np.float32)
    for p in parts: out[:len(p)] += p
    return out
if __name__ == '__main__':
    with Pool(8) as pool:
        res = pool.map(mk, list(plan['mk'].items()))
    man = dict(res)
    loud = {d['midi']: mix(d['loud']) for d in plan['drums']}
    soft = {d['midi']: mix(d['soft']) for d in plan['drums'] if d['soft']}
    dur = {d['midi']: d['dur'] for d in plan['drums']}
    g = 0.5 / (sum(np.max(np.abs(a)) for a in loud.values()) / len(loud))
    for k, a in loud.items(): write(a, f'{OUT}/pk_rockkit/{k}.ogg', dur[k], min(g, 0.89 / np.max(np.abs(a))))
    gs = 0.32 / (sum(np.max(np.abs(a)) for a in soft.values()) / len(soft))
    for k, a in soft.items(): write(a, f'{OUT}/pk_rockkit__p/{k}.ogg', dur[k], min(gs, 0.89 / np.max(np.abs(a))))
    keys = sorted(loud)
    man['pk_rockkit'] = {'keys': keys, 'dur': 4.5, 'decay': True, 'fixed': True, 'hit': True, 'drumMap': True, 'soft': True}
    man['pk_rockkit__p'] = {'keys': sorted(soft), 'dur': 4.5, 'decay': True, 'fixed': True, 'hit': True, 'drumMap': True}
    json.dump(man, open(f'{OUT}/manifest_rock.json', 'w'))
    print({k: len(v['keys']) for k, v in man.items()})


