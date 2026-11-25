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
const EMISOR = 'neptuno-ms-auth-catalogs';
const USUARIO = '55555555-5555-4555-8555-555555555555';
const ANEXO = '66666666-6666-4666-8666-666666666666';
const CONTENIDO = Buffer.from('%PDF-1.4 contenido de prueba');

async function token(permisos) {
  return new SignJWT({ typ: 'ACCESO', correo: 'ana@neptuno.gov.co', areaId: null, roles: ['Radicador'], permisos })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(USUARIO)
    .setIssuer(EMISOR)
    .setExpirationTime('5m')
    .sign(new TextEncoder().encode(SECRETO));
}

describe('rutas HTTP de anexos', () => {
  let servidor, base, eliminados;

  before(async () => {
    eliminados = [];
    const repoAnexos = {
      async obtener(id) {
        return id === ANEXO ? {
          id: ANEXO, nombreOriginal: 'factura.pdf', extension: 'pdf', tipoMime: 'application/pdf',
          tamanoBytes: CONTENIDO.length, objetoClave: 'radicados/1/factura.pdf', eliminadoEn: null,
        } : null;
      },
      async eliminar(id, motivo, actor) {
        eliminados.push({ id, motivo, actor: actor.id });
        return { id, eliminadoEn: new Date().toISOString(), motivo };
      },
    };
    const almacen = { async abrir() { return Readable.from([CONTENIDO]); } };
    const app = crearApp({
      config: { jwt: { secreto: SECRETO, emisor: EMISOR } },
      repo: crearRepositorioMemoria(),
      catalogos: {},
      repoAnexos,
      almacen,
    });
    await new Promise((ok) => { servidor = app.listen(0, ok); });
    base = `http://127.0.0.1:${servidor.address().port}/api/documentos/anexos`;
  });
  after(() => servidor.close());

  async function llamar(metodo, ruta, { cuerpo, permisos = [] } = {}) {
    const res = await fetch(base + ruta, {
      method: metodo,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token(permisos)}` },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });
    const texto = await res.text();
    let datos;
    try { datos = JSON.parse(texto); } catch { datos = texto; }
    return { estado: res.status, datos, cabeceras: res.headers };
  }

  it('HU-028: descarga el archivo con su nombre y tipo', async () => {
    const res = await llamar('GET', `/${ANEXO}/descarga`, { permisos: ['radicados:consultar'] });
    assert.equal(res.estado, 200);
    assert.equal(res.cabeceras.get('content-type'), 'application/pdf');
    assert.match(res.cabeceras.get('content-disposition'), /factura\.pdf/);
    assert.equal(res.datos, CONTENIDO.toString());
  });

  it('HU-028: sin permiso de consulta responde 403', async () => {
    const res = await llamar('GET', `/${ANEXO}/descarga`, { permisos: [] });
    assert.equal(res.estado, 403);
  });

  it('HU-029: el borrado exige motivo y permiso, y lo deja registrado', async () => {
    const sinMotivo = await llamar('DELETE', `/${ANEXO}`, { permisos: ['anexos:eliminar'], cuerpo: { motivo: 'no' } });
    assert.equal(sinMotivo.estado, 400);
    const sinPermiso = await llamar('DELETE', `/${ANEXO}`, { permisos: [], cuerpo: { motivo: 'Ya no aplica' } });
    assert.equal(sinPermiso.estado, 403);
    const ok = await llamar('DELETE', `/${ANEXO}`, { permisos: ['anexos:eliminar'], cuerpo: { motivo: '  Ya no aplica  ' } });
    assert.equal(ok.estado, 200);
    assert.equal(eliminados.length, 1);
    assert.equal(eliminados[0].motivo, 'Ya no aplica');
    assert.equal(eliminados[0].actor, USUARIO);
  });
});
