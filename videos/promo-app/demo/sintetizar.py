# Convierte frases en voz con Piper (gratis y sin conexión). Lo llama demo/narrar.mjs con la lista en un JSON:
#   python demo/sintetizar.py <modelo.onnx> <lista.json>
# lista.json = [{"archivo": "ruta.wav", "texto": "..."}]. Carga la voz una sola vez y escribe un WAV mono por frase.
import json
import sys
import wave

from piper import PiperVoice, SynthesisConfig

modelo, lista = sys.argv[1], sys.argv[2]
voz = PiperVoice.load(modelo)
# Un poco más lento que lo normal para que se entienda bien, con una pausa corta entre oraciones
config = SynthesisConfig(length_scale=1.06, sentence_silence=0.22)
frases = json.load(open(lista, encoding="utf-8"))
for i, f in enumerate(frases, 1):
    with wave.open(f["archivo"], "wb") as w:
        voz.synthesize_wav(f["texto"], w, syn_config=config)
    print(f"{i}/{len(frases)} {f['archivo']}", flush=True)
