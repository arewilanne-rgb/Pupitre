#!/usr/bin/env python3
"""3.29.25 : salle de concert mesurée pour la scène orchestrale (MAIR, University of Huddersfield, CC BY 4.0).

Source : réponses impulsionnelles du couple ORTF (micros M01 gauche, M02 droite) de la bibliothèque MAIR, St Paul's
Hall, Huddersfield (RT60 ≈ 2,1 s), pour 13 haut-parleurs posés sur la scène. Positions déduites des réponses (arrivée
du son direct et différence gauche/droite) : S01 au centre du premier rang (scène), S11 et S12 au centre du second
rang (estrade, ≈ 2,4 m plus loin).

Fichiers produits (48 kHz, FLAC 24 bits, dans www/halls/stpauls/) :
  zone0.flac  premier rang (cordes)     : premières réflexions seules, de 2,5 à 120 ms après le son direct
  zone1.flac  second rang, S11 (bois)   : idem
  zone2.flac  second rang, S12 (cuivres, percussions) : idem
  room.flac   salle entière depuis S01, sans le son direct (2,5 ms → 3 s), pour la salle partagée
  hall.json   gains (la réponse × gain = niveau réel des réflexions par rapport au son direct), sources et attribution
Le son direct est retiré : c'est l'instrument lui-même, déjà présent sur la piste.

Usage : python3 tools/banques/mair-32925.py <MAIR-Library-and-Renderer> app/src/main/assets/www/halls/stpauls
"""
import json, subprocess, sys
from pathlib import Path
import numpy as np

ROOT, OUT = Path(sys.argv[1]), Path(sys.argv[2])
ORTF = ROOT / 'MainArrays' / '2ch_ORTF'
SR = 48000


def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-af', 'aresample=48000:resampler=soxr:precision=28', '-f', 'f32le', '-ac', '1', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, '<f4').astype(np.float64)


def pair(s):
    L, R = load(ORTF / f'Main_ORTF_M01_S{s:02d}_FL.wav'), load(ORTF / f'Main_ORTF_M02_S{s:02d}_FR.wav')
    n = min(len(L), len(R))
    return np.stack([L[:n], R[:n]])


def onset(x):
    m = np.abs(x).max(axis=0)
    return int(np.argmax(m > 0.1 * m.max()))


def write(name, y, gain):
    OUT.mkdir(parents=True, exist_ok=True)
    peak = np.abs(y).max()
    data = (y / peak * 0.98).T.astype('<f4')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'flac', '-sample_fmt', 's32', '-compression_level', '8', str(OUT / name)],
                   input=data.tobytes(), check=True)
    return float(gain * peak / 0.98)


def early(s):
    ir = pair(s); o = onset(ir)
    # énergie du son direct (2,5 ms autour de l'arrivée, deux canaux) : référence 1 pour la piste sèche
    direct = np.sqrt(np.sum(ir[:, o - 24:o + 120] ** 2) / 2)
    a, b = o + int(0.0025 * SR), o + int(0.120 * SR)
    y = ir[:, a:b].copy()
    f = int(0.001 * SR); y[:, :f] *= np.linspace(0, 1, f)
    f = int(0.020 * SR); y[:, -f:] *= np.linspace(1, 0, f)
    return y, 1 / direct, o


meta = {'source': 'MAIR Library (Lee & Millns, Applied Psychoacoustics Lab, University of Huddersfield), St Paul\'s Hall, Huddersfield; couple ORTF M01/M02',
        'license': 'CC BY 4.0', 'url': 'https://github.com/APL-Huddersfield/MAIR-Library-and-Renderer',
        'attribution': 'Salle mesurée : MAIR Library, H. Lee et C. Millns, Applied Psychoacoustics Lab, University of Huddersfield (CC BY 4.0). Réponses découpées et rééchantillonnées pour Pupitre.',
        'rt60': 2.1, 'zones': []}
for z, s in enumerate((1, 11, 12)):
    y, g, o = early(s)
    gain = write(f'zone{z}.flac', y, g)
    e = float(np.sqrt(np.sum((y * g) ** 2) / 2))
    meta['zones'].append({'file': f'zone{z}.flac', 'speaker': f'S{s:02d}', 'gain': gain, 'erEnergyDb': round(20 * np.log10(e), 2)})
ir = pair(1); o = onset(ir)
y = ir[:, o + int(0.0025 * SR):].copy()
f = int(0.3 * SR); y[:, -f:] *= np.linspace(1, 0, f) ** 2
meta['room'] = {'file': 'room.flac', 'speaker': 'S01', 'gain': write('room.flac', y, 1.0), 'seconds': round(y.shape[1] / SR, 3)}
(OUT / 'hall.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False))
print(json.dumps(meta, indent=1, ensure_ascii=False))


