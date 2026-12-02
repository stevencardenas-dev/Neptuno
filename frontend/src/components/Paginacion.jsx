import { useState } from 'react'

export const FILAS_POR_PAGINA = 10

export function Paginacion({ pagina, total, hayMas, tamanio = FILAS_POR_PAGINA, onPagina, etiqueta, cargando = false }) {
  const paginas = Math.ceil(total / tamanio)
  const siguiente = hayMas ?? pagina + 1 < paginas
  if (pagina === 0 && !siguiente) return null

  return (
    <nav className="paginacion row between" aria-label={`Paginación de ${etiqueta}`}>
      <span className="muted small" aria-live="polite">
        Página {pagina + 1}{total === undefined ? '' : ` de ${paginas} · ${total} registros`}
      </span>
      <div className="row">
        <button className="btn secondary sm" type="button" disabled={cargando || pagina === 0} onClick={() => onPagina(pagina - 1)}>Anterior</button>
        <button className="btn secondary sm" type="button" disabled={cargando || !siguiente} onClick={() => onPagina(pagina + 1)}>Siguiente</button>
      </div>
    </nav>
  )
}

export function ListaPaginada({ filas, etiqueta, children }) {
  const [pagina, setPagina] = useState(0)
  const ultima = Math.max(0, Math.ceil(filas.length / FILAS_POR_PAGINA) - 1)
  const actual = Math.min(pagina, ultima)
  if (pagina !== actual) setPagina(actual)

  const inicio = actual * FILAS_POR_PAGINA
  return (
    <>
      {children(filas.slice(inicio, inicio + FILAS_POR_PAGINA))}
      <Paginacion pagina={actual} total={filas.length} onPagina={setPagina} etiqueta={etiqueta} />
    </>
  )
}

export function TablaPaginada({ children, ...props }) {
  return (
    <ListaPaginada {...props}>
      {(filas) => <div className="table-wrap">{children(filas)}</div>}
    </ListaPaginada>
  )
}
