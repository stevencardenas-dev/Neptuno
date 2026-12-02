import { randomUUID } from 'node:crypto';
import { conflicto, noEncontrado } from '../errores.js';

const aBuffer = (uuid) => (uuid == null ? null : Buffer.from(uuid.replaceAll('-', ''), 'hex'));
const aUuid = (buf) => {
  if (buf == null) return null;
  const h = Buffer.from(buf).toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};

function aAnexo(f) {
  return {
    id: aUuid(f.id),
    radicadoId: aUuid(f.radicado_id),
    documentoExpedienteId: aUuid(f.documento_expediente_id),
    nombreOriginal: f.nombre_original,
    extension: f.extension,
    tipoMime: f.tipo_mime,
    tamanoBytes: Number(f.tamano_bytes),
    hashSha256: f.hash_sha256,
    procedencia: f.procedencia,
    cargadoPor: aUuid(f.cargado_por),
    cargadoEn: f.cargado_en,
    eliminadoEn: f.eliminado_en,
    eliminadoPor: aUuid(f.eliminado_por),
    motivoEliminacion: f.motivo_eliminacion,
  };
}

async function registrarEvento(cx, { tipo, anexoId, actor, detalle }) {
  await cx.execute(
    `insert into evento_saliente (id, tipo, entidad, entidad_id, actor_id, actor_correo, detalle, ocurrido_en)
     values (?, ?, 'anexo', ?, ?, ?, ?, ?)`,
    [aBuffer(randomUUID()), tipo, anexoId, aBuffer(actor.id), actor.correo ?? null, detalle?.slice(0, 500) ?? null, new Date()],
  );
}

export function crearRepositorioAnexos(pool) {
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
    /** HU-025: el anexo y su evento entran juntos. */
    async insertar(datos, actor) {
      return this.insertarLote([datos], actor).then((anexos) => anexos[0]);
    },

    /** HU-027: varios anexos entran en una sola transacción. */
    async insertarLote(anexos, actor, completar) {
      const ids = anexos.map(() => randomUUID());
      return enTransaccion(async (cx) => {
        for (const [indice, datos] of anexos.entries()) {
          await cx.execute(
            `insert into anexo (id, radicado_id, documento_expediente_id, nombre_original, extension, tipo_mime,
               tamano_bytes, objeto_clave, hash_sha256, procedencia, cargado_por, cargado_en)
             values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              aBuffer(ids[indice]), aBuffer(datos.radicadoId ?? null), aBuffer(datos.documentoExpedienteId ?? null),
              datos.nombreOriginal, datos.extension, datos.tipoMime, datos.tamanoBytes, datos.objetoClave,
              datos.hashSha256, datos.procedencia ?? 'CARGA', aBuffer(actor.id), new Date(),
            ],
          );
          await registrarEvento(cx, {
            tipo: datos.procedencia === 'PLANTILLA' ? 'documento.generado' : 'anexo.cargado',
            anexoId: ids[indice],
            actor,
            detalle: `Se cargó el anexo ${datos.nombreOriginal} (${datos.tamanoBytes} bytes).`,
          });
        }
        const leidos = [];
        for (const id of ids) leidos.push(aAnexo(await leer(cx, id)));
        return completar ? completar(cx, leidos) : leidos;
      });
    },

    /** HU-027: anexos vigentes de un radicado. */
    async listar(radicadoId) {
      const [filas] = await pool.execute(
        `select * from anexo
          where radicado_id = ? and eliminado_en is null
          order by cargado_en asc`,
        [aBuffer(radicadoId)],
      );
      return filas.map(aAnexo);
    },

    /** HU-034: anexos de un documento No radicable del expediente. */
    async listarDeDocumento(documentoExpedienteId) {
      const [filas] = await pool.execute(
        `select * from anexo
          where documento_expediente_id = ? and eliminado_en is null
          order by cargado_en asc`,
        [aBuffer(documentoExpedienteId)],
      );
      return filas.map(aAnexo);
    },

    async documentoExpedienteExiste(id) {
      const [filas] = await pool.execute(
        `select 1 from documento_expediente d join carpeta c on c.id = d.carpeta_id
          where d.id = ? and c.estado = 'ACTIVO'`,
        [aBuffer(id)],
      );
      return filas.length > 0;
    },

    async obtener(id) {
      const fila = await leer(pool, id);
      if (!fila) return null;
      return { ...aAnexo(fila), objetoClave: fila.objeto_clave };
    },

    async radicadoExiste(radicadoId) {
      const [filas] = await pool.execute('select estado from radicado where id = ?', [aBuffer(radicadoId)]);
      return filas.length ? filas[0].estado : null;
    },

    /** HU-029: baja lógica con motivo; el objeto se conserva para no romper la constancia. */
    async eliminar(id, motivo, actor) {
      return enTransaccion(async (cx) => {
        const [resultado] = await cx.execute(
          `update anexo
              set eliminado_en = ?, eliminado_por = ?, motivo_eliminacion = ?
            where id = ? and eliminado_en is null`,
          [new Date(), aBuffer(actor.id), motivo, aBuffer(id)],
        );
        if (resultado.affectedRows === 0) {
          const actual = await leer(cx, id);
          if (!actual) throw noEncontrado('El anexo no existe.');
          throw conflicto('El anexo ya había sido eliminado.');
        }
        await registrarEvento(cx, {
          tipo: 'anexo.eliminado',
          anexoId: id,
          actor,
          detalle: `Se eliminó un anexo: ${motivo}`,
        });
        return aAnexo(await leer(cx, id));
      });
    },
  };
}

async function leer(origen, id) {
  const [filas] = await origen.execute('select * from anexo where id = ?', [aBuffer(id)]);
  return filas.length ? filas[0] : null;
}
