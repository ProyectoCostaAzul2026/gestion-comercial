-- Migración web_etapa2_contenido (preparada el 2026-12-16; se aplica solo con la aprobación del dueño)
--
-- Etapa 2 del plan de la página web: el contenido del catálogo.
--
-- Qué hace:
--   1. Nombre para el público con tildes y bien escrito, sin tocar los nombres del sistema. Un diccionario de palabras
--      (web_copia.palabras) dice cómo se escribe cada palabra en la web: "plastica" -> "plástica", "pvc" -> "PVC",
--      "allen" -> "Allen". El nombre de la web se arma con la familia y la característica del grupo de medidas
--      ("Grapa - Plastica Para Tubo" -> "Grapa plástica para tubo"); la característica "Estándar" no se repite.
--      Las palabras que no están en el diccionario van en minúscula y las que llevan números quedan como están.
--      Si el administrador escribe un nombre propio para el grupo (productos.web_nombre), ese manda.
--   2. El nombre de la familia en la web sale con la misma regla ("Llave Lavaplatos" -> "Llave lavaplatos").
--      Los identificadores de las direcciones (slugs) no cambian: ya se calculaban sin tildes ni mayúsculas.
--   3. Reconstruye el catálogo para que todo quede con los nombres nuevos.
--
-- Qué NO cambia: productos.nombre, las familias y las características del sistema siguen igual; ventas, recibos,
-- inventario y búsquedas del sistema no se enteran. Tampoco cambia qué se publica (todo el catálogo activo, decisión
-- del 2026-12-16) ni los permisos: anon sigue leyendo solo el esquema web y la tabla nueva vive en web_copia, que no
-- se expone.
--
-- Para deshacer: volver a crear web_copia.filas_catalogo como en sql/web_etapa1_esquema_web.sql, borrar las funciones
-- texto_publico y nombre_publico y la tabla palabras, y correr select web_copia.reconstruir_catalogo();

-- 1. Diccionario de palabras ------------------------------------------------------------------------------------------

create table if not exists web_copia.palabras (
  palabra text primary key check (palabra = lower(palabra) and palabra <> ''),
  forma   text not null check (lower(translate(forma, 'áéíóúüÁÉÍÓÚÜ', 'aeiouuAEIOUU')) = palabra)
);
comment on table web_copia.palabras is
  'Cómo se escribe cada palabra en los nombres de la web (tildes, siglas y nombres propios). La clave va sin tildes y '
  'en minúscula, tal como aparece en el sistema. Una palabra que no está aquí sale en minúscula.';

revoke all on table web_copia.palabras from public, anon, authenticated;

insert into web_copia.palabras (palabra, forma) values
  -- Tildes
  ('acido', 'ácido'), ('acrilica', 'acrílica'), ('acrilico', 'acrílico'), ('aerea', 'aérea'),
  ('aerografo', 'aerógrafo'), ('angulo', 'ángulo'), ('arbol', 'árbol'), ('automatica', 'automática'),
  ('automatico', 'automático'), ('aviacion', 'aviación'), ('balancin', 'balancín'), ('barreton', 'barretón'),
  ('barrigon', 'barrigón'), ('bascula', 'báscula'), ('bateria', 'batería'), ('benjamin', 'benjamín'),
  ('bifasica', 'bifásica'), ('bimetalica', 'bimetálica'), ('bisturi', 'bisturí'), ('boton', 'botón'),
  ('cafe', 'café'), ('caida', 'caída'), ('caiman', 'caimán'), ('cajon', 'cajón'), ('calida', 'cálida'),
  ('cañeria', 'cañería'), ('cañerias', 'cañerías'), ('capsula', 'cápsula'), ('capuchon', 'capuchón'),
  ('carbon', 'carbón'), ('carton', 'cartón'), ('cautin', 'cautín'), ('ceramica', 'cerámica'),
  ('cerrajeria', 'cerrajería'), ('cilindrica', 'cilíndrica'), ('closet', 'clóset'), ('comelon', 'comelón'),
  ('comprobacion', 'comprobación'), ('conexion', 'conexión'), ('construccion', 'construcción'), ('cordon', 'cordón'),
  ('cortafrio', 'cortafrío'), ('cuchillon', 'cuchillón'), ('decametro', 'decámetro'), ('desague', 'desagüe'),
  ('distribucion', 'distribución'), ('domestica', 'doméstica'), ('duplex', 'dúplex'),
  ('economica', 'económica'), ('economico', 'económico'), ('elastico', 'elástico'), ('electrica', 'eléctrica'),
  ('electrico', 'eléctrico'), ('electrodomestico', 'electrodoméstico'), ('electronica', 'electrónica'),
  ('electronico', 'electrónico'), ('energia', 'energía'), ('epoxico', 'epóxico'), ('eslabon', 'eslabón'),
  ('espatula', 'espátula'), ('estandar', 'estándar'), ('estereo', 'estéreo'), ('evolucion', 'evolución'),
  ('expansion', 'expansión'), ('extension', 'extensión'), ('flexometalica', 'flexometálica'),
  ('flexometro', 'flexómetro'), ('formon', 'formón'), ('fusion', 'fusión'), ('gavilan', 'gavilán'),
  ('griferia', 'grifería'), ('hidraulico', 'hidráulico'), ('higienico', 'higiénico'), ('holandes', 'holandés'),
  ('humedo', 'húmedo'), ('iman', 'imán'), ('inalambrico', 'inalámbrico'), ('inmersion', 'inmersión'),
  ('instantaneo', 'instantáneo'), ('jardin', 'jardín'), ('jardineria', 'jardinería'), ('lamina', 'lámina'),
  ('laminas', 'láminas'), ('lampara', 'lámpara'), ('laton', 'latón'), ('limon', 'limón'), ('linea', 'línea'),
  ('liquida', 'líquida'), ('magico', 'mágico'), ('magnetica', 'magnética'), ('magnetico', 'magnético'),
  ('maquina', 'máquina'), ('marmol', 'mármol'), ('meson', 'mesón'), ('metalica', 'metálica'),
  ('metalico', 'metálico'), ('milimetrica', 'milimétrica'), ('milimetricas', 'milimétricas'),
  ('milimetrico', 'milimétrico'), ('monofasico', 'monofásico'), ('monofonico', 'monofónico'),
  ('mosqueton', 'mosquetón'), ('movil', 'móvil'), ('multimetro', 'multímetro'),
  ('multiproposito', 'multipropósito'), ('neon', 'neón'), ('neumatico', 'neumático'), ('nitrico', 'nítrico'),
  ('numero', 'número'), ('onice', 'ónice'), ('optico', 'óptico'), ('oxido', 'óxido'), ('palin', 'palín'),
  ('plafon', 'plafón'), ('plastica', 'plástica'), ('plastico', 'plástico'), ('poliester', 'poliéster'),
  ('portalampara', 'portalámpara'), ('precision', 'precisión'), ('presion', 'presión'), ('rapido', 'rápido'),
  ('raton', 'ratón'), ('reduccion', 'reducción'), ('reparacion', 'reparación'), ('salmon', 'salmón'),
  ('señalizacion', 'señalización'), ('sifon', 'sifón'), ('sintetico', 'sintético'), ('succion', 'succión'),
  ('tapon', 'tapón'), ('teflon', 'teflón'), ('telescopico', 'telescópico'), ('tension', 'tensión'),
  ('tiralineas', 'tiralíneas'), ('trebol', 'trébol'), ('trifasica', 'trifásica'), ('union', 'unión'),
  ('valvula', 'válvula'), ('ventilacion', 'ventilación'), ('zocalo', 'zócalo'),
  -- Siglas y medidas que van en mayúscula
  ('aa', 'AA'), ('abs', 'ABS'), ('astm', 'ASTM'), ('cbl', 'CBL'), ('cpvc', 'CPVC'), ('cxc', 'CXC'), ('cxe', 'CXE'),
  ('dc', 'DC'), ('din', 'DIN'), ('eva', 'EVA'), ('gfci', 'GFCI'), ('hdmi', 'HDMI'), ('hss', 'HSS'), ('led', 'LED'),
  ('mrs', 'MRS'), ('npt', 'NPT'), ('pbs', 'PBS'), ('pvc', 'PVC'), ('rca', 'RCA'), ('rde', 'RDE'), ('rf', 'RF'),
  ('rgb', 'RGB'), ('sds', 'SDS'), ('tdt', 'TDT'), ('tv', 'TV'), ('ufo', 'UFO'), ('unc', 'UNC'), ('usb', 'USB'),
  ('utp', 'UTP'), ('vga', 'VGA'), ('gu10', 'GU10'), ('e14', 'E14'), ('e27', 'E27'), ('rj45', 'RJ45'),
  ('cr2025', 'CR2025'), ('cr2032', 'CR2032'), ('lr44', 'LR44'), ('sch40', 'SCH40'), ('kcd1', 'KCD1'),
  ('kcd3', 'KCD3'), ('ph2', 'PH2'), ('t5', 'T5'), ('t27', 'T27'), ('pu40', 'PU40'), ('ps01', 'PS01'),
  ('110v', '110V'), ('120v', '120V'), ('12v', '12V'), ('24v', '24V'), ('5v', '5V'), ('9v', '9V'),
  ('1200va', '1200VA'), ('1000a', '1000A'), ('20a', '20A'), ('23a', '23A'), ('100k', '100K'),
  -- Letras sueltas ("tipo F", "rosca C"); la y, la a, la o, la e, la u y la x quedan en minúscula
  ('b', 'B'), ('c', 'C'), ('f', 'F'), ('g', 'G'), ('k', 'K'), ('l', 'L'), ('p', 'P'), ('s', 'S'), ('t', 'T'), ('z', 'Z'),
  -- Nombres propios y marcas que aparecen dentro de la característica
  ('allen', 'Allen'), ('aquastop', 'Aquastop'), ('atafacil', 'Atafácil'), ('bluetooth', 'Bluetooth'),
  ('brillametal', 'Brillametal'), ('codensa', 'Codensa'), ('crescent', 'Crescent'), ('dresser', 'Dresser'),
  ('fluidmaster', 'Fluidmaster'), ('griflex', 'Griflex'), ('jackson', 'Jackson'), ('norton', 'Norton'),
  ('pegancol', 'Pegancol'), ('pegantex', 'Pegantex'), ('phillips', 'Phillips'), ('sandflex', 'Sandflex'),
  ('sika', 'Sika'), ('sintesolda', 'Sintesolda'), ('superbonder', 'Superbonder'), ('taurus', 'Taurus'),
  ('temflex', 'Temflex'), ('titex', 'Titex'), ('torx', 'Torx'), ('varsol', 'Varsol'), ('vinipel', 'Vinipel')
on conflict (palabra) do update set forma = excluded.forma;

-- 2. Funciones del nombre ---------------------------------------------------------------------------------------------

-- Escribe un texto del sistema como va en la web: cada palabra según el diccionario; si no está, en minúscula; si
-- lleva números, tal cual. Conserva los separadores (espacios, barras, guiones).
create or replace function web_copia.texto_publico(p_texto text)
returns text
language sql
stable
set search_path = ''
as $$
  select coalesce(string_agg(
           coalesce(d.forma, case when t.m[1] ~ '[0-9]' then t.m[1] else lower(t.m[1]) end) || t.m[2],
           '' order by t.n), '')
  from regexp_matches(coalesce(p_texto, ''),
                      '([A-Za-z0-9ÁÉÍÓÚÜÑáéíóúüñ]+)([^A-Za-z0-9ÁÉÍÓÚÜÑáéíóúüñ]*)', 'g') with ordinality as t(m, n)
  left join web_copia.palabras d on d.palabra = lower(t.m[1])
$$;

-- Nombre de un grupo de medidas para la web: familia y característica en una frase, con la primera letra en
-- mayúscula. Sin característica, o si es "Estándar", queda solo la familia. Sirve también para la familia sola.
create or replace function web_copia.nombre_publico(p_familia text, p_caracteristica text)
returns text
language sql
stable
set search_path = ''
as $$
  with t as (
    select trim(regexp_replace(concat_ws(' ',
             web_copia.texto_publico(p_familia),
             case when lower(trim(coalesce(p_caracteristica, ''))) in ('', 'estandar', 'estándar') then null
                  else web_copia.texto_publico(p_caracteristica) end), '\s+', ' ', 'g')) as x
  )
  select case when x = '' then null else upper(left(x, 1)) || substr(x, 2) end from t
$$;

revoke execute on function web_copia.texto_publico(text) from public, anon, authenticated;
revoke execute on function web_copia.nombre_publico(text, text) from public, anon, authenticated;

-- 3. Catálogo con los nombres nuevos ----------------------------------------------------------------------------------
-- Igual a la versión de la etapa 1, salvo `familia` y `nombre`.

create or replace function web_copia.filas_catalogo(p_claves text[])
returns setof web.catalogo
language sql
stable
set search_path = ''
as $$
  with base as (
    select p.*, web_copia.clave_grupo(p.familia_id, p.caracteristica, p.marca) as clave
    from public.productos p
    where p.activo
      and p.web_publicar
      and not p.por_completar
      and p.precio_venta > 0
      and p.categoria_id is not null
      and p.familia_id is not null
      and coalesce(p.marca, '') not ilike '%prueba sistema%'
      and p.nombre not ilike '%prueba sistema%'
      and p.familia_id = any (web_copia.familias_de(p_claves))
      and web_copia.clave_grupo(p.familia_id, p.caracteristica, p.marca) = any (p_claves)
  ),
  medidas as (
    select b.*,
           web_copia.slug(coalesce(nullif(trim(b.unidad_medida), ''), 'unica')) as medida_base,
           row_number() over (partition by b.clave, web_copia.slug(coalesce(nullif(trim(b.unidad_medida), ''), 'unica'))
                              order by b.created_at, b.id) as turno
    from base b
  )
  select
    m.id,
    m.codigo,
    m.categoria_id,
    c.nombre,
    web_copia.slug(c.nombre),
    c.imagen_url,
    m.familia_id,
    coalesce(web_copia.nombre_publico(f.nombre_base, null), f.nombre_base),
    web_copia.slug(f.nombre_base),
    f.imagen_url,
    g.slug,
    coalesce(nullif(trim(m.web_nombre), ''), web_copia.nombre_publico(f.nombre_base, m.caracteristica), m.nombre),
    m.caracteristica,
    m.marca,
    m.unidad_medida,
    -- Si dos medidas del grupo dan el mismo identificador, la más antigua lo conserva y las demás le suman su código.
    case when m.turno > 1 then m.medida_base || '-' || web_copia.slug(coalesce(m.codigo, m.id::text))
         else m.medida_base end,
    m.orden_medida,
    m.descripcion,
    m.imagen_url,
    m.imagen_subida is not null,
    m.precio_venta,
    m.vender_por_fraccion,
    m.medida_venta,
    m.precio_por_unidad_medida,
    m.cantidad_minima_venta,
    case
      when m.stock_actual <= 0 and not (m.vender_por_fraccion and m.remanente_fraccion > 0) then 'agotado'
      when m.stock_actual <= greatest(m.stock_minimo, 2) then 'pocas'
      else 'disponible'
    end,
    m.web_destacado,
    coalesce((select jsonb_agg(jsonb_build_object('desde', pc.cantidad_minima, 'precio', pc.precio_unitario)
                               order by pc.cantidad_minima)
              from public.precios_cantidad pc where pc.producto_id = m.id), '[]'::jsonb),
    m.created_at,
    now()
  from medidas m
  join public.categorias_producto c on c.id = m.categoria_id
  join public.producto_familias f on f.id = m.familia_id
  join web_copia.grupos g on g.clave = m.clave
$$;

revoke execute on function web_copia.filas_catalogo(text[]) from public, anon, authenticated;

-- 4. Rehacer el catálogo con los nombres nuevos -----------------------------------------------------------------------

select web_copia.reconstruir_catalogo();
