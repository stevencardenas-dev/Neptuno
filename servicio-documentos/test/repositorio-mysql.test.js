import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { randomUUID } from 'node:crypto';
import { readdirSync } from 'node:fs';
import mysql from 'mysql2/promise';
import { migrar } from '../src/migrar.js';
import { crearRepositorioMysql } from '../src/radicados/repositorio-mysql.js';
import { crearRepositorioAnexos } from '../src/anexos/repositorio-mysql.js';
import { crearRepositorioPlantillas } from '../src/plantillas/repositorio-mysql.js';
import { crearServicioAnexos } from '../src/anexos/servicio.js';
import { fechaLocal } from '../src/radicados/codigo.js';

// Prueba el repositorio contra un MySQL real. Se omite si no se define PRUEBA_MYSQL_HOST
// (en CI lo aporta el servicio mysql del workflow). Usa una base propia que se recrea.
// Variables: PRUEBA_MYSQL_HOST, PRUEBA_MYSQL_PORT, PRUEBA_MYSQL_USUARIO, PRUEBA_MYSQL_CLAVE.
const activo = Boolean(process.env.PRUEBA_MYSQL_HOST);

describe('repositorio MySQL', { skip: !activo && 'define PRUEBA_MYSQL_HOST para ejecutarla' }, () => {
  let pool, repo;
  const cfg = () => ({
    host: process.env.PRUEBA_MYSQL_HOST,
    port: Number(process.env.PRUEBA_MYSQL_PORT ?? 3306),
    user: process.env.PRUEBA_MYSQL_USUARIO ?? 'root',
    password: process.env.PRUEBA_MYSQL_CLAVE ?? '',
  });
  const datos = (extra = {}) => ({
    origen: 'INTERNO', clase: 'ORIGINAL', tipoDocumentalId: randomUUID(), areaId: randomUUID(),
    asunto: 'Asunto', remitente: 'R', destinatario: 'D', fechaDocumento: '2026-10-07', folios: 1,
    entidadId: null, comentarios: null, estado: 'RADICADO', radicadoPor: randomUUID(), radicadoEn: new Date(), ...extra,
  });
  const evento = (tipo) => (r) => ({ tipo, entidad: 'radicado', entidadId: r.id, actorId: r.radicadoPor, actorCorreo: 'a@b.co', detalle: r.codigo });

  before(async () => {
    const admin = await mysql.createConnection(cfg());
    await admin.query('drop database if exists documentos_prueba');
    await admin.query('create database documentos_prueba default character set utf8mb4');
    await admin.end();
    pool = mysql.createPool({ ...cfg(), database: 'documentos_prueba', timezone: 'Z', dateStrings: ['DATE'] });
    await migrar(pool, { info() {} });
    repo = crearRepositorioMysql(pool);
  });
  after(async () => {
    await pool.query('drop database documentos_prueba');
    await pool.end();
  });

  it('la migración es idempotente', async () => {
    await migrar(pool, { info() {} });
    const [[{ n }]] = await pool.query('select count(*) n from schema_migraciones');
    // Una fila por archivo V<n>__*.sql: la prueba no se desactualiza al añadir migraciones.
    const esperadas = readdirSync(new URL('../db/migrations', import.meta.url)).filter((f) => /^V\d+__.+\.sql$/.test(f)).length;
    assert.equal(n, esperadas);
  });

  it('asigna consecutivos únicos y sin saltos con inserciones simultáneas', async () => {
    const resultados = await Promise.all(
      Array.from({ length: 30 }, () => repo.insertar(datos({ origen: 'EXTERNO' }), { fecha: '2026-10-07' }, evento('radicado.creado'))),
    );
    const codigos = resultados.map((r) => r.codigo).sort();
    assert.equal(new Set(codigos).size, 30);
    assert.equal(codigos[0], '2026100720001');
    assert.equal(codigos[29], '2026100720030');
  });

  it('reinicia el consecutivo por día y por origen', async () => {
    assert.equal((await repo.insertar(datos({ origen: 'INTERNO' }), { fecha: '2026-10-07' }, evento('x'))).codigo, '2026100710001');
    assert.equal((await repo.insertar(datos({ origen: 'EXTERNO' }), { fecha: '2026-10-08' }, evento('x'))).codigo, '2026100820001');
  });

  it('un insert fallido no consume el consecutivo', async () => {
    await assert.rejects(repo.insertar(datos({ folios: 0 }), { fecha: '2026-11-01' }, evento('x')));
    assert.equal((await repo.insertar(datos(), { fecha: '2026-11-01' }, evento('x'))).codigo, '2026110110001');
  });

  it('lee de vuelta los mismos datos (uuid, fechas y nulos)', async () => {
    const d = datos({ comentarios: 'nota' });
    const creado = await repo.insertar(d, { fecha: '2026-12-01' }, evento('x'));
    const leido = await repo.obtener(creado.id);
    assert.equal(leido.tipoDocumentalId, d.tipoDocumentalId);
    assert.equal(leido.areaId, d.areaId);
    assert.equal(leido.fechaDocumento, '2026-10-07');
    assert.equal(leido.comentarios, 'nota');
    assert.equal(leido.entidadId, null);
    assert.equal(leido.version, 0);
    assert.equal(await repo.obtener(randomUUID()), null);
  });

  it('actualiza con bloqueo optimista y conserva el código', async () => {
    const creado = await repo.insertar(datos(), { fecha: '2026-12-02' }, evento('x'));
    const nuevo = await repo.actualizar(creado.id, 0, { asunto: 'Nuevo', folios: 4, actualizadoPor: randomUUID(), actualizadoEn: new Date() }, evento('radicado.editado'));
    assert.equal(nuevo.codigo, creado.codigo);
    assert.equal(nuevo.asunto, 'Nuevo');
    assert.equal(nuevo.version, 1);
    await assert.rejects(repo.actualizar(creado.id, 0, { asunto: 'Tarde' }, evento('x')), { estado: 409 });
    await assert.rejects(repo.actualizar(randomUUID(), 0, { asunto: 'X' }, evento('x')), { estado: 404 });
  });

  it('busca con filtros, escapa comodines y pagina', async () => {
    await repo.insertar(datos({ asunto: 'Pago 100% anticipado' }), { fecha: '2026-12-03' }, evento('x'));
    assert.equal((await repo.buscar({ q: '100%', pagina: 0, tamanio: 20 })).total, 1);
    assert.equal((await repo.buscar({ q: '%', pagina: 0, tamanio: 20 })).total, 1, 'el % no es comodín');
    const pagina = await repo.buscar({ origen: 'EXTERNO', pagina: 1, tamanio: 10 });
    assert.equal(pagina.contenido.length, 10);
    assert.ok(pagina.total >= 31);
    const hoy = fechaLocal(new Date());
    assert.ok((await repo.buscar({ desde: hoy, hasta: hoy, pagina: 0, tamanio: 5 })).total > 0);
  });

  it('guarda los eventos en el outbox en la misma transacción y los marca como publicados', async () => {
    const pendientes = await repo.eventosPendientes(1000);
    assert.ok(pendientes.length >= 30);
    assert.equal(pendientes[0].entidad, 'radicado');
    await repo.marcarPublicados(pendientes.map((e) => e.id));
    assert.equal((await repo.eventosPendientes(1000)).length, 0);
  });

  it('asigna la carpeta de flujo junto al estado y rechaza una versión anterior', async () => {
    const inicial = await repo.insertar(datos(), { fecha: '2026-12-08' }, evento('x'));
    const carpetaId = randomUUID();
    await pool.execute(
      `insert into carpeta (id, area_id, nombre, ruta, creado_por, creado_en)
       values (uuid_to_bin(?), uuid_to_bin(?), 'Archivo de flujo', '/Archivo de flujo', uuid_to_bin(?), utc_timestamp())`,
      [carpetaId, inicial.areaId, inicial.radicadoPor],
    );
    const archivo = { carpetaId, archivoPorFlujo: true, estado: 'EN_TRAMITE' };
    const guardado = await repo.actualizar(inicial.id, inicial.version, archivo, evento('radicado.estado'));
    assert.equal(guardado.carpetaId, carpetaId);
    assert.equal(guardado.archivoPorFlujo, true);
    assert.equal(guardado.estado, 'EN_TRAMITE');
    await assert.rejects(repo.actualizar(inicial.id, inicial.version, archivo, evento('radicado.estado')), { estado: 409 });
  });

  it('crea el expediente por área, flujo y código y respeta la exclusión voluntaria', async () => {
    const base = datos({ guardarEnExpediente: true, nombreArea: 'Operaciones', nombreFlujo: 'Trámite de viáticos' });
    const crear = (extra) => repo.insertar({ ...base, ...extra }, { fecha: '2026-12-11' }, evento('radicado.creado'));
    const [primero, segundo] = await Promise.all([crear({}), crear({})]);
    for (const radicado of [primero, segundo]) {
      const [[carpeta]] = await pool.execute('select ruta from carpeta where id = uuid_to_bin(?)', [radicado.carpetaId]);
      assert.equal(carpeta.ruta, `/Operaciones/Trámite de viáticos/${radicado.codigo}`);
    }
    const sinArchivo = await crear({ guardarEnExpediente: false });
    assert.equal(sinArchivo.carpetaId, null);
    assert.equal(sinArchivo.guardarEnExpediente, false);
  });

  it('guarda subtipos y metadatos y los reutiliza en la lectura de plantillas', async () => {
    const subtipos = await repo.subtipos('Solicitud de viáticos');
    const subtipo = subtipos.find((registro) => registro.nombre === 'Comisión de servicio');
    assert.ok(subtipo.campos.some((campo) => campo.clave === 'destino'));
    const metadatos = { destino: 'Pamplona', valor: '180000', objeto: 'Visita técnica' };
    const inicial = await repo.insertar(datos({ subtipoDocumentalId: subtipo.id, metadatos }),
      { fecha: '2026-12-12' }, evento('radicado.creado'));
    assert.deepEqual(inicial.metadatos, metadatos);
    assert.equal(inicial.subtipoDocumentalId, subtipo.id);
    assert.deepEqual((await crearRepositorioPlantillas(pool).radicado(inicial.id)).metadatos, metadatos);
    const editado = await repo.actualizar(inicial.id, inicial.version, { metadatos: { ...metadatos, valor: '190000' } }, evento('x'));
    assert.equal(editado.metadatos.valor, '190000');
    const generales = await repo.subtipos('Tipo creado posteriormente');
    assert.equal(generales[0].nombre, 'General');
    assert.deepEqual(await repo.subtipos('Tipo creado posteriormente'), generales);
  });

  it('confirma la generación y sus anexos como una unidad en MySQL', async () => {
    const radicado = await repo.insertar(datos(), { fecha: '2026-12-09' }, evento('x'));
    const actor = { id: radicado.radicadoPor };
    const plantillas = crearRepositorioPlantillas(pool);
    const plantilla = await plantillas.crear({
      nombre: 'Acta de prueba', objetoClave: 'plantillas/prueba.docx', variables: [], origenes: ['INTERNO'],
    }, actor);
    await plantillas.reemplazarTipos(plantilla.id, [radicado.tipoDocumentalId], actor);
    assert.deepEqual((await plantillas.obtener(plantilla.id)).tipoDocumentalIds, [radicado.tipoDocumentalId]);
    assert.deepEqual((await plantillas.listar()).find(({ id }) => id === plantilla.id).tipoDocumentalIds, [radicado.tipoDocumentalId]);

    const objetos = new Set();
    const anexos = crearServicioAnexos({
      repo: crearRepositorioAnexos(pool),
      almacen: { guardar: async (clave) => objetos.add(clave), eliminar: async (clave) => objetos.delete(clave) },
    });
    const archivos = [
      { nombre: 'acta.docx', tipoMime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
      { nombre: 'acta.pdf', tipoMime: 'application/pdf' },
    ].map((archivo) => ({ ...archivo, contenido: Buffer.from('archivo de prueba') }));
    const generar = (plantillaId) => anexos.cargarGenerados(actor, radicado.id, archivos, (cx, [, pdf]) =>
      plantillas.crearGenerado({
        radicadoId: radicado.id, plantillaId, plantillaNombre: plantilla.nombre,
        version: plantilla.version, anexoPdfId: pdf.id, datos: {},
      }, actor, cx),
    );

    await assert.rejects(generar(randomUUID()));
    assert.equal(objetos.size, 0);
    assert.equal((await anexos.listar(radicado.id)).length, 0);
    assert.equal((await plantillas.listarGenerados(radicado.id)).length, 0);
    const generado = await generar(plantilla.id);
    assert.ok(generado.anexoPdfId);
    assert.equal(objetos.size, 2);
    assert.equal((await anexos.listar(radicado.id)).length, 2);
    assert.equal((await plantillas.listarGenerados(radicado.id)).length, 1);
  });

  it('guarda un anexo de radicado con el dueño de expediente nulo', async () => {
    const radicado = await repo.insertar(datos(), { fecha: '2026-12-04' }, evento('radicado.creado'));
    const anexos = crearRepositorioAnexos(pool);
    const [anexo] = await anexos.insertarLote([{
      radicadoId: radicado.id,
      nombreOriginal: 'soporte.pdf',
      extension: 'pdf',
      tipoMime: 'application/pdf',
      tamanoBytes: 128,
      objetoClave: `prueba/${randomUUID()}.pdf`,
      hashSha256: 'a'.repeat(64),
    }], { id: radicado.radicadoPor, correo: 'radicador@neptuno.demo' });

    assert.equal(anexo.radicadoId, radicado.id);
    assert.equal(anexo.documentoExpedienteId, null);
    assert.equal((await anexos.listar(radicado.id))[0].id, anexo.id);
  });
});
