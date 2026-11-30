/**
 * Atajos de una sola tecla (N, F…). No actúan mientras se escribe en un campo, con
 * Ctrl/Alt/Cmd pulsado, ni con una ventana abierta: así no pisan al navegador ni al texto.
 */
export function esTeclaLibre(e, tecla) {
  if (e.key.toLowerCase() !== tecla.toLowerCase() || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return false
  const t = e.target
  if (t?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t?.tagName ?? '')) return false
  return !document.querySelector('[role="dialog"]')
}
