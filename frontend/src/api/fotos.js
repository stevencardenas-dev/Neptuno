import { descargar } from './cliente.js'

/**
 * Las fotos requieren sesión, así que no pueden ir en un <img src>: se descargan con el
 * token y se entregan como URL de objeto. Se recuerdan por ruta y versión (la fecha de
 * cambio de la foto), de modo que al cambiarla se vuelve a pedir y no se repite la
 * descarga al navegar entre vistas.
 */
const memoria = new Map()

export function cargarFoto(ruta, version) {
  const clave = `${ruta}|${version}`
  if (!memoria.has(clave)) {
    memoria.set(clave, descargar(ruta).then(({ blob }) => URL.createObjectURL(blob)).catch(() => {
      memoria.delete(clave)
      return null
    }))
  }
  return memoria.get(clave)
}
