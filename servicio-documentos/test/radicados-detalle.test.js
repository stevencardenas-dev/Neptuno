import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crearServicioRadicados } from '../src/radicados/servicio.js';
import { crearRepositorioMemoria } from '../src/radicados/repositorio-memoria.js';

// HU-020: el detalle del radicado incluye metadatos, anexos y estado sin obligar al
// cliente a hacer otra petición.

const radicadoBase = {
  origen: 'INTERNO', clase: 'ORIGINAL', tipoDocumentalId: '11111111-1111-4111-8111-111111111111',
  asunto: 'Compra', remitente: 'Ana', destinatario: 'Compras', fechaDocumento: '2026-10-07',
  folios: 1, estado: 'RADICADO', radicadoPor: '55555555-5555-4555-8555-555555555555', radicadoEn: new Date(),
};

async function escenario(anexos) {
  const repo = crearRepositorioMemoria();
  const radicado = await repo.insertar(radicadoBase, { fecha: '2026-10-07' }, () => ({}));
  const servicio = crearServicioRadicados({ repo, catalogos: {}, anexos });
  return { servicio, radicado };
}

test('el detalle trae los anexos del radicado', async () => {
  const anexos = [{ id: 'anexo-1', nombreOriginal: 'soporte.pdf' }];
  const { servicio, radicado } = await escenario({ async listar() { return anexos; } });
  const detalle = await servicio.obtener(radicado.id);
  assert.equal(detalle.asunto, 'Compra');
  assert.deepEqual(detalle.anexos, anexos);
});

test('un fallo del almacén no impide consultar los metadatos', async () => {
  const { servicio, radicado } = await escenario({
    async listar() { throw new Error('MinIO no responde'); },
  });
  const original = console.warn;
  console.warn = () => {};
  try {
    const detalle = await servicio.obtener(radicado.id);
    assert.deepEqual(detalle.anexos, []);
    assert.match(detalle.advertencia, /anexos/);
  } finally {
    console.warn = original;
  }
});
