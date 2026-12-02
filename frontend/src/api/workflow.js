import { BASE_WORKFLOW, descargar, peticion } from './cliente.js'

/**
 * Diseñador de flujos de trabajo (ms-workflow-bpm).
 *
 * HU-048 crear un flujo · HU-051 consultarlo y buscarlo · HU-049 corregir su nombre y su
 * descripción. La definición (pasos, transiciones, responsables) y la publicación vienen
 * después, en el mismo archivo.
 */

/** HU-051: listado paginado, con búsqueda por texto y filtro por estado. */
export function listarFlujos(filtros = {}) {
  return peticion('/flujos', { parametros: filtros, base: BASE_WORKFLOW })
}

/** HU-051: detalle de un flujo. */
export function consultarFlujo(id) {
  return peticion(`/flujos/${id}`, { base: BASE_WORKFLOW })
}

/** HU-048: crear un flujo, que nace en borrador. */
export function crearFlujo(datos) {
  return peticion('/flujos', { metodo: 'POST', cuerpo: datos, base: BASE_WORKFLOW })
}

/** HU-049: editar el nombre o la descripción. */
export function editarFlujo(id, datos) {
  return peticion(`/flujos/${id}`, { metodo: 'PUT', cuerpo: datos, base: BASE_WORKFLOW })
}

/**
 * Definición del flujo: pasos, transiciones, responsables y publicación
 * (HU-050 y HU-052…HU-061). Todas devuelven el flujo dibujado otra vez, así que el lienzo
 * se refresca con una sola respuesta.
 */

/** HU-052: pasos, transiciones y sitio de cada paso en el lienzo. */
export function grafoFlujo(id, version) {
  const consulta = version ? `?version=${version}` : ''
  return peticion(`/flujos/${id}/grafo${consulta}`, { base: BASE_WORKFLOW })
}

/** HU-080: las versiones del flujo con su estado, su autor y su fecha. */
export function versionesFlujo(id) {
  return peticion(`/flujos/${id}/versiones`, { base: BASE_WORKFLOW })
}

/** Descartar el borrador abierto sobre un flujo publicado. */
export function descartarBorradorFlujo(id) {
  return peticion(`/flujos/${id}/versiones/borrador`, { metodo: 'DELETE', base: BASE_WORKFLOW })
}

/** HU-053: agregar un paso. */
export function agregarPaso(id, datos) {
  return peticion(`/flujos/${id}/estados`, { metodo: 'POST', cuerpo: datos, base: BASE_WORKFLOW })
}

/** HU-054: corregir el nombre, la descripción o el sitio del paso. */
export function editarPaso(id, pasoId, datos) {
  return peticion(`/flujos/${id}/estados/${pasoId}`, { metodo: 'PUT', cuerpo: datos, base: BASE_WORKFLOW })
}

/** HU-055: marcar el paso como inicial, intermedio o final. */
export function marcarPaso(id, pasoId, tipo) {
  return peticion(`/flujos/${id}/estados/${pasoId}/tipo`, { metodo: 'PATCH', cuerpo: { tipo }, base: BASE_WORKFLOW })
}

/** HU-054: retirar un paso del flujo. */
export function retirarPaso(id, pasoId) {
  return peticion(`/flujos/${id}/estados/${pasoId}`, { metodo: 'DELETE', base: BASE_WORKFLOW })
}

/** HU-056: crear una transición (acción + origen → destino). */
export function agregarTransicion(id, datos) {
  return peticion(`/flujos/${id}/transiciones`, { metodo: 'POST', cuerpo: datos, base: BASE_WORKFLOW })
}

/** HU-057: editar una transición. */
export function editarTransicion(id, transicionId, datos) {
  return peticion(`/flujos/${id}/transiciones/${transicionId}`, { metodo: 'PUT', cuerpo: datos, base: BASE_WORKFLOW })
}

/** HU-058: eliminar una transición. */
export function retirarTransicion(id, transicionId) {
  return peticion(`/flujos/${id}/transiciones/${transicionId}`, { metodo: 'DELETE', base: BASE_WORKFLOW })
}

/** HU-059: asignar un rol, un área, un usuario o un grupo al paso. */
export function asignarResponsable(id, pasoId, datos) {
  return peticion(`/flujos/${id}/estados/${pasoId}/responsables`, { metodo: 'POST', cuerpo: datos, base: BASE_WORKFLOW })
}

/** HU-060: quitar un responsable del paso. */
export function quitarResponsable(id, pasoId, responsableId) {
  return peticion(`/flujos/${id}/estados/${pasoId}/responsables/${responsableId}`, { metodo: 'DELETE', base: BASE_WORKFLOW })
}

/** HU-061: publicar el flujo. */
export function publicarFlujo(id) {
  return peticion(`/flujos/${id}/publicar`, { metodo: 'POST', base: BASE_WORKFLOW })
}

/** HU-078: abrir una versión nueva, en borrador, a partir de la publicada. */
export function crearVersionFlujo(id) {
  return peticion(`/flujos/${id}/versiones`, { metodo: 'POST', base: BASE_WORKFLOW })
}

/** HU-050: archivar el flujo. */
export function desactivarFlujo(id) {
  return peticion(`/flujos/${id}/desactivar`, { metodo: 'PATCH', base: BASE_WORKFLOW })
}

/** HU-050: devolver el flujo a la operación. */
export function reactivarFlujo(id) {
  return peticion(`/flujos/${id}/reactivar`, { metodo: 'PATCH', base: BASE_WORKFLOW })
}

/** Tipos documentales que atiende el flujo: {tipoDocumentalIds}. */
export function tiposDeFlujo(id) {
  return peticion(`/flujos/${id}/tipos-documentales`, { base: BASE_WORKFLOW })
}

export function asignarTiposDeFlujo(id, tipoDocumentalIds) {
  return peticion(`/flujos/${id}/tipos-documentales`, { metodo: 'PUT', cuerpo: { tipoDocumentalIds }, base: BASE_WORKFLOW })
}

/** Flujos activos entre los que puede elegir quien radica un documento de ese tipo. */
export function destinoExpedienteDeFlujo(id) {
  return peticion(`/flujos/${id}/destino-expediente`, { base: BASE_WORKFLOW })
}

export function asignarDestinoExpedienteDeFlujo(id, carpetaId) {
  return peticion(`/flujos/${id}/destino-expediente`, { metodo: 'PUT', cuerpo: { carpetaId }, base: BASE_WORKFLOW })
}

export function flujosDisponibles(tipoDocumentalId) {
  return peticion('/flujos-disponibles', { parametros: { tipoDocumentalId }, base: BASE_WORKFLOW })
}

/**
 * Trámites y bandeja de entrada (HU-062…HU-074).
 *
 * Un trámite es un radicado recorriendo un flujo publicado. La bandeja devuelve solo las
 * tareas del paso en el que el usuario es responsable; quien administra flujos las ve todas.
 */

/** HU-062: abrir el trámite; el radicado queda en el paso inicial. */
export function iniciarTramite(datos) {
  return peticion('/tramites', { metodo: 'POST', cuerpo: datos, base: BASE_WORKFLOW })
}

/** El trámite que tiene un radicado, si alguno. */
export function tramiteDeRadicado(radicadoId) {
  return peticion(`/tramites/radicado/${radicadoId}`, { base: BASE_WORKFLOW })
}

/**
 * HU-063, HU-064: tareas que la sesión puede atender ahora mismo, con filtros por tipo
 * documental, origen, fecha y orden. La bandeja no trae el tipo ni el origen del
 * radicado: esas columnas se filtran en el servicio con los ids que llegan del formulario.
 */
export function listarBandeja(filtros = {}) {
  return peticion('/bandeja', { parametros: filtros, base: BASE_WORKFLOW })
}

/** HU-063: detalle con el recorrido y las acciones disponibles. */
export function consultarTramite(id) {
  return peticion(`/tramites/${id}`, { base: BASE_WORKFLOW })
}

/** HU-070: tomar la tarea en exclusiva. */
export function tomarTarea(id) {
  return peticion(`/tareas/${id}/tomar`, { metodo: 'POST', base: BASE_WORKFLOW })
}

export function descargarAnexoDeTarea(tareaId, anexoId) {
  return descargar(`/tareas/${tareaId}/anexos/${anexoId}/descarga`, { base: BASE_WORKFLOW })
}

/** HU-066…HU-068: aprobar, enviar, devolver o cancelar. */
export function ejecutarTarea(id, datos) {
  return peticion(`/tareas/${id}/ejecutar`, { metodo: 'POST', cuerpo: datos, base: BASE_WORKFLOW })
}

/** HU-070: liberar la tarea para que otro responsable la tome. */
export function liberarTarea(id) {
  return peticion(`/tareas/${id}/liberar`, { metodo: 'POST', base: BASE_WORKFLOW })
}

/** HU-075: firmar electrónicamente la tarea de un paso que exige firma. */
export function firmarTarea(id, datos = {}) {
  return peticion(`/tareas/${id}/firmar`, { metodo: 'POST', cuerpo: datos, base: BASE_WORKFLOW })
}

/** HU-077: firmas aplicadas al trámite. */
export function firmasDeTramite(id) {
  return peticion(`/tramites/${id}/firmas`, { base: BASE_WORKFLOW })
}

/** HU-072: plazo global del trámite; null quita el límite. */
export function configurarSlaGlobal(id, slaGlobalMinutos) {
  return peticion(`/flujos/${id}/sla-global`, {
    metodo: 'PUT', cuerpo: { slaGlobalMinutos }, base: BASE_WORKFLOW,
  })
}

/** HU-073, HU-076: plazo del paso y firma obligatoria antes de avanzar. */
export function configurarOperacionPaso(id, pasoId, datos) {
  return peticion(`/flujos/${id}/estados/${pasoId}/operacion`, {
    metodo: 'PATCH', cuerpo: datos, base: BASE_WORKFLOW,
  })
}

/** HU-069: grupos de trabajo que pueden atender un paso. */
export function listarGrupos() {
  return peticion('/grupos', { base: BASE_WORKFLOW })
}

export function crearGrupo(datos) {
  return peticion('/grupos', { metodo: 'POST', cuerpo: datos, base: BASE_WORKFLOW })
}

export function editarGrupo(id, datos) {
  return peticion(`/grupos/${id}`, { metodo: 'PUT', cuerpo: datos, base: BASE_WORKFLOW })
}

export function eliminarGrupo(id) {
  return peticion(`/grupos/${id}`, { metodo: 'DELETE', base: BASE_WORKFLOW })
}

/** HU-069: reemplazar la lista de miembros de un grupo. */
export function reemplazarMiembrosDeGrupo(id, usuarios) {
  return peticion(`/grupos/${id}/miembros`, { metodo: 'PUT', cuerpo: { usuarios }, base: BASE_WORKFLOW })
}
