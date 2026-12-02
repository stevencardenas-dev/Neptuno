import { conflicto, noEncontrado, reglaInvalida } from '../errores.js';
import { esquemaCopia, validar } from './modelo.js';

/**
 * Copias informativas (HU-041, HU-042). Quien ve un radicado puede compartirlo con
 * otra persona; la copia aparece en la bandeja secundaria del destinatario y no
 * modifica el trámite ni el documento original.
 */
export function crearServicioCopias({ repo, catalogos }) {
  async function obtenerRecibida(actor, copiaId) {
    const copia = await repo.obtener(copiaId);
    if (!copia || copia.destinatarioId !== actor.id) throw noEncontrado('La copia no existe.');
    return copia;
  }

  return {
    obtenerRecibida,

    async enviar(actor, radicadoId, cuerpo) {
      const datos = validar(esquemaCopia, cuerpo);
      const radicado = await repo.radicado(radicadoId);
      if (!radicado) throw noEncontrado('El radicado no existe.');
      if (radicado.estado === 'ANULADO') throw conflicto('Un radicado anulado no admite copias.');
      const solicitados = datos.destinatarios ?? [datos.destinatarioId];
      if (new Set(solicitados.map((id) => id.toLowerCase())).size !== solicitados.length) {
        throw reglaInvalida('No se puede enviar más de una copia a la misma persona.');
      }
      const destinatarios = solicitados;
      if (destinatarios.some((id) => id.toLowerCase() === actor.id?.toLowerCase())) {
        throw reglaInvalida('No tiene sentido enviarte una copia a ti mismo.');
      }
      const usuarios = await Promise.all(
        destinatarios.map((id) => catalogos.usuario(id, actor.token)),
      );
      if (usuarios.some((usuario) => !usuario)) {
        throw reglaInvalida('El destinatario no existe o está inactivo.');
      }
      const creadas = await repo.crearLote(
        destinatarios.map((destinatarioId) => ({ radicadoId, destinatarioId, mensaje: datos.mensaje ?? null })),
        actor,
      );
      // Quien envió una sola copia sigue recibiendo un objeto, como antes.
      return datos.destinatarios ? creadas : creadas[0];
    },

    async bandeja(actor, consulta = {}) {
      const soloNoLeidas = String(consulta.noLeidas ?? '') === 'true';
      return repo.bandeja(actor.id, { soloNoLeidas });
    },

    async enviadas(radicadoId) {
      if (!(await repo.radicado(radicadoId))) throw noEncontrado('El radicado no existe.');
      return repo.enviadas(radicadoId);
    },

    async marcarLeida(actor, copiaId) {
      await obtenerRecibida(actor, copiaId);
      return repo.marcarLeida(copiaId, actor.id);
    },
  };
}
