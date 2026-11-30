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

/**
 * Mancha roja que se mueve sola por la banda, como una lámpara de plasma: gotas que viajan
 * cada una a su ritmo, se funden al cruzarse y se separan en fragmentos. La fusión sale de un
 * filtro SVG que "pega" los bordes (desenfoque + contraste del canal alfa). Es decoración:
 * no se anuncia y se queda quieta si la persona pidió reducir el movimiento.
 */
export function Plasma({ suave = false }) {
  return (
    <>
      <svg width="0" height="0" aria-hidden="true" focusable="false" style={{ position: 'absolute' }}>
        <defs>
          <filter id="pn-goo" x="-10%" y="-30%" width="120%" height="160%" colorInterpolationFilters="sRGB">
            <feGaussianBlur in="SourceGraphic" stdDeviation="6" result="difuso" />
            <feColorMatrix in="difuso" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 24 -10" />
          </filter>
        </defs>
      </svg>
      <div className={`pn-plasma${suave ? ' suave' : ''}`} aria-hidden="true">
        <div className="pn-grupo g1">
          <i className="pn-gota" style={{ '--d': '100px' }} />
          <i className="pn-gota sat s1" style={{ '--d': '38px' }} />
          <i className="pn-gota sat s2" style={{ '--d': '26px' }} />
        </div>
        <div className="pn-grupo g2">
          <i className="pn-gota" style={{ '--d': '74px' }} />
          <i className="pn-gota sat s3" style={{ '--d': '32px' }} />
        </div>
        <div className="pn-grupo g3">
          <i className="pn-gota" style={{ '--d': '54px' }} />
          <i className="pn-gota sat s4" style={{ '--d': '24px' }} />
        </div>
      </div>
    </>
  )
}

