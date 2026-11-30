import { useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'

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

/**
 * Atajos de una tecla que llevan a una ruta (los del panel). `lista` es
 * [{ tecla, to }]; solo actúan con el foco fuera de un campo y sin ventanas abiertas.
 */
export function useAtajosDeRuta(lista) {
  const navigate = useNavigate()
  useEffect(() => {
    const alTeclear = (e) => {
      const atajo = lista.find(({ tecla }) => esTeclaLibre(e, tecla))
      if (!atajo) return
      e.preventDefault()
      navigate(atajo.to)
    }
    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
  }, [lista, navigate])
}

/**
 * Los atajos del panel enlazan a `?nuevo=1`: la vista abre su formulario de alta en cuanto
 * tiene lo que necesita (`listo`) y limpia el parámetro para que un refresco no lo reabra.
 */
export function useAbrirNuevo(listo, abrir) {
  const [parametros, setParametros] = useSearchParams()
  const pedido = parametros.get('nuevo') === '1'
  useEffect(() => {
    if (!pedido || !listo) return
    abrir()
    setParametros((actuales) => { const siguientes = new URLSearchParams(actuales); siguientes.delete('nuevo'); return siguientes }, { replace: true })
  }, [pedido, listo]) // eslint-disable-line react-hooks/exhaustive-deps
}
