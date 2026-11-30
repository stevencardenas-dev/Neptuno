import { useEffect, useState } from 'react'
import { IconCerrar, IconFiltro } from './Icons.jsx'
import { esTeclaLibre } from '../util/atajos.js'

/**
 * Filtros de un listado. En reposo es una sola fila: el botón «Filtros» (atajo F), cuántos
 * hay aplicados y, debajo, una etiqueta por cada uno («Origen: Interno») que se quita con
 * su ✕. Los campos viven en un panel lateral que se cierra con Esc; Ctrl + Enter aplica.
 *
 * `activos` es la lista de filtros aplicados: [{ clave, etiqueta, valor }]. La página decide
 * qué cuenta como filtro (un orden distinto del de fábrica sí, el valor por defecto no).
 */
export default function Filtros({ activos = [], onQuitar, onLimpiar, buscador, resumen, children }) {
  const [abierto, setAbierto] = useState(false)

  useEffect(() => {
    const alTeclear = (e) => {
      if (!esTeclaLibre(e, 'f')) return
      e.preventDefault()
      setAbierto(true)
    }
    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
  }, [])

  useEffect(() => {
    if (!abierto) return undefined
    const alTeclear = (e) => {
      if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) {
        e.preventDefault()
        setAbierto(false)
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'l') {
        e.preventDefault()
        onLimpiar?.()
      }
    }
    document.addEventListener('keydown', alTeclear)
    return () => document.removeEventListener('keydown', alTeclear)
  }, [abierto, onLimpiar])

  const total = activos.length

  return (
    <div className="filtros">
      <div className="filtros-fila">
        {buscador ? <div className="filtros-buscar">{buscador}</div> : null}
        {resumen}
        <button type="button" className={`filtros-boton${total || abierto ? ' activo' : ''}`}
          aria-expanded={abierto} aria-keyshortcuts="F" title="Filtros (F)" onClick={() => setAbierto((v) => !v)}>
          <IconFiltro size={15} />
          Filtros
          {total ? <span className="filtros-cuenta">{total}</span> : null}
          <kbd>F</kbd>
        </button>
        {total ? (
          <button type="button" className="filtros-limpiar" onClick={onLimpiar} aria-label="Borrar filtros" title="Borrar filtros">
            <IconCerrar size={15} />
          </button>
        ) : null}
      </div>

      {total ? (
        <div className="filtros-chips">
          {activos.map(({ clave, etiqueta, valor }) => (
            <span key={clave} className="filtro-chip">
              <span>{etiqueta}</span>
              {valor ? <strong>: {valor}</strong> : null}
              <button type="button" onClick={() => onQuitar?.(clave)} aria-label={`Quitar filtro ${etiqueta}`}>
                <IconCerrar size={13} />
              </button>
            </span>
          ))}
        </div>
      ) : null}

      {abierto ? <div className="filtros-telon" onClick={() => setAbierto(false)} aria-hidden="true" /> : null}
      {abierto ? (
        <aside className="filtros-panel" aria-label="Filtros">
          <header>
            <h2><IconFiltro size={17} /> Filtros</h2>
            <div className="filtros-panel-acciones">
              {total ? (
                <button type="button" className="btn ghost sm" onClick={onLimpiar} title="Borrar todos los filtros (Ctrl + Mayús + L)">
                  Borrar filtros
                </button>
              ) : null}
              <button type="button" className="icon-btn" onClick={() => setAbierto(false)} aria-label="Cerrar filtros" aria-keyshortcuts="Escape">
                <kbd>Esc</kbd>
                <IconCerrar size={17} />
              </button>
            </div>
          </header>
          <div className="filtros-campos-panel" ref={(el) => el?.querySelector('select, input')?.focus({ preventScroll: true })}>
            {children}
          </div>
          <footer>
            <button type="button" className="btn" onClick={() => setAbierto(false)} aria-keyshortcuts="Control+Enter" title="Aplicar y cerrar (Ctrl + Enter)">
              Listo <kbd>Ctrl ↵</kbd>
            </button>
          </footer>
        </aside>
      ) : null}
    </div>
  )
}
