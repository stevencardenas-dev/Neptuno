import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { SignJWT } from 'jose';
import { crearApp } from '../src/app.js';
import { ErrorApi } from '../src/errores.js';
import { fechaLocal } from '../src/radicados/codigo.js';
import { crearRepositorioMemoria } from '../src/radicados/repositorio-memoria.js';

const SECRETO = 'secreto-de-pruebas-con-mas-de-32-caracteres';
const EMISOR = 'neptuno-ms-auth-catalogs';
const TIPO = '11111111-1111-4111-8111-111111111111';
const AREA = '44444444-4444-4444-8444-444444444444';
const USUARIO = '55555555-5555-4555-8555-555555555555';
const FLUJO = '66666666-6666-4666-8666-666666666666';
const CARPETA = '88888888-8888-4888-8888-888888888888';
const CARPETA_MANUAL = '99999999-9999-4999-8999-999999999999';
const expediente = {
  carpeta: async (id) => [CARPETA, CARPETA_MANUAL].includes(id) ? { id, estado: 'ACTIVO' } : null,
  nivelAcceso: async () => 'CARGAR',
};
const OTRO_FLUJO = '77777777-7777-4777-8777-777777777777';

const catalogos = {
  async tipoDocumental() { return { nombre: 'Factura', estado: 'ACTIVO', origenes: ['INTERNO'] }; },
  async area() { return { estado: 'ACTIVO' }; },
  async entidad() { return null; },
};

async function token() {
  return new SignJWT({ typ: 'ACCESO', correo: 'ana@neptuno.gov.co', areaId: AREA, roles: ['Radicador'], permisos: ['radicados:crear', 'radicados:editar'] })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(USUARIO)
    .setIssuer(EMISOR)
    .setExpirationTime('5m')
    .sign(new TextEncoder().encode(SECRETO));
}

const cuerpo = (extra = {}) => ({
  origen: 'INTERNO',
  tipoDocumentalId: TIPO,
  asunto: 'Solicitud de compra',
  remitente: 'Ana Gómez',
  destinatario: 'Compras',
  fechaDocumento: fechaLocal(new Date()),
  ...extra,
});

describe('radicación con flujo de trabajo', () => {
  let servidor, base, iniciados, falloInicio;

  const workflow = {
    async flujosDisponibles(tipoId) { return tipoId === TIPO ? [{ id: FLUJO, nombre: 'Compras', carpetaDestinoId: CARPETA }] : []; },
    async iniciarTramite(datos) {
      if (falloInicio) throw new ErrorApi(503, 'SERVICIO_NO_DISPONIBLE', 'No se pudo consultar servicio-workflow.');
      iniciados.push(datos);
      return { id: 'tramite-1', radicadoId: datos.radicadoId, estadoActual: 'Recepción' };
    },
  };

  before(async () => {
    const app = crearApp({ config: { jwt: { secreto: SECRETO, emisor: EMISOR } }, repo: crearRepositorioMemoria(), repoExpediente: expediente, catalogos, workflow });
    await new Promise((ok) => { servidor = app.listen(0, ok); });
    base = `http://127.0.0.1:${servidor.address().port}/api/documentos/radicados`;
  });
  after(() => servidor.close());

  const radicar = async (extra) => {
    iniciados = [];
    const respuesta = await fetch(base, {
      method: 'POST',
      headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpo(extra)),
    });
    return { estado: respuesta.status, cuerpo: await respuesta.json() };
  };

  it('sin flujo radica igual y no toca el workflow', async () => {
    falloInicio = false;
    const { estado, cuerpo: radicado } = await radicar();
    assert.equal(estado, 201);
    assert.equal(radicado.tramite, undefined);
    assert.equal(iniciados.length, 0);
  });

  it('con un flujo que atiende el tipo inicia el trámite del radicado', async () => {
    falloInicio = false;
    const { estado, cuerpo: radicado } = await radicar({ flujoId: FLUJO });
    assert.equal(estado, 201);
    assert.equal(radicado.tramite.estadoActual, 'Recepción');
    assert.deepEqual(iniciados[0], {
      radicadoId: radicado.id, radicadoCodigo: radicado.codigo, flujoId: FLUJO, tipoDocumentalId: TIPO,
    });
  });

  it('envía el intervalo de fechas y horas al iniciar el trámite desde Radicación', async () => {
    falloInicio = false;
    const plazo = {
      desde: new Date(Date.now() + 12_000).toISOString(),
      hasta: new Date(Date.now() + 2 * 86_400_000 + 34_000).toISOString(),
    };
    const { estado } = await radicar({ flujoId: FLUJO, plazo });
    assert.equal(estado, 201);
    assert.deepEqual(iniciados[0].plazo, plazo);
  });

  it('rechaza el plazo sin flujo, invertido o ya vencido', async () => {
    const antes = new Date(Date.now() - 60_000).toISOString();
    const despues = new Date(Date.now() + 60_000).toISOString();
    for (const [datos, mensaje] of [
      [{ plazo: { desde: antes, hasta: despues } }, /Selecciona un flujo/],
      [{ flujoId: FLUJO, plazo: { desde: despues, hasta: antes } }, /posterior al inicio/],
      [{ flujoId: FLUJO, plazo: { desde: new Date(Date.now() - 120_000).toISOString(), hasta: antes } }, /posterior a la hora actual/],
    ]) {
      const { estado, cuerpo: error } = await radicar(datos);
      assert.equal(estado, 400);
      assert.match(error.mensaje, mensaje);
      assert.equal(iniciados.length, 0);
    }
  });

  it('rechaza un flujo que no atiende el tipo documental y no crea el radicado', async () => {
    falloInicio = false;
    const { estado, cuerpo: error } = await radicar({ flujoId: OTRO_FLUJO });
    assert.equal(estado, 400);
    assert.match(error.mensaje, /flujo elegido/);
    assert.equal(iniciados.length, 0);
  });

  it('rechaza una carpeta manual cuando el radicado se envía a un flujo', async () => {
    const { estado, cuerpo: error } = await radicar({ flujoId: FLUJO, carpetaId: CARPETA });
    assert.equal(estado, 400);
    assert.match(error.mensaje, /la determina el flujo/i);
    assert.equal(iniciados.length, 0);
  });

  it('si el trámite no arranca, el radicado queda creado y se avisa', async () => {
    falloInicio = true;
    const { estado, cuerpo: radicado } = await radicar({ flujoId: FLUJO });
    assert.equal(estado, 201);
    assert.equal(radicado.tramite, null);
    assert.match(radicado.advertencia, /no pudo iniciarse/);
  });
});

// El camino completo de origen: documentos radica y pide el trámite; servicio-workflow,
// antes de responder, lee el radicado y lo marca EN_TRAMITE por la API interna de este
// mismo servicio. El doble de workflow hace esas dos llamadas de verdad.
describe('radicación con flujo y vuelta por la API interna', () => {
  const CLAVE = 'clave-entre-servicios-de-pruebas';
  let servidor, raiz, leidos;

  const interno = (ruta, init = {}) =>
    fetch(`${raiz}/api/documentos/interno${ruta}`, {
      ...init,
      headers: { 'X-Servicio-Clave': CLAVE, 'Content-Type': 'application/json', ...init.headers },
    });

  const workflow = {
    async flujosDisponibles() { return [{ id: FLUJO, nombre: 'Compras', carpetaDestinoId: CARPETA }]; },
    async iniciarTramite(datos) {
      const radicado = await (await interno(`/radicados/${datos.radicadoId}`)).json();
      leidos.push(radicado);
      const marcado = await interno(`/radicados/${datos.radicadoId}/estado`, {
        method: 'PATCH',
        body: JSON.stringify({ estado: 'EN_TRAMITE', carpetaId: CARPETA, version: radicado.version }),
      });
      assert.equal(marcado.status, 200);
      return { id: 'tramite-2', radicadoId: radicado.id, estadoActual: 'Recepción' };
    },
  };

  before(async () => {
    const app = crearApp({
      config: { jwt: { secreto: SECRETO, emisor: EMISOR }, claveServicios: CLAVE },
      repo: crearRepositorioMemoria(),
      repoExpediente: expediente,
      catalogos,
      workflow,
    });
    await new Promise((ok) => { servidor = app.listen(0, ok); });
    raiz = `http://127.0.0.1:${servidor.address().port}`;
  });
  after(() => servidor.close());

  it('el workflow lee el radicado recién creado y lo deja EN_TRAMITE', async () => {
    leidos = [];
    const respuesta = await fetch(`${raiz}/api/documentos/radicados`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpo({ flujoId: FLUJO })),
    });
    const radicado = await respuesta.json();
    assert.equal(respuesta.status, 201);
    assert.equal(leidos.length, 1);
    assert.equal(leidos[0].estado, 'RADICADO');
    assert.equal(leidos[0].tipoDocumentalId, TIPO);
    assert.equal(leidos[0].codigo, radicado.codigo);
    // Lo que se devuelve es el radicado vigente, no la copia de antes del trámite.
    assert.equal(radicado.estado, 'EN_TRAMITE');
    assert.equal(radicado.carpetaId, CARPETA);
    assert.equal(radicado.archivoPorFlujo, true);
    assert.equal(radicado.tramite.id, 'tramite-2');
    assert.equal(radicado.advertencia, undefined);
  });

  it('archiva un radicado existente en la carpeta del flujo y bloquea el cambio manual', async () => {
    const cabeceras = { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' };
    const respuesta = await fetch(`${raiz}/api/documentos/radicados`, {
      method: 'POST',
      headers: cabeceras,
      body: JSON.stringify(cuerpo({ carpetaId: CARPETA_MANUAL })),
    });
    assert.equal(respuesta.status, 201);
    const inicial = await respuesta.json();
    assert.equal(inicial.carpetaId, CARPETA_MANUAL);

    await workflow.iniciarTramite({ radicadoId: inicial.id });
    const editado = await fetch(`${raiz}/api/documentos/radicados/${inicial.id}`, {
      method: 'PUT',
      headers: cabeceras,
      body: JSON.stringify({ version: inicial.version + 1, carpetaId: null, asunto: 'Otro asunto' }),
    });
    assert.equal(editado.status, 400);
    assert.match((await editado.json()).mensaje, /la determina el flujo/i);
    const existente = await interno(`/radicados/${inicial.id}`);
    assert.equal((await existente.json()).estado, 'EN_TRAMITE');
  });

  it('la API interna exige la clave de servicio', async () => {
    const respuesta = await fetch(`${raiz}/api/documentos/interno/radicados/${TIPO}`, {
      headers: { 'X-Servicio-Clave': 'otra-clave' },
    });
    assert.equal(respuesta.status, 403);
  });
});
