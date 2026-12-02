import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { Readable } from 'node:stream';
import { SignJWT } from 'jose';
import { crearApp } from '../src/app.js';
import { crearRepositorioMemoria } from '../src/radicados/repositorio-memoria.js';

// HU-028, HU-029: las rutas de descarga y borrado se comprueban por HTTP. Las pruebas de
// `anexos.test.js` solo cubren la validación del archivo, así que un error en la ruta
// (permiso, motivo, cabeceras) pasaría desapercibido.

const SECRETO = 'secreto-de-pruebas-con-mas-de-32-caracteres';
const CLAVE_SERVICIOS = 'clave-entre-servicios-de-pruebas';
const EMISOR = 'neptuno-ms-auth-catalogs';
const USUARIO = '55555555-5555-4555-8555-555555555555';
const OTRO_USUARIO = '55555555-5555-4555-8555-555555555556';
const ANEXO = '66666666-6666-4666-8666-666666666666';
const ANEXO_AJENO = '66666666-6666-4666-8666-666666666667';
const ARCHIVO_EXPEDIENTE = '66666666-6666-4666-8666-666666666668';
const ANEXO_ELIMINADO = '66666666-6666-4666-8666-666666666669';
const RADICADO = '77777777-7777-4777-8777-777777777777';
const OTRO_RADICADO = '77777777-7777-4777-8777-777777777778';
const COPIA = '88888888-8888-4888-8888-888888888888';
const DOCUMENTO = '99999999-9999-4999-8999-999999999999';
const CARPETA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const CONTENIDO = Buffer.from('%PDF-1.4 contenido de prueba');

async function token(permisos, usuario) {
  return new SignJWT({ typ: 'ACCESO', correo: 'ana@neptuno.gov.co', areaId: null, roles: ['Radicador'], permisos })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(usuario)
    .setIssuer(EMISOR)
    .setExpirationTime('5m')
    .sign(new TextEncoder().encode(SECRETO));
}

describe('rutas HTTP de anexos', () => {
  let servidor, base, eliminados, aperturas;

  before(async () => {
    eliminados = [];
    aperturas = [];
    const metadatos = { extension: 'pdf', tipoMime: 'application/pdf', tamanoBytes: CONTENIDO.length, eliminadoEn: null };
    const anexos = [
      { ...metadatos, id: ANEXO, radicadoId: RADICADO, nombreOriginal: 'factura.pdf', objetoClave: 'radicados/1/factura.pdf' },
      { ...metadatos, id: ANEXO_AJENO, radicadoId: OTRO_RADICADO, nombreOriginal: 'recibo.pdf', objetoClave: 'radicados/2/recibo.pdf' },
      { ...metadatos, id: ARCHIVO_EXPEDIENTE, documentoExpedienteId: DOCUMENTO,
        nombreOriginal: 'Informe — revisión.pdf', objetoClave: 'expediente/informe.pdf' },
      { ...metadatos, id: ANEXO_ELIMINADO, radicadoId: RADICADO, eliminadoEn: new Date() },
    ];
    const repoAnexos = {
      async obtener(id) { return anexos.find((anexo) => anexo.id === id) ?? null; },
      async radicadoExiste(id) { return id === RADICADO ? 'ANULADO' : null; },
      async documentoExpedienteExiste(id) { return id === DOCUMENTO; },
      async listar(id) { return anexos.filter((anexo) => anexo.radicadoId === id && !anexo.eliminadoEn); },
      async listarDeDocumento(id) { return anexos.filter((anexo) => anexo.documentoExpedienteId === id); },
      async eliminar(id, motivo, actor) {
        eliminados.push({ id, motivo, actor: actor.id });
        return { id, eliminadoEn: new Date().toISOString(), motivo };
      },
    };
    const almacen = {
      async abrir(clave) {
        aperturas.push(clave);
        return Readable.from([CONTENIDO]);
      },
    };
    const app = crearApp({
      config: { claveServicios: CLAVE_SERVICIOS, jwt: { secreto: SECRETO, emisor: EMISOR } },
      repo: crearRepositorioMemoria(),
      catalogos: {},
      repoAnexos,
      repoCopias: {
        async obtener(id) { return id === COPIA ? { id, destinatarioId: USUARIO, radicadoId: RADICADO } : null; },
      },
      repoExpediente: {
        async carpetaDeRadicado(id) { return id === RADICADO ? CARPETA : null; },
        async carpeta(id) { return id === CARPETA ? { id, estado: 'ACTIVO' } : null; },
        async nivelAcceso(actor) { return actor.id === USUARIO ? 'VER' : null; },
        async documento(id) { return id === DOCUMENTO ? { id, carpetaId: CARPETA } : null; },
      },
      almacen,
    });
    await new Promise((ok) => { servidor = app.listen(0, ok); });
    base = `http://127.0.0.1:${servidor.address().port}/api/documentos`;
  });
  after(() => servidor.close());

  async function llamar(metodo, ruta, { cuerpo, permisos = [], usuario = USUARIO } = {}) {
    const res = await fetch(base + ruta, {
      method: metodo,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token(permisos, usuario)}` },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });
    const texto = await res.text();
    let datos;
    try { datos = JSON.parse(texto); } catch { datos = texto; }
    return { estado: res.status, datos, cabeceras: res.headers };
  }

  it('HU-028: descarga el archivo con su nombre y tipo', async () => {
    const res = await llamar('GET', `/anexos/${ANEXO}/descarga`, { permisos: ['radicados:consultar'] });
    assert.equal(res.estado, 200);
    assert.equal(res.cabeceras.get('content-type'), 'application/pdf');
    assert.match(res.cabeceras.get('content-disposition'), /factura\.pdf/);
    assert.equal(res.datos, CONTENIDO.toString());
  });

  it('HU-028: sin permiso de consulta responde 403', async () => {
    const res = await llamar('GET', `/anexos/${ANEXO}/descarga`, { permisos: [] });
    assert.equal(res.estado, 403);
  });

  it('entrega a workflow únicamente anexos vigentes del radicado solicitado', async () => {
    const url = (id) => `${base}/interno/radicados/${RADICADO}/anexos/${id}/descarga`;
    const headers = { 'X-Servicio-Clave': CLAVE_SERVICIOS };
    const antes = aperturas.length;
    assert.equal((await fetch(url(ANEXO))).status, 403);
    for (const id of [ANEXO_AJENO, ARCHIVO_EXPEDIENTE, ANEXO_ELIMINADO]) {
      assert.equal((await fetch(url(id), { headers })).status, 404);
    }
    assert.equal(aperturas.length, antes);

    const respuesta = await fetch(url(ANEXO), { headers });
    assert.equal(respuesta.status, 200);
    assert.match(respuesta.headers.get('content-disposition'), /factura\.pdf/);
    assert.equal(respuesta.headers.get('content-type'), 'application/pdf');
    assert.deepEqual(Buffer.from(await respuesta.arrayBuffer()), CONTENIDO);
  });

  it('HU-029: el borrado exige motivo y permiso, y lo deja registrado', async () => {
    const sinMotivo = await llamar('DELETE', `/anexos/${ANEXO}`, { permisos: ['anexos:eliminar'], cuerpo: { motivo: 'no' } });
    assert.equal(sinMotivo.estado, 400);
    const sinPermiso = await llamar('DELETE', `/anexos/${ANEXO}`, { permisos: [], cuerpo: { motivo: 'Ya no aplica' } });
    assert.equal(sinPermiso.estado, 403);
    const ok = await llamar('DELETE', `/anexos/${ANEXO}`, { permisos: ['anexos:eliminar'], cuerpo: { motivo: '  Ya no aplica  ' } });
    assert.equal(ok.estado, 200);
    assert.equal(eliminados.length, 1);
    assert.equal(eliminados[0].motivo, 'Ya no aplica');
    assert.equal(eliminados[0].actor, USUARIO);
  });

  it('lista y descarga archivos archivados con acceso a la carpeta, incluso de un radicado anulado', async () => {
    const opciones = { permisos: ['expediente:ver'] };
    const radicado = await llamar('GET', `/expediente/radicados/${RADICADO}/anexos`, opciones);
    const documento = await llamar('GET', `/documentos-expediente/${DOCUMENTO}/anexos`, opciones);
    assert.deepEqual(radicado.datos.map(({ id }) => id), [ANEXO]);
    assert.deepEqual(documento.datos.map(({ id }) => id), [ARCHIVO_EXPEDIENTE]);

    const archivoRadicado = await llamar('GET', `/anexos/${ANEXO}/descarga`, opciones);
    const archivoExpediente = await llamar('GET', `/anexos/${ARCHIVO_EXPEDIENTE}/descarga`, opciones);
    assert.equal(archivoRadicado.estado, 200);
    assert.equal(archivoExpediente.estado, 200);
    assert.equal(archivoExpediente.datos, CONTENIDO.toString());
    assert.match(archivoExpediente.cabeceras.get('content-disposition'), /filename\*=UTF-8''Informe%20%E2%80%94%20revisi%C3%B3n\.pdf/);
  });

  it('aplica el acceso de la carpeta antes de abrir el archivo', async () => {
    const antes = aperturas.length;
    const opciones = { permisos: ['expediente:ver'], usuario: OTRO_USUARIO };
    assert.equal((await llamar('GET', `/expediente/radicados/${RADICADO}/anexos`, opciones)).estado, 403);
    assert.equal((await llamar('GET', `/anexos/${ANEXO}/descarga`, opciones)).estado, 403);
    assert.equal((await llamar('GET', `/anexos/${ARCHIVO_EXPEDIENTE}/descarga`, {
      ...opciones, permisos: ['expediente:ver', 'radicados:consultar'],
    })).estado, 403);
    assert.equal(aperturas.length, antes);
  });

  it('permite al destinatario de la copia listar y descargar sus archivos', async () => {
    const lista = await llamar('GET', `/copias/${COPIA}/anexos`);
    assert.equal(lista.estado, 200);
    assert.deepEqual(lista.datos.map(({ id }) => id), [ANEXO]);
    const descarga = await llamar('GET', `/copias/${COPIA}/anexos/${ANEXO}/descarga`);
    assert.equal(descarga.estado, 200);
    assert.equal(descarga.datos, CONTENIDO.toString());
  });

  it('no abre archivos de otra copia ni de otro radicado', async () => {
    const antes = aperturas.length;
    const ajeno = { usuario: OTRO_USUARIO };
    assert.equal((await llamar('GET', `/copias/${COPIA}/anexos`, ajeno)).estado, 404);
    assert.equal((await llamar('GET', `/copias/${COPIA}/anexos/${ANEXO}/descarga`, ajeno)).estado, 404);
    assert.equal((await llamar('GET', `/copias/${COPIA}/anexos/${ANEXO_AJENO}/descarga`)).estado, 404);
    assert.equal(aperturas.length, antes);
  });
});
