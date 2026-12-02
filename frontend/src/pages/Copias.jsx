import { TablaPaginada } from '../components/Paginacion.jsx'
import { useState } from 'react'
import { ModalArchivos } from '../components/ArchivosDocumento.jsx'
import Filtros from '../components/Filtros.jsx'
import { BotonActualizar, Card, Note, PageHead } from '../components/ui.jsx'
import { usePeticion } from '../api/usePeticion.js'
import { bandejaDeCopias, descargarAnexoDeCopia, listarAnexosDeCopia, marcarCopiaLeida } from '../api/documentos.js'
import { formatearFechaHora } from '../util/formato.js'
import { IconInfo, IconOjo } from '../components/Icons.jsx'

/**
 * Bandeja secundaria de copias (HU-042).
 *
 * Quien recibe una copia la ve aquí sin que el documento cambie de manos ni entre en su
 * bandeja de tareas: una copia es informativa. Se marca como leída al abrirla, y el
 * filtro deja solo las pendientes.
 */

const ETIQUETA_ORIGEN = { INTERNO: 'Interno', EXTERNO: 'Externo', RECIBIDO: 'Recibido' }

export default function Copias() {
  const [soloNoLeidas, setSoloNoLeidas] = useState(false)
  const [seleccionada, setSeleccionada] = useState(null)
  const lista = usePeticion(
    () => bandejaDeCopias({ noLeidas: soloNoLeidas ? 'true' : undefined }),
    [soloNoLeidas],
  )
  const [error, setError] = useState(null)

  const copias = lista.datos ?? []
  const sinLeer = copias.filter((copia) => !copia.leidaEn).length

  async function abrir(copia) {
    setSeleccionada(copia)
    setError(null)
    if (copia.leidaEn) return
    try {
      await marcarCopiaLeida(copia.id)
      lista.recargar()
    } catch (fallo) {
      setError(fallo)
    }
  }

  return (
    <>
      <PageHead
        title="Copias recibidas"
        sub="Radicados que otras personas compartieron contigo. Una copia es informativa: no entra en tu bandeja de tareas ni cambia el documento."
        actions={[
          <BotonActualizar key="r" cargando={lista.cargando} onClick={lista.recargar} />,
        ]}
      />

      <Filtros
        activos={soloNoLeidas ? [{ clave: 'noLeidas', etiqueta: 'Solo las no leídas', valor: null }] : []}
        onQuitar={() => setSoloNoLeidas(false)}
        onLimpiar={() => setSoloNoLeidas(false)}
        resumen={(
          <>
            <span className="badge gris">{copias.length} {copias.length === 1 ? 'copia' : 'copias'}</span>
            {!soloNoLeidas && sinLeer ? <span className="badge ambar">{sinLeer} sin leer</span> : null}
          </>
        )}
      >
        <label className="check">
          <input type="checkbox" checked={soloNoLeidas} onChange={(e) => setSoloNoLeidas(e.target.checked)} />
          <span>Solo las no leídas</span>
        </label>
      </Filtros>

      {lista.error ? <div className="error-message mt-16">{lista.error}</div> : null}
      {error ? <div className="error-message mt-16">{error.message}</div> : null}

      <Card className="mt-16" tight>
        <TablaPaginada key={String(soloNoLeidas)} filas={copias} etiqueta="copias recibidas">
          {(filas) => (
            <table className="data">
              <thead>
                <tr>
                  <th>Radicado</th>
                  <th>Mensaje</th>
                  <th>Recibida</th>
                  <th style={{ textAlign: 'right' }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((copia) => (
                  <tr key={copia.id} className={copia.leidaEn ? '' : 'fila-nueva'}>
                    <td>
                      <span className="code">{copia.radicado.codigo}</span>
                      <span className="cell-sub">{copia.radicado.asunto}</span>
                    </td>
                    <td>
                      {copia.mensaje ? <span>{copia.mensaje}</span> : <span className="muted">Sin mensaje</span>}
                      <span className="cell-sub">
                        Origen {ETIQUETA_ORIGEN[copia.radicado.origen] ?? copia.radicado.origen} · {copia.radicado.estado}
                      </span>
                    </td>
                    <td className="muted">{formatearFechaHora(copia.enviadaEn)}</td>
                    <td>
                      <div className="td-actions">
                        {copia.leidaEn ? <span className="badge gris">Leída</span> : null}
                        <button className="btn ghost sm" type="button" onClick={() => abrir(copia)}>
                          <IconOjo size={15} /> Ver archivos
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </TablaPaginada>
          {!copias.length ? (
            <div className="empty">
              {lista.cargando
                ? 'Cargando las copias…'
                : soloNoLeidas
                  ? 'No tienes copias sin leer.'
                  : 'Todavía no has recibido copias de ningún radicado.'}
            </div>
          ) : null}
      </Card>

      {seleccionada ? (
        <ModalArchivos
          key={seleccionada.id}
          titulo={`${seleccionada.radicado.codigo} · ${seleccionada.radicado.asunto}`}
          listar={() => listarAnexosDeCopia(seleccionada.id)}
          descargar={(anexoId) => descargarAnexoDeCopia(seleccionada.id, anexoId)}
          onCerrar={() => setSeleccionada(null)}
        />
      ) : null}

      <div className="mt-16">
        <Note icono={<IconInfo size={17} />}>
          Para compartir un radicado, abre su detalle en Radicados y usa «Enviar copia». El
          destinatario debe ser un usuario activo del sistema.
        </Note>
      </div>
    </>
  )
}
