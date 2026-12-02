create table if not exists subtipo_documental (
 id binary(16) not null primary key,
 tipo_documental_id binary(16) null,
 tipo_nombre varchar(120) not null,
 nombre varchar(120) not null,
 campos json not null,
 unique key uk_subtipo_tipo_nombre (tipo_nombre, nombre)
) engine = InnoDB default charset = utf8mb4;

alter table radicado add column subtipo_documental_id binary(16) null,
 add column metadatos json null,
 add constraint fk_radicado_subtipo foreign key (subtipo_documental_id) references subtipo_documental(id);

insert into subtipo_documental (id,tipo_nombre,nombre,campos) values (uuid_to_bin(uuid()),'Solicitud de viáticos','Comisión de servicio','[{"clave": "destino", "etiqueta": "Destino", "tipo": "texto", "obligatorio": true}, {"clave": "valor", "etiqueta": "Valor solicitado (COP)", "tipo": "numero", "obligatorio": true}, {"clave": "objeto", "etiqueta": "Objeto de la comisión", "tipo": "texto", "obligatorio": true}, {"clave": "fechaSalida", "etiqueta": "Fecha de salida", "tipo": "fecha", "obligatorio": true}, {"clave": "fechaRegreso", "etiqueta": "Fecha de regreso", "tipo": "fecha", "obligatorio": true}]');
insert into subtipo_documental (id,tipo_nombre,nombre,campos) values (uuid_to_bin(uuid()),'Solicitud de viáticos','Legalización de viáticos','[{"clave": "destino", "etiqueta": "Destino", "tipo": "texto", "obligatorio": true}, {"clave": "valor", "etiqueta": "Valor ejecutado (COP)", "tipo": "numero", "obligatorio": true}, {"clave": "objeto", "etiqueta": "Objeto de la comisión", "tipo": "texto", "obligatorio": true}]');
insert into subtipo_documental (id,tipo_nombre,nombre,campos) values (uuid_to_bin(uuid()),'Factura','Compra de bienes','[{"clave": "numeroFactura", "etiqueta": "Número de factura", "tipo": "texto", "obligatorio": true}, {"clave": "valor", "etiqueta": "Valor total (COP)", "tipo": "numero", "obligatorio": true}]');
insert into subtipo_documental (id,tipo_nombre,nombre,campos) values (uuid_to_bin(uuid()),'Factura','Prestación de servicios','[{"clave": "numeroFactura", "etiqueta": "Número de factura", "tipo": "texto", "obligatorio": true}, {"clave": "valor", "etiqueta": "Valor total (COP)", "tipo": "numero", "obligatorio": true}]');
insert into subtipo_documental (id,tipo_nombre,nombre,campos) values (uuid_to_bin(uuid()),'Orden de compra','Bienes','[{"clave": "objeto", "etiqueta": "Objeto de la compra", "tipo": "texto", "obligatorio": true}, {"clave": "valor", "etiqueta": "Valor (COP)", "tipo": "numero", "obligatorio": true}]');
insert into subtipo_documental (id,tipo_nombre,nombre,campos) values (uuid_to_bin(uuid()),'Orden de compra','Servicios','[{"clave": "objeto", "etiqueta": "Servicio solicitado", "tipo": "texto", "obligatorio": true}, {"clave": "valor", "etiqueta": "Valor (COP)", "tipo": "numero", "obligatorio": true}]');
insert into subtipo_documental (id,tipo_nombre,nombre,campos) values (uuid_to_bin(uuid()),'Contrato','Suministro','[{"clave": "objeto", "etiqueta": "Objeto contractual", "tipo": "texto", "obligatorio": true}, {"clave": "valor", "etiqueta": "Valor (COP)", "tipo": "numero", "obligatorio": true}]');
insert into subtipo_documental (id,tipo_nombre,nombre,campos) values (uuid_to_bin(uuid()),'Contrato','Prestación de servicios','[{"clave": "objeto", "etiqueta": "Objeto contractual", "tipo": "texto", "obligatorio": true}, {"clave": "valor", "etiqueta": "Valor (COP)", "tipo": "numero", "obligatorio": true}]');
insert into subtipo_documental (id,tipo_nombre,nombre,campos) values (uuid_to_bin(uuid()),'Resolución','Administrativa','[{"clave": "objeto", "etiqueta": "Objeto de la resolución", "tipo": "texto", "obligatorio": true}]');
insert into subtipo_documental (id,tipo_nombre,nombre,campos) values (uuid_to_bin(uuid()),'Resolución','Presupuestal','[{"clave": "objeto", "etiqueta": "Objeto de la resolución", "tipo": "texto", "obligatorio": true}, {"clave": "valor", "etiqueta": "Valor (COP)", "tipo": "numero", "obligatorio": true}]');
insert into subtipo_documental (id,tipo_nombre,nombre,campos) values (uuid_to_bin(uuid()),'Cuenta de cobro','Honorarios','[{"clave": "periodo", "etiqueta": "Periodo cobrado", "tipo": "texto", "obligatorio": true}, {"clave": "valor", "etiqueta": "Valor (COP)", "tipo": "numero", "obligatorio": true}]');
insert into subtipo_documental (id,tipo_nombre,nombre,campos) values (uuid_to_bin(uuid()),'Cuenta de cobro','Reembolso','[{"clave": "objeto", "etiqueta": "Concepto del reembolso", "tipo": "texto", "obligatorio": true}, {"clave": "valor", "etiqueta": "Valor (COP)", "tipo": "numero", "obligatorio": true}]');
insert into subtipo_documental (id,tipo_nombre,nombre,campos) values (uuid_to_bin(uuid()),'Memorando','Informativo','[{"clave": "objeto", "etiqueta": "Tema", "tipo": "texto", "obligatorio": true}]');
insert into subtipo_documental (id,tipo_nombre,nombre,campos) values (uuid_to_bin(uuid()),'Memorando','Solicitud interna','[{"clave": "objeto", "etiqueta": "Solicitud", "tipo": "texto", "obligatorio": true}]');
insert into subtipo_documental (id,tipo_nombre,nombre,campos) values (uuid_to_bin(uuid()),'Acta','Reunión','[{"clave": "lugar", "etiqueta": "Lugar de la reunión", "tipo": "texto", "obligatorio": true}, {"clave": "participantes", "etiqueta": "Participantes", "tipo": "texto", "obligatorio": true}]');
insert into subtipo_documental (id,tipo_nombre,nombre,campos) values (uuid_to_bin(uuid()),'Acta','Visita técnica','[{"clave": "lugar", "etiqueta": "Lugar de la visita", "tipo": "texto", "obligatorio": true}, {"clave": "objeto", "etiqueta": "Objeto de la visita", "tipo": "texto", "obligatorio": true}]');
insert into subtipo_documental (id,tipo_nombre,nombre,campos) values (uuid_to_bin(uuid()),'Acta','Entrega','[{"clave": "objeto", "etiqueta": "Elementos entregados", "tipo": "texto", "obligatorio": true}]');
