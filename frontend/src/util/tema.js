const CLAVE = 'neptuno.tema'

export function temaActual() {
  return document.documentElement.dataset.tema === 'oscuro' ? 'oscuro' : 'claro'
}

export function aplicarTema(tema) {
  document.documentElement.dataset.tema = tema
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', tema === 'oscuro' ? '#0f1318' : '#1b4b8f')
  try { localStorage.setItem(CLAVE, tema) } catch { /* modo privado: no se recuerda */ }
}

/**
 * Cambia el tema. Con View Transitions la página nueva se revela como un círculo que crece
 * desde el botón pulsado hasta cubrir toda la ventana. Sin soporte, o si la persona pidió
 * menos movimiento, el cambio es inmediato.
 */
export function alternarTema(origen) {
  const siguiente = temaActual() === 'oscuro' ? 'claro' : 'oscuro'
  const reducir = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (!document.startViewTransition || reducir) {
    aplicarTema(siguiente)
    return siguiente
  }

  const caja = origen?.getBoundingClientRect()
  const x = caja ? caja.left + caja.width / 2 : window.innerWidth / 2
  const y = caja ? caja.top + caja.height / 2 : 0
  const radio = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))

  const transicion = document.startViewTransition(() => aplicarTema(siguiente))
  transicion.ready.then(() => {
    document.documentElement.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radio}px at ${x}px ${y}px)`] },
      { duration: 650, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', pseudoElement: '::view-transition-new(root)' },
    )
  }).catch(() => {})
  return siguiente
}
