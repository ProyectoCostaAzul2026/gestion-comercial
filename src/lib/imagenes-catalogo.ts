// Solo reemplazar las fotos de la edición inicial. Cualquier URL nueva que se asigne
// desde el inventario tiene prioridad sobre estas ilustraciones locales.
const anteriores = new Map([
  ['tornilleria-y-fijacion', 'https://www.sumatec.co/media/catalog/product/i/m/imagen_041160108_37305164.png?optimize=medium&fit=bounds&height=400&width=400&format=jpeg'],
  ['herrajes', 'https://www.sigordistribucionesferreteras.com/wp-content/uploads/2024/08/Proyecto-nuevo-22-768x432.png'],
  ['electrico', 'https://electricosmedellin.com/wp-content/uploads/2025/06/materiales-de-electricidad-1024x576.webp'],
  ['herramientas-manuales', 'https://masterlogistica.es/wp-content/uploads/2021/01/herramientas-manuales.jpg'],
  ['llaves-y-copas', 'https://importadorasuperior.com/wp-content/uploads/2026/08/LMC-300x300.png'],
  ['cerraduras-y-seguridad', 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQGsn1rbEsjh1cF8N9LrGcKz34UEfwDGd5n15BS6msKMHCUsD3MtVPMFA8&s=10'],
  ['sanitarios-y-griferia', 'https://www.depositotrujillo.co/media/catalog/product/cache/a2b3789a6f1ec25764fcb11569b205ac/0/0/0020160776.jpg'],
  ['plomeria', 'https://st3.depositphotos.com/1000144/37652/i/450/depositphotos_376526438-stock-photo-big-set-plumbers-tools-accessories.jpg'],
  ['iluminacion', 'https://easycolombia.vteximg.com.br/arquivos/ids/1109423-400-400/7707692863403-1.jpg?v=639160126196200000'],
  ['accesorios-para-herramienta-electrica', 'https://media.falabella.com/sodimacCO/915568/public'],
  ['accesorios-pvc', 'https://productosmorgan.com.co/wp-content/uploads/2025/08/bode_pvc-1-500x500.png'],
  ['discos-y-abrasivos', 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTlHToaV6AzD0m9ThIhRwP94a_xmSJ7a-YcZB6ZIX2cE2R17saFr_LVxpM&s=10'],
  ['pegantes-y-selladores', 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcS9watgjBOC_dOTH16kQUYHTLNL7CK3HfxD9rj9vWies7RRC3hnIy43r5o&s=10'],
  ['empaque-y-amarre', 'https://media.falabella.com/sodimacCO/671225/public'],
  ['electronica-audio-y-video', 'https://media.falabella.com/sodimacCO/3061809/public'],
  ['pinturas-y-acabados', 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTVqZPq_VlXJ0ETeOi9QSSArWgsUeQZ1p39nzCinhLCnShIWgSIPviCtcyC&s=10'],
  ['cintas', 'https://improtec.net/wp-content/uploads/los-5-tipos-de-cinta-adhesiva-principales.webp'],
  ['seguridad-industrial', 'https://easycolombia.vteximg.com.br/arquivos/ids/215265-400-400/7703147300196-1.jpg?v=638327086182870000'],
  ['herramientas-de-medicion', 'https://importadorasuperior.com/wp-content/uploads/2026/03/FLTR-1-1.png'],
  ['cerramientos', 'https://image.made-in-china.com/365f3j00FNJIDoKqSMGp/Rollos-de-Malla-de-Alambre-Soldada-para-Construcci-n-y-Protecci-n.webp'],
  ['quimicos-y-lubricantes', 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcT07Xfr6zVOKRayNmRAb0aEMfTsOCXWjNrYt2e7gHRaPFudx_2XoKV1ySuE&s=10'],
  ['pisos-y-enchapes', 'https://cdn.prod.website-files.com/6308c8c583503e4e3c12907e/6356e895b1a2782ff51f3aed_Enchape-donde-y-como-instalarlo.jpg'],
  ['jardin-y-agropecuario', 'https://hablemosdeculturas.com/wp-content/uploads/2018/10/herramientas-agricolas-1.jpg'],
  ['gas', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3b/Compressed_gas_cylinders.mapp_and_oxygen.triddle.jpg/500px-Compressed_gas_cylinders.mapp_and_oxygen.triddle.jpg'],
  ['tuberia-y-conduit', 'https://depotmx.com/wp-content/uploads/2019/05/cond.jpg'],
  ['herramientas-electricas', 'https://revistaferreteros.com.ar/wp-content/uploads/2023/09/4-Herramientas-Electricas.jpg'],
  ['impermeabilizacion', 'https://afocirmbqdxnkyescnev.supabase.co/storage/v1/object/public/featured-images/ba7a1b55-ca2c-4ec9-8fc7-dbe525ada702/56b65f9a-a428-4024-88b4-21845dbe6ad7.webp'],
  ['varios', 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRkBK7vtjAreSiiXO5tTT7OB6Wk--wi1Gp2YlmmNd9fxeQN1qOWCaJ0ba4&s=10'],
  ['automotriz', 'https://media.falabella.com/sodimacCO/3116942/public'],
  ['tanques-y-recipientes', 'https://media.falabella.com/sodimacCO/67209_1/w=1160'],
])

const familias = new Set([
  'adaptador-de-corriente',
  'alcohol-industrial',
  'angulo-para-mueble',
  'base-para-electrodomestico',
  'bolillero',
  'bombillo-candelabro',
  'boton-para-mueble',
  'calibrador-de-laminas',
  'chapeta',
  'conector-coaxial',
  'conector-rj45',
  'contador-de-energia',
  'convertidor-audio',
  'deslizador-para-mueble',
  'escobilla-para-motor',
  'espiral-organizador-de-cable',
  'estano-para-soldar',
  'expandidor-de-tubo',
  'filtro',
  'flotador-para-tanque',
  'grafito',
  'griferia-sanitaria',
  'kit-jardineria',
  'limpiador-pvc',
  'llave-cuello-de-ganso',
  'mango-en-t',
  'nivelador-para-mueble',
  'pata-para-mueble',
  'pegante-para-ceramica',
  'platina-de-amarre',
  'porta-etiqueta-para-llave',
  'portafusible',
  'pulpo-elastico',
  'punto-rojo',
  'raspador',
  'regleta-de-conexion',
  'repuesto-cerrajeria',
  'repuesto-maquina-copiadora',
  'silicona-spray',
  'soporte-extintor',
  'soporte-para-cortinero',
  'soporte-para-tubo-de-closet',
  'splitter-coaxial',
  'tablero-para-tacos',
  'tapahuecos-para-lavaplatos',
  'tapon-para-mueble',
  'termoencogible',
  'trampa-para-raton',
  'trancapuerta',
  'tubo-para-cortinero',
  'varilla-para-tanque',
  'zocalo-impermeable',
])

function slugDe(nombre: string) {
  return nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

export function fotoCategoria(nombre: string, url: string | null) {
  const slug = slugDe(nombre)
  return anteriores.get(slug) === url ? '/categorias/' + slug + '.webp' : url
}

export function fotoFamilia(nombre: string, url?: string | null) {
  const slug = slugDe(nombre)
  return url || (familias.has(slug) ? '/familias/' + slug + '.webp' : null)
}
