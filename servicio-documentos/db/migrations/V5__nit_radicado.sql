-- HU-039: el NIT forma parte de los metadatos extendidos que pide el backlog.
alter table radicado add column nit varchar(40) null after entidad_id;
