"""Pista de sonido: python audio.py <pista.json> <salida.wav>. pista = {dur, voces:[[t, wav]], toques:[t]}"""
import sys, json
import numpy as np, soundfile as sf
p = json.load(open(sys.argv[1])); SR = 48000
x = np.zeros(int((p['dur'] + .2) * SR), np.float32)
def poner(a, t, g=1.):
    i = int(t * SR); a = a[:max(0, len(x) - i)]; x[i:i + len(a)] += a * g
for t, f in p['voces']:
    a, sr = sf.read(f, dtype='float32'); n = int(len(a) * SR / sr)
    poner(np.interp(np.arange(n) * sr / SR, np.arange(len(a)), a).astype(np.float32), t)
n = int(.045 * SR); e = np.arange(n) / SR
clic = (np.sin(2 * np.pi * 950 * e) * np.exp(-e * 120) + .4 * np.sin(2 * np.pi * 2100 * e) * np.exp(-e * 220)).astype(np.float32)
for t in p['toques']: poner(clic, t, .075)
sf.write(sys.argv[2], x, SR)
