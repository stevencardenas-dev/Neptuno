import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import mysql from 'mysql2/promise';
import { migrar } from '../src/db';
import { RepositorioTramites } from '../src/tramites/repositorio';

// Prueba el esquema real del workflow. Se omite si no se define PRUEBA_MYSQL_HOST.
// Variables: PRUEBA_MYSQL_HOST, PRUEBA_MYSQL_PORT, PRUEBA_MYSQL_USUARIO, PRUEBA_MYSQL_CLAVE.
const activo = Boolean(process.env.PRUEBA_MYSQL_HOST);
const cfg = () => ({
  host: process.env.PRUEBA_MYSQL_HOST,
  port: Number(process.env.PRUEBA_MYSQL_PORT ?? 3306),
  user: process.env.PRUEBA_MYSQL_USUARIO ?? 'root',
  password: process.env.PRUEBA_MYSQL_CLAVE ?? '',
});
const MIGRACIONES = path.resolve('db', 'migrations');

test('esquema MySQL del workflow', { skip: !activo && 'define PRUEBA_MYSQL_HOST para ejecutarla' }, async () => {
  const admin = await mysql.createConnection(cfg());
  await admin.query('drop database if exists workflow_prueba');
  await admin.query('create database workflow_prueba default character set utf8mb4');
  await admin.end();

  const pool = mysql.createPool({ ...cfg(), database: 'workflow_prueba', timezone: 'Z' });
  try {
    await migrar(pool, { info() {}, warn() {} } as any, MIGRACIONES);

    const [migraciones] = await pool.query<any[]>('select version from schema_migraciones order by version');
    const esperadas = readdirSync(MIGRACIONES).filter((f) => /^V\d+__.+\.sql$/.test(f)).length;
    assert.equal(migraciones.length, esperadas);

    // HU-045: los campos del cambio de estado llegan a la bandeja de salida.
    const [columnas] = await pool.query<any[]>(
      `select column_name as nombre from information_schema.columns
        where table_schema = 'workflow_prueba' and table_name = 'evento_saliente'`,
    );
    const nombres = columnas.map((c) => c.nombre);
    for (const columna of ['estado_anterior', 'estado_nuevo', 'observacion']) {
      assert.ok(nombres.includes(columna), `falta la columna ${columna}`);
    }

    // HU-071 y HU-079: el trámite queda ligado a un radicado y a la versión con la que nació.
    const [columnasTramite] = await pool.query<any[]>(
      `select column_name as nombre from information_schema.columns
        where table_schema = 'workflow_prueba' and table_name = 'tramite'`,
    );
    const nombresTramite = columnasTramite.map((c) => c.nombre);
    for (const columna of ['radicado_id', 'version_id', 'estado_actual_id']) {
      assert.ok(nombresTramite.includes(columna), `falta la columna ${columna} en tramite`);
    }

    const flujoId = randomUUID();
    const versionId = randomUUID();
    const pasoId = randomUUID();
    const tipoId = randomUUID();
    const carpetaId = randomUUID();
    const actor = { id: randomUUID(), correo: null };
    await pool.execute(
      "insert into flujo (id, nombre, estado, creado_por, creado_en) values (uuid_to_bin(?), 'Flujo de prueba', 'ACTIVO', uuid_to_bin(?), utc_timestamp())",
      [flujoId, actor.id],
    );
    await pool.execute(
      `insert into flujo_version (id, flujo_id, numero, estado, creado_por, creado_en, publicado_en)
       values (uuid_to_bin(?), uuid_to_bin(?), 1, 'PUBLICADA', uuid_to_bin(?), utc_timestamp(), utc_timestamp())`,
      [versionId, flujoId, actor.id],
    );
    await pool.execute('update flujo set version_activa_id = uuid_to_bin(?) where id = uuid_to_bin(?)', [versionId, flujoId]);
    await pool.execute(
      "insert into estado_flujo (id, version_id, nombre, tipo) values (uuid_to_bin(?), uuid_to_bin(?), 'Inicio', 'INICIAL')",
      [pasoId, versionId],
    );
    const repo = new RepositorioTramites(pool);
    await repo.asignarDestino(flujoId, carpetaId, actor);
    await repo.reemplazarTipos(flujoId, [tipoId], actor);
    assert.equal(await repo.destinoExpediente(flujoId), carpetaId);
    assert.equal((await repo.disponibles(tipoId))[0]?.carpetaDestinoId, carpetaId);
    assert.equal((await repo.flujoActivo(flujoId))?.carpetaDestinoId, carpetaId);

    const inicio = {
      radicadoId: randomUUID(), radicadoCodigo: 'RAD-1', radicadoAsunto: 'Prueba',
      flujoId, flujoNombre: 'Flujo de prueba', versionId, estadoInicial: (await repo.estadoInicial(versionId))!, slaGlobal: 60,
    };
    await assert.rejects(repo.crear(inicio, actor, async () => { throw new Error('Archivo fallido'); }), /Archivo fallido/);
    const [[{ total }]] = await pool.query<any[]>('select count(*) as total from tramite');
    assert.equal(Number(total), 0);
    const idPorDefecto = await repo.crear(inicio, actor, async () => {});
    const porDefecto = (await repo.detalle(idPorDefecto))!;
    assert.equal(porDefecto.plazoDesde, null);
    assert.equal(porDefecto.venceEn!.getTime() - porDefecto.iniciadoEn.getTime(), 3_600_000);

    const desde = new Date(Math.floor(Date.now() / 1000) * 1000);
    const hasta = new Date(desde.getTime() + 172_834_000);
    const idConPlazo = await repo.crear({
      ...inicio, radicadoId: randomUUID(), plazo: { desde, hasta },
    }, actor, async () => {});
    const conPlazo = (await repo.detalle(idConPlazo))!;
    assert.deepEqual(conPlazo.plazoDesde, desde);
    assert.deepEqual(conPlazo.venceEn, hasta);
    assert.deepEqual(conPlazo.tareaAbierta?.venceEn, hasta);
  } finally {
    await pool.query('drop database workflow_prueba');
    await pool.end();
  }
});
