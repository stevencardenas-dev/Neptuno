import { useState } from 'react'
import { Modal } from './ui.jsx'
import { cargarArchivosDeRadicado, descargarAnexo, eliminarAnexo, listarAnexos } from '../api/documentos.js'
import { usePeticion } from '../api/usePeticion.js'
import { ListaArchivos } from './ArchivosDocumento.jsx'
import { IconAdjuntar, IconInfo } from './Icons.jsx'

/** Extensiones que acepta el servicio (HU-026); el navegador filtra el diálogo. */
export const TIPOS_DE_ANEXO = '.pdf,.png,.jpg,.jpeg,.docx,.xlsx'

/**
 * Anexos de un radicado (HU-025…HU-029): adjuntar, listar, descargar y eliminar con
 * motivo. El archivo viaja como cuerpo binario y la descarga va autenticada, así que
 * se recibe como Blob y se guarda desde el navegador.
 */
export function AnexosRadicado({ radicadoId, puedeCargar, puedeEliminar, revision = 0 }) {
  const lista = usePeticion(() => listarAnexos(radicadoId), [radicadoId, revision])
  const [subiendo, setSubiendo] = useState(false)
  const [porEliminar, setPorEliminar] = useState(null)
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState(null)

  const anexos = lista.datos ?? []

  async function subir(evento) {
    const archivos = [...(evento.target.files ?? [])]
    if (!archivos.length) return
    setSubiendo(true)
    setError(null)
    try {
      await cargarArchivosDeRadicado(radicadoId, archivos)
      lista.recargar()
    } catch (fallo) {
      setError(fallo)
    } finally {
      setSubiendo(false)
      // Permite volver a elegir el mismo archivo si el primer intento falló.
      evento.target.value = ''
    }
  }

  async function confirmarEliminacion() {
    setError(null)
    try {
      await eliminarAnexo(porEliminar.id, motivo.trim())
      setPorEliminar(null)
      setMotivo('')
      lista.recargar()
    } catch (fallo) {
      setError(fallo)
      setPorEliminar(null)
    }
  }

  return (
    <div className="dato">
      <div className="row between">
        <span className="k">Anexos</span>
        {puedeCargar ? (
          <label className={`btn secondary sm${subiendo ? ' disabled' : ''}`} style={{ cursor: subiendo ? 'wait' : 'pointer' }}>
            <IconAdjuntar size={15} /> {subiendo ? 'Cargando…' : 'Adjuntar archivo'}
            <input
              type="file"
              accept={TIPOS_DE_ANEXO}
              multiple
              hidden
              disabled={subiendo}
              onChange={subir}
            />
          </label>
        ) : null}
      </div>

      {error ? <div className="error-message" role="alert">{error.message}</div> : null}
      <ListaArchivos consulta={lista} descargar={descargarAnexo} mensajeVacio="Este radicado no tiene anexos."
        onEliminar={puedeEliminar ? (anexo) => { setPorEliminar(anexo); setMotivo('') } : undefined} />

      {puedeCargar && !anexos.length ? (
        <span className="hint">
          <IconInfo size={13} /> PDF, PNG, JPG, DOCX o XLSX. Puedes elegir varios archivos a la
          vez; máximo 10 MB por archivo.
        </span>
      ) : null}

      {porEliminar ? (
        <Modal
          open
          title="Eliminar anexo"
          sub={porEliminar.nombreOriginal}
          onClose={() => setPorEliminar(null)}
          footer={[
            <button key="c" className="btn secondary" type="button" onClick={() => setPorEliminar(null)}>Cancelar</button>,
            <button
              key="e"
              className="btn danger"
              type="button"
              disabled={motivo.trim().length < 3}
              onClick={confirmarEliminacion}
            >
              Eliminar
            </button>,
          ]}
        >
          <div className="field">
            <label htmlFor="motivo-anexo">Motivo de la eliminación <span className="req">*</span></label>
            <textarea
              id="motivo-anexo"
              rows="3"
              maxLength={500}
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Ej. Se adjuntó el archivo equivocado"
            />
            <span className="hint">
              El anexo deja de verse, pero queda la constancia de quién lo eliminó y por qué.
            </span>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}

export default AnexosRadicado
