import express, { Router } from 'express';
import { reglaInvalida, noEncontrado, prohibido } from '../errores.js';
import { requierePermiso } from '../seguridad.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function idValido(...ids) {
  return ids.every((id) => UUID.test(id));
}

/** Convierte el flujo de MinIO en la respuesta HTTP de descarga. */
export function enviarArchivo(flujo, anexo, res) {
  res.setHeader('Content-Type', anexo.tipoMime);
  res.setHeader('Content-Length', String(anexo.tamanoBytes));
  // El nombre alternativo usa ASCII y filename* conserva los caracteres originales.
  const nombre = anexo.nombreOriginal.replace(/[^\x20-\x7E]|["\\]/g, '_');
  res.setHeader('Content-Disposition', `attachment; filename="${nombre}"; filename*=UTF-8''${encodeURIComponent(anexo.nombreOriginal)}`);
  flujo.on('error', () => res.destroy());
  flujo.pipe(res);
}

/**
 * HU-025…HU-029: cargar, listar, descargar y eliminar anexos.
 *
 * El cargue no usa multipart: el archivo viaja como cuerpo binario y su nombre en la
 * cabecera `X-Nombre-Archivo`. Así se evita una dependencia de parseo y el límite de
 * tamaño lo aplica `express.raw`.
 */
/** Decodifica el contenido base64 de una carga múltiple (HU-027). */
function contenidoBase64(texto) {
  if (typeof texto !== 'string' || !texto || !/^[A-Za-z0-9+/]+={0,2}$/.test(texto) || texto.length % 4 !== 0) {
    throw reglaInvalida('Cada archivo debe traer su contenido en base64.');
  }
  return Buffer.from(texto, 'base64');
}

export function crearRutasAnexos(servicio, expediente = null) {
  const r = Router();
  const permisosExpediente = ['expediente:ver', 'expediente:administrar'];
  const permisosDescargaExpediente = [...permisosExpediente, 'expediente:cargar'];

  r.post(
    '/radicados/:id/anexos',
    requierePermiso('anexos:cargar'),
    express.raw({ type: () => true, limit: '10mb' }),
    async (req, res) => {
      if (!idValido(req.params.id)) throw noEncontrado('El radicado no existe.');
      const nombre = req.get('x-nombre-archivo');
      if (!nombre) throw reglaInvalida('Falta la cabecera X-Nombre-Archivo con el nombre del archivo.');
      let decodificado;
      try {
        decodificado = decodeURIComponent(nombre);
      } catch {
        throw reglaInvalida('El nombre del archivo no está codificado correctamente.');
      }
      const anexo = await servicio.cargar(req.actor, req.params.id, {
        nombre: decodificado,
        tipoMime: req.get('content-type'),
        contenido: req.body,
      });
      res.status(201).location(`/api/documentos/anexos/${anexo.id}`).json(anexo);
    },
  );

  /** HU-027: varios archivos en una sola petición. Viajan en JSON y en base64. */
  r.post(
    '/radicados/:id/anexos/lote',
    requierePermiso('anexos:cargar'),
    express.json({ limit: '60mb' }),
    async (req, res) => {
      if (!idValido(req.params.id)) throw noEncontrado('El radicado no existe.');
      const archivos = req.body?.archivos;
      if (!Array.isArray(archivos)) throw reglaInvalida('El cuerpo debe traer la lista de archivos.');
      const anexos = await servicio.cargarLote(
        req.actor,
        req.params.id,
        archivos.map((archivo) => ({
          nombre: archivo?.nombre,
          tipoMime: archivo?.tipoMime,
          contenido: contenidoBase64(archivo?.contenido),
        })),
      );
      res.status(201).json(anexos);
    },
  );

  r.get('/radicados/:id/anexos', requierePermiso('radicados:consultar'), async (req, res) => {
    if (!idValido(req.params.id)) throw noEncontrado('El radicado no existe.');
    res.json(await servicio.listar(req.params.id));
  });

  if (expediente) {
    r.get('/expediente/radicados/:id/anexos', requierePermiso(...permisosExpediente), async (req, res) => {
      if (!idValido(req.params.id)) throw noEncontrado('El radicado no existe.');
      await expediente.exigirRadicadoArchivado(req.actor, req.params.id);
      res.json(await servicio.listar(req.params.id));
    });
  }

  /** HU-034: anexos de un documento No radicable del expediente. */
  r.post(
    '/documentos-expediente/:id/anexos',
    requierePermiso('expediente:cargar', 'expediente:administrar'),
    express.raw({ type: () => true, limit: '10mb' }),
    async (req, res) => {
      if (!idValido(req.params.id)) throw noEncontrado('El documento del expediente no existe.');
      await expediente?.exigirDocumentoParaAnexos(req.actor, req.params.id);
      const nombre = req.get('x-nombre-archivo');
      if (!nombre) throw reglaInvalida('Falta la cabecera X-Nombre-Archivo con el nombre del archivo.');
      let decodificado;
      try {
        decodificado = decodeURIComponent(nombre);
      } catch {
        throw reglaInvalida('El nombre del archivo no está codificado correctamente.');
      }
      const anexo = await servicio.cargarEnDocumento(req.actor, req.params.id, {
        nombre: decodificado,
        tipoMime: req.get('content-type'),
        contenido: req.body,
      });
      res.status(201).location(`/api/documentos/anexos/${anexo.id}`).json(anexo);
    },
  );

  r.get('/documentos-expediente/:id/anexos', requierePermiso(...permisosExpediente), async (req, res) => {
    if (!idValido(req.params.id)) throw noEncontrado('El documento del expediente no existe.');
    await expediente?.obtenerDocumento(req.actor, req.params.id);
    res.json(await servicio.listarDeDocumento(req.params.id));
  });

  r.get('/anexos/:anexoId/descarga', requierePermiso('radicados:consultar', ...permisosDescargaExpediente), async (req, res) => {
    if (!idValido(req.params.anexoId)) throw noEncontrado('El anexo no existe.');
    const { anexo, flujo } = await servicio.descargar(req.params.anexoId, async (archivo) => {
      if (!archivo.documentoExpedienteId && req.actor.permisos.has('radicados:consultar')) return;
      if (!expediente || !permisosDescargaExpediente.some((permiso) => req.actor.permisos.has(permiso))) {
        throw prohibido('No tienes permiso para descargar este archivo.');
      }
      if (archivo.documentoExpedienteId) {
        await expediente.obtenerDocumento(req.actor, archivo.documentoExpedienteId);
      } else {
        await expediente.exigirRadicadoArchivado(req.actor, archivo.radicadoId);
      }
    });
    enviarArchivo(flujo, anexo, res);
  });

  r.delete('/anexos/:anexoId', requierePermiso('anexos:eliminar'), async (req, res) => {
    if (!idValido(req.params.anexoId)) throw noEncontrado('El anexo no existe.');
    res.json(await servicio.eliminar(req.actor, req.params.anexoId, req.body?.motivo));
  });

  return r;
}
