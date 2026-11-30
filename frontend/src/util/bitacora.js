/** Nombre legible de las acciones que hoy publican los servicios. Un tipo que no esté
 *  en el mapa se muestra con su propio código: inventarle un nombre a un hecho nuevo
 *  sería peor que enseñar el código con el que viaja. */
export const ACCIONES = {
  'sesion.iniciada': 'Inicio de sesión',
  'sesion.cerrada': 'Cierre de sesión',
  'usuario.creado': 'Usuario creado',
  'usuario.editado': 'Usuario editado',
  'usuario.eliminado': 'Usuario eliminado',
  'usuario.clave-actualizada': 'Contraseña actualizada',
  'usuario.roles-asignados': 'Roles del usuario actualizados',
  'rol.creado': 'Rol creado',
  'rol.editado': 'Rol editado',
  'rol.eliminado': 'Rol eliminado',
  'rol.permisos-asignados': 'Permisos del rol actualizados',
  'radicado.creado': 'Radicado creado',
  'radicado.editado': 'Radicado editado',
  'flujo.creado': 'Flujo creado',
  'flujo.editado': 'Flujo editado',
  'flujo.paso-agregado': 'Paso agregado',
  'flujo.paso-editado': 'Paso editado',
  'flujo.paso-marcado': 'Paso marcado como inicial o final',
  'flujo.paso-retirado': 'Paso retirado',
  'flujo.transicion-agregada': 'Transición agregada',
  'flujo.transicion-editada': 'Transición editada',
  'flujo.transicion-retirada': 'Transición retirada',
  'flujo.responsable-asignado': 'Responsable asignado',
  'flujo.responsable-retirado': 'Responsable retirado',
  'flujo.publicado': 'Flujo publicado',
  'flujo.desactivado': 'Flujo archivado',
  'flujo.reactivado': 'Flujo reactivado',
  'catalogo.area-creada': 'Área creada',
  'catalogo.area-editada': 'Área editada',
  'catalogo.area-desactivada': 'Área desactivada',
  'catalogo.entidad-creada': 'Entidad creada',
  'catalogo.entidad-editada': 'Entidad editada',
  'catalogo.entidad-desactivada': 'Entidad desactivada',
  'catalogo.tipo-documental-creado': 'Tipo documental creado',
  'catalogo.tipo-documental-editado': 'Tipo documental editado',
  'catalogo.tipo-documental-desactivado': 'Tipo documental desactivado',
}

/** Nombre legible del servicio que reportó el hecho. */
const SERVICIOS = {
  'servicio-usuarios': 'Usuarios y seguridad',
  'servicio-documentos': 'Gestión documental',
  'servicio-workflow': 'Flujo de trabajo',
  'servicio-auditoria': 'Bitácora',
}

export function etiquetaAccion(tipo) {
  return ACCIONES[tipo] ?? tipo
}

export function etiquetaServicio(servicio) {
  return SERVICIOS[servicio] ?? servicio
}

