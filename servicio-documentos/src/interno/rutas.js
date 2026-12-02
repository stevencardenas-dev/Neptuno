import { Router } from 'express';
import { enviarArchivo } from '../anexos/rutas.js';
import { noEncontrado, reglaInvalida } from '../errores.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ESTADOS = ['EN_TRAMITE', 'FINALIZADO', 'RADICADO', 'ANULADO'];

/**
 * API interna para servicio-workflow (HU-062, HU-078): el flujo necesita el resumen
 * del radicado para la bandeja y avisar cuando el trámite empieza o termina.
 *
 * Se autentica con `X-Servicio-Clave`, no con el token del usuario: quien actúa es el
 * flujo, no la persona que en ese momento tiene la tarea.
 */
export function crearRutasInternas(servicio, repoAnexos = null, servicioAnexos = null) {
  const r = Router();

  r.get('/radicados/:id', async (req, res) => {
    if (!UUID.test(req.params.id)) throw noEncontrado('El radicado no existe.');
    const radicado = await servicio.obtener(req.params.id);
    res.json({
      id: radicado.id,
      codigo: radicado.codigo,
      asunto: radicado.asunto,
      estado: radicado.estado,
      tipoDocumentalId: radicado.tipoDocumentalId,
      origen: radicado.origen,
      areaId: radicado.areaId,
      radicadoPor: radicado.radicadoPor,
      version: radicado.version,
      guardarEnExpediente: radicado.guardarEnExpediente,
    });
  });

  /** HU-065: el flujo muestra los anexos del radicado junto a sus metadatos. */
  if (repoAnexos) {
    r.get('/radicados/:id/anexos', async (req, res) => {
      if (!UUID.test(req.params.id)) throw noEncontrado('El radicado no existe.');
      await servicio.obtener(req.params.id);
      const anexos = await repoAnexos.listar(req.params.id);
      res.json(anexos.map(({ id, nombreOriginal, extension, tipoMime, tamanoBytes, procedencia, cargadoEn }) => ({
        id, nombreOriginal, extension, tipoMime, tamanoBytes, procedencia, cargadoEn,
      })));
    });
  }

  if (servicioAnexos) {
    r.get('/radicados/:id/anexos/:anexoId/descarga', async (req, res) => {
      const { id, anexoId } = req.params;
      if (!UUID.test(id) || !UUID.test(anexoId)) throw noEncontrado('El anexo no existe.');
      const { anexo, flujo } = await servicioAnexos.descargar(anexoId, (archivo) => {
        if (archivo.documentoExpedienteId || archivo.radicadoId?.toLowerCase() !== id.toLowerCase()) {
          throw noEncontrado('El anexo no pertenece a este radicado.');
        }
      });
      enviarArchivo(flujo, anexo, res);
    });
  }

  r.patch('/radicados/:id/estado', async (req, res) => {
    if (!UUID.test(req.params.id)) throw noEncontrado('El radicado no existe.');
    const estado = req.body?.estado;
    if (!ESTADOS.includes(estado)) {
      throw reglaInvalida(`El estado debe ser uno de: ${ESTADOS.join(', ')}.`);
    }
    const { carpetaId, version, nombreFlujo } = req.body;
    if ((carpetaId != null || nombreFlujo !== undefined) && (
      estado !== 'EN_TRAMITE' || (carpetaId != null && !UUID.test(carpetaId)) || (nombreFlujo !== undefined && (typeof nombreFlujo !== 'string' || !nombreFlujo.trim() || nombreFlujo.length > 120))
      || !Number.isInteger(version) || version < 0
    )) throw reglaInvalida('Para archivar, indica la carpeta de destino y la versión vigente del radicado.');
    res.json(await servicio.cambiarEstadoSistema(req.params.id, estado, { carpetaId, version, nombreFlujo }));
  });

  return r;
}
