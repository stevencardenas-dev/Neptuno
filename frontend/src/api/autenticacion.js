import { peticion } from './cliente.js'

/**
 * Endpoints de autenticación y sesión (HU-001 iniciar sesión, HU-002 cerrar sesión).
 * La renovación con el token de refresco la hace `cliente.js` de forma automática.
 */
export function iniciarSesion(correo, clave) {
  return peticion('/auth/login', { metodo: 'POST', cuerpo: { correo, clave } })
}

export function sesionActual() {
  return peticion('/auth/sesion')
}

export function cerrarSesion(refresco) {
  return peticion('/auth/logout', { metodo: 'POST', cuerpo: refresco ? { refresco } : undefined })
}

/** El usuario edita su propio nombre; devuelve la sesión actualizada. */
export function editarPerfil(nombre) {
  return peticion('/auth/perfil', { metodo: 'PUT', cuerpo: { nombre } })
}

/** El usuario cambia su propia contraseña; exige la actual. */
export function cambiarClavePropia(claveActual, claveNueva) {
  return peticion('/auth/clave', { metodo: 'PUT', cuerpo: { claveActual, claveNueva } })
}

/** Sube la foto propia (JPEG, PNG o WebP de hasta 2 MB); devuelve la sesión actualizada. */
export function subirFoto(archivo) {
  return peticion('/auth/foto', { metodo: 'PUT', crudo: archivo, cabeceras: { 'Content-Type': archivo.type } })
}

export function quitarFoto() {
  return peticion('/auth/foto', { metodo: 'DELETE' })
}
