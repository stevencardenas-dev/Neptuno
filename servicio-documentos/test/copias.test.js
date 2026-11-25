import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crearServicioCopias } from '../src/copias/servicio.js';

// HU-041, HU-042: una copia se envía a un usuario activo y solo su destinatario la ve
// y la marca como leída.

const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const RADICADO = uuid(1);
const AUTOR = uuid(2);
const DESTINO = uuid(3);
const actor = { id: AUTOR, correo: 'ana@neptuno.gov.co', token: 'token' };

function escenario({ existeDestino = true, estado = 'RADICADO' } = {}) {
  const creadas = [];
  const repo = {
    radicado: async () => ({ id: RADICADO, codigo: '20261028010001', asunto: 'Compra', origen: 'INTERNO', estado }),
    crearLote: async (datos, quien) => {
      creadas.push(...datos.map((d) => ({ ...d, actor: quien.id })));
      return datos.map((d, i) => ({ id: uuid(90 + i), ...d, radicado: { id: RADICADO } }));
    },
    bandeja: async (destinatario, opciones) => [{ destinatarioId: destinatario, ...opciones }],
    enviadas: async () => [],
    obtener: async () => ({ id: uuid(9), destinatarioId: DESTINO }),
    marcarLeida: async (id, destinatario) => ({ id, destinatarioId: destinatario, actualizada: true }),
  };
  const catalogos = { usuario: async () => (existeDestino ? { id: DESTINO } : null) };
  return { servicio: crearServicioCopias({ repo, catalogos }), creadas };
}

test('enviar una copia valida el destinatario y la registra', async () => {
  const { servicio, creadas } = escenario();
  const copia = await servicio.enviar(actor, RADICADO, { destinatarioId: DESTINO, mensaje: 'Para tu revisión' });
  assert.equal(creadas.length, 1);
  assert.equal(creadas[0].destinatarioId, DESTINO);
  assert.equal(copia.mensaje, 'Para tu revisión');
});

test('HU-041: una sola petición envía copias a varios destinatarios', async () => {
  const { servicio, creadas } = escenario();
  const copias = await servicio.enviar(actor, RADICADO, {
    destinatarios: [DESTINO, uuid(4), uuid(5)],
    mensaje: 'Para los tres',
  });
  assert.equal(copias.length, 3);
  assert.equal(creadas.length, 3);
  assert.deepEqual(creadas.map((c) => c.destinatarioId), [DESTINO, uuid(4), uuid(5)]);
  assert.ok(creadas.every((c) => c.radicadoId === RADICADO && c.mensaje === 'Para los tres'));
});

test('HU-041: no se envían dos copias al mismo destinatario ni a uno inactivo', async () => {
  const { servicio, creadas } = escenario();
  await assert.rejects(
    servicio.enviar(actor, RADICADO, { destinatarios: [DESTINO, DESTINO] }),
    (error) => error.estado === 400,
  );
  assert.equal(creadas.length, 0);
  const inactivo = escenario({ existeDestino: false });
  await assert.rejects(
    inactivo.servicio.enviar(actor, RADICADO, { destinatarios: [DESTINO, uuid(4)] }),
    (error) => error.estado === 400 && /no existe o está inactivo/.test(error.message),
  );
});

test('no se envía copia a un usuario inactivo ni a uno mismo', async () => {
  const inactivo = escenario({ existeDestino: false });
  await assert.rejects(
    inactivo.servicio.enviar(actor, RADICADO, { destinatarioId: DESTINO }),
    (error) => error.estado === 400 && /no existe o está inactivo/.test(error.message),
  );
  const propio = escenario();
  await assert.rejects(
    propio.servicio.enviar(actor, RADICADO, { destinatarioId: AUTOR }),
    (error) => error.estado === 400 && /ti mismo/.test(error.message),
  );
});

test('un radicado anulado no recibe copias', async () => {
  const { servicio } = escenario({ estado: 'ANULADO' });
  await assert.rejects(
    servicio.enviar(actor, RADICADO, { destinatarioId: DESTINO }),
    (error) => error.estado === 409,
  );
});

test('la bandeja es la del destinatario y solo él marca la copia como leída', async () => {
  const { servicio } = escenario();
  assert.deepEqual(await servicio.bandeja({ id: DESTINO }), [{ destinatarioId: DESTINO, soloNoLeidas: false }]);
  await assert.rejects(
    servicio.marcarLeida({ id: AUTOR }, uuid(9)),
    (error) => error.estado === 404,
  );
  assert.equal((await servicio.marcarLeida({ id: DESTINO }, uuid(9))).actualizada, true);
});
