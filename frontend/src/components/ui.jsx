import { useEffect, useRef, useState } from 'react'
import { iniciales } from '../util/formato.js'
import { esTeclaLibre } from '../util/atajos.js'
import { cargarFoto } from '../api/fotos.js'
import { IconActualizar, IconCerrar } from './Icons.jsx'

/* Encabezado de vista */
export function PageHead({ title, sub, actions }) {
  const acciones = useRef(null)

  // Atajo «N»: pulsa el botón principal de la vista (el rojo, el de crear). Los botones
  // secundarios, fantasma y de peligro nunca se disparan solos.
  useEffect(() => {
    const principal = () => acciones.current?.querySelector('.btn:not(.secondary):not(.ghost):not(.danger):not(:disabled)')
    const boton = principal()
    if (boton && !boton.dataset.atajo) {
      boton.dataset.atajo = 'N'
      boton.setAttribute('aria-keyshortcuts', 'N')
      boton.title = `${boton.textContent.trim()} (N)`
      const tecla = document.createElement('kbd')
      tecla.className = 'btn-kbd'
      tecla.textContent = 'N'
      boton.append(tecla)
    }
    const alTeclear = (e) => {
      if (!esTeclaLibre(e, 'n')) return
      const el = principal()
      if (!el) return
      e.preventDefault()
      el.click()
    }
    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
  })

  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {sub ? <p className="sub">{sub}</p> : null}
      </div>
      {actions ? <div className="page-actions" ref={acciones}>{actions}</div> : null}
    </div>
  )
}

/* Botón Actualizar: una rueda de flechas en ciclo que da una vuelta al pulsarla y
   sigue girando mientras `cargando` sea verdadero. */
export function BotonActualizar({ onClick, cargando = false, titulo = 'Actualizar' }) {
  const [girando, setGirando] = useState(false)
  return (
    <button
      type="button"
      className={`icon-btn btn-actualizar${girando ? ' girando' : ''}${cargando ? ' cargando' : ''}`}
      title={titulo}
      aria-label={titulo}
      aria-busy={cargando}
      disabled={cargando}
      onClick={() => { setGirando(true); onClick?.() }}
    >
      <span className="btn-actualizar-rueda" onAnimationEnd={() => setGirando(false)}>
        <IconActualizar size={18} />
      </span>
    </button>
  )
}

/* Tarjeta de métrica */
/* Sin barra por defecto: nadie la usaba y no representaba ningún dato, era un
   adorno que se pintaba en todas las métricas. Sigue disponible si algún día
   alguien le pasa un valor real. */
export function Stat({ tono = 'azul', icono, label, valor, nota, bar = false }) {
  return (
    <div className={`stat tono-${tono}`}>
      <div className="stat-value">{valor}</div>
      <div className="stat-label">
        {icono}
        <span>{label}</span>
      </div>
      {bar ? <div className="stat-bar" /> : null}
      {nota ? <div className="stat-note">{nota}</div> : null}
    </div>
  )
}

/* Tarjeta con cabecera y cuerpo */
export function Card({ title, sub, icono, actions, children, className = '', tight = false }) {
  return (
    <section className={`card ${className}`}>
      {title ? (
        <header className="card-head">
          <div>
            <h3>{icono}{title}</h3>
            {sub ? <p>{sub}</p> : null}
          </div>
          {actions ? <div className="row">{actions}</div> : null}
        </header>
      ) : null}
      <div className={`card-body${tight ? ' tight' : ''}`}>{children}</div>
    </section>
  )
}

/* Nota informativa */
export function Note({ children, tono = 'azul', icono }) {
  return (
    <div className={`note ${tono === 'rojo' ? 'rojo' : ''}`}>
      {icono}
      <p>{children}</p>
    </div>
  )
}

/* Modal genérico */
export function Modal({ open, title, sub, onClose, children, footer, ancho }) {
  const caja = useRef(null)
  // Escape cierra el diálogo; Tab se queda dentro mientras esté abierto y al cerrar
  // el foco vuelve a quien lo abrió. Así el modal también se puede usar con teclado.
  useEffect(() => {
    if (!open) return undefined
    const anterior = document.activeElement
    const enfocables = () => [...caja.current.querySelectorAll(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]',
    )]
    requestAnimationFrame(() => (enfocables()[0] ?? caja.current)?.focus())
    const alPresionar = (e) => {
      if (e.key === 'Escape') {
        onClose?.()
      } else if (e.key === 'Tab') {
        const elementos = enfocables()
        if (!elementos.length) return
        const primero = elementos[0]
        const ultimo = elementos[elementos.length - 1]
        if (e.shiftKey && document.activeElement === primero) {
          e.preventDefault()
          ultimo.focus()
        } else if (!e.shiftKey && document.activeElement === ultimo) {
          e.preventDefault()
          primero.focus()
        }
      }
    }
    window.addEventListener('keydown', alPresionar)
    return () => {
      window.removeEventListener('keydown', alPresionar)
      anterior?.focus?.()
    }
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div ref={caja} tabIndex={-1} className="modal" style={ancho ? { width: ancho } : undefined} onClick={(e) => e.stopPropagation()}>
        <header className="modal-head">
          <div>
            <h3>{title}</h3>
            {sub ? <p>{sub}</p> : null}
          </div>
          <button className="icon-btn" type="button" onClick={onClose} aria-label="Cerrar">
            <IconCerrar size={17} />
          </button>
        </header>
        <div className="modal-body">{children}</div>
        {footer ? <div className="modal-foot">{footer}</div> : null}
      </div>
    </div>
  )
}

/* Formulario lateral: la misma pieza que el panel de filtros. Esc lo cierra, y mientras está
   abierto cuenta como ventana (role=dialog), así los atajos de una tecla de la página no
   se disparan. `formulario` es el id del <form> que envía el botón de la base. */
export function PanelLateral({ open, title, sub, icono, onClose, formulario, textoEnviar, enviando = false, deshabilitarEnvio = false, children }) {
  const cuerpo = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    const anterior = document.activeElement
    requestAnimationFrame(() => cuerpo.current?.querySelector('input, select, textarea')?.focus())
    const alTeclear = (e) => { if (e.key === 'Escape') { e.preventDefault(); onClose?.() } }
    document.addEventListener('keydown', alTeclear)
    return () => { document.removeEventListener('keydown', alTeclear); anterior?.focus?.() }
  }, [open, onClose])

  if (!open) return null
  return (
    <>
      <div className="filtros-telon" onClick={enviando ? undefined : onClose} aria-hidden="true" />
      <aside className="filtros-panel" role="dialog" aria-modal="true" aria-label={title}>
        <header>
          <div>
            <h2>{icono}{title}</h2>
            {sub ? <p className="muted small" style={{ margin: '2px 0 0' }}>{sub}</p> : null}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} disabled={enviando} aria-label="Cerrar" aria-keyshortcuts="Escape">
            <kbd>Esc</kbd>
            <IconCerrar size={17} />
          </button>
        </header>
        <div className="filtros-campos-panel" ref={cuerpo}>{children}</div>
        <footer>
          <button type="button" className="btn secondary" onClick={onClose} disabled={enviando}>Cancelar</button>
          <button type="submit" form={formulario} className="btn" disabled={enviando || deshabilitarEnvio}>
            {enviando ? 'Guardando…' : textoEnviar}
          </button>
        </footer>
      </aside>
    </>
  )
}

/* Fila del tipo clave / valor */
export function KV({ items }) {
  return (
    <dl className="kv">
      {items.map(({ k, v }) => (
        <div key={k}>
          <dt className="k">{k}</dt>
          <dd className="v">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

/* Avatar con la foto de la persona; sin foto (o mientras carga) muestra sus iniciales. */
export function Foto({ nombre, ruta, version, tamano = 38 }) {
  const [url, setUrl] = useState(null)
  useEffect(() => {
    let vigente = true
    setUrl(null)
    if (ruta && version) cargarFoto(ruta, version).then((u) => { if (vigente) setUrl(u) })
    return () => { vigente = false }
  }, [ruta, version])
  return (
    <span className="avatar foto" style={{ width: tamano, height: tamano, fontSize: Math.max(10, tamano * 0.36) }}>
      {url ? <img src={url} alt="" /> : iniciales(nombre)}
    </span>
  )
}

/* Persona: avatar + nombre + detalle */
export function Person({ nombre, detalle, tono = '' }) {
  return (
    <div className="person">
      <span className={`avatar ${tono}`}>{iniciales(nombre)}</span>
      <div>
        <strong>{nombre}</strong>
        {detalle ? <small>{detalle}</small> : null}
      </div>
    </div>
  )
}
