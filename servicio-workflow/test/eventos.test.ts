import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PoolConnection } from 'mysql2/promise';
import { registrarEvento } from '../src/bandeja';
import { sobreDe } from '../src/eventos';

// HU-045: el estado anterior, el nuevo y la observación deben viajar como campos
// propios del evento. Si se pierden en cualquiera de los dos extremos, la bitácora
// no puede cumplir la historia.

test('registrarEvento guarda el cambio de estado en la bandeja de salida', async () => {
  const consultas: { sql: string; params: unknown[] }[] = [];
  const cx = {
    async query(sql: string, params: unknown[]) {
      consultas.push({ sql, params });
      return [[]];
    },
  } as unknown as PoolConnection;

  await registrarEvento(cx, {
    tipo: 'tramite.aprobado',
    entidad: 'tramite',
    entidadId: 'tramite-1',
    actor: { id: 'actor-1', correo: 'ana@neptuno.gov.co' },
    estadoAnterior: 'Revisión',
    estadoNuevo: 'Aprobado',
    observacion: 'Observaciones del aprobador',
    detalle: { tramiteId: 'tramite-1' },
  });

  const consulta = consultas[0];
  assert.match(consulta.sql, /estado_anterior, estado_nuevo/);
  assert.match(consulta.sql, /observacion, ocurrido_en/);
  assert.deepEqual(consulta.params.slice(-3), ['Revisión', 'Aprobado', 'Observaciones del aprobador']);
});

test('el sobre publicado conserva el cambio de estado para ms-audit-infra', () => {
  const sobre = sobreDe({
    id: 'evento-1',
    tipo: 'tramite.rechazado',
    entidad: 'tramite',
    entidadId: 'tramite-1',
    actorId: 'actor-1',
    actorCorreo: 'ana@neptuno.gov.co',
    detalle: { tramiteId: 'tramite-1' },
    ocurridoEn: new Date('2026-11-24T12:00:00.000Z'),
    estadoAnterior: 'Revisión',
    estadoNuevo: 'Devuelto',
    observacion: 'Falta el NIT',
  });

  assert.equal(sobre.estadoAnterior, 'Revisión');
  assert.equal(sobre.estadoNuevo, 'Devuelto');
  assert.equal(sobre.observacion, 'Falta el NIT');
  assert.equal(sobre.servicio, 'servicio-workflow');
  assert.equal(sobre.ocurridoEn, '2026-11-24T12:00:00.000Z');
});

test('los eventos sin cambio de estado publican nulos, sin romper el sobre', () => {
  const sobre = sobreDe({
    id: 'evento-2',
    tipo: 'flujo.publicado',
    entidad: 'flujo',
    entidadId: 'flujo-1',
    actorId: null,
    actorCorreo: null,
    detalle: {},
    ocurridoEn: new Date('2026-11-24T12:00:00.000Z'),
  });

  assert.equal(sobre.estadoAnterior, null);
  assert.equal(sobre.estadoNuevo, null);
  assert.equal(sobre.observacion, null);
});
