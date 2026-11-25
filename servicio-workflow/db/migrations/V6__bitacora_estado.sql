-- HU-045: los cambios de estado viajan a ms-audit-infra con el estado anterior,
-- el nuevo y la observación como campos propios del evento (no dentro de `datos`).
alter table evento_saliente
  add column estado_anterior varchar(160) null after datos,
  add column estado_nuevo varchar(160) null after estado_anterior,
  add column observacion varchar(2000) null after estado_nuevo;
