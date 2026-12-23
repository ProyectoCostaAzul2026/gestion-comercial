"""Sintetiza las frases que falten. Uso: python voz.py <carpeta del modelo> <frases.json> <carpeta de audios>
frases.json: [{"id": "...", "texto": "..."}]. El id sale del texto, así una frase que no cambió no se vuelve a hacer."""
import sys, json, pathlib
import numpy as np, soundfile as sf
modelo, frases, salida = sys.argv[1], json.load(open(sys.argv[2])), pathlib.Path(sys.argv[3])
salida.mkdir(parents=True, exist_ok=True)
faltan = [f for f in frases if not (salida / f"{f['id']}.wav").exists()]
if faltan:
    from kokoro_onnx import Kokoro
    k = Kokoro(f'{modelo}/model.onnx', f'{modelo}/voces.npz')
    for f in faltan:
        a, sr = k.create(f['texto'], voice='em_alex', speed=.97, lang='es-419')
        # Sin silencio al principio ni al final: las pausas las pone el video
        fuerte = np.where(np.abs(a) > .012)[0]; a = a[max(0, fuerte[0] - int(.03 * sr)):fuerte[-1] + int(.12 * sr)]
        sf.write(salida / f"{f['id']}.wav", a, sr)
dur = {f['id']: round(sf.info(salida / f"{f['id']}.wav").duration, 3) for f in frases}
json.dump(dur, open(pathlib.Path(sys.argv[2]).with_name('duraciones.json'), 'w')); print(len(faltan), 'frases nuevas,', round(sum(dur.values())), 's de voz')
