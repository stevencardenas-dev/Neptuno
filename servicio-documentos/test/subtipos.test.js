import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validarMetadatos } from '../src/radicados/subtipos.js';

const campo = (clave, tipo = 'texto') => ({ clave, etiqueta: clave, tipo, obligatorio: true });
const repo = { subtipos: async () => [{
  id: 'comision', campos: [campo('destino'), campo('valor', 'numero'), campo('fechaSalida', 'fecha'), campo('fechaRegreso', 'fecha')],
}] };
const catalogos = { tipoDocumental: async () => ({ nombre: 'Solicitud de viáticos' }) };
const datos = { tipoDocumentalId: 'viaticos', subtipoDocumentalId: 'comision',
  metadatos: { destino: 'Pamplona', valor: '180000', fechaSalida: '2026-12-01', fechaRegreso: '2026-12-02' } };

test('valida los datos de la comisión y conserva el soporte para radicados anteriores', async () => {
  await validarMetadatos(repo, catalogos, {}, datos);
  await validarMetadatos(repo, catalogos, {}, {});
});

test('rechaza subtipos ajenos, datos sin subtipo y campos fuera del subtipo', async () => {
  for (const cambios of [
    { subtipoDocumentalId: 'otro' },
    { subtipoDocumentalId: null },
    { metadatos: { ...datos.metadatos, noPermitido: 'dato' } },
  ]) {
    await assert.rejects(validarMetadatos(repo, catalogos, {}, { ...datos, ...cambios }), { estado: 400 });
  }
});

test('valida fechas reales, orden del viaje, campos obligatorios y valores positivos', async () => {
  for (const cambios of [
    { destino: '' }, { valor: '-1' }, { valor: '180.000,00' }, { fechaSalida: '2026-02-30' },
    { fechaRegreso: '2026-11-30' },
  ]) {
    await assert.rejects(validarMetadatos(repo, catalogos, {}, {
      ...datos, metadatos: { ...datos.metadatos, ...cambios },
    }), { estado: 400 });
  }
});

test('una edición de asunto valida los metadatos guardados sin exigir digitarlos otra vez', async () => {
  await validarMetadatos(repo, catalogos, {}, { asunto: 'Asunto corregido' }, datos);
});
