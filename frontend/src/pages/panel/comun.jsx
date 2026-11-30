import { Link } from 'react-router-dom'
import { usePeticion } from '../../api/usePeticion.js'

/** Resuelve la consulta solo si la sesión tiene el permiso; si no, la métrica no se muestra. */
export function usarMetrica(permitido, consulta, extraer) {
  const { datos, cargando, error } = usePeticion(
    () => (permitido ? consulta().then(extraer) : Promise.resolve(null)),
    [permitido],
  )
  return { valor: datos, cargando, error, visible: permitido }
}

export function valorMetrica({ valor, cargando, error }) {
  if (cargando) return '…'
  if (error) return '—'
  return valor ?? 0
}

export function fechaDeHoy() {
  const texto = new Date().toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' })
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

/** Una acción recurrente con su tecla. `permitido` ya viene filtrado por el panel. */
export function AccionConTecla({ accion, variante = 'pildora' }) {
  const { tecla, label, sub, to, Icono, nota } = accion
  return (
    <Link to={to} className={`pn-accion ${variante}`} aria-keyshortcuts={tecla} title={`${label} (${tecla})`}>
      <span className="pn-accion-icono"><Icono size={variante === 'fila' ? 20 : 17} /></span>
      <span className="pn-accion-texto">
        <strong>{label}</strong>
        {sub ? <small>{sub}</small> : null}
      </span>
      {nota ? <span className="pn-accion-nota">{nota}</span> : null}
      <kbd>{tecla}</kbd>
    </Link>
  )
}

export function permitidas(acciones, puede) {
  return acciones.filter((a) => (a.permisos ?? (a.permiso ? [a.permiso] : [])).some((c) => puede(c)) || (!a.permiso && !a.permisos))
}
