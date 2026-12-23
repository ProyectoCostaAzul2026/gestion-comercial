"""Escucha cada frase con un transcriptor y muestra las que no suenan como el guion: python revisar-voz.py <frases.json> <carpeta de audios>"""
import sys, json, re, unicodedata, difflib
import numpy as np, soundfile as sf
from faster_whisper import WhisperModel
def audio(f):
    a, sr = sf.read(f, dtype='float32'); n = int(len(a) * 16000 / sr); return np.interp(np.arange(n) * sr / 16000, np.arange(len(a)), a).astype(np.float32)
def limpio(s): return re.sub(r'[^a-z0-9ñ ]', '', ''.join(c for c in unicodedata.normalize('NFD', s.lower().replace('ñ', '~')) if unicodedata.category(c) != 'Mn').replace('~', 'ñ')).split()
m = WhisperModel('small', device='cpu', compute_type='int8', cpu_threads=4)
for f in json.load(open(sys.argv[1])):
    t = ' '.join(s.text for s in m.transcribe(audio(f"{sys.argv[2]}/{f['id']}.wav"), language='es', beam_size=1)[0])
    a, b = limpio(f['texto']), limpio(t); d = [(' '.join(a[i:j]), ' '.join(b[k:l])) for o, i, j, k, l in difflib.SequenceMatcher(None, a, b, False).get_opcodes() if o != 'equal']
    if d: print(d)
