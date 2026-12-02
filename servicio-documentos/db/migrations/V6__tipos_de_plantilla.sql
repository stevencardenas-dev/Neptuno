create table if not exists plantilla_tipo_documental (
    plantilla_id       binary(16) not null,
    tipo_documental_id binary(16) not null,
    primary key (plantilla_id, tipo_documental_id),
    constraint fk_plantilla_tipo_plantilla foreign key (plantilla_id) references plantilla (id) on delete cascade
) engine = InnoDB default charset = utf8mb4;
