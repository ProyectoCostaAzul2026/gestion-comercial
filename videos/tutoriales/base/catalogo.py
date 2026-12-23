"""Catálogo, personas y mapa inventados de los tutoriales. Nada de esto es del negocio real."""
CATEGORIAS = {  # nombre: foto en public/categorias
 'Herramientas Manuales': 'herramientas-manuales', 'Herramientas Electricas': 'herramientas-electricas', 'Herramientas de Medicion': 'herramientas-de-medicion',
 'Accesorios para Herramienta': 'accesorios-para-herramienta-electrica', 'Electrico': 'electrico', 'Iluminacion': 'iluminacion', 'Accesorios PVC': 'accesorios-pvc',
 'Tuberia': 'tuberia-y-conduit', 'Plomeria': 'plomeria', 'Tornilleria y Fijacion': 'tornilleria-y-fijacion', 'Cerraduras y Seguridad': 'cerraduras-y-seguridad',
 'Pinturas y Acabados': 'pinturas-y-acabados', 'Pegantes y Selladores': 'pegantes-y-selladores', 'Cintas': 'cintas', 'Empaque y Amarre': 'empaque-y-amarre',
 'Seguridad Industrial': 'seguridad-industrial', 'Cerramientos': 'cerramientos', 'Herrajes': 'herrajes',
}
PROVEEDORES = [  # nombre, contacto, teléfono, correo, NIT
 ('Distribuidora Ferretera Andina', 'Paola Rincón', '6015550101', 'ventas@ferreteraandina.example', '900000101-1'),
 ('Electricos del Centro', 'Hernán Vargas', '6015550102', 'pedidos@electricoscentro.example', '900000102-2'),
 ('Plasticos y Tubos SAS', 'Liliana Mora', '6015550103', 'comercial@plasticosytubos.example', '900000103-3'),
 ('Tornillos y Fijaciones El Perno', 'Óscar Duarte', '6015550104', 'oscar@elperno.example', '900000104-4'),
 ('Pinturas La Brocha', 'Sandra Nieto', '6015550105', 'ventas@labrocha.example', '900000105-5'),
]
A, E, P, T, B = range(5)
D = 'Generica'
# familia, característica, marca, categoría, foto, proveedor, [(medida, costo sin IVA, stock almacén, stock bodega)], extras
GRUPOS = [
 ('Alicate', 'Universal', 'Forjar', 'Herramientas Manuales', 'alicate', A, [('6 Pulgada', 9800, 8, 6), ('7 Pulgada', 11900, 7, 6), ('8 Pulgada', 14300, 6, 4)], {'desc': 'Alicate universal con mango aislado para cortar, sujetar y doblar alambre.'}),
 ('Destornillador', 'Estrella', 'Forjar', 'Herramientas Manuales', 'destornillador', A, [('3/16x3 Pulgada', 3100, 14, 10), ('1/4x4 Pulgada', 3900, 12, 12), ('1/4x6 Pulgada', 4600, 9, 8)], {'desc': 'Destornillador de estrella con punta imantada y mango antideslizante.'}),
 ('Espatula', 'Mango Plastico', D, 'Herramientas Manuales', 'espatula', A, [('2 Pulgada', 2400, 10, 6), ('3 Pulgada', 3100, 9, 6), ('4 Pulgada', 3900, 6, 4)], {'desc': 'Espátula de acero flexible para resanar y aplicar masilla.'}),
 ('Llave Mixta', 'Cromada', 'Forjar', 'Herramientas Manuales', 'llave-mixta', A, [('10 mm', 4200, 6, 4), ('12 mm', 4900, 6, 4), ('13 mm', 5200, 5, 4), ('14 mm', 5700, 5, 2), ('17 mm', 6900, 1, 0)], {'desc': 'Llave mixta de boca y estrella en acero cromo vanadio.'}),
 ('Copa', 'Mando 1/2', 'Forjar', 'Herramientas Manuales', 'copa', A, [('10 mm', 2900, 6, 6), ('13 mm', 3200, 6, 6), ('17 mm', 3800, 5, 5)], {'desc': 'Copa hexagonal para rache con mando de media pulgada.'}),
 ('Taladro', 'Inalambrico 12V', 'Forjar', 'Herramientas Electricas', 'taladro', A, [('3/8 Pulgada', 129000, 2, 2)], {'iva': 19, 'desc': 'Taladro atornillador inalámbrico de 12 voltios con batería y cargador.'}),
 ('Cautin', 'Tipo Lapiz', D, 'Herramientas Electricas', 'cautin', E, [('30 W', 11800, 5, 3), ('60 W', 14900, 4, 2)], {'desc': 'Cautín tipo lápiz para soldar con estaño.'}),
 ('Flexometro', 'Carcasa Caucho', 'Medix', 'Herramientas de Medicion', 'flexometro', A, [('3 Metro', 5200, 12, 10), ('5 Metro', 7600, 14, 10), ('8 Metro', 13400, 7, 4)], {'desc': 'Flexómetro con freno y carcasa cubierta en caucho.'}),
 ('Nivel', 'Aluminio', 'Medix', 'Herramientas de Medicion', 'nivel', A, [('12 Pulgada', 9900, 5, 3), ('24 Pulgada', 16500, 4, 2)], {'desc': 'Nivel de burbuja en aluminio con tres gotas.'}),
 ('Broca', 'Para Metal HSS', 'Medix', 'Accesorios para Herramienta', 'broca', A, [('1/8 Pulgada', 1100, 30, 20), ('3/16 Pulgada', 1700, 24, 20), ('1/4 Pulgada', 2500, 20, 15), ('5/16 Pulgada', 3900, 14, 10), ('3/8 Pulgada', 5400, 10, 8)], {'desc': 'Broca de acero rápido para metal, madera y plástico.'}),
 ('Sierra Copa', 'Bimetalica', 'Medix', 'Accesorios para Herramienta', 'sierra-copa', A, [('1 Pulgada', 9200, 4, 2), ('2 Pulgada', 13900, 3, 2)], {'desc': 'Sierra copa bimetálica para madera, metal delgado y drywall.'}),
 ('Disco', 'Corte Metal', 'Medix', 'Accesorios para Herramienta', 'disco', A, [('4-1/2 Pulgada', 2300, 25, 30), ('7 Pulgada', 4700, 14, 12)], {'tramos': [(10, .90), (25, .84)], 'desc': 'Disco abrasivo para cortar metal con pulidora.'}),
 ('Cable Electrico', 'THHN Rojo', 'Voltia', 'Electrico', 'cable-rojo', E, [('14 Calibre', 118000, 3, 3), ('12 Calibre', 176000, 4, 4), ('10 Calibre', 272000, 2, 2)], {'rollo': 100, 'fraccion_tramos': [(50, .92)], 'desc': 'Cable de cobre con aislamiento THHN para instalaciones eléctricas. Rollo de 100 metros; también se vende por metro.'}),
 ('Cable Electrico', 'THHN Azul', 'Voltia', 'Electrico', 'cable-azul', E, [('14 Calibre', 118000, 2, 2), ('12 Calibre', 176000, 3, 2)], {'rollo': 100, 'fraccion_tramos': [(50, .92)], 'desc': 'Cable de cobre con aislamiento THHN para instalaciones eléctricas. Rollo de 100 metros; también se vende por metro.'}),
 ('Cable Electrico', 'THHN Verde', 'Voltia', 'Electrico', 'cable-verde', E, [('12 Calibre', 176000, 2, 2)], {'rollo': 100, 'desc': 'Cable de cobre verde para la línea a tierra. Rollo de 100 metros; también se vende por metro.'}),
 ('Interruptor', 'Sencillo', 'Voltia', 'Electrico', 'interruptor', E, [('15 A', 3300, 22, 20)], {'desc': 'Interruptor sencillo de incrustar.'}),
 ('Tomacorriente', 'Doble Polo a Tierra', 'Voltia', 'Electrico', 'toma', E, [('15 A', 3900, 26, 24), ('20 A', 6800, 8, 6)], {'tramos': [(10, .92)], 'desc': 'Tomacorriente doble con polo a tierra.'}),
 ('Regleta', 'De Conexion', D, 'Electrico', 'regleta', E, [('12 Circuitos', 2700, 12, 8)], {'desc': 'Regleta de conexión con tornillo para empalmes.'}),
 ('Tablero', 'Para Tacos', 'Voltia', 'Electrico', 'tablero', E, [('4 Circuitos', 26000, 3, 2), ('6 Circuitos', 34000, 0, 0)], {'desc': 'Tablero de incrustar para interruptores termomagnéticos.'}),
 ('Conector', 'RJ45', D, 'Electrico', 'conector-rj45', E, [('Cat 6 Ref', 420, 80, 100)], {'desc': 'Conector RJ45 para cable de red.'}),
 ('Bombillo LED', 'Luz Blanca', 'Lumina', 'Iluminacion', 'bombillo', E, [('7 W', 2300, 24, 30), ('9 W', 2700, 40, 48), ('12 W', 3600, 26, 30), ('15 W', 4700, 14, 12), ('18 W', 6200, 2, 0)], {'tramos': [(6, .92), (12, .86)], 'desc': 'Bombillo LED de rosca E27, luz blanca de bajo consumo.'}),
 ('Panel LED', 'Redondo Incrustar', 'Lumina', 'Iluminacion', 'panel-led', E, [('6 W', 6900, 8, 6), ('12 W', 10800, 9, 6), ('18 W', 15600, 5, 4)], {'desc': 'Panel LED redondo de incrustar en cielo raso.'}),
 ('Codo', 'PVC Presion', 'Tubex', 'Accesorios PVC', 'codo-pvc', P, [('1/2 Pulgada', 420, 90, 150), ('3/4 Pulgada', 690, 60, 80), ('1 Pulgada', 1300, 30, 40)], {'peso': [14, 24, 45], 'desc': 'Codo de 90 grados en PVC para tubería de presión.'}),
 ('Tee', 'PVC Presion', 'Tubex', 'Accesorios PVC', 'tee-pvc', P, [('1/2 Pulgada', 560, 70, 100), ('3/4 Pulgada', 950, 40, 60), ('1 Pulgada', 1900, 20, 20)], {'peso': [18, 31, 58], 'desc': 'Tee en PVC para tubería de presión.'}),
 ('Tubo', 'PVC Presion', 'Tubex', 'Tuberia', 'tubo', P, [('1/2x6 Metro', 11900, 8, 14), ('3/4x6 Metro', 17600, 6, 10)], {'desc': 'Tubo de PVC para agua a presión, de 6 metros.'}),
 ('Limpiador', 'PVC', 'Tubex', 'Pegantes y Selladores', 'limpiador-pvc', P, [('1/32 Galón', 5400, 9, 8), ('1/16 Galón', 8900, 6, 4)], {'desc': 'Limpiador para preparar uniones de PVC antes de pegar.'}),
 ('Codo', 'Galvanizado', D, 'Plomeria', 'codo-galvanizado', P, [('1/2 Pulgada', 1900, 30, 30), ('3/4 Pulgada', 2900, 18, 20)], {'desc': 'Codo roscado en hierro galvanizado.'}),
 ('Tee', 'Galvanizada', D, 'Plomeria', 'tee-galvanizada', P, [('1/2 Pulgada', 2400, 20, 20)], {'desc': 'Tee roscada en hierro galvanizado.'}),
 ('Abrazadera', 'Acero Inoxidable', D, 'Plomeria', 'abrazadera', P, [('1/2 Pulgada', 850, 40, 30), ('3/4 Pulgada', 980, 34, 30)], {'desc': 'Abrazadera metálica de tornillo sin fin.'}),
 ('Llave', 'Lavaplatos Cuello Ganso', 'Aquaflor', 'Plomeria', 'llave-lavaplatos', P, [('1/2 Pulgada', 42000, 3, 2)], {'desc': 'Llave de lavaplatos cromada, cuello de ganso giratorio.'}),
 ('Tornillo', 'Drywall', 'Perno Fijo', 'Tornilleria y Fijacion', 'tornillo', T, [('6x1 Pulgada', 34, 1500, 3000), ('6x1-1/4 Pulgada', 41, 1200, 2500), ('6x2 Pulgada', 66, 800, 1500)], {'peso': [1.6, 1.9, 2.9], 'tramos': [(100, .80), (500, .70)], 'desc': 'Tornillo de punta fina para fijar láminas de drywall.'}),
 ('Alambre', 'Galvanizado', D, 'Tornilleria y Fijacion', 'alambre', T, [('18 Calibre', 162000, 2, 1)], {'rollo': 25, 'medida_venta': 'Kg', 'minimo': 0.5, 'desc': 'Alambre galvanizado para amarres. Rollo de 25 kilos; también se vende por kilo.'}),
 ('Candado', 'Laton', 'Guardian', 'Cerraduras y Seguridad', 'candado', A, [('30 mm', 9800, 8, 6), ('40 mm', 14200, 9, 6), ('50 mm', 19800, 5, 4)], {'desc': 'Candado de latón con arco de acero y dos llaves.'}),
 ('Llave Virgen', 'Residencial', 'Guardian', 'Cerraduras y Seguridad', 'llave-virgen', A, [('KW1 Ref', 750, 60, 80), ('SC1 Ref', 750, 50, 60), ('YA1 Ref', 850, 40, 50)], {'llave': True, 'precio': 5000, 'desc': 'Modelo de llave para sacar duplicado.'}),
 ('Pintura', 'Vinilo Blanco', 'Colorama', 'Pinturas y Acabados', 'pintura', B, [('1/4 Galón', 10900, 10, 8), ('1 Galón', 34000, 6, 6)], {'desc': 'Vinilo lavable para interiores, color blanco.'}),
 ('Silicona', 'Transparente', 'Sellamax', 'Pegantes y Selladores', 'silicona', B, [('280 mL', 7900, 12, 12)], {'desc': 'Silicona transparente multiusos con antihongos.'}),
 ('Pegante', 'Blanco Madera', 'Sellamax', 'Pegantes y Selladores', 'pegante', B, [('250 g', 4200, 12, 10), ('500 g', 7300, 0, 3)], {'desc': 'Pegante blanco para madera y papel.'}),
 ('Cinta', 'Aislante', 'Voltia', 'Cintas', 'cinta', E, [('3/4x10 Metro', 1900, 30, 40), ('3/4x20 Metro', 3400, 24, 24)], {'tramos': [(10, .90)], 'desc': 'Cinta aislante de PVC para empalmes eléctricos.'}),
 ('Amarra', 'Plastica Blanca', D, 'Empaque y Amarre', 'amarra', E, [('10 cm', 2900, 14, 10), ('20 cm', 5600, 12, 10), ('30 cm', 9200, 8, 6)], {'desc': 'Bolsa de 100 amarras plásticas.'}),
 ('Cabuya', 'Fique', D, 'Empaque y Amarre', 'cabuya', T, [('100 Metro', 8800, 5, 4)], {'desc': 'Rollo de cabuya de fique para amarrar.'}),
 ('Guantes', 'Vaqueta', 'Protek', 'Seguridad Industrial', 'guantes', A, [('9 Talla', 8900, 10, 8), ('10 Talla', 8900, 8, 8)], {'desc': 'Guantes de vaqueta para trabajo pesado.'}),
 ('Malla', 'Plastificada Verde', D, 'Cerramientos', 'malla', T, [('1x30 Metro', 98000, 1, 2)], {'rollo': 30, 'desc': 'Malla plastificada para cerramiento, de un metro de alto. Rollo de 30 metros; también se vende por metro.'}),
 ('Rodachin', 'Goma Roja', D, 'Herrajes', 'rodachin', T, [('2 Pulgada', 6900, 10, 8), ('3 Pulgada', 9800, 8, 4)], {'desc': 'Rodachín giratorio con platina y rueda de goma.'}),
]
CLIENTES = [  # nombre, documento, teléfono, dirección, correo
 ('Carlos Rodríguez', '1000000201', '3005550201', 'Calle 10 # 20-30', 'carlos@correo.example'), ('Marta Jiménez', '1000000202', '3005550202', 'Carrera 15 # 8-12', None),
 ('Obras Rivera SAS', '900000301', '3005550203', 'Avenida 5 # 40-18', 'compras@obrasrivera.example'), ('Pedro Salazar', '1000000204', '3005550204', None, None),
 ('Luz Ángela Moreno', '1000000205', '3005550205', 'Calle 22 # 14-09', None), ('Construcciones El Roble SAS', '900000302', '3005550206', 'Carrera 30 # 12-44', 'pagos@elroble.example'),
 ('Jorge Patiño', '1000000207', '3005550207', None, None), ('Conjunto Los Cerezos', '900000303', '3005550208', 'Calle 45 # 9-60', 'admin@loscerezos.example'),
 ('Nubia Castaño', '1000000209', '3005550209', 'Carrera 7 # 33-10', None), ('Electricista Iván Rojas', '1000000210', '3005550210', None, None),
]
PERSONAS = [  # clave, nombre, correo, rol, sueldo por día, teléfono
 ('admin', 'Daniela Pérez', 'daniela@costaazul.example', 'administrador', 80000, '3005550301'),
 ('jhon', 'Jhon Castro', 'jhon@costaazul.example', 'empleado', 58000, '3005550302'),
 ('marcela', 'Marcela Ruiz', 'marcela@costaazul.example', 'empleado', 58000, '3005550303'),
 ('andres', 'Andrés Gil', 'andres@costaazul.example', 'empleado', 56000, '3005550304'),
]
SERVICIOS = [('Corte de tubo', 'Corte a la medida', 2000), ('Instalación de candado', 'En puerta o reja', 15000), ('Domicilio cercano', 'Hasta 3 kilómetros', 6000)]
# Mapa inventado: código, nombre, tipo, x, y, ancho, fondo, alto, frente, cuerpo, color, niveles [(z, alto, forma, columnas)]
E4 = [(.15, .45, 'entrepano', 4), (.65, .4, 'casillas', 5), (1.1, .4, 'casillas', 5), (1.55, .4, 'entrepano', 4)]
MUEBLES = [
 ('ALM-A-M01', 'Mostrador principal', 'mostrador', 2.2, 2.4, 3.6, .6, 1.0, 'fachada', 'vitrina', '#2F5FA8', [(.1, .4, 'vidrio', 3), (.55, .4, 'vidrio', 3)]),
 ('ALM-A-V01', 'Vitrina de llaves', 'vitrina', .3, 2.4, 1.4, .5, 1.8, 'fachada', 'vitrina', '#8A8F98', [(.2, .5, 'vidrio', 2), (.75, .5, 'vidrio', 2), (1.3, .45, 'ganchos', 4)]),
 ('ALM-B-E01', 'Estante eléctrico', 'estante', .2, 3.7, .45, 2.4, 2.1, 'derecha', 'abierto', '#3E7CB1', E4),
 ('ALM-B-E02', 'Estante de iluminación', 'estante', .2, 6.3, .45, 2.0, 2.1, 'derecha', 'abierto', '#3E7CB1', E4),
 ('ALM-B-C01', 'Rack de cables', 'rack', 2.2, 4.0, 1.8, .5, 2.0, 'fondo', 'carretes', '#B4472F', [(.2, .5, 'carretes', 3), (.8, .5, 'carretes', 3), (1.4, .5, 'carretes', 3)]),
 ('ALM-C-G01', 'Góndola de tornillería', 'gondola', 4.8, 4.0, .6, 2.6, 1.7, 'derecha', 'cajonera', '#D9A514', [(.1, .4, 'gavetas', 8), (.55, .4, 'gavetas', 8), (1.0, .35, 'gavetas', 10), (1.4, .25, 'cajones', 6)]),
 ('ALM-C-P01', 'Panel de herramientas', 'pared', 8.2, 3.2, .15, 3.4, 2.2, 'izquierda', 'panel', '#4B5563', [(.5, .8, 'ganchos', 6), (1.35, .8, 'ganchos', 6)]),
 ('ALM-C-E03', 'Estante de PVC', 'estante', 7.9, 6.9, .45, 2.4, 2.1, 'izquierda', 'abierto', '#3E7CB1', [(.15, .45, 'canasta', 4), (.65, .4, 'casillas', 6), (1.1, .4, 'casillas', 6), (1.55, .4, 'entrepano', 3)]),
 ('ALM-D-E04', 'Estante de pinturas', 'estante', 2.4, 7.4, 2.2, .45, 2.0, 'fachada', 'abierto', '#7A5AA6', [(.15, .5, 'entrepano', 3), (.7, .5, 'entrepano', 3), (1.25, .5, 'entrepano', 3)]),
 ('B2-R01', 'Rack bodega 1', 'rack', .3, .6, .6, 3.4, 2.1, 'derecha', 'abierto', '#D9730D', [(.1, .6, 'entrepano', 3), (.75, .6, 'entrepano', 3), (1.4, .6, 'entrepano', 3)]),
 ('B2-R02', 'Rack bodega 2', 'rack', .3, 4.6, .6, 3.4, 2.1, 'derecha', 'abierto', '#D9730D', [(.1, .6, 'entrepano', 3), (.75, .6, 'entrepano', 3), (1.4, .6, 'entrepano', 3)]),
 ('B2-T01', 'Soporte de tubos', 'rack', 3.0, 1.0, 3.6, .6, 1.8, 'fondo', 'tubos', '#6B7280', [(.4, .5, 'tubos', 3), (1.0, .5, 'tubos', 3)]),
 ('B2-R03', 'Rack bodega 3', 'rack', 3.0, 4.6, 3.0, .6, 2.1, 'fachada', 'abierto', '#D9730D', [(.1, .6, 'entrepano', 3), (.75, .6, 'entrepano', 3), (1.4, .6, 'entrepano', 3)]),
]
ZONAS = [('ALM-A', 'Entrada y mostrador', 'almacen', 'P1', 0, 0, 8.6, 3.2), ('ALM-B', 'Pasillo eléctrico', 'almacen', 'P1', 0, 3.2, 4.4, 5.6),
 ('ALM-C', 'Pasillo de herramientas', 'almacen', 'P1', 4.4, 3.2, 4.2, 6.6), ('ALM-D', 'Pinturas', 'almacen', 'P1', 1.8, 7.0, 3.4, 1.4), ('B2', 'Bodega del segundo piso', 'bodega', 'P2', 0, 0, 8.6, 9)]
# foto del grupo: (casilla del almacén, casilla o nivel de la bodega)
LUGARES = {
 'alicate': ('ALM-C-P01-N1-C1', 'B2-R01-N1-C1'), 'destornillador': ('ALM-C-P01-N1-C2', 'B2-R01-N1-C1'), 'espatula': ('ALM-C-P01-N1-C3', 'B2-R01-N1-C2'), 'llave-mixta': ('ALM-C-P01-N1-C4', 'B2-R01-N1-C2'),
 'copa': ('ALM-C-P01-N1-C5', 'B2-R01-N1-C3'), 'taladro': ('ALM-A-M01-N1-C1', 'B2-R01-N2-C1'), 'cautin': ('ALM-A-M01-N1-C2', 'B2-R01-N2-C1'), 'flexometro': ('ALM-C-P01-N2-C1', 'B2-R01-N2-C2'),
 'nivel': ('ALM-C-P01-N2-C3', 'B2-R01-N2-C2'), 'broca': ('ALM-A-M01-N2-C1', 'B2-R01-N2-C3'), 'sierra-copa': ('ALM-A-M01-N2-C2', 'B2-R01-N2-C3'), 'disco': ('ALM-C-P01-N2-C5', 'B2-R01-N3-C1'),
 'cable-rojo': ('ALM-B-C01-N2-C1', 'B2-R02-N1-C1'), 'cable-azul': ('ALM-B-C01-N2-C2', 'B2-R02-N1-C2'), 'cable-verde': ('ALM-B-C01-N2-C3', 'B2-R02-N1-C3'), 'alambre': ('ALM-B-C01-N1-C1', 'B2-R02-N1-C3'),
 'interruptor': ('ALM-B-E01-N2-C1', 'B2-R02-N2-C1'), 'toma': ('ALM-B-E01-N2-C2', 'B2-R02-N2-C1'), 'regleta': ('ALM-B-E01-N2-C4', 'B2-R02-N2-C2'), 'tablero': ('ALM-B-E01-N1-C1', 'B2-R02-N2-C2'),
 'conector-rj45': ('ALM-B-E01-N3-C1', 'B2-R02-N2-C3'), 'cinta': ('ALM-B-E01-N3-C3', 'B2-R02-N2-C3'), 'amarra': ('ALM-B-E01-N3-C4', 'B2-R02-N2-C3'), 'bombillo': ('ALM-B-E02-N2-C2', 'B2-R02-N3-C1'),
 'panel-led': ('ALM-B-E02-N3-C1', 'B2-R02-N3-C2'), 'codo-pvc': ('ALM-C-E03-N2-C1', 'B2-R03-N1-C1'), 'tee-pvc': ('ALM-C-E03-N2-C3', 'B2-R03-N1-C1'), 'tubo': (None, 'B2-T01-N1-C1'),
 'limpiador-pvc': ('ALM-C-E03-N4-C1', 'B2-R03-N1-C2'), 'codo-galvanizado': ('ALM-C-E03-N3-C1', 'B2-R03-N1-C3'), 'tee-galvanizada': ('ALM-C-E03-N3-C3', 'B2-R03-N1-C3'), 'abrazadera': ('ALM-C-E03-N3-C5', 'B2-R03-N1-C3'),
 'llave-lavaplatos': ('ALM-C-E03-N4-C2', 'B2-R03-N2-C1'), 'tornillo': ('ALM-C-G01-N2-C2', 'B2-R03-N2-C2'), 'candado': ('ALM-A-V01-N1-C1', 'B2-R03-N2-C3'), 'llave-virgen': ('ALM-A-V01-N3-C1', 'B2-R03-N2-C3'),
 'pintura': ('ALM-D-E04-N1-C1', 'B2-R03-N3-C1'), 'silicona': ('ALM-D-E04-N2-C1', 'B2-R03-N3-C2'), 'pegante': ('ALM-D-E04-N2-C2', 'B2-R03-N3-C2'), 'cabuya': ('ALM-C-E03-N1-C1', 'B2-R03-N3-C3'),
 'guantes': ('ALM-C-P01-N2-C6', 'B2-R03-N3-C3'), 'malla': ('ALM-C-E03-N1-C3', 'B2-R03-N3-C3'), 'rodachin': ('ALM-C-E03-N1-C4', 'B2-R03-N3-C3'),
}
