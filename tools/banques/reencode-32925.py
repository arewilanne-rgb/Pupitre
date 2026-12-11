#!/usr/bin/env python3
"""3.29.25 : réencodage des jeux intégrés VSCO 2 CE (vs_*) et VCSL (vc_*) depuis leurs WAV originaux (CC0).

Les sons intégrés de ces deux bibliothèques étaient en Ogg Opus mono 40 kb/s. Pour chaque fichier intégré
samples/<jeu>/<note>.ogg, ce script retrouve la prise d'origine par son contenu (empreinte spectrale puis
corrélation de la forme d'onde), avec son point de départ exact et son gain, puis réencode le même extrait
(même début, même durée, même niveau) depuis l'original : stéréo quand la prise l'est, Opus 96 kb/s (mono : 64 kb/s).
Les métadonnées du manifeste (niveaux, justesse, timbre mesurés) restent valables : même prise, même extrait.
Un fichier dont la prise n'est pas retrouvée avec certitude est gardé tel quel et listé dans le rapport.

Usage : python3 tools/banques/reencode-32925.py --vsco <VSCO-2-CE> --vcsl <VCSL> --samples app/src/main/assets/www/samples
        [--out build/reencode-32925] [--jobs 2] [--only vs_vla_sus,...] [--apply]
Sans --apply, les fichiers sont écrits dans --out ; avec --apply, ils remplacent ceux de --samples.
"""
import argparse, json, os, subprocess, sys, hashlib, time
from pathlib import Path
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from scipy import signal

SR = 16000
N_FFT, HOP, BANDS, FRAMES = 512, 256, 40, 170


def decode(path, sr=SR, seconds=None, channels=1, start=0.0):
    cmd = ['ffmpeg', '-v', 'error', '-nostdin']
    if start: cmd += ['-ss', f'{start:.6f}']
    cmd += ['-i', str(path)]
    if seconds: cmd += ['-t', f'{seconds:.6f}']
    cmd += ['-f', 'f32le', '-acodec', 'pcm_f32le', '-ar', str(sr), '-ac', str(channels), '-']
    raw = subprocess.run(cmd, capture_output=True, check=True).stdout
    x = np.frombuffer(raw, dtype='<f4').copy()
    return x.reshape(-1, channels) if channels > 1 else x


def probe(path):
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=channels,sample_rate,duration', '-of', 'json', str(path)], capture_output=True, check=True).stdout
    s = json.loads(out)['streams'][0]
    return int(s['channels']), int(s['sample_rate']), float(s.get('duration') or 0)


_fb = None
def filterbank():
    global _fb
    if _fb is None:
        freqs = np.fft.rfftfreq(N_FFT, 1 / SR)
        edges = np.geomspace(50, 7000, BANDS + 2)
        fb = np.zeros((BANDS, len(freqs)), dtype=np.float32)
        for b in range(BANDS):
            lo, mid, hi = edges[b], edges[b + 1], edges[b + 2]
            up = (freqs - lo) / (mid - lo); down = (hi - freqs) / (hi - mid)
            fb[b] = np.clip(np.minimum(up, down), 0, None)
        _fb = fb
    return _fb


def features(x):
    x = x[:HOP * (FRAMES + 1) + N_FFT]
    if len(x) < N_FFT: x = np.pad(x, (0, N_FFT - len(x)))
    _, _, Z = signal.stft(x, nperseg=N_FFT, noverlap=N_FFT - HOP, boundary=None, padded=True)
    P = (np.abs(Z) ** 2).astype(np.float32)
    E = filterbank() @ P
    F = np.log(E + 1e-9).T  # frames × bands
    F = F[:FRAMES]
    if len(F) < FRAMES: F = np.pad(F, ((0, FRAMES - len(F)), (0, 0)), constant_values=np.log(1e-9))
    return F


def source_entry(path):
    try:
        ch, sr, dur = probe(path)
        y = decode(path, SR, seconds=4.0, channels=2 if ch >= 2 else 1)
        mono = y.mean(axis=1) if y.ndim == 2 else y
        return {'path': str(path), 'channels': ch, 'rate': sr, 'duration': dur, 'feat': features(mono).astype(np.float16)}
    except Exception as e:
        return {'path': str(path), 'error': str(e)}


def index_sources(roots, cache, jobs):
    files = sorted(str(p) for r in roots for p in Path(r).rglob('*') if p.suffix.lower() in ('.wav', '.flac', '.aif', '.aiff'))
    if cache.exists():
        data = np.load(cache, allow_pickle=True)
        if list(data['paths']) == files:
            meta = json.loads(str(data['meta'])); feats = data['feats']  # lu une seule fois (chaque accès relit l'archive)
            return [dict(m, feat=feats[i]) for i, m in enumerate(meta)]
    with ProcessPoolExecutor(jobs) as ex:
        entries = list(ex.map(source_entry, files, chunksize=16))
    ok = [e for e in entries if 'feat' in e]
    np.savez_compressed(cache, paths=np.array(files), feats=np.stack([e['feat'] for e in ok]), meta=json.dumps([{k: v for k, v in e.items() if k != 'feat'} for e in ok]))
    if len(ok) != len(files):
        # le cache n'est valable que si chaque fichier a pu être lu ; on le réécrit avec la liste lue
        np.savez_compressed(cache, paths=np.array([e['path'] for e in ok]), feats=np.stack([e['feat'] for e in ok]), meta=json.dumps([{k: v for k, v in e.items() if k != 'feat'} for e in ok]))
    return ok


def best_lag(old, src, max_lag):
    """Corrélation normalisée de `old` (extrait) dans `src` ; renvoie (corrélation, décalage en échantillons de src)."""
    n = min(len(old), int(2.2 * SR))
    a = old[:n].astype(np.float64)
    if np.sqrt(np.mean(a ** 2)) < 1e-5: return 0.0, 0
    b = src[:n + max_lag].astype(np.float64)
    if len(b) < n: b = np.pad(b, (0, n - len(b)))
    c = signal.correlate(b, a, mode='valid', method='fft')
    # énergie glissante de b pour normaliser
    e = np.convolve(b * b, np.ones(n), mode='valid')
    k = min(len(c), len(e))
    norm = c[:k] / (np.sqrt(np.maximum(e[:k], 1e-12)) * np.sqrt(np.sum(a * a)))
    i = int(np.argmax(norm))
    return float(norm[i]), i


def match_one(args):
    old_path, cand_paths = args
    old = decode(old_path, SR)
    best = None
    span = min(len(old) / SR, 2.2) + 1.6  # extrait comparé (2,2 s au plus) et décalage cherché (1,5 s au plus)
    for p in cand_paths:
        try:
            ch, sr, dur = probe(p)
            y = decode(p, SR, seconds=min(dur, span) if dur else span, channels=2 if ch >= 2 else 1)
        except Exception:
            continue
        variants = {'mid': y.mean(axis=1)} if y.ndim == 2 else {'mono': y}
        if y.ndim == 2:
            variants['left'] = y[:, 0]; variants['right'] = y[:, 1]
        for vname, sig in variants.items():
            corr, lag = best_lag(old, sig, int(1.5 * SR))
            if best is None or corr > best['corr']:
                n = min(len(old), len(sig) - lag)
                seg = sig[lag:lag + n].astype(np.float64)
                gain = float(np.dot(old[:n], seg) / max(np.dot(seg, seg), 1e-12))
                best = {'source': p, 'corr': corr, 'lag': lag / SR, 'gain': gain, 'downmix': vname, 'channels': ch, 'rate': sr, 'oldSeconds': len(old) / SR}
    return old_path, best


def encode(best, out_path, old_seconds):
    """Même extrait que le fichier intégré (début, durée, niveau), depuis l'original, en Opus 48 kHz."""
    y = decode(best['source'], 48000, seconds=old_seconds + 0.05, channels=2 if best['channels'] >= 2 else 1, start=max(0.0, best['lag']))
    if y.ndim == 1: y = y[:, None]
    # Stéréo dès que la prise l'est. Une voix mono passe par le panoramique de la piste (loi à puissance constante : −3 dB
    # par canal au centre) ; une voix stéréo le traverse sans perte : −3 dB ici pour garder exactement le même volume.
    k = best['gain'] * (0.70710678 if y.shape[1] == 2 else 1.0)
    n = int(round(old_seconds * 48000)); y = y[:n] * k
    # fondu final (30 ms) ; fondu d'entrée de 1 ms seulement si l'extrait commence en plein signal
    f = min(len(y), int(0.03 * 48000)); y[-f:] *= np.linspace(1, 0, f)[:, None]
    if np.max(np.abs(y[:16])) > 1e-3: g = min(len(y), 48); y[:g] *= np.linspace(0, 1, g)[:, None]
    peak = float(np.max(np.abs(y))) if len(y) else 0
    scale = 0.98 / peak if peak > 0.98 else 1.0
    y = (y * scale).astype('<f4')
    out_path.parent.mkdir(parents=True, exist_ok=True)
    rate = '96k' if y.shape[1] == 2 else '64k'
    subprocess.run(['ffmpeg', '-v', 'error', '-nostdin', '-y', '-f', 'f32le', '-ar', '48000', '-ac', str(y.shape[1]), '-i', '-',
                    '-c:a', 'libopus', '-b:a', rate, '-vbr', 'on', '-application', 'audio', '-map_metadata', '-1', str(out_path)],
                   input=y.tobytes(), check=True)
    return {'channels': int(y.shape[1]), 'bitrate': rate, 'scale': scale, 'peak': peak}


def process_one(args):
    """Prise retrouvée puis extrait réencodé (fil de travail) ; renvoie la ligne du rapport."""
    old_path, cands, samples, out, apply_, min_corr = args
    f = Path(old_path); rel = f.relative_to(samples).as_posix(); before = f.stat().st_size
    _, m = match_one((old_path, cands))
    if not m or m['corr'] < min_corr:
        return {'file': rel, 'kept': True, 'corr': round(m['corr'], 3) if m else None, 'bytes': [before, before]}
    target = (Path(samples) / rel) if apply_ else (Path(out) / 'samples' / rel)
    tmp = Path(out) / 'tmp' / rel
    info = encode(m, tmp, m['oldSeconds'])
    target.parent.mkdir(parents=True, exist_ok=True); tmp.replace(target)
    return {'file': rel, 'source': m['source'], 'corr': round(m['corr'], 4), 'offset': round(m['lag'], 4),
            'gainDb': round(20 * np.log10(max(abs(m['gain']), 1e-9)), 2), 'downmix': m['downmix'], **info, 'bytes': [before, target.stat().st_size]}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--vsco', required=True); ap.add_argument('--vcsl', required=True); ap.add_argument('--samples', required=True)
    ap.add_argument('--out', default='build/reencode-32925'); ap.add_argument('--jobs', type=int, default=os.cpu_count() or 2)
    ap.add_argument('--only', default=''); ap.add_argument('--apply', action='store_true'); ap.add_argument('--min-corr', type=float, default=0.6)
    ap.add_argument('--budget', type=float, default=0, help='secondes ; le travail reprend au prochain lancement (fichiers déjà faits sautés)')
    a = ap.parse_args()
    out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    samples = Path(a.samples); t0 = time.time()
    src = index_sources([Path(a.vsco), Path(a.vcsl)], out / 'source-index.npz', a.jobs)
    print(f'{len(src)} prises originales indexées ({time.time() - t0:.0f} s)', flush=True)
    F = np.stack([e['feat'].astype(np.float32).ravel() for e in src])
    F = F - F.mean(axis=1, keepdims=True); F /= np.linalg.norm(F, axis=1, keepdims=True) + 1e-9
    only = set(x for x in a.only.split(',') if x)
    sets = sorted(d.name for d in samples.iterdir() if d.is_dir() and (d.name.startswith('vs_') or d.name.startswith('vc_')) and (not only or d.name in only or d.name.removesuffix('__p') in only))
    olds = [f for s in sets for f in sorted((samples / s).glob('*.ogg'))]
    recfile = out / 'records.jsonl'
    done = {}
    if recfile.exists():
        for line in recfile.read_text().splitlines():
            if line.strip(): r = json.loads(line); done[r['file']] = r
    todo = [f for f in olds if f.relative_to(samples).as_posix() not in done]
    print(f'{len(sets)} jeux, {len(olds)} fichiers intégrés, {len(todo)} à faire', flush=True)
    with ProcessPoolExecutor(a.jobs) as ex, recfile.open('a') as rec:
        for b in range(0, len(todo), 24):
            if a.budget and time.time() - t0 > a.budget:
                print('budget atteint : relancer pour continuer', flush=True); sys.exit(3)
            jobs = []
            for f in todo[b:b + 24]:
                q = features(decode(f, SR)); best = []
                for shift in range(0, 41, 2):
                    qq = np.full_like(q, np.log(1e-9)); qq[shift:] = q[:FRAMES - shift]
                    v = qq.ravel(); v = v - v.mean(); v /= np.linalg.norm(v) + 1e-9
                    best.append(F @ v)
                top = np.argsort(-np.max(np.stack(best), axis=0))[:5]
                jobs.append((str(f), [src[i]['path'] for i in top], str(samples), str(out), a.apply, a.min_corr))
            for r in ex.map(process_one, jobs):
                rec.write(json.dumps(r, ensure_ascii=False) + '\n'); rec.flush(); done[r['file']] = r
            print(f'{len(done)}/{len(olds)}', flush=True)
    rows = [done[f.relative_to(samples).as_posix()] for f in olds]
    report = {'version': '3.29.25', 'files': len(rows), 'replaced': sum(1 for r in rows if not r.get('kept')),
              'kept': [r for r in rows if r.get('kept')], 'bytesBefore': sum(r['bytes'][0] for r in rows), 'bytesAfter': sum(r['bytes'][1] for r in rows),
              'corrMin': min((r['corr'] for r in rows if not r.get('kept')), default=None), 'stereo': sum(1 for r in rows if r.get('channels') == 2), 'rows': rows}
    for r in rows:
        if r.get('source'): r['source'] = os.path.relpath(r['source'], Path(a.vsco).parent)
    (out / 'report.json').write_text(json.dumps(report, indent=1, ensure_ascii=False))
    print(json.dumps({k: v for k, v in report.items() if k != 'rows'}, ensure_ascii=False)[:2000])


if __name__ == '__main__':
    main()


