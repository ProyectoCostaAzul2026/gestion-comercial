# Videos tutoriales del sistema

Videos verticales, uno por tema, grabados sobre la app real en vista de celular y narrados. Cada parte dice si la puede
hacer todo el equipo o solo un administrador. No usan la base real: corren sobre una base local con datos inventados.

## Carpetas

- `guiones/`: un archivo por video. Cada paso tiene la frase (`voz`) y lo que se hace en la pantalla mientras se dice.
- `herramientas/`: `grabar.js` (voz, acciones y captura), `componer.js` (encabezado, subtítulos, portadas y sonido),
  `voz.py`, `audio.py`, `texto.js` (pronunciación y corte de subtítulos) y `revisar-voz.py` (escucha la voz y muestra
  lo que no suena como el guion).
- `base/`: la base local. `armar-esquema.py` arma el SQL del esquema desde el catálogo de PostgreSQL, `local.sql` pone lo que
  en la nube trae Supabase, `sembrar.py` la llena pasando por las mismas funciones del sistema y `pasarela.js` hace de
  Supabase (sesión, archivos y REST con PostgREST).

## Producir un video

Con PostgreSQL, PostgREST, `pasarela.js` y `next start` corriendo, y las variables `TRABAJO` (carpeta de trabajo),
`VOZ_PYTHON` (Python con `kokoro_onnx`) y `VOZ_MODELO` (carpeta con `model.onnx` y `voces.npz`):

```bash
ENSAYO=1 node herramientas/grabar.js guiones/02-registrar-una-venta.js
```

```bash
node herramientas/grabar.js guiones/02-registrar-una-venta.js
```

```bash
node herramientas/componer.js "$TRABAJO/02-registrar-una-venta" salida.mp4
```

El ensayo corre solo las acciones, sin voz ni grabación, y deja una foto por paso. La base se restaura antes de cada
grabación, porque los videos registran ventas de verdad.

## Índice

`python3 herramientas/indice.py indice.html carpeta-de-videos` arma la lista de qué video ver para cada tarea, con el minuto de
cada parte (los toma de los MP4). Se imprime a PDF desde el navegador.

## Mapa del local

Con un tercer argumento, `sembrar.py` carga el mapa del negocio (`mapa-real.sql` y `mapa-lugares.json`) para que en los videos
se vea como en la app. Esos archivos, las grabaciones y los videos no van en el repositorio, que es público.
