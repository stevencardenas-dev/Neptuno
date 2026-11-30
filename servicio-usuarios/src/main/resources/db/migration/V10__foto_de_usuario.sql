-- Foto de perfil. Los bytes viven en su propia tabla para que los listados de usuarios no
-- los arrastren; el usuario solo guarda cuándo cambió (sirve para refrescar cachés).
alter table usuario add column foto_actualizada_en datetime(6) null;

create table usuario_foto (
    usuario_id  binary(16)  not null,
    tipo        varchar(20) not null,
    contenido   longblob    not null,
    primary key (usuario_id),
    constraint fk_usuario_foto_usuario foreign key (usuario_id) references usuario (id) on delete cascade
) engine = InnoDB default charset = utf8mb4;
