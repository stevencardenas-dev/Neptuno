import { Readable } from 'node:stream';
import { ErrorApi, conflicto, noEncontrado, noProcesable, prohibido } from '../errores';
import type { AnexoResumen } from './modelo';

/**
 * Cliente de servicio-documentos (API interna con `X-Servicio-Clave`).
 *
 * El workflow no es dueño del radicado: al iniciar un trámite pide su resumen para la
 * bandeja y avisa del cambio de estado. Si documentos no responde, el trámite no se abre
 * (no tendría sentido abrir un trámite sobre un radicado que no existe).
 */
export interface ResumenRadicado {
  id: string;
  codigo: string;
  asunto: string;
  estado: string;
  tipoDocumentalId: string;
  origen: string;
  areaId: string;
  radicadoPor: string;
  version: number;
  guardarEnExpediente?: boolean | null;
}

export interface ClienteDocumentos {
  radicado(id: string): Promise<ResumenRadicado>;
  /** HU-065: anexos del radicado para mostrarlos en la tarea. */
  anexos(id: string): Promise<AnexoResumen[]>;
  descargarAnexo(radicadoId: string, anexoId: string): Promise<{
    flujo: Readable; tipo?: string; disposicion?: string; tamano?: number;
  }>;
  validarDestino(id: string, token: string): Promise<void>;
  marcarEstado(id: string, estado: 'EN_TRAMITE' | 'FINALIZADO' | 'RADICADO',
    archivo?: { carpetaId: string | null; nombreFlujo?: string; version: number }): Promise<void>;
}

export const DOCUMENTOS = 'DOCUMENTOS';

const ESPERA_MS = 8000;

export function crearClienteDocumentos({ url, clave }: { url: string; clave: string }): ClienteDocumentos {
  async function llamar(ruta: string, init: RequestInit = {}, token?: string): Promise<Response> {
    try {
      return await fetch(`${url}/api/documentos${token ? '' : '/interno'}${ruta}`, {
        ...init,
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : { 'X-Servicio-Clave': clave }),
          ...(init.body ? { 'Content-Type': 'application/json' } : {}),
          ...init.headers,
        },
        signal: AbortSignal.timeout(ESPERA_MS),
      });
    } catch {
      throw new ErrorApi(503, 'SERVICIO_NO_DISPONIBLE', 'No se pudo consultar el servicio de documentos.');
    }
  }

  return {
    async radicado(id) {
      const respuesta = await llamar(`/radicados/${id}`);
      if (respuesta.status === 404) throw noEncontrado('El radicado no existe.');
      if (!respuesta.ok) throw new ErrorApi(502, 'DOCUMENTOS_ERROR', 'El servicio de documentos respondió con un error.');
      return (await respuesta.json()) as ResumenRadicado;
    },

    async anexos(id) {
      const respuesta = await llamar(`/radicados/${id}/anexos`);
      if (respuesta.status === 404) return [];
      if (!respuesta.ok) return [];
      return (await respuesta.json()) as AnexoResumen[];
    },

    async descargarAnexo(radicadoId, anexoId) {
      const respuesta = await llamar(`/radicados/${radicadoId}/anexos/${anexoId}/descarga`);
      if (!respuesta.ok || !respuesta.body) {
        await respuesta.body?.cancel();
        if (respuesta.status === 404) throw noEncontrado('El anexo no está disponible en este radicado.');
        throw new ErrorApi(502, 'DOCUMENTOS_ERROR', 'No se pudo descargar el anexo del radicado.');
      }
      const tamano = respuesta.headers.get('content-length');
      return {
        flujo: Readable.fromWeb(respuesta.body),
        tipo: respuesta.headers.get('content-type') ?? undefined,
        disposicion: respuesta.headers.get('content-disposition') ?? undefined,
        tamano: tamano === null ? undefined : Number(tamano),
      };
    },

    async validarDestino(id, token) {
      const respuesta = await llamar(`/expediente/carpetas/${id}/destino-flujo`, {}, token);
      if (respuesta.status === 404) throw noEncontrado('La carpeta de destino no existe o está inactiva.');
      if (respuesta.status === 403) throw prohibido('No tienes permiso de carga en la carpeta de destino.');
      if (!respuesta.ok) throw new ErrorApi(502, 'DOCUMENTOS_ERROR', 'No se pudo validar la carpeta de destino.');
    },

    async marcarEstado(id, estado, archivo) {
      const respuesta = await llamar(`/radicados/${id}/estado`, {
        method: 'PATCH',
        body: JSON.stringify({ estado, ...archivo }),
      });
      if (respuesta.status === 404) throw noEncontrado('El radicado no existe.');
      if (respuesta.status === 400 && archivo) {
        const error = await respuesta.json().catch(() => null) as { mensaje?: string } | null;
        throw noProcesable(error?.mensaje ?? 'El radicado no se pudo archivar en el destino del flujo.');
      }
      if (respuesta.status === 400 || respuesta.status === 409) {
        throw conflicto('El radicado no admite el cambio de estado que pide el trámite.');
      }
      if (!respuesta.ok) throw new ErrorApi(502, 'DOCUMENTOS_ERROR', 'No se pudo actualizar el estado del radicado.');
    },
  };
}
