"""Fotos del catálogo inventado: separa los objetos de las fotos propias de public/categorias y public/familias.
Uso: python fotos.py <carpeta de salida>   (necesita pillow, numpy y scipy)"""
import sys, pathlib
import numpy as np
from PIL import Image
from scipy import ndimage

AQUI = pathlib.Path(__file__).resolve().parents[3] / 'public'
SAL = pathlib.Path(sys.argv[1]); SAL.mkdir(parents=True, exist_ok=True)
C, F = 'categorias/', 'familias/'
# nombre: (foto, caja x0 y0 x1 y1 en 400x400 donde cae el centro de cada pieza; None = la foto completa)
R = {
 'broca': (C+'accesorios-para-herramienta-electrica', (0,0,215,400)), 'sierra-copa': (C+'accesorios-para-herramienta-electrica', (215,0,400,400)),
 'codo-pvc': (C+'accesorios-pvc', (0,0,214,400)), 'tee-pvc': (C+'accesorios-pvc', (214,0,400,400)),
 'candado': (C+'cerraduras-y-seguridad', (0,0,252,400)), 'llave-virgen': (C+'cerraduras-y-seguridad', (252,0,400,400)),
 'cinta': (C+'cintas', None), 'disco': (C+'discos-y-abrasivos', None),
 'interruptor': (C+'electrico', (0,0,126,400)), 'toma': (C+'electrico', (250,0,400,400)),
 'cabuya': (C+'empaque-y-amarre', (0,0,250,400)), 'amarra': (C+'empaque-y-amarre', (250,0,400,400)),
 'rodachin': (C+'herrajes', (0,0,400,250)), 
 'flexometro': (C+'herramientas-de-medicion', (0,0,400,215)), 'nivel': (C+'herramientas-de-medicion', (0,215,400,400)),
 'cautin': (C+'herramientas-electricas', (0,0,215,400)), 'taladro': (C+'herramientas-electricas', (215,0,400,400)),
 'alicate': (C+'herramientas-manuales', (0,0,400,160)), 'destornillador': (C+'herramientas-manuales', (0,160,400,232)), 'espatula': (C+'herramientas-manuales', (0,232,400,400)),
 'bombillo': (C+'iluminacion', (0,0,175,400)), 'panel-led': (C+'iluminacion', (175,0,400,400)),
 'llave-mixta': (C+'llaves-y-copas', (0,0,400,150)), 'copa': (C+'llaves-y-copas', (0,290,250,400)),
 'silicona': (C+'pegantes-y-selladores', (0,0,170,400)), 'pegante': (C+'pegantes-y-selladores', (170,0,400,400)),
 'pintura': (C+'pinturas-y-acabados', None), 'codo-galvanizado': (C+'plomeria', (0,0,200,200)), 'tee-galvanizada': (C+'plomeria', (200,0,400,200)),
 'niple': (C+'plomeria', (0,200,175,400)), 'abrazadera': (C+'plomeria', (175,200,400,400)), 'guantes': (C+'seguridad-industrial', None),
 'tornillo': (C+'tornilleria-y-fijacion', (0,0,270,240)),
 'tubo': (C+'tuberia-y-conduit', None), 'rejilla': (C+'sanitarios-y-griferia', (0,0,215,400)),
 'balde': (C+'tanques-y-recipientes', None), 'malla': (C+'cerramientos', None), 'alambre': (F+'estano-para-soldar', None), 'tablero': (F+'tablero-para-tacos', None),
 'llave-lavaplatos': (F+'llave-cuello-de-ganso', None), 'conector-rj45': (F+'conector-rj45', None), 'limpiador-pvc': (F+'limpiador-pvc', None),
 'lubricante': (F+'silicona-spray', None), 'regleta': (F+'regleta-de-conexion', None), 'trancapuerta': (F+'trancapuerta', None),
}
def abrir(r):
    im = Image.open(AQUI / f'{r}.webp').convert('RGBA'); f = Image.new('RGBA', im.size, 'white'); f.alpha_composite(im)
    return f.convert('RGB').resize((800, 800), Image.LANCZOS)
def guardar(n, im):
    im.save(SAL / f'{n}.webp', quality=90)
for n, (r, caja) in R.items():
    im = abrir(r); a = np.asarray(im).copy()
    if not caja:  # quita rayas sueltas del borde
        et, k = ndimage.label(a.min(axis=2) < 246)
        chicas = np.isin(et, 1 + np.where(np.bincount(et.ravel(), minlength=k + 1)[1:] < 900)[0]); a[ndimage.binary_dilation(chicas, iterations=2)] = 255; im = Image.fromarray(a)
    else:
        m = ndimage.binary_opening(a.min(axis=2) < 246, iterations=1)
        et, k = ndimage.label(m); sirve = np.zeros_like(m)
        for i, (cy, cx) in enumerate(ndimage.center_of_mass(m, et, range(1, k + 1)), 1):
            if caja[0]*2 <= cx < caja[2]*2 and caja[1]*2 <= cy < caja[3]*2 and (et == i).sum() > 400: sirve |= et == i
        suave = ndimage.binary_dilation(sirve, iterations=3)
        a[~suave] = 255
        ys, xs = np.where(sirve)
        if not len(ys): print('VACÍA', n); continue
        im = Image.fromarray(a).crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
        lado = int(max(im.size) * 1.12); f = Image.new('RGB', (lado, lado), 'white'); f.paste(im, ((lado - im.width)//2, (lado - im.height)//2)); im = f
    guardar(n, im.resize((640, 640), Image.LANCZOS))
# Cable eléctrico: el carrete con el alambre teñido del color del aislante
base = np.asarray(abrir(F+'estano-para-soldar')).astype(float)
yy, xx = np.mgrid[0:800, 0:800]
f = ((xx - 400) / 268) ** 2
alambre = (np.abs(xx - 399) < 268) & (yy > 266 - 50 * f) & (yy < 650 - 80 * f)
cola = np.array([(668, 455), (664, 505), (640, 555), (600, 602), (540, 645), (470, 690), (400, 725), (300, 757), (214, 774)], float)
for (x0, y0), (x1, y1) in zip(cola, cola[1:]):  # la punta suelta del alambre
    t = np.clip(((xx - x0) * (x1 - x0) + (yy - y0) * (y1 - y0)) / ((x1 - x0) ** 2 + (y1 - y0) ** 2), 0, 1)
    alambre |= np.hypot(xx - x0 - t * (x1 - x0), yy - y0 - t * (y1 - y0)) < 13
alambre &= base.min(axis=2) < 246
alambre = ndimage.gaussian_filter(alambre.astype(float), 1.2)[..., None]
for n, color in {'rojo': (214,38,30), 'azul': (28,84,190), 'verde': (24,140,66), 'negro': (52,52,56), 'blanco': (226,226,222)}.items():
    luz = base.mean(axis=2, keepdims=True) / 175
    t = np.clip(luz * np.array(color), 0, 255)
    guardar('cable-' + n, Image.fromarray((base*(1-alambre) + t*alambre).astype('uint8')).resize((640, 640), Image.LANCZOS))
