-- Prueba local de la migración web (2026-12-16). Datos inventados (nada de producción). Nunca correr en producción.
insert into public.configuracion_negocio (nombre, nit, direccion, telefono, email, ciudad, whatsapp_negocio, logo_url)
values ('Ferreteria Prueba', '000000000-0', 'Calle 1 # 2-3', '3000000000', 'prueba@ejemplo.com', 'Ciudad Prueba', '573000000000', 'https://ejemplo.com/logo.png');

insert into public.categorias_producto (id, nombre, imagen_url) values
 ('11111111-0000-0000-0000-000000000001', 'Herramientas', null),
 ('11111111-0000-0000-0000-000000000002', 'Electricos', 'https://ejemplo.com/elec.png');

insert into public.producto_familias (id, nombre_base) values
 ('22222222-0000-0000-0000-000000000001', 'Martillo'),
 ('22222222-0000-0000-0000-000000000002', 'Cable'),
 ('22222222-0000-0000-0000-000000000003', 'Tornillo');

insert into public.productos (id, nombre, codigo, categoria_id, familia_id, caracteristica, marca, unidad_medida, orden_medida,
  precio_venta, precio_costo_base, stock_bodega, stock_almacen, stock_minimo, vender_por_fraccion, medida_venta, precio_por_unidad_medida, remanente_fraccion, imagen_url, imagen_subida, ubicacion) values
 ('33333333-0000-0000-0000-000000000001','Martillo una 16oz','COD-0001','11111111-0000-0000-0000-000000000001','22222222-0000-0000-0000-000000000001','una','Stanley','16oz',1,25000,12000,5,5,2,false,null,null,0,'https://ejemplo.com/m16.png',null,'Estante A'),
 ('33333333-0000-0000-0000-000000000002','Martillo una 20oz','COD-0002','11111111-0000-0000-0000-000000000001','22222222-0000-0000-0000-000000000001','una','Stanley','20oz',2,30000,15000,0,1,2,false,null,null,0,null,'productos/m20.png','Estante A'),
 ('33333333-0000-0000-0000-000000000003','Martillo una 20 oz','COD-0003','11111111-0000-0000-0000-000000000001','22222222-0000-0000-0000-000000000001','una','Stanley','20 OZ',3,31000,15000,0,0,2,false,null,null,0,null,null,'Estante A'),
 ('33333333-0000-0000-0000-000000000004','Cable THHN 12','COD-0004','11111111-0000-0000-0000-000000000002','22222222-0000-0000-0000-000000000002','THHN','Generica','12',1,150000,90000,0,0,1,true,'metro',2000,35,null,null,'Bodega'),
 ('33333333-0000-0000-0000-000000000005','Tornillo drywall 1"','COD-0005','11111111-0000-0000-0000-000000000001','22222222-0000-0000-0000-000000000003','drywall','Generica','1"',1,100,40,500,500,50,false,null,null,0,null,null,'Caja 3'),
 ('33333333-0000-0000-0000-000000000006','Producto inactivo','COD-0006','11111111-0000-0000-0000-000000000001','22222222-0000-0000-0000-000000000003','x','Generica','1',1,100,40,10,0,0,false,null,null,0,null,null,null),
 ('33333333-0000-0000-0000-000000000007','Prueba sistema','COD-0007','11111111-0000-0000-0000-000000000001','22222222-0000-0000-0000-000000000003','y','Prueba sistema','1',1,100,40,10,0,0,false,null,null,0,null,null,null),
 ('33333333-0000-0000-0000-000000000008','Sin precio','COD-0008','11111111-0000-0000-0000-000000000001','22222222-0000-0000-0000-000000000003','z','Generica','1',1,0,0,10,0,0,false,null,null,0,null,null,null);
update public.productos set activo = false where codigo = 'COD-0006';

insert into public.precios_cantidad (producto_id, cantidad_minima, precio_unitario) values
 ('33333333-0000-0000-0000-000000000005', 100, 80), ('33333333-0000-0000-0000-000000000005', 1000, 60);

insert into public.clientes (nombre, telefono, nit_cc, direccion) values ('Cliente Secreto', '3111111111', '123456', 'Casa privada');
insert into public.profiles (id, nombre_completo, rol) values ('44444444-0000-0000-0000-000000000001', 'Admin Prueba', 'administrador'),
 ('44444444-0000-0000-0000-000000000002', 'Empleado Prueba', 'empleado');

-- Para que los empleados de prueba puedan editar productos y para medir tiempos como en producción.
create policy productos_update_prueba on public.productos for update to authenticated using (true);
create index idx_productos_familia_id on public.productos using btree (familia_id) where (familia_id is not null);
