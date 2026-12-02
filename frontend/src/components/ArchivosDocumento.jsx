import { useState } from 'react'
import { Modal } from './ui.jsx'
import { IconDescargar, IconPapelera } from './Icons.jsx'
import { usePeticion } from '../api/usePeticion.js'
import { guardarArchivo, tamanoLegible } from '../util/archivos.js'
import { formatearFecha } from '../util/formato.js'

export function ListaArchivos({ consulta, descargar, onEliminar, mostrarProcedencia = false, mensajeVacio = 'No hay archivos adjuntos.' }) {
  const [descargando, setDescargando] = useState(null)
  const [error, setError] = useState('')
  const archivos = consulta.datos ?? []

  async function guardar(archivo) {
    setDescargando(archivo.id)
    setError('')
    try {
      const { blob, nombre } = await descargar(archivo.id)
      guardarArchivo(blob, nombre || archivo.nombreOriginal)
    } catch (fallo) {
      setError(fallo.message)
    } finally {
      setDescargando(null)
    }
  }

  return (
    <>
      {consulta.error ? <p className="error-message" role="alert">{consulta.error}</p> : null}
      {error ? <p className="error-message" role="alert">{error}</p> : null}
      {archivos.length ? (
        <ul className="lista-simple">
          {archivos.map((archivo) => (
            <li key={archivo.id}>
              <span style={{ overflowWrap: 'anywhere' }}>
                {archivo.nombreOriginal}
                <small className="muted" style={{ display: 'block' }}>
                  {tamanoLegible(archivo.tamanoBytes)} · {mostrarProcedencia ? archivo.procedencia : formatearFecha(archivo.cargadoEn)}
                </small>
              </span>
              {descargar ? (
                <button className="btn ghost sm" type="button" aria-label={`Descargar ${archivo.nombreOriginal}`}
                  disabled={descargando !== null} onClick={() => guardar(archivo)}>
                  <IconDescargar size={15} />
                  {descargando === archivo.id ? 'Descargando…' : 'Descargar'}
                </button>
              ) : null}
              {onEliminar ? (
                <button className="btn ghost sm" type="button" aria-label={`Eliminar ${archivo.nombreOriginal}`}
                  title="Eliminar el anexo" onClick={() => onEliminar(archivo)}>
                  <IconPapelera size={15} />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : !consulta.error ? (
        <p className="muted small" role="status">{consulta.cargando ? 'Consultando archivos…' : mensajeVacio}</p>
      ) : null}
    </>
  )
}

export function ModalArchivos({ titulo, listar, descargar, onCerrar }) {
  const consulta = usePeticion(listar, [])
  return (
    <Modal open title="Archivos del documento" sub={titulo} onClose={onCerrar} ancho="620px"
      footer={<button className="btn secondary" type="button" onClick={onCerrar}>Cerrar</button>}>
      <ListaArchivos consulta={consulta} descargar={descargar} />
    </Modal>
  )
}
