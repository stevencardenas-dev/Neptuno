import assert from 'node:assert/strict';
import { test } from 'node:test';
import { esquemaCrear, validar } from '../src/radicados/validacion.js';

// HU-019 y HU-039: el backlog nombra «título» y «resumen» y pide NIT entre los
// metadatos extendidos. La API conserva sus nombres internos pero acepta los del backlog.

const base = {
  tipoDocumentalId: '11111111-1111-4111-8111-111111111111',
  areaId: '44444444-4444-4444-8444-444444444444',
  asunto: 'Compra de papelería',
  remitente: 'Ana Gómez',
  destinatario: 'Compras',
  fechaDocumento: '2026-10-07',
  folios: 2,
  origen: 'INTERNO',
};

test('HU-019: título y resumen son alias de asunto y comentarios', () => {
  const datos = validar(esquemaCrear, { ...base, asunto: undefined, titulo: 'Compra', resumen: 'Urgente' });
  assert.equal(datos.asunto, 'Compra');
  assert.equal(datos.comentarios, 'Urgente');
  assert.equal(datos.titulo, undefined);
  assert.equal(datos.resumen, undefined);
});

test('HU-039: el NIT se captura como metadato extendido', () => {
  const datos = validar(esquemaCrear, { ...base, nit: '900123456-7' });
  assert.equal(datos.nit, '900123456-7');
  assert.throws(() => validar(esquemaCrear, { ...base, nit: 'x'.repeat(41) }),
    (error) => error.detalles.some((detalle) => /NIT/.test(detalle)));
});
