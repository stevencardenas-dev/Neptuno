import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crearServicioAnexos } from '../src/anexos/servicio.js';

// HU-028: además de la descarga por el servicio, la lista ofrece una URL prefirmada
// para visualizar el soporte directamente desde el almacén.

test('la lista de anexos incluye la URL prefirmada del almacén', async () => {
  const anexo = { id: 'a1', nombreOriginal: 'soporte.pdf', objetoClave: 'radicados/r1/soporte.pdf' };
  const repo = {
    radicadoExiste: async () => 'RADICADO',
    listar: async () => [anexo],
  };
  const almacen = {
    urlDescarga: async (clave, segundos) => `https://minio.local/${clave}?exp=${segundos}`,
  };
  const servicio = crearServicioAnexos({ repo, almacen });
  const lista = await servicio.listar('r1');
  assert.equal(lista[0].urlDescarga, `https://minio.local/${anexo.objetoClave}?exp=300`);
});

test('si el almacén no ofrece URLs, la lista sigue funcionando', async () => {
  const anexo = { id: 'a1', objetoClave: 'clave' };
  const servicio = crearServicioAnexos({
    repo: { radicadoExiste: async () => 'RADICADO', listar: async () => [anexo] },
    almacen: {},
  });
  assert.deepEqual(await servicio.listar('r1'), [anexo]);
});
