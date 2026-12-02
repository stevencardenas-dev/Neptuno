import { randomUUID } from 'node:crypto';
import { conflicto, noEncontrado, reglaInvalida } from '../errores.js';
import { DIGITO_ORIGEN, formatearCodigo, inicioDiaLocal } from './codigo.js';

const aBuffer = (uuid) => (uuid == null ? null : Buffer.from(uuid.replaceAll('-', ''), 'hex'));
const aUuid = (buf) => {
  if (buf == null) return null;
  const h = buf.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};

function aRadicado(f) {
  return {
    id: aUuid(f.id),
    codigo: f.codigo,
    origen: f.origen,
    clase: f.clase,
    subtipoDocumentalId: aUuid(f.subtipo_documental_id),
    metadatos: typeof f.metadatos === 'string' ? JSON.parse(f.metadatos) : f.metadatos ?? {},
    tipoDocumentalId: aUuid(f.tipo_documental_id),
    areaId: aUuid(f.area_id),
    asunto: f.asunto,
    remitente: f.remitente,
    destinatario: f.destinatario,
    fechaDocumento: f.fecha_documento,
    folios: f.folios,
    entidadId: aUuid(f.entidad_id),
    nit: f.nit,
    carpetaId: aUuid(f.carpeta_id),
    guardarEnExpediente: f.guardar_expediente == null ? null : Boolean(f.guardar_expediente),
    archivoPorFlujo: Boolean(f.archivo_por_flujo),
    comentarios: f.comentarios,
    estado: f.estado,
    radicadoPor: aUuid(f.radicado_por),
    radicadoEn: f.radicado_en,
    actualizadoPor: aUuid(f.actualizado_por),
    actualizadoEn: f.actualizado_en,
    version: f.version,
  };
}

// Nombre de columna por campo editable (HU-021, HU-039, HU-040).
const COLUMNAS_EDITABLES = {
  clase: ['clase', (v) => v],
  subtipoDocumentalId: ['subtipo_documental_id', aBuffer],
  metadatos: ['metadatos', JSON.stringify],
  tipoDocumentalId: ['tipo_documental_id', aBuffer],
  areaId: ['area_id', aBuffer],
  asunto: ['asunto', (v) => v],
  remitente: ['remitente', (v) => v],
  destinatario: ['destinatario', (v) => v],
  fechaDocumento: ['fecha_documento', (v) => v],
  folios: ['folios', (v) => v],
  entidadId: ['entidad_id', aBuffer],
  nit: ['nit', (v) => v],
  carpetaId: ['carpeta_id', aBuffer],
  archivoPorFlujo: ['archivo_por_flujo', (v) => v],
  estado: ['estado', (v) => v],
  comentarios: ['comentarios', (v) => v],
  actualizadoPor: ['actualizado_por', aBuffer],
  actualizadoEn: ['actualizado_en', (v) => v],
};

const escaparLike = (t) => t.replace(/[\\%_]/g, (c) => `\\${c}`);

async function insertarEvento(cx, fabrica, radicado) {
  const e = fabrica(radicado);
  await cx.execute(
    `insert into evento_saliente (id, tipo, entidad, entidad_id, actor_id, actor_correo, detalle, ocurrido_en)
     values (?, ?, ?, ?, ?, ?, ?, ?)`,
    [aBuffer(randomUUID()), e.tipo, e.entidad, e.entidadId, aBuffer(e.actorId), e.actorCorreo ?? null, e.detalle?.slice(0, 500) ?? null, new Date()],
  );
}

async function carpetaDelRadicado(cx, { areaId, nombreArea, nombreFlujo, codigo, actorId }) {
  let padre = null;
  for (const nombre of [nombreArea || 'Área', nombreFlujo, codigo]) {
    const segmento = nombre.replaceAll('/', '／');
    const id = randomUUID();
    const ruta = (padre?.ruta ?? '') + '/' + segmento;
    await cx.execute(
      `insert into carpeta (id, area_id, padre_id, nombre, ruta, creado_por, creado_en)
       values (?, ?, ?, ?, ?, ?, utc_timestamp()) on duplicate key update id = carpeta.id`,
      [aBuffer(id), aBuffer(areaId), padre?.id ?? null, segmento, ruta, aBuffer(actorId)],
    );
    const [[fila]] = padre
      ? await cx.execute('select id, ruta, estado from carpeta where padre_id = ? and nombre = ? for update', [padre.id, segmento])
      : await cx.execute('select id, ruta, estado from carpeta where raiz_area_id = ? for update', [aBuffer(areaId)]);
    if (fila?.estado !== 'ACTIVO') throw reglaInvalida('La carpeta del expediente está inactiva.');
    padre = fila;
  }
  return aUuid(padre.id);
}

export function crearRepositorioMysql(pool) {
  async function enTransaccion(trabajo) {
    const cx = await pool.getConnection();
    try {
      await cx.beginTransaction();
      const resultado = await trabajo(cx);
      await cx.commit();
      return resultado;
    } catch (error) {
      await cx.rollback();
      throw error;
    } finally {
      cx.release();
    }
  }

  return {
    // HU-017: el consecutivo se incrementa de forma atómica dentro de la misma transacción
    // que el radicado; si el insert falla, el número no se consume.
    async insertar(datos, { fecha }, fabricaEvento) {
      return enTransaccion(async (cx) => {
        const digito = DIGITO_ORIGEN[datos.origen];
        await cx.execute(
          `insert into consecutivo_radicado (fecha, origen_digito, ultimo) values (?, ?, last_insert_id(1))
           on duplicate key update ultimo = last_insert_id(ultimo + 1)`,
          [fecha, digito],
        );
        const [[{ n }]] = await cx.query('select last_insert_id() as n');
        const id = randomUUID();
        const codigo = formatearCodigo(fecha, digito, Number(n));
        const carpetaId = datos.guardarEnExpediente ? await carpetaDelRadicado(cx, {
          ...datos, codigo, actorId: datos.radicadoPor,
        }) : datos.carpetaId;
        await cx.execute(
          `insert into radicado (id, codigo, origen, clase, tipo_documental_id, area_id, asunto, remitente, destinatario,
             fecha_documento, folios, entidad_id, nit, carpeta_id, comentarios, estado, radicado_por, radicado_en, guardar_expediente, archivo_por_flujo, subtipo_documental_id, metadatos)
           values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            aBuffer(id), codigo, datos.origen, datos.clase, aBuffer(datos.tipoDocumentalId),
            aBuffer(datos.areaId), datos.asunto, datos.remitente, datos.destinatario, datos.fechaDocumento, datos.folios,
            aBuffer(datos.entidadId), datos.nit ?? null, aBuffer(carpetaId), datos.comentarios ?? null, datos.estado,
            aBuffer(datos.radicadoPor), datos.radicadoEn, datos.guardarEnExpediente ?? null, Boolean(datos.guardarEnExpediente), aBuffer(datos.subtipoDocumentalId), JSON.stringify(datos.metadatos ?? {}),
          ],
        );
        const radicado = await leer(cx, id);
        await insertarEvento(cx, fabricaEvento, radicado);
        return radicado;
      });
    },

    async subtipos(tipoNombre, tipoId = null) {
      if (tipoId) {
        await pool.execute(
          'update subtipo_documental set tipo_documental_id = ? where tipo_nombre = ? and tipo_documental_id is null',
          [aBuffer(tipoId), tipoNombre],
        );
        const [existentes] = await pool.execute(
          'select bin_to_uuid(id) as id, nombre, campos from subtipo_documental where tipo_documental_id = ? order by nombre',
          [aBuffer(tipoId)],
        );
        if (existentes.length) {
          return existentes.map((fila) => ({ ...fila, campos: typeof fila.campos === 'string' ? JSON.parse(fila.campos) : fila.campos }));
        }
      }
      await pool.execute(
        `insert into subtipo_documental (id, tipo_nombre, nombre, campos)
         select uuid_to_bin(uuid()), ?, 'General', json_array()
         where not exists (select 1 from subtipo_documental where tipo_nombre = ?)`,
        [tipoNombre, tipoNombre],
      ).catch((error) => { if (error.errno !== 1062) throw error; });
      const [filas] = await pool.execute(
        'select bin_to_uuid(id) as id, nombre, campos from subtipo_documental where tipo_nombre = ? order by nombre',
        [tipoNombre],
      );
      if (tipoId) {
        await pool.execute('update subtipo_documental set tipo_documental_id = ? where tipo_nombre = ? and tipo_documental_id is null',
          [aBuffer(tipoId), tipoNombre]);
      }
      return filas.map((fila) => ({ ...fila, campos: typeof fila.campos === 'string' ? JSON.parse(fila.campos) : fila.campos }));
    },

    obtener: (id) => leer(pool, id),

    async buscar(f) {
      const donde = [];
      const params = [];
      const agregar = (sql, ...valores) => { donde.push(sql); params.push(...valores); };
      if (f.codigo) agregar('codigo like ?', `%${escaparLike(f.codigo)}%`);
      if (f.q) {
        const patron = `%${escaparLike(f.q)}%`;
        agregar('(asunto like ? or remitente like ? or destinatario like ?)', patron, patron, patron);
      }
      if (f.desde) agregar('radicado_en >= ?', inicioDiaLocal(f.desde));
      if (f.hasta) agregar('radicado_en < ?', new Date(inicioDiaLocal(f.hasta).getTime() + 86_400_000));
      if (f.origen) agregar('origen = ?', f.origen);
      if (f.tipoDocumentalId) agregar('tipo_documental_id = ?', aBuffer(f.tipoDocumentalId));
      if (f.areaId) agregar('area_id = ?', aBuffer(f.areaId));
      if (f.estado) agregar('estado = ?', f.estado);
      const clausula = donde.length ? `where ${donde.join(' and ')}` : '';
      const [[{ total }]] = await pool.query(`select count(*) as total from radicado ${clausula}`, params);
      const [filas] = await pool.query(
        `select * from radicado ${clausula} order by radicado_en desc, codigo desc limit ? offset ?`,
        [...params, f.tamanio, f.pagina * f.tamanio],
      );
      return { contenido: filas.map(aRadicado), total: Number(total), pagina: f.pagina, tamanio: f.tamanio };
    },

    // HU-021: bloqueo optimista. Si la versión ya cambió, nadie pisa la edición de otro.
    async actualizar(id, version, cambios, fabricaEvento) {
      return enTransaccion(async (cx) => {
        if (cambios.nombreFlujo) {
          const actual = await leer(cx, id);
          const carpetaId = await carpetaDelRadicado(cx, {
            areaId: actual.areaId, nombreFlujo: cambios.nombreFlujo, codigo: actual.codigo, actorId: actual.radicadoPor,
          });
          const { nombreFlujo, ...resto } = cambios;
          cambios = { ...resto, carpetaId, archivoPorFlujo: true };
        }
        if (cambios.archivoPorFlujo) {
          const [[carpeta]] = await cx.execute('select estado from carpeta where id = ? for update', [aBuffer(cambios.carpetaId)]);
          if (carpeta?.estado !== 'ACTIVO') throw reglaInvalida('La carpeta de destino del flujo no está activa.');
        }
        const sets = [];
        const params = [];
        for (const [campo, valor] of Object.entries(cambios)) {
          if (valor === undefined) continue;
          const [columna, convertir] = COLUMNAS_EDITABLES[campo];
          sets.push(`${columna} = ?`);
          params.push(convertir(valor));
        }
        const [resultado] = await cx.execute(
          `update radicado set ${sets.join(', ')}, version = version + 1 where id = ? and version = ?`,
          [...params, aBuffer(id), version],
        );
        if (resultado.affectedRows === 0) {
          const existe = await leer(cx, id);
          if (!existe) throw noEncontrado('El radicado no existe.');
          throw conflicto('El radicado fue modificado por otra persona. Recarga los datos e inténtalo de nuevo.');
        }
        const radicado = await leer(cx, id);
        await insertarEvento(cx, fabricaEvento, radicado);
        return radicado;
      });
    },

    // El workflow cambia el estado cuando el radicado entra o sale de un trámite.
    // No toca los metadatos ni el código: solo el estado y el rastro de actualización.
    async cambiarEstado(id, estado, fabricaEvento) {
      return enTransaccion(async (cx) => {
        const [resultado] = await cx.execute(
          `update radicado
              set estado = ?, actualizado_en = ?, version = version + 1
            where id = ?`,
          [estado, new Date(), aBuffer(id)],
        );
        if (resultado.affectedRows === 0) throw noEncontrado('El radicado no existe.');
        const radicado = await leer(cx, id);
        await insertarEvento(cx, fabricaEvento, radicado);
        return radicado;
      });
    },

    async eventosPendientes(limite) {
      const [filas] = await pool.query(
        `select * from evento_saliente where estado_publicacion = 'PENDIENTE' order by ocurrido_en limit ?`,
        [limite],
      );
      return filas.map((f) => ({
        id: aUuid(f.id), tipo: f.tipo, entidad: f.entidad, entidadId: f.entidad_id, actorId: aUuid(f.actor_id),
        actorCorreo: f.actor_correo, detalle: f.detalle, ocurridoEn: f.ocurrido_en,
      }));
    },

    async marcarPublicados(ids) {
      if (!ids.length) return;
      await pool.query(
        `update evento_saliente set estado_publicacion = 'PUBLICADO' where id in (${ids.map(() => '?').join(',')})`,
        ids.map(aBuffer),
      );
    },
  };
}

async function leer(origen, id) {
  const [filas] = await origen.execute('select * from radicado where id = ?', [aBuffer(id)]);
  return filas.length ? aRadicado(filas[0]) : null;
}
