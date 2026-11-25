import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import mysql from 'mysql2/promise';
import { migrar } from '../src/db';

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
  } finally {
    await pool.query('drop database workflow_prueba');
    await pool.end();
  }
});
