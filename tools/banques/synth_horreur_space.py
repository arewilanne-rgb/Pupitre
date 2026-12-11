# Sons synthétisés (créations originales, CC0) et sons inversés des banques « Horreur » et « Space opéra ».
# Usage : (dans le dossier de travail) python3 synth_horreur_space.py out
# Écrit out/<jeu>/<note>.ogg et complète out/manifest_new.json.
import json, os, sys, subprocess
import numpy as np
SR = 44100
OUT = sys.argv[1]
VCSL = '/home/claude/sgossner/vcsl/'
rng = np.random.default_rng(7)
MAN = {}

def mtof(m): return 440 * 2 ** ((m - 69) / 12)

def write(a, name, key, peak=None, fade=0.05):
    a = np.asarray(a, dtype=np.float64)
    if peak: a = a * (peak / (np.max(np.abs(a)) or 1))
    if fade:
        n = min(int(fade * SR), len(a) // 4)
        if n: a[-n:] *= np.linspace(1, 0, n)
    a = np.clip(a, -0.99, 0.99).astype(np.float32)
    path = f'{OUT}/{name}/{key}.ogg'
    os.makedirs(os.path.dirname(path), exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libopus', '-b:a', '48k',
                    '-vbr', 'on', '-application', 'audio', path], input=a.tobytes(), check=True)

def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)

def t_(dur): return np.arange(int(dur * SR)) / SR

def env_exp(t, tau): return np.exp(-t / tau)

def lowpass(x, fc):
    # filtre passe-bas du 2e ordre (biquad), fc fixe
    w = 2 * np.pi * fc / SR; q = 0.707
    al = np.sin(w) / (2 * q); c = np.cos(w)
    b0, b1, b2 = (1 - c) / 2, 1 - c, (1 - c) / 2
    a0, a1, a2 = 1 + al, -2 * c, 1 - al
    from scipy.signal import lfilter
    return lfilter([b0 / a0, b1 / a0, b2 / a0], [1, a1 / a0, a2 / a0], x)

def bandnoise(n, lo, hi, seed=None):
    r = np.random.default_rng(seed) if seed is not None else rng
    sp = np.fft.rfft(r.standard_normal(n)); f = np.fft.rfftfreq(n, 1 / SR)
    sp[(f < lo) | (f > hi)] = 0
    x = np.fft.irfft(sp, n); return x / (np.max(np.abs(x)) or 1)

def reverb(x, dur=1.2, mix=0.25, seed=3):
    r = np.random.default_rng(seed)
    n = int(dur * SR); ir = r.standard_normal(n) * np.exp(-np.arange(n) / (SR * dur / 6))
    ir = lowpass(ir, 5000); ir /= np.sqrt(np.sum(ir ** 2))
    from scipy.signal import fftconvolve
    wet = fftconvolve(x, ir)
    out = np.zeros(len(wet)); out[:len(x)] += x * (1 - mix); out += wet * mix * 1.4
    return out

def chirp(t, f0, f1, tau):
    # fréquence qui glisse exponentiellement de f0 vers f1 (constante de temps tau)
    f = f1 + (f0 - f1) * np.exp(-t / tau)
    return np.sin(2 * np.pi * np.cumsum(f) / SR), f

def man(name, keys, dur, **kw):
    MAN[name] = {'keys': sorted(keys), 'dur': dur, **kw}

# ---------- Sons tenus qui bouclent sans couture ----------
# L'appli boucle entre ~1,1 s et (durée − 0,3 s) sur des passages par zéro : le son est rendu exactement
# périodique sur T = 4,6 s (durée 6 s), chaque composante ayant une fréquence multiple de 1/T.
DUR_LOOP = 6.0
T_LOOP = (DUR_LOOP - 0.3) - min(1.1, (DUR_LOOP - 0.3) * 0.45)
DF = 1 / T_LOOP
def q(f): return max(DF, round(f / DF) * DF)

def periodic_noise(lo, hi, shape=None, seed=0):
    n = int(round(T_LOOP * SR))
    r = np.random.default_rng(seed)
    f = np.fft.rfftfreq(n, 1 / SR)
    mag = np.where((f >= lo) & (f <= hi), 1.0, 0.0)
    if shape is not None: mag = mag * shape(f)
    sp = mag * np.exp(1j * r.uniform(0, 2 * np.pi, len(f)))
    x = np.fft.irfft(sp, n); x /= (np.max(np.abs(x)) or 1)
    reps = int(np.ceil(DUR_LOOP * SR / n)) + 1
    return np.tile(x, reps)[:int(DUR_LOOP * SR)]

def additive(t, partials):
    # partials : liste de (fréquence, amplitude(t) ou nombre)
    out = np.zeros_like(t)
    for f, a in partials:
        out += a * np.sin(2 * np.pi * q(f) * t)
    return out

def bourdon(m):
    # Bourdon des abysses : trois voix en dents de scie désaccordées, filtre qui respire, grondement sourd
    t = t_(DUR_LOOP); f = q(mtof(m))
    lfo = 0.5 - 0.5 * np.cos(2 * np.pi * t / T_LOOP)          # une respiration par boucle
    lfo2 = 0.5 - 0.5 * np.cos(2 * np.pi * 2 * t / T_LOOP + 1)
    cut = 140 + 520 * lfo                                      # fréquence de coupure qui va et vient
    x = np.zeros_like(t)
    for det, g in ((0, 1.0), (2 * DF, 0.7), (-3 * DF, 0.6)):
        fv = f + det
        n = 1
        while n * fv < 2500:
            fr = n * fv
            a = g / n / np.sqrt(1 + (fr / cut) ** 4)
            x += a * np.sin(2 * np.pi * fr * t + n * det)
            n += 1
    x += 0.5 * np.sin(2 * np.pi * (q(f / 2) if f / 2 > 22 else f) * t) * (0.6 + 0.4 * lfo2)
    x = x / np.max(np.abs(x))
    rumble = periodic_noise(25, 180, seed=m)
    x = x + 0.22 * rumble * (0.5 + 0.5 * lfo2)
    x[:int(0.25 * SR)] *= np.linspace(0, 1, int(0.25 * SR))
    return x

def vent(m):
    # Vent fantôme : souffle qui siffle sur une note (bruit filtré très étroit) avec des rafales
    t = t_(DUR_LOOP); f0 = mtof(m)
    def shape(fr):
        s = 0.04
        for h, g in ((1, 1.0), (2, 0.35), (3, 0.12)):
            s = s + g * np.exp(-0.5 * ((fr - h * f0) / (f0 * 0.012 * h ** 0.5)) ** 2)
        return s
    x = periodic_noise(40, 9000, shape, seed=100 + m)
    gust = 0.55 + 0.3 * np.sin(2 * np.pi * t / T_LOOP) + 0.15 * np.sin(2 * np.pi * 3 * t / T_LOOP + 2)
    x = x * gust
    x[:int(0.4 * SR)] *= np.linspace(0, 1, int(0.4 * SR))
    return x

def nappe(m):
    # Nappe stellaire : cordes de synthé larges et lumineuses, scintillement à l'octave
    t = t_(DUR_LOOP); f = q(mtof(m))
    sh = 0.5 - 0.5 * np.cos(2 * np.pi * 2 * t / T_LOOP)
    x = np.zeros_like(t)
    for det, g in ((0, 1.0), (DF * 3, 0.8), (-DF * 4, 0.8), (DF * 7, 0.4)):
        fv = f + det; n = 1
        while n * fv < 7000 and n < 40:
            x += g / n ** 1.15 * np.sin(2 * np.pi * n * fv * t + 0.7 * n * (det + 1))
            n += 1
    x = lowpass(np.tile(x, 1), 4200)
    sparkle = sum(np.sin(2 * np.pi * (2 * f * k + d) * t) / k for k, d in ((1, 0), (2, DF), (3, -DF)))
    x = x / np.max(np.abs(x)) + 0.12 * sparkle * sh
    x[:int(0.3 * SR)] *= np.linspace(0, 1, int(0.3 * SR))
    return x

# ---------- Horreur ----------
def coeur(kind):
    t = t_(1.1)
    def beat(at, f0, amp, tau=0.07):
        tt = np.clip(t - at, 0, None); on = (t >= at)
        s, _ = chirp(tt, f0 * 1.5, f0, 0.03)
        body = s * env_exp(tt, tau) * on
        thump = bandnoise(len(t), 20, 160, seed=int(f0)) * env_exp(tt, 0.025) * on
        return amp * (body + 0.35 * thump)
    if kind == 'normal': x = beat(0.0, 52, 1.0) + beat(0.30, 62, 0.65)
    elif kind == 'fort': x = np.tanh(2.2 * (beat(0.0, 50, 1.0, 0.09) + beat(0.28, 60, 0.75, 0.08)))
    elif kind == 'etouffe': x = lowpass(beat(0.0, 46, 1.0, 0.1) + beat(0.32, 54, 0.6, 0.1), 110)
    else: x = beat(0.0, 54, 1.0, 0.06) + beat(0.17, 64, 0.6, 0.05)
    return x

def boite(m):
    # Boîte à musique hantée : lames d'acier, ressort fatigué (la hauteur ondule) et une seconde lame désaccordée
    t = t_(3.2); f = mtof(m)
    wob = 1 + 0.012 * np.sin(2 * np.pi * 0.55 * t + m) + 0.006 * np.sin(2 * np.pi * 1.7 * t)
    ph = 2 * np.pi * np.cumsum(f * wob) / SR
    x = np.sin(ph) * env_exp(t, 1.1)
    x += 0.55 * np.sin(ph * 1.012) * env_exp(t, 0.9)           # lame voisine, légèrement fausse
    x += 0.25 * np.sin(ph * 5.4) * env_exp(t, 0.12)             # partiel métallique de la lame
    x += 0.12 * np.sin(ph * 3.0) * env_exp(t, 0.3)
    x += 0.4 * bandnoise(len(t), 2000, 9000, seed=m) * env_exp(t, 0.004)   # petit clic de la goupille
    x = reverb(x, 1.4, 0.3)
    return x[:int(3.2 * SR)]

def reversed_sample(path, dur, start=0.0, tail=0.03):
    a = load(path)
    pk = np.max(np.abs(a)); st = max(0, int(np.argmax(np.abs(a) > pk * 0.02)) - 20) + int(start * SR)
    seg = a[st: st + int(dur * SR)].copy()
    n = int(0.25 * SR); seg[-n:] *= np.linspace(1, 0, n) ** 2       # la fin (qui devient le début) s'efface
    r = seg[::-1].copy()
    k = int(tail * SR); r = np.concatenate([r, np.zeros(k)])
    return r

# ---------- Space opéra ----------
def epee(kind):
    def hum(t, base=88, wob=None):
        f = base * (wob if wob is not None else 1)
        ph = 2 * np.pi * np.cumsum(f) / SR
        motor = np.sin(ph) + 0.5 * np.sin(2 * ph + 0.3) + 0.3 * np.sign(np.sin(ph)) * 0.4
        motor2 = np.sin(2 * np.pi * np.cumsum(f * 1.028) / SR)      # second moteur : battement lent
        buzz = np.sin(3 * ph) * (0.5 + 0.5 * np.sin(2 * np.pi * 7.3 * t)) * 0.35
        hiss = bandnoise(len(t), 1800, 6000, seed=5) * 0.06
        return lowpass(motor + 0.8 * motor2 + buzz, 1600) + hiss
    if kind == 'allumage':
        t = t_(1.2); ramp = np.clip(t / 0.35, 0, 1)
        x = hum(t, wob=0.35 + 0.65 * ramp ** 0.6) * (0.3 + 0.7 * ramp)
        x += 0.6 * bandnoise(len(t), 300, 5000, seed=11) * env_exp(t, 0.08)
        x *= np.minimum(1, (1.2 - t) / 0.4)
    elif kind == 'bourdon':
        t = t_(4.0); x = hum(t, wob=1 + 0.004 * np.sin(2 * np.pi * 0.7 * t))
        x *= np.minimum(1, t / 0.15)
    elif kind in ('mouv', 'mouv2'):
        d = 0.85 if kind == 'mouv' else 0.55
        t = t_(d + 0.3); c = d * 0.45
        bell = np.exp(-0.5 * ((t - c) / (d * 0.22)) ** 2)
        dop = 1 + (0.22 if kind == 'mouv' else 0.3) * bell * np.sign(c - t + 1e-9) * -1 + 0.18 * bell
        x = hum(t, wob=dop) * (0.35 + 0.9 * bell)
        x += 0.35 * bandnoise(len(t), 500, 4000, seed=21 if kind == 'mouv' else 22) * bell
    elif kind == 'choc':
        t = t_(1.0)
        x = hum(t, wob=1 + 0.5 * env_exp(t, 0.05)) * (0.5 + 0.5 * env_exp(t, 0.3))
        crack = bandnoise(len(t), 800, 9000, seed=31) * env_exp(t, 0.06)
        sizzle = bandnoise(len(t), 3000, 9000, seed=32) * env_exp(t, 0.35) * (rng.random(len(t)) > 0.97)
        x = x * 0.7 + 1.6 * crack + 2.0 * sizzle
    else:  # extinction
        t = t_(0.9); x = hum(t, wob=1 - 0.75 * np.clip(t / 0.6, 0, 1) ** 0.8) * np.clip(1 - t / 0.75, 0, 1) ** 1.5
    return x

def laser(kind):
    def shot(t, f0, f1, tau, seed):
        s1, _ = chirp(t, f0, f1, tau)
        s2, _ = chirp(t, f0 * 1.51, f1 * 1.5, tau * 0.8)
        s3, _ = chirp(t, f0 * 2.03, f1 * 2, tau * 0.6)
        e = env_exp(t, tau * 2.2) * np.minimum(1, t / 0.002)
        return (s1 + 0.45 * s2 + 0.25 * s3) * e
    if kind == 'tir': t = t_(0.5); x = shot(t, 3200, 260, 0.07, 1)
    elif kind == 'tir2': t = t_(0.45); x = shot(t, 4200, 420, 0.05, 2)
    elif kind == 'rafale':
        t = t_(0.9); x = np.zeros_like(t)
        for i, (at, a, b) in enumerate(((0, 3400, 280), (0.13, 3000, 250), (0.26, 3600, 300))):
            tt = np.clip(t - at, 0, None); x += shot(tt, a, b, 0.055, i) * (t >= at)
    elif kind == 'canon':
        t = t_(1.4); x = shot(t, 1400, 70, 0.12, 4) * 1.2
        boom, _ = chirp(t, 120, 35, 0.15); x += 0.9 * boom * env_exp(t, 0.35) + 0.5 * bandnoise(len(t), 40, 1500, seed=9) * env_exp(t, 0.25)
    else:  # ricochet
        t = t_(0.8); f = 1800 + 2600 * np.exp(-((t - 0.05) / 0.05) ** 2) - 900 * np.clip(t - 0.1, 0, None)
        f = np.maximum(f, 300); x = np.sin(2 * np.pi * np.cumsum(f) / SR) * env_exp(t, 0.18) * np.minimum(1, t / 0.003)
        x += 0.3 * np.sin(2 * np.pi * np.cumsum(f * 2.7) / SR) * env_exp(t, 0.08)
    return reverb(x, 0.9, 0.22)

def robot(kind):
    # petit robot : sifflements et bips enchaînés (création originale, tirée au hasard puis figée)
    r = np.random.default_rng({'joyeux': 1, 'question': 2, 'inquiet': 3, 'alerte': 4, 'bavard': 5}[kind])
    segs = []
    def tone(d, f0, f1, wav='sine', vib=0):
        t = t_(d); f = f0 * (f1 / f0) ** (t / d)
        if vib: f = f * (1 + 0.06 * np.sin(2 * np.pi * vib * t))
        ph = 2 * np.pi * np.cumsum(f) / SR
        s = np.sin(ph + 0.8 * np.sin(2 * ph)) if wav == 'fm' else np.sign(np.sin(ph)) * 0.35 if wav == 'sq' else np.sin(ph)
        e = np.minimum(1, np.minimum(t / 0.004, (d - t) / 0.01))
        return s * e
    def gap(d): return np.zeros(int(d * SR))
    if kind == 'joyeux':
        for i in range(7): segs += [tone(0.06, 1400 + 220 * i, 1900 + 260 * i, 'fm'), gap(0.02)]
        segs += [tone(0.25, 2000, 3200, 'sine', vib=18)]
    elif kind == 'question':
        segs += [tone(0.09, 1800, 1500, 'fm'), gap(0.03), tone(0.08, 1300, 1300, 'sine'), gap(0.04), tone(0.35, 1100, 2900, 'sine')]
    elif kind == 'inquiet':
        segs += [tone(0.5, 2400, 900, 'sine', vib=11), gap(0.05), tone(0.12, 900, 700, 'fm'), gap(0.03), tone(0.3, 1000, 600, 'sine', vib=7)]
    elif kind == 'alerte':
        for i in range(8): segs += [tone(0.07, 2600 if i % 2 else 1700, 2600 if i % 2 else 1700, 'sq'), gap(0.015)]
    else:
        for i in range(16):
            d = r.uniform(0.04, 0.14); a = r.uniform(900, 3200); b = a * r.uniform(0.6, 1.7)
            segs += [tone(d, a, b, r.choice(['sine', 'fm', 'sine', 'sq']), vib=r.choice([0, 0, 14])), gap(r.uniform(0.005, 0.05))]
    x = np.concatenate(segs)
    return reverb(x, 0.5, 0.15)

def vaisseau(kind):
    if kind in ('passage', 'rapide'):
        d = 2.8 if kind == 'passage' else 1.5
        t = t_(d); c = d * 0.45
        bell = 1 / (1 + ((t - c) / (d * 0.12)) ** 2)
        base = 70 if kind == 'passage' else 140
        dop = 1 + 0.25 * np.tanh((c - t) / (d * 0.08))               # plus aigu en approche, plus grave en s'éloignant
        ph = 2 * np.pi * np.cumsum(base * dop) / SR
        eng = sum(np.sin(k * ph) / k for k in range(1, 9))
        whine = np.sin(2 * np.pi * np.cumsum(base * 14 * dop) / SR) * 0.15
        roar = bandnoise(len(t), 60, 6000, seed=41 if kind == 'passage' else 42)
        x = (0.7 * lowpass(eng, 900) + whine + 0.8 * roar * (0.3 + 0.7 * bell)) * bell
    elif kind == 'vrombissement':
        t = t_(4.0); f = 41
        ph = 2 * np.pi * f * t
        x = sum(np.sin(k * ph + k) / k ** 0.8 for k in range(1, 14)) * (0.75 + 0.25 * np.sin(2 * np.pi * 3.1 * t))
        x = lowpass(x, 500) + 0.35 * bandnoise(len(t), 30, 400, seed=43)
        x *= np.minimum(1, np.minimum(t / 0.3, (4.0 - t) / 0.4))
    elif kind == 'hyper':
        t = t_(3.2); up = np.clip(t / 1.6, 0, 1)
        f = 120 * 2 ** (4.5 * up ** 2)
        whine = np.sin(2 * np.pi * np.cumsum(f) / SR) * (up ** 1.5) * (t < 1.62)
        swell = bandnoise(len(t), 200, 8000, seed=44) * up ** 2.5 * (t < 1.62)
        tt = np.clip(t - 1.6, 0, None); on = t >= 1.6
        boom, _ = chirp(tt, 160, 30, 0.2)
        whoosh = bandnoise(len(t), 80, 5000, seed=45) * env_exp(tt, 0.5) * on
        x = 0.5 * whine + 0.5 * swell + (1.2 * boom * env_exp(tt, 0.6) + 0.8 * whoosh) * on
    else:  # explosion
        t = t_(3.0)
        x = bandnoise(len(t), 30, 7000, seed=46) * env_exp(t, 0.5) * np.minimum(1, t / 0.004)
        x = 0.5 * x + 0.8 * lowpass(bandnoise(len(t), 20, 300, seed=47), 200) * env_exp(t, 0.9)
        boom, _ = chirp(t, 90, 28, 0.3); x += 1.0 * boom * env_exp(t, 0.8)
        crackle = bandnoise(len(t), 2000, 8000, seed=48) * (rng.random(len(t)) > 0.995) * env_exp(t, 1.0) * 6
        x += crackle
    return reverb(x, 1.6, 0.2)

def console(m):
    t = t_(0.4); f = mtof(m)
    ph = 2 * np.pi * f * t
    x = (np.sign(np.sin(ph)) * 0.25 + np.sin(ph) * 0.7 + 0.2 * np.sin(3 * ph)) * env_exp(t, 0.09) * np.minimum(1, t / 0.002)
    return lowpass(x, 6000)

if __name__ == '__main__':
    from multiprocessing import Pool
    jobs = []
    # Horreur
    for i, k in enumerate(['normal', 'fort', 'etouffe', 'rapide']): write(coeur(k), 'pk_coeur', 60 + i, peak=0.9)
    man('pk_coeur', range(60, 64), 1.1, decay=True, fixed=True, hit=True)
    keys = list(range(24, 61, 3))
    with Pool(8) as p: res = p.map(bourdon, keys)
    for k, x in zip(keys, res): write(x, 'pk_bourdon', k, peak=0.6, fade=0.2)
    man('pk_bourdon', keys, DUR_LOOP, decay=False)
    keys = list(range(48, 89, 4))
    with Pool(8) as p: res = p.map(vent, keys)
    for k, x in zip(keys, res): write(x, 'pk_vent', k, peak=0.6, fade=0.2)
    man('pk_vent', keys, DUR_LOOP, decay=False)
    keys = list(range(60, 97, 3))
    for k in keys: write(boite(k), 'pk_boite', k, peak=0.6, fade=0.3)
    man('pk_boite', keys, 3.2, decay=True)
    # sons inversés (VCSL, CC0)
    cym = VCSL + 'Idiophones/Struck Idiophones/Suspended Cymbal 1/'
    gong = VCSL + 'Idiophones/Struck Idiophones/Gong 1/'
    inv = [reversed_sample(cym + 'susCymb1_hit_f1.wav', 2.2), reversed_sample(cym + 'susCymb1_hit_f1.wav', 4.5),
           reversed_sample(gong + 'gong_fff.wav', 4.0), load(cym + 'susCymb1_bow_13.wav')[:int(7.5 * SR)]]
    for i, x in enumerate(inv): write(x, 'pk_inverse', 60 + i, peak=0.85, fade=0.02 if i < 3 else 0.6)
    man('pk_inverse', range(60, 64), 7.5, decay=True, fixed=True, hit=True)
    pdir = VCSL + 'Chordophones/Zithers/Grand Piano, Steinway B/NoSus/'
    PCN = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
    keys = []
    for k in range(36, 89, 4):
        f = pdir + f'JHPiano_NoSus_Close_{PCN[k % 12]}{k // 12 - 1}_vl4_rr1.wav'
        if not os.path.exists(f): continue
        write(reversed_sample(f, 1.8), 'pk_pinverse', k, peak=0.7, fade=0.01); keys.append(k)
    man('pk_pinverse', keys, 1.85, decay=True)
    # Space opéra
    for i, k in enumerate(['allumage', 'bourdon', 'mouv', 'mouv2', 'choc', 'extinction']): write(epee(k), 'pk_epee', 60 + i, peak=0.8, fade=0.08)
    man('pk_epee', range(60, 66), 4.0, decay=True, fixed=True, hit=True)
    for i, k in enumerate(['tir', 'tir2', 'rafale', 'canon', 'ricochet']): write(laser(k), 'pk_laser', 60 + i, peak=0.8, fade=0.2)
    man('pk_laser', range(60, 65), 2.0, decay=True, fixed=True, hit=True)
    for i, k in enumerate(['joyeux', 'question', 'inquiet', 'alerte', 'bavard']): write(robot(k), 'pk_robot', 60 + i, peak=0.7, fade=0.1)
    man('pk_robot', range(60, 65), 2.0, decay=True, fixed=True, hit=True)
    for i, k in enumerate(['passage', 'rapide', 'vrombissement', 'hyper', 'explosion']): write(vaisseau(k), 'pk_vaisseau', 60 + i, peak=0.85, fade=0.3)
    man('pk_vaisseau', range(60, 65), 4.5, decay=True, fixed=True, hit=True)
    keys = list(range(60, 97, 4))
    for k in keys: write(console(k), 'pk_console', k, peak=0.6, fade=0.02)
    man('pk_console', keys, 0.4, decay=True)
    keys = list(range(36, 85, 4))
    with Pool(8) as p: res = p.map(nappe, keys)
    for k, x in zip(keys, res): write(x, 'pk_nappe', k, peak=0.6, fade=0.2)
    man('pk_nappe', keys, DUR_LOOP, decay=False)
    path = f'{OUT}/manifest_new.json'
    old = json.load(open(path)) if os.path.exists(path) else {}
    old.update(MAN)
    json.dump(old, open(path, 'w'), separators=(',', ':'))
    print(len(MAN), 'jeux synthétisés :', ', '.join(MAN))


