"""Llena la base de los tutoriales. Las ventas, la caja, la nómina y las recepciones pasan por las mismas funciones del
sistema, con el reloj de PostgreSQL movido a cada día (libfaketime). Termina en la hora real.
Uso: python sembrar.py "host=... port=... dbname=tutorial user=postgres" <archivo del reloj>"""
import sys, json, random, datetime as dt, pathlib, time, hashlib
import psycopg
from psycopg.types.json import Jsonb
from catalogo import *

random.seed(20261223)
con = psycopg.connect(sys.argv[1], autocommit=True); cur = con.cursor()
RELOJ = pathlib.Path(sys.argv[2]); IMG = 'http://localhost:54321/storage/v1/object/public/imagenes/productos/'
HOY = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=5)).date()
def hora(dia=None, h=9, m=0):
    RELOJ.write_text('+0\n' if dia is None else f"@{dt.datetime.combine(dia, dt.time(h, m, random.randint(0, 59))) + dt.timedelta(hours=5):%Y-%m-%d %H:%M:%S}\n")
def q(sql, *a):
    cur.execute(sql, a)
    return cur.fetchall() if cur.description else None
def uno(sql, *a): r = q(sql, *a); return r[0][0] if r else None
def como(clave): q("select set_config('request.jwt.claims', %s, false)", json.dumps({'sub': str(ID[clave]), 'role': 'authenticated'}))
def inserta(tabla, **v):
    k = list(v); return uno(f"insert into {tabla} ({','.join(k)}) values ({','.join(['%s']*len(k))}) returning id", *[Jsonb(x) if isinstance(x, (dict,)) or (isinstance(x, list) and x and isinstance(x[0], dict)) else x for x in v.values()])
def uid(txt): return hashlib.md5(('tutorial ' + txt).encode()).hexdigest()
def cien(x, paso=100): return -(-int(round(x * 100)) // (paso * 100)) * paso
INICIO = HOY - dt.timedelta(days=58)
hora(INICIO - dt.timedelta(days=30), 8)

# ── Personas y negocio ──
ID = {}
for clave, nombre, correo, rol, sueldo, tel in PERSONAS:
    ID[clave] = uid(clave)
    q('insert into auth.users (id, email, clave, meta) values (%s,%s,%s,%s)', ID[clave], correo, 'costaazul', Jsonb({'nombre_completo': nombre}))
    q("""insert into profiles (id, nombre_completo, rol, telefono, salario_base, activo, email, politicas_aceptadas_en, politicas_version) values (%s,%s,%s,%s,%s,true,%s,now(),'sistema-2026-12-18b')
         on conflict (id) do update set nombre_completo=excluded.nombre_completo, rol=excluded.rol, telefono=excluded.telefono, salario_base=excluded.salario_base, activo=true, email=excluded.email""",
      ID[clave], nombre, rol, tel, sueldo, correo)
como('admin')
q('delete from configuracion_negocio')
inserta('configuracion_negocio', nombre='Ferreléctricos Costa Azul', nit='900.000.000-0', direccion='Calle 1 # 2-34', telefono='3005550300', whatsapp_negocio='3005550300', email='contacto@costaazul.example', ciudad='Bogotá',
        regimen='No responsable de IVA', mensaje_pie='Gracias por su compra', monto_base_caja_menor=300000, monto_inicial_monedas=50000, monto_inicial_sencillo=100000, margen_default=.40, max_descuento_porcentaje=.10,
        logo_url='/logo-costa-azul.webp', bonos_ventas={'equipo': [{'tope': 1200000, 'bono': 5000}, {'tope': 2000000, 'bono': 10000}], 'individual': [{'tope': 300000, 'bono': 5000}]}, horario_atencion='Lunes a sábado de 8:00 a. m. a 6:00 p. m.')
for m in ['efectivo', 'nequi', 'daviplata', 'tarjeta', 'caja_mayor', 'credito']:
    q('insert into saldos_medios_pago (medio, saldo_acumulado) values (%s, 0) on conflict (medio) do nothing', m)
q('update saldos_medios_pago set saldo_acumulado = 4500000 where medio = %s', 'caja_mayor')
if not uno('select count(*) from caja_mayor'): q('insert into caja_mayor (saldo_actual) values (4500000)')
q('delete from fondos_denominaciones')
for tipo, den, n in [('monedas', 50, 60), ('monedas', 100, 90), ('monedas', 200, 65), ('monedas', 500, 30), ('monedas', 1000, 10), ('sencillo', 2000, 15), ('sencillo', 5000, 8), ('sencillo', 10000, 3)]:
    q('insert into fondos_denominaciones (tipo, denominacion, cantidad) values (%s,%s,%s)', tipo, den, n)
SERV = {n: inserta('servicios', nombre=n, descripcion=d, precio=p) for n, d, p in SERVICIOS}
for i, u in enumerate(['Pulgada', 'Metro', 'mm', 'cm', 'Calibre', 'A', 'W', 'Galón', 'mL', 'g', 'Kg', 'Unidad', 'Circuitos', 'Talla', 'Ref', 'Par', 'Caja', 'Rollo']):
    q('insert into unidades_medida (nombre, orden) values (%s,%s) on conflict do nothing', u, i)
DIAS = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado']
for clave, dias, a, b in [('admin', DIAS, '08:00', '19:00'), ('jhon', DIAS[:5], '08:00', '19:00'), ('jhon', ['sabado'], '08:00', '14:00'), ('marcela', DIAS, '08:00', '19:00'), ('andres', ['jueves', 'viernes', 'sabado'], '08:00', '19:00')]:
    for d in dias:
        h = int(b[:2]) - int(a[:2])
        inserta('horario_laboral', empleado_id=ID[clave], dia_semana=d, hora_inicio=a, hora_fin=b, horas_trabajadas=h)

# ── Catálogo ──
CAT = {n: inserta('categorias_producto', nombre=n, imagen_url=f'/categorias/{f}.webp') for n, f in CATEGORIAS.items()}
PROV = [inserta('proveedores', nombre=n, contacto=c, telefono=t, email=e, nit_ruc=nit) for n, c, t, e, nit in PROVEEDORES]
FAM, PROD, POR = {}, [], {}
for fam, car, marca, cat, foto, prov, medidas, x in GRUPOS:
    if fam not in FAM: FAM[fam] = inserta('producto_familias', nombre_base=fam, imagen_url=f'{IMG}{foto}.webp', es_llave=bool(x.get('llave')))
    for i, (medida, costo, alm, bod) in enumerate(medidas):
        precio = x.get('precio') or cien(costo * 1.19 / .60, 100 if costo > 500 else 50)
        d = dict(nombre=f'{fam} - {car}', caracteristica=car, marca=marca, unidad_medida=medida, familia_id=FAM[fam], categoria_id=CAT[cat], descripcion=x['desc'], imagen_url=f'{IMG}{foto}.webp',
                 precio_venta=precio, tiene_iva=True, iva_incluido=False, porcentaje_iva=19, stock_minimo=5 if costo < 20000 else 2, prioridad=2, activo=True, web_publicar=True)
        if x.get('peso'): d['peso_unitario_g'] = x['peso'][i]
        if x.get('rollo'):
            d.update(vender_por_fraccion=True, medida_venta=x.get('medida_venta', 'Metro'), cantidad_total_unidad=x['rollo'], cantidad_minima_venta=x.get('minimo', 1), precio_por_unidad_medida=cien(precio / x['rollo'] * 1.12, 50), remanente_fraccion=0)
        pid = inserta('productos', **d)
        inserta('producto_proveedores', producto_id=pid, proveedor_id=PROV[prov], precio_costo=costo, es_proveedor_principal=True, es_costo_base_manual=True, referencia_proveedor=f'{foto[:3].upper()}{1000 + len(PROD)}')
        extra = 1 + .35 if costo > 300 else 1.15
        q('update productos set stock_almacen=%s, stock_bodega=%s where id=%s', round(alm * extra) + (6 if alm > 4 else 0), bod, pid)
        s = uno('select stock_actual from productos where id=%s', pid)
        inserta('movimientos_inventario', producto_id=pid, tipo='entrada', cantidad=s, stock_anterior=0, stock_nuevo=s, referencia_tipo='carga_inicial', empleado_id=ID['admin'])
        for desde, f in x.get('tramos', []): q('insert into precios_cantidad (producto_id, cantidad_minima, precio_unitario) values (%s,%s,%s)', pid, desde, cien(precio * f, 10 if precio < 300 else 50 if precio < 5000 else 100))
        if x.get('rollo'):
            for desde, f in x.get('fraccion_tramos', []): q('insert into precios_fraccion (producto_id, cantidad_minima, precio_unitario) values (%s,%s,%s)', pid, desde, cien(d['precio_por_unidad_medida'] * f, 50))
        p = dict(id=pid, nombre=d['nombre'], medida=medida, precio=precio, costo=costo, rollo=x.get('rollo'), metro=d.get('precio_por_unidad_medida'), foto=foto, fam=fam, final=(alm, bod))
        PROD.append(p); POR[(foto, medida)] = p
# Uno creado de afán en una venta (por completar) y uno desactivado
q("insert into productos (nombre, marca, unidad_medida, precio_venta, tiene_iva, porcentaje_iva, activo, por_completar, stock_almacen) values ('Trancapuerta - Caucho', 'Generica', '1 Unidad', 6500, true, 19, true, true, 4)")
q("insert into productos (nombre, caracteristica, marca, unidad_medida, familia_id, categoria_id, precio_venta, tiene_iva, porcentaje_iva, activo, imagen_url, desactivado_en) values ('Candado - Hierro', 'Hierro', 'Generica', '40 mm', %s, %s, 9900, true, 19, false, %s, now())", FAM['Candado'], CAT['Cerraduras y Seguridad'], IMG + 'candado.webp')

# ── Mapa ──
# Con un tercer argumento (carpeta privada con mapa-real.sql y mapa-lugares.json) se usa el mapa del negocio, para que los
# videos muestren el mismo que la app. Esos archivos no van en el repositorio, que es público. Sin ellos, el mapa inventado.
if len(sys.argv) > 3:
    PRIV = pathlib.Path(sys.argv[3]); q('delete from ubicaciones'); q('delete from mapa_estructura'); q('delete from mapa_plantas')
    q("set session_replication_role = replica"); cur.execute((PRIV / 'mapa-real.sql').read_text()); q("set session_replication_role = origin"); q("set search_path = public, extensions")
    turno = {}
    def lugar(mueble):
        r = q("""select id from ubicaciones u where codigo like %s||'-%%' and tipo = case when exists (select 1 from ubicaciones c where c.codigo like %s||'-%%' and c.tipo='casilla') then 'casilla' else 'nivel' end and activo
                 order by abs(coalesce(z, (select z from ubicaciones n where n.id = u.padre_id), 0) - 1.1), codigo""", mueble, mueble) or q('select id from ubicaciones where codigo=%s', mueble)
        turno[mueble] = turno.get(mueble, -1) + 1; return r[turno[mueble] % len(r)][0]
    for p in PROD:
        q('select asignar_ubicaciones_producto(%s, %s::uuid[], true)', p['id'], [lugar(m) for m in json.loads((PRIV / 'mapa-lugares.json').read_text())[p['foto']]])
else:
    q("insert into mapa_plantas (id, nombre, nivel, ancho_m, fondo_m, altura_m) values ('P1','Piso 1',0,8.6,10,3),('P2','Piso 2',1,8.6,10,2.7)")
    for f in [('P1', 'muro', 'Fachada', 0, 0, 2.4, .15, 3, None), ('P1', 'puerta', 'Entrada', 2.4, 0, 3.4, .15, 2.4, None), ('P1', 'muro', 'Fachada', 5.8, 0, 2.8, .15, 3, None), ('P1', 'muro', 'Muro izquierdo', 0, 0, .15, 10, 3, None),
              ('P1', 'muro', 'Muro derecho', 8.45, 0, .15, 10, 3, None), ('P1', 'muro', 'Muro del fondo', 0, 9.85, 8.6, .15, 3, None), ('P1', 'escalera', 'Escalera a la bodega', .3, 8.7, 3, .9, 3, 'P2'),
              ('P2', 'muro', 'Fachada', 0, 0, 8.6, .15, 2.7, None), ('P2', 'muro', 'Muro izquierdo', 0, 0, .15, 10, 2.7, None), ('P2', 'muro', 'Muro derecho', 8.45, 0, .15, 10, 2.7, None), ('P2', 'muro', 'Muro del fondo', 0, 9.85, 8.6, .15, 2.7, None)]:
        q('insert into mapa_estructura (planta_id, tipo, nombre, x, y, ancho, fondo, alto, destino_planta_id) values (%s,%s,%s,%s,%s,%s,%s,%s,%s)', *f)
    UB = {}
    for c, n, area, pl, x0, y0, an, fo in ZONAS: UB[c] = (inserta('ubicaciones', codigo=c, nombre=n, tipo='zona', area=area, planta_id=pl, x=x0, y=y0, ancho=an, fondo=fo, alto=0, es_partida=c == 'ALM-A'), area, pl)
    for c, n, tipo, x0, y0, an, fo, al, frente, cuerpo, color, niveles in MUEBLES:
        padre, area, pl = UB[c.rsplit('-', 1)[0]]
        m = inserta('ubicaciones', codigo=c, nombre=n, tipo=tipo, area=area, planta_id=pl, padre_id=padre, x=x0, y=y0, ancho=an, fondo=fo, alto=al, frente=frente, cuerpo=cuerpo, color=color)
        for i, (z, a, forma, cols) in enumerate(niveles, 1):
            nv = inserta('ubicaciones', codigo=f'{c}-N{i}', nombre=f'Nivel {i}', tipo='nivel', area=area, planta_id=pl, padre_id=m, z=z, alto=a, forma=forma, columnas=cols, orden=i); UB[f'{c}-N{i}'] = (nv, area, pl)
            for k in range(1, cols + 1): UB[f'{c}-N{i}-C{k}'] = (inserta('ubicaciones', codigo=f'{c}-N{i}-C{k}', nombre=f'Casilla {k}', tipo='casilla', area=area, planta_id=pl, padre_id=nv, orden=k), area, pl)
    for p in PROD:
        q('select asignar_ubicaciones_producto(%s, %s::uuid[], true)', p['id'], [UB[c][0] for c in LUGARES[p['foto']] if c])

# ── Clientes ──
GEN = uno("select id from clientes where es_cliente_generico limit 1") or inserta('clientes', nombre='Cliente General', es_cliente_generico=True)
CLI = {n: inserta('clientes', nombre=n, nit_cc=doc, telefono=t, direccion=dr, email=e, autoriza_datos_en=dt.datetime.now(dt.timezone.utc), autoriza_datos_por=ID['admin'], autoriza_datos_canal='mostrador',
        **({'tipo_documento': '31', 'tipo_persona': 'juridica', 'dv': '1'} if doc.startswith('9') else {'tipo_documento': '13', 'tipo_persona': 'natural'})) for n, doc, t, dr, e in CLIENTES}

# ── Compras: facturas de proveedores ──
FACT = []
for i, (pr, dias, vence, total) in enumerate([(A, 55, 30, 1860000), (E, 50, 30, 2430000), (P, 44, 30, 1275000), (T, 36, 30, 684000), (B, 30, 30, 912000), (E, 22, 30, 1540000), (A, 15, 30, 1120000), (P, 9, 15, 645000), (T, 4, 30, 398000)]):
    f = HOY - dt.timedelta(days=dias); hora(f, 10)
    FACT.append((inserta('facturas_proveedor', proveedor_id=PROV[pr], numero_factura=f'FV-{4100 + i * 37}', fecha_emision=f, fecha_vencimiento=f + dt.timedelta(days=vence), monto_total=total, monto_pagado=0, saldo_pendiente=total, estado='pendiente'), total))

# ── Promoción, kit, lista de precios y cupón ──
hora(HOY - dt.timedelta(days=6), 9)
q('select guardar_promocion(null, %s, 15, now() - %s::interval, now() + %s::interval, true, %s)', 'Semana de la medición', '1 day', '25 days', Jsonb([{'producto_id': str(p['id'])} for p in PROD if p['foto'] == 'flexometro']))
q('select guardar_kit(null, %s, %s, null, true, true, 1, %s, 8)', 'Kit de instalación eléctrica', 'Lo básico para cambiar un tomacorriente',
  Jsonb([{'producto_id': str(POR[k]['id']), 'cantidad': c} for k, c in [(('toma', '15 A'), 2), (('interruptor', '15 A'), 1), (('cinta', '3/4x10 Metro'), 1), (('destornillador', '1/4x4 Pulgada'), 1)]]))
lista = uno('select guardar_lista_precios(null, %s, 6, true, %s, %s)', 'Constructores', 'Clientes que compran para obra', Jsonb([]))
if not isinstance(lista, str): lista = uno("select id from listas_precios where nombre='Constructores'")
q('select asignar_lista_cliente(%s, %s)', CLI['Obras Rivera SAS'], lista)

# ── Historia: ventas, caja, nómina ──
def disponible(p): return uno('select stock_almacen from productos where id=%s', p['id'])
def tramo(pid, n, base, tabla='precios_cantidad'):
    r = uno(f'select precio_unitario from {tabla} where producto_id=%s and cantidad_minima<=%s and precio_unitario<%s order by cantidad_minima desc limit 1', pid, n, base)
    return float(r) if r else base
def linea(p, cliente=None):
    if p['rollo'] and random.random() < .93:
        n = random.choice([2, 5, 8, 10, 12, 15, 20]) if p['rollo'] > 30 else random.choice([1, 2, 3])
        pr = tramo(p['id'], n, float(p['metro']), 'precios_fraccion'); return {'producto_id': str(p['id']), 'es_fraccionado': True, 'cantidad_fraccion': n, 'cantidad': 1}, pr * n
    if p['precio'] <= 200: n = random.choice([10, 20, 30, 50, 100])
    elif p['precio'] < 8000: n = random.choice([1, 1, 2, 2, 3, 4, 6])
    else: n = random.choice([1, 1, 1, 2])
    if disponible(p) < n: return None, 0
    esp = uno('select precio from precio_especial(%s,%s)', cliente, p['id'])
    pr = tramo(p['id'], n, float(esp or p['precio']))
    return {'producto_id': str(p['id']), 'cantidad': n}, pr * n
pesos_prod = [6 if p['foto'] in ('bombillo', 'tornillo', 'codo-pvc', 'cinta', 'cable-rojo', 'toma') else .4 if p['precio'] > 80000 and not p['rollo'] else .02 if p['foto'] in ('tablero',) else 2 for p in PROD]
VENTAS = []
def vender(dia, h, m, vendedor, cliente=None, n=None, tipo=None, servicio=False):
    hora(dia, h, m); como(vendedor)
    items, total = [], 0
    for p in {id(x): x for x in random.choices(PROD, pesos_prod, k=n or random.choice([1, 1, 2, 2, 3, 4]))}.values():
        it, t = linea(p, cliente)
        if it: items.append(it); total += t
    if not items: return
    srv = [{'servicio_id': str(SERV['Corte de tubo']), 'nombre_servicio': 'Corte de tubo', 'precio_aplicado': 2000}] if servicio else None
    total = cien(total + (2000 if servicio else 0))
    tipo = tipo or random.choices(['efectivo', 'nequi', 'daviplata', 'tarjeta', 'mixto'], [50, 24, 8, 9, 9])[0]
    if tipo == 'credito':
        r = q('select registrar_venta_credito(%s,%s,null,false,null,0,%s,null)', cliente, Jsonb(items), dia + dt.timedelta(days=random.choice([15, 30])))[0][0]
        return r if not isinstance(r, dict) else r.get('venta_id')
    if tipo == 'mixto' and total > 10000: a = cien(total * .6, 1000); pagos = [{'metodo': 'efectivo', 'monto': a}, {'metodo': 'nequi', 'monto': total - a}]
    else:
        tipo = 'efectivo' if tipo == 'mixto' else tipo
        rec = cien(total, 1000 if total < 20000 else 10000) if tipo == 'efectivo' else total
        pagos = [{'metodo': tipo, 'monto': total, 'monto_recibido': rec, 'vueltas': rec - total}]
    v = uno('select registrar_venta(%s,%s,%s,%s,false,null,0,false,null,%s,null)', cliente or GEN, 'mixto' if len(pagos) > 1 else tipo, Jsonb(items), Jsonb(pagos), Jsonb(srv) if srv else None)
    VENTAS.append((dia, v, vendedor, total)); return v
def cuadre(monto):
    """Reparte un monto en billetes y monedas"""
    r = []
    for d in [100000, 50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50]:
        k, monto = divmod(int(monto), d)
        if k: r.append({'denominacion': d, 'es_moneda': d < 2000, 'cantidad': k, 'subtotal': k * d})
    return r
dia, credito = INICIO, 0
FEST = {dt.date(2026, 11, 2), dt.date(2026, 11, 16), dt.date(2026, 12, 8), dt.date(2026, 12, 25)}
CONOCIDOS = list(CLI.values())
while dia < HOY:
    if dia.weekday() == 6 or dia in FEST: dia += dt.timedelta(days=1); continue
    vend = ['jhon', 'marcela', 'admin'] + (['andres'] if dia.weekday() >= 3 else [])
    cuantas = random.randint(6, 11) + (3 if dia.weekday() == 5 else 0) + (2 if dia.month == 12 else 0)
    horas = sorted((random.randint(8, 16), random.randint(0, 59)) for _ in range(cuantas))
    for h, m in horas:
        vender(dia, h, m, random.choice(vend), random.choice(CONOCIDOS) if random.random() < .35 else None, servicio=random.random() < .06)
    if dia.weekday() in (1, 4) and credito < 9:
        credito += 1; vender(dia, 16, 20, 'jhon', CLI[random.choice(['Obras Rivera SAS', 'Construcciones El Roble SAS', 'Conjunto Los Cerezos', 'Pedro Salazar', 'Marta Jiménez'])], 2, 'credito')
    como('admin'); efe = float(uno("select saldo_acumulado from saldos_medios_pago where medio='efectivo'")); mayor = float(uno("select saldo_acumulado from saldos_medios_pago where medio='caja_mayor'"))
    k = (dia - INICIO).days; F = lambda m, f='caja_mayor': Jsonb([{'fuente': f, 'monto': m}])
    gastos = {2: ('Bolsas y papelería', 'papeleria', 18000), 9: ('Transporte de mercancía', 'transporte', 25000), 16: ('Recibo de energía', 'servicios', 186000), 19: ('Internet', 'servicios', 89000), 27: ('Aseo del local', 'aseo', 35000), 37: ('Transporte de mercancía', 'transporte', 30000), 47: ('Recibo de energía', 'servicios', 192000), 51: ('Papel para la impresora', 'papeleria', 24000)}
    if k in gastos: hora(dia, 16, 40); g = gastos[k]; q('select registrar_gasto_caja(%s,%s,%s,%s)', *g, F(g[2], 'caja_menor' if g[2] < 50000 and efe > g[2] else 'caja_mayor'))
    if dia.weekday() == 5 and mayor > 900000: hora(dia, 17, 0); q('select transferir_entre_fondos(%s,%s,%s,%s)', 'nequi', 'caja_mayor', 100000, 'Pasar Nequi a efectivo') if float(uno("select saldo_acumulado from saldos_medios_pago where medio='nequi'")) > 200000 else None
    for clave in [c for c, dd in (('jhon', 6), ('marcela', 6), ('andres', 3)) if c != 'andres' or dia.weekday() >= 3]:
        if float(uno("select saldo_acumulado from saldos_medios_pago where medio='caja_mayor'")) > 200000:
            hora(dia, 17, 20); s = dict((p[0], p[4]) for p in PERSONAS)[clave]; bono = 5000 if random.random() < .12 else 0
            q('select registrar_nomina(%s,%s,8,%s,%s,%s,0,null,%s)', ID[clave], dia, s, bono, 'Ventas del día pasaron el tope 1' if bono else None, 'caja_mayor')
    pagar = [(3, 0, 1), (10, 1, .5), (24, 1, .5), (31, 2, 1), (45, 3, 1), (52, 4, .5)]
    for kk, i, parte in pagar:
        if k == kk and float(uno("select saldo_acumulado from saldos_medios_pago where medio='caja_mayor'")) > FACT[i][1] * parte: hora(dia, 17, 10); mt = FACT[i][1] * parte; q('select registrar_pago_factura(%s,%s::numeric,%s,%s)', FACT[i][0], mt, F(mt), dia)
    efe = float(uno("select saldo_acumulado from saldos_medios_pago where medio='efectivo'"))
    if k not in (12, 33):
        hora(dia, 18, 5); dif = {20: -2000, 41: 1000}.get(k, 0)
        q('select cerrar_caja_arqueo(%s,%s,%s)', Jsonb(cuadre(300000)), Jsonb(cuadre(max(efe + dif, 0))), 'Vueltas mal entregadas' if dif else None)
    # Reponer lo que se va acabando, como un pedido que llega
    if dia.weekday() == 2:
        hora(dia, 11, 30)
        for p in PROD:
            if p['foto'] != 'tablero' and disponible(p) < max(2, p['final'][0] * .5):
                a = uno('select stock_actual from productos where id=%s', p['id']); q('update productos set stock_almacen = stock_almacen + %s where id=%s', p['final'][0], p['id'])
                inserta('movimientos_inventario', producto_id=p['id'], tipo='entrada', cantidad=p['final'][0], stock_anterior=a, stock_nuevo=a + p['final'][0], referencia_tipo='ajuste', empleado_id=ID['admin'], notas='Reposición')
    dia += dt.timedelta(days=1)

# ── Anulaciones, devoluciones, cambios y garantías de los últimos días ──
def limpia(dias, k):  # una venta de contado de hace unos días con una línea por unidades
    return [v for d, v, _, t in VENTAS if HOY - dt.timedelta(days=dias + 6) <= d <= HOY - dt.timedelta(days=dias) and uno("select count(*) from venta_items where venta_id=%s and not es_fraccionado", v) >= 1 and uno("select count(*) from venta_pagos where venta_id=%s", v) == 1][k]
hora(HOY - dt.timedelta(days=5), 11); como('admin')
v = limpia(6, 0); q('select anular_venta(%s,%s,%s)', v, 'El cliente se arrepintió de la compra', uno('select metodo from venta_pagos where venta_id=%s', v))
v = limpia(6, 3); it = q('select id, producto_id, cantidad from venta_items where venta_id=%s and not es_fraccionado limit 1', v)[0]
print('garantía', q('select registrar_garantia(%s,%s,1,%s)', POR[('bombillo', '12 W')]['id'], PROV[E], 'No enciende'))
# Llaves
for dd, cl, n in [(12, 'Nubia Castaño', 2), (7, 'Jorge Patiño', 1), (3, 'Carlos Rodríguez', 3), (1, 'Marta Jiménez', 1)]:
    hora(HOY - dt.timedelta(days=dd), 10, 15); como('jhon')
    q('select registrar_duplicados_llave(%s)', Jsonb([{'producto_id': str(POR[('llave-virgen', random.choice(['KW1 Ref', 'SC1 Ref']))]['id']), 'cantidad': n, 'cliente_id': str(CLI[cl]), 'cliente_nombre': cl, 'cliente_telefono': [c[2] for c in CLIENTES if c[0] == cl][0], 'hecha_por': str(ID['jhon'])}]))
# Abonos
hora(HOY - dt.timedelta(days=4), 15); como('admin')
for cid, saldo in q("select id, saldo_pendiente from ventas_credito where estado <> 'pagado' order by created_at limit 3"):
    ab = cien(float(saldo) * .5); q('select registrar_abono_credito(%s,%s::numeric,%s,null)', cid, ab, Jsonb([{'fuente': 'nequi', 'monto': ab}]))
# Stock final: algunos en el mínimo o agotados
hora(HOY - dt.timedelta(days=1), 17, 50)
for k, (a, b) in {('bombillo', '18 W'): (2, 0), ('llave-mixta', '17 mm'): (1, 0), ('tablero', '6 Circuitos'): (0, 0), ('pegante', '500 g'): (0, 3), ('cinta', '3/4x20 Metro'): (3, 0)}.items():
    q('update productos set stock_almacen=%s, stock_bodega=%s where id=%s', a, b, POR[k]['id'])
for p in PROD:  # los que se muestran en los videos quedan con existencias
    if p['final'][0] >= 5 and disponible(p) < 5 and (p['foto'], p['medida']) not in {('cinta', '3/4x20 Metro')}: q('update productos set stock_almacen=%s where id=%s', p['final'][0], p['id'])
    if p['rollo'] and disponible(p) < 2: q('update productos set stock_almacen=2 where id=%s', p['id'])

# ── Revisión del catálogo ──
for p in PROD:
    r = random.random()
    if r < .55: q("update productos set revisado_en = now() - make_interval(days => %s), revisado_por = %s where id=%s", random.choice([0, 1, 3, 5, 12, 20, 45, 70]), ID[random.choice(['jhon', 'marcela'])], p['id'])

# ── Tareas y permisos ──
hora(HOY - dt.timedelta(days=1), 17, 0)
for c in ('Aseo', 'Bolsas y empaques', 'Papelería', 'Servicios públicos', 'Transporte'): inserta('categorias_gasto', nombre=c)
T0 = lambda **v: inserta('tareas', creado_por=ID['admin'], **v)
T0(titulo='Contar la tornillería', descripcion='Pesar cada gaveta y guardar el conteo en Inventario.', prioridad='alta', asignado_a=ID['jhon'], fecha_limite=HOY)
T0(titulo='Limpiar la vitrina de llaves', prioridad='media', asignado_a=None, fecha_limite=HOY + dt.timedelta(days=1))
T0(titulo='Pasar cinta aislante de bodega a almacén', prioridad='media', asignado_a=ID['marcela'], fecha_limite=HOY)
T0(titulo='Llamar a Plásticos y Tubos por el pedido', prioridad='baja', asignado_a=ID['admin'], fecha_limite=HOY + dt.timedelta(days=3))
inserta('tareas', creado_por=ID['admin'], titulo='Organizar el rack de cables', prioridad='media', asignado_a=ID['jhon'], estado='hecha', hecha_por=ID['jhon'], hecha_en=dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=1), nota='Quedó por colores')
inserta('tareas_plantillas', creado_por=ID['admin'], titulo='Aseo general del local', prioridad='media', descripcion='Barrer, trapear y limpiar vitrinas.', veces_usada=6)
inserta('permisos_empleado', empleado_id=ID['marcela'], fecha=HOY + dt.timedelta(days=6), motivo='Cita médica', creado_por=ID['marcela'])

# ── Integraciones en modo de prueba (nada sale de este equipo) ──
q("insert into facturacion_config (id, conector, ambiente, emisor) values (true,'simulado','pruebas',%s) on conflict (id) do update set emisor=excluded.emisor", Jsonb({'razon_social': 'Ferreléctricos Costa Azul', 'nombre_comercial': 'Ferreléctricos Costa Azul', 'nit': '900000000', 'dv': '0', 'tipo_persona': 'natural', 'responsabilidades': 'R-99-PN', 'responsable_iva': False, 'direccion': 'Calle 1 # 2-34', 'municipio_codigo': '11001', 'correo': 'contacto@costaazul.example', 'telefono': '3005550300', 'matricula': ''}))
q("insert into facturacion_resoluciones (ambiente, tipo, prefijo, resolucion, fecha_resolucion, vigente_desde, vigente_hasta, desde, hasta, siguiente, activa) values ('pruebas','factura','PRUE','PRUEBA',%s,%s,%s,1,1000000,1,true)", HOY, HOY, HOY + dt.timedelta(days=1825))
q("insert into facturacion_resoluciones (ambiente, tipo, prefijo, desde, hasta, siguiente, activa) values ('pruebas','nota_credito','NCP',1,1000000,1,true)")
for t in ['pagos_config', 'correo_config', 'whatsapp_conexion', 'asistente_config']: q(f'insert into {t} (id) values (true) on conflict (id) do nothing')
q("update asistente_config set atencion_desde='08:00', atencion_hasta='19:00'")

# ── Recepciones: una cerrada, una para poner precios, una para contar y una para transcribir ──
def recibir(prov, num, dias, renglones, h=9, **k):
    """renglones: (foto, medida, cantidad, costo) o (texto, None, cantidad, costo) si no está en el sistema"""
    f = HOY - dt.timedelta(days=dias); hora(f, h, 10); como('admin'); total = k.get('total') or cien(sum(c * v for _, _, c, v in renglones), 10)
    r = uno('select crear_recepcion(%s,%s,%s,false,%s,%s,null)', PROV[prov], f, total, num, f + dt.timedelta(days=30))
    r = r if not isinstance(r, dict) else r.get('recepcion_id') or r.get('id')
    como('jhon')
    for foto, med, cant, costo in renglones:
        x = POR.get((foto, med)); q('select guardar_renglon_recepcion(%s,%s)', r, Jsonb({'producto_id': str(x['id']) if x else None, 'descripcion': f"{x['nombre']} {med}" if x else foto, 'referencia': f'{foto[:3].upper()}{cant}{int(costo) % 97}', 'cantidad_facturada': cant, 'costo_unitario': costo}))
    return r
def aprobar(r):
    como('admin'); q('select aprobar_precios_recepcion(%s,%s)', r, Jsonb([{'renglon_id': str(i), 'precio_venta': float(v)} for i, v in q('select i.id, p.precio_venta from recepcion_items i join productos p on p.id=i.producto_id where i.recepcion_id=%s', r)]))
r = recibir(P, 'FV-4920', 6, [('codo-pvc', '1/2 Pulgada', 50, 420), ('tee-pvc', '1/2 Pulgada', 30, 560), ('limpiador-pvc', '1/32 Galón', 6, 5400)])
aprobar(r); como('marcela')
for i, c in q('select id, cantidad_facturada from recepcion_items where recepcion_id=%s', r): q('select contar_renglon_recepcion(%s,%s,0,%s)', i, c, c // 2)
como('admin'); q('select cerrar_recepcion(%s,null)', r)
recibir(E, 'FV-5031', 1, [('interruptor', '15 A', 20, 3500), ('toma', '15 A', 24, 3900), ('panel-led', '12 W', 6, 11400), ('Sensor de movimiento para techo', None, 4, 18500)], 15)
aprobar(recibir(A, 'FV-5044', 1, [('alicate', '8 Pulgada', 6, 14300), ('flexometro', '5 Metro', 12, 7600), ('candado', '40 mm', 10, 14200)], 16))
recibir(T, 'FV-5052', 0, [('tornillo', '6x1 Pulgada', 1000, 34)], 7, total=297000)

# ── Página web: cupones, pedidos y búsquedas ──
hora(HOY - dt.timedelta(days=3), 9); como('admin')
q("select guardar_cupon(null,%s,'codigo',null,%s,5,30000,null,null,now(),now() + interval '40 days',100,null,%s,true)", 'Cierre de año', 'ANUEVO5', '5 % en compras desde $30.000')
q("select guardar_cupon(null,%s,'automatico','primera_compra',null,5,20000,null,30,null,null,null,null,%s,true)", 'Gracias por la primera compra', 'Un regalo para la segunda visita')
def pedido(cod, minutos, estado, nombre, items, tipo='pedido', entrega='recoger', domicilio=0, **v):
    li = []
    for foto, med, n in items:
        x = POR[(foto, med)]; pr = tramo(x['id'], n, float(x['precio'])); c = uno('select codigo from productos where id=%s', x['id'])
        li.append({'producto_id': str(x['id']), 'codigo': c, 'nombre': x['nombre'], 'medida': med, 'modo': 'unidad', 'unidad': None, 'cantidad': n, 'precio': pr, 'total': pr * n})
    sub = sum(i['total'] for i in li); tel = next((c[2] for c in CLIENTES if c[0] == nombre), '3005550299'); en = dt.datetime.now(dt.timezone.utc) - dt.timedelta(minutes=minutos)
    pasos = ['recibido', 'aceptado', 'alistamiento', 'listo', 'entregado']; hist = [{'estado': e, 'por': None if e == 'recibido' else str(ID['admin']), 'en': (en + dt.timedelta(minutes=3 * i)).isoformat()} for i, e in enumerate(pasos[:pasos.index(estado) + 1])]
    return inserta('pedidos_web', codigo=cod, tipo=tipo, estado=estado, entrega=entrega, nombre=nombre, telefono=tel, items=li, subtotal=sub, costo_domicilio=domicilio, total=sub + domicilio, total_cliente=sub + domicilio, historial=hist, creado_en=en, autoriza_datos=True, texto_autorizacion='Autorizo el uso de mis datos para este pedido.', **v)
hora()
pedido('W-7K3PM', 14, 'recibido', 'Luz Ángela Moreno', [('bombillo', '9 W', 6), ('toma', '15 A', 2)], entrega='domicilio', domicilio=6000, direccion='Calle 22 # 14-09', barrio='Centro', notas='Timbre del segundo piso')
pedido('W-4RT8N', 38, 'aceptado', 'Pedro Salazar', [('candado', '40 mm', 1), ('cinta', '3/4x10 Metro', 2)], pago_estado='aprobado', pago_metodo='NEQUI', pago_referencia='W-4RT8N-1', pago_ambiente='pruebas', notas='Paso a recogerlo al mediodía')
pedido('W-9HXQ2', 65, 'listo', 'Jorge Patiño', [('silicona', '280 mL', 1), ('espatula', '3 Pulgada', 1)])
pedido('W-C5D6E', 25, 'recibido', 'Obras Rivera SAS', [('toma', '15 A', 40), ('interruptor', '15 A', 30)], tipo='cotizacion', empresa='Obras Rivera SAS', correo='compras@obrasrivera.example', notas='Para un apartamento modelo')
for t, n in [('manguera para jardin', 7), ('bombillo recargable', 5), ('cable duplex', 4), ('teflon', 3)]: q('insert into busquedas_sin_resultado (texto, ejemplo, veces, primera, ultima) values (%s,%s,%s,now() - interval \'9 days\', now() - interval \'3 hours\')', t, t.capitalize(), n)

# ── WhatsApp y cobros con QR, con credenciales inventadas ──
for n, v in [('whatsapp_token', 'tutorial-token-0000000000'), ('whatsapp_secreto_app', 'tutorial-secreto-00000000'), ('whatsapp_token_verificacion', 'tutorial-verificacion-000'), ('wompi_integridad', 'test_integrity_tutorial00'), ('wompi_eventos', 'test_events_tutorial00'), ('pagos_enlaces', 'enlaces-tutorial-00000000000000000'), ('wompi_privada', 'prv_test_tutorial00')]:
    q('select vault.create_secret(%s,%s)', v, n)
q("update whatsapp_conexion set conectado=true, telefono_id='100000000000001'"); q('update asistente_config set activo=true')
q("update pagos_config set activo=true, llave_publica='pub_test_tutorial', qr_fijos=%s", Jsonb([{'medio': 'nequi', 'nombre': 'Nequi del negocio', 'imagen_url': 'https://tutoriales.supabase.co/storage/v1/object/public/imagenes/qr/nequi.png'}]))
MENU = {'texto': '¿En qué te ayudo?', 'botones': [{'titulo': 'Buscar un producto'}, {'titulo': 'Mi pedido'}, {'titulo': 'Hablar con un asesor'}]}
def chat(nombre, minutos, lineas, atiende=None, pide=False):
    tel = '57' + next(c[2] for c in CLIENTES if c[0] == nombre); fin = dt.datetime.now(dt.timezone.utc) - dt.timedelta(minutes=minutos); ini = fin - dt.timedelta(minutes=len(lineas))
    q("""insert into asistente_conversaciones (telefono, nombre, estado, consentimiento, consentimiento_en, ultimo_mensaje_en, ultimo_entrante_en, creada_en, atendida_por, atendida_desde, pide_asesor_en, humano_hasta)
         values (%s,%s,%s,true,%s,%s,%s,%s,%s,%s,%s,%s)""", tel, nombre, Jsonb({'paso': 'humano' if atiende or pide else 'menu'}), ini, fin, fin, ini, ID[atiende] if atiende else None, fin if atiende else None, fin if pide else None, fin + dt.timedelta(hours=12) if atiende or pide else None)
    for i, (quien, t) in enumerate(lineas):
        en = ini + dt.timedelta(minutes=i + 1)
        q('insert into asistente_mensajes (telefono, direccion, contenido, creado_en, enviado_por, envio) values (%s,%s,%s,%s,%s,%s)', tel, 'entra' if quien == 'c' else 'sale', Jsonb({'tipo': 'texto', 'texto': t} if quien == 'c' else [t if isinstance(t, dict) else {'tipo': 'texto', 'texto': t}]), en, ID[quien] if quien in ID else None, 'enviado' if quien in ID else None)
chat('Nubia Castaño', 6, [('c', 'Buenos días'), ('a', '¡Hola! Bienvenida a Ferreléctricos Costa Azul.'), ('a', MENU), ('c', 'asesor'), ('a', 'Listo, ya le aviso a una persona del equipo.'), ('c', '¿Tienen candados de 40 milímetros? Necesito tres')], pide=True)
chat('Carlos Rodríguez', 50, [('c', 'Hola'), ('a', MENU), ('c', 'bombillo 9'), ('a', 'Encontré Bombillo LED - Luz Blanca, 9 W, a $5.400. Míralo aquí: tienda.costaazul.example/producto/bombillo'), ('c', 'Gracias')])
chat('Electricista Iván Rojas', 95, [('c', 'asesor'), ('a', 'Listo, ya le aviso a una persona del equipo.'), ('c', '¿Me apartan un rollo de cable 12 rojo?'), ('marcela', 'Claro que sí, queda apartado a tu nombre hasta las seis.')], atiende='marcela')

# ── Ventas de hoy ──
hora()
ahora = dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=5)
for h, m, v in [(8, 6, 'jhon'), (8, 18, 'marcela'), (8, 31, 'jhon')]:
    if (h, m) < (ahora.hour, ahora.minute): vender(HOY, h, m, v)
hora()
print('ventas', uno('select count(*) from ventas'), 'productos', uno('select count(*) from productos'), 'creditos', uno('select count(*) from ventas_credito'), 'saldos', q('select medio, saldo_acumulado::int from saldos_medios_pago order by 1'))
