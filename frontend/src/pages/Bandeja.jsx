import { TablaPaginada } from '../components/Paginacion.jsx'
import { useState } from 'react'
import Filtros from '../components/Filtros.jsx'
import { BotonActualizar, Card, KV, Modal, Note, PageHead } from '../components/ui.jsx'
import { ListaArchivos } from '../components/ArchivosDocumento.jsx'
import { usePeticion } from '../api/usePeticion.js'
import { consultarTramite, descargarAnexoDeTarea, ejecutarTarea, firmarTarea, liberarTarea, listarBandeja, tomarTarea } from '../api/workflow.js'
import { listarTiposDocumentales } from '../api/catalogos.js'
import { formatearFecha, formatearFechaHora, formatearPlazo, etiquetaOrigen } from '../util/formato.js'
import { useSesion } from '../sesion/SesionProvider.jsx'
import { IconBandeja, IconCheck, IconEscudo, IconInfo } from '../components/Icons.jsx'

/**
 * Bandeja de entrada (HU-063…HU-074).
 *
 * El servicio devuelve solo las tareas cuyo paso tiene al usuario como responsable
 * (por usuario, rol o área) y, si administra flujos, también las demás en modo
 * supervisión. Tomar una tarea la reserva; la acción la completa y mueve el trámite.
 */

/** Nombre legible de cada acción del recorrido. */
const ACCIONES = {
  INICIAR: 'Inició el trámite',
  TOMAR: 'Tomó la tarea',
  APROBAR: 'Aprobó',
  ENVIAR: 'Envió al siguiente paso',
  DEVOLVER: 'Devolvió',
  CANCELAR: 'Canceló',
  LIBERAR: 'Liberó la tarea',
}

/**
 * Regla de negocio de cada botón, dicha donde está el botón. La explicación no depende de
 * lo que pasó antes en el recorrido: quien decide ve qué mueve cada acción y qué exige.
 */


/** Plazo de la tarea: el semáforo se calcula contra `venceEn` (HU-073, HU-074). */
function plazo(tarea) {
  if (!tarea.venceEn) return { tono: 'gris', texto: 'Sin plazo' }
  if (tarea.vencida) return { tono: 'rojo', texto: `Vencida el ${formatearPlazo(tarea.venceEn)}` }
  const horas = (new Date(tarea.venceEn).getTime() - Date.now()) / 3_600_000
  return { tono: horas <= 24 ? 'ambar' : 'verde', texto: `Vence el ${formatearPlazo(tarea.venceEn)}` }
}

/** Estado de la tarea tal como lo ve quien la atiende. */
function estadoTarea(tarea) {
  if (tarea.estado === 'PENDIENTE') return { tono: 'gris', texto: 'Pendiente de tomar' }
  return tarea.esMia
    ? { tono: 'azul', texto: 'Tomada por ti' }
    : { tono: 'ambar', texto: 'Tomada por otra persona' }
}

function AtenderTarea({ tarea, onCerrar, onHecho, onTomada, puedeFirmar }) {
  const [observacion, setObservacion] = useState('')
  const [enviando, setEnviando] = useState('')
  const [error, setError] = useState(null)
  const [firmando, setFirmando] = useState(false)
  const [firmaPuesta, setFirmaPuesta] = useState(false)
  const detalle = usePeticion(() => consultarTramite(tarea.tramiteId), [tarea.tramiteId])

  const tramite = detalle.datos
  const abierta = tramite?.tareaAbierta?.id === tarea.id ? tramite.tareaAbierta : null
  const { puede } = useSesion()
  const acciones = (abierta?.acciones ?? tarea.acciones ?? []).filter((accion) =>
    !['DEVOLVER', 'CANCELAR'].includes(accion.accion) || puede('flujo:rechazar'),
  )
  const tomadaPorMi = abierta?.estado === 'TOMADA' && abierta?.esMia === true
  const propia = abierta ? abierta.estado === 'PENDIENTE' || abierta.esMia : tarea.estado === 'PENDIENTE' || tarea.esMia
  const exigeMotivo = (accion) => accion === 'DEVOLVER' || accion === 'CANCELAR'
  const [pendiente, setPendiente] = useState(null)
  const motivoListo = observacion.trim().length >= 3

  async function ejecutar(accion) {
    setEnviando(accion)
    setError(null)
    try {
      await ejecutarTarea(tarea.id, { accion, observacion: observacion.trim() || null })
      onHecho()
    } catch (fallo) {
      setError(fallo)
    } finally {
      setEnviando('')
    }
  }

  async function tomar() {
    setEnviando('TOMAR')
    setError(null)
    try {
      await tomarTarea(tarea.id)
      detalle.recargar()
      onTomada()
    } catch (fallo) {
      setError(fallo)
    } finally {
      setEnviando('')
    }
  }

  /** HU-070: devolver la tarea al grupo de responsables sin mover el trámite. */
  async function liberar() {
    setEnviando('LIBERAR')
    setError(null)
    try {
      await liberarTarea(tarea.id)
      onHecho()
    } catch (fallo) {
      setError(fallo)
    } finally {
      setEnviando('')
    }
  }

  /** HU-075: la firma es personal y se pone antes de mover el paso que la exige. */
  async function firmar() {
    setFirmando(true)
    setError(null)
    try {
      await firmarTarea(tarea.id, { metodo: 'ELECTRONICA' })
      setFirmaPuesta(true)
      detalle.recargar()
    } catch (fallo) {
      setError(fallo)
    } finally {
      setFirmando(false)
    }
  }

  const exigeFirma = Boolean(abierta?.requiereFirma ?? tarea.requiereFirma)
  const yaFirmada = firmaPuesta || Boolean(abierta?.firmada ?? tarea.firmada)
  const bloqueaFirma = exigeFirma && !yaFirmada

  const tonoPlazo = plazo(tarea)
  const estado = estadoTarea(abierta ?? tarea)

  if (pendiente) return (
    <Modal open title={pendiente.accion === 'DEVOLVER' ? 'Devolver para corrección' : 'Cancelar el trámite'} onClose={() => setPendiente(null)} footer={[
        <button key="volver" className="btn secondary" onClick={() => setPendiente(null)}>Volver</button>,
        <button key="confirmar" className="btn" disabled={!motivoListo || Boolean(enviando)} onClick={() => { setPendiente(null); ejecutar(pendiente.accion) }}>Confirmar {pendiente.accion === 'DEVOLVER' ? 'devolución' : 'cancelación'}</button>,
      ]}>
        <p><strong>Destino:</strong> {pendiente.destinoNombre}</p>
        <label className="field">{pendiente.accion === 'DEVOLVER' ? '¿Qué debe corregir el responsable anterior?' : '¿Por qué se cierra el trámite?'}
          <textarea autoFocus value={observacion} maxLength={2000} onChange={(e) => setObservacion(e.target.value)} />
          <small>Motivo obligatorio · mínimo 3 caracteres</small>
        </label>
    </Modal>
  )

  return (
    <Modal
      open
      title="Atender tarea"
      sub={tramite ? `${tramite.radicadoCodigo} · ${tramite.pasoActual.nombre}` : 'Consultando el trámite…'}
      onClose={onCerrar}
      ancho="760px"
      footer={[
        <button key="c" className="btn secondary" type="button" onClick={onCerrar}>Cerrar</button>,
        ...(propia && abierta?.estado === 'PENDIENTE' ? [
          <button key="t" className="btn secondary" type="button" disabled={Boolean(enviando)} onClick={tomar}>
            <IconBandeja size={15} /> {enviando === 'TOMAR' ? 'Tomando…' : 'Tomar la tarea'}
          </button>,
        ] : []),
        ...(propia && abierta?.estado === 'TOMADA' && abierta?.esMia ? [
          <button key="l" className="btn ghost" type="button" disabled={Boolean(enviando)} onClick={liberar}>
            {enviando === 'LIBERAR' ? 'Liberando…' : 'Liberar'}
          </button>,
        ] : []),
        ...(tomadaPorMi && exigeFirma && !yaFirmada && puedeFirmar ? [
          <button key="f" className="btn" type="button" disabled={firmando} onClick={firmar}>
            <IconEscudo size={15} /> {firmando ? 'Firmando…' : 'Firmar'}
          </button>,
        ] : []),
        ...(tomadaPorMi ? acciones.map((accion) => (
          <button
            key={accion.transicionId}
            className={`btn${accion.accion === 'CANCELAR' ? ' danger' : accion.accion === 'DEVOLVER' ? ' secondary' : ''}`}
            type="button"
            disabled={Boolean(enviando) || bloqueaFirma}
            title={bloqueaFirma ? 'Firma el documento antes de avanzar.' : accion.destinoNombre}
            onClick={() => exigeMotivo(accion.accion) ? setPendiente(accion) : ejecutar(accion.accion)}
          >
            {enviando === accion.accion ? 'Guardando…' : accion.etiqueta}
          </button>
        )) : []),
      ]}
    >

      {detalle.cargando ? <p className="muted small">Consultando el trámite…</p> : null}
      {detalle.error ? <div className="error-message">{detalle.error}</div> : null}

      {tramite ? (
        <div className="stack">
          <div className="row between">
            <span className="code">{tramite.radicadoCodigo}</span>
            <span className={`badge ${tonoPlazo.tono}`}>{tonoPlazo.texto}</span>
          </div>

          <div className="dato">
            <span className="k">Asunto</span>
            <p>{tramite.radicadoAsunto}</p>
          </div>

          <KV items={[
            { k: 'Flujo', v: tramite.flujoNombre },
            { k: 'Paso actual', v: tramite.pasoActual.nombre },
            { k: 'Estado', v: tramite.estado === 'EN_CURSO' ? 'En curso' : tramite.estado === 'FINALIZADO' ? 'Finalizado' : 'Cancelado' },
            { k: 'Iniciado', v: formatearFecha(tramite.iniciadoEn) },
            { k: 'Tarea', v: estado.texto },
            ...(exigeFirma ? [{ k: 'Firma', v: yaFirmada ? 'Firmada por ti' : 'Pendiente' }] : []),
          ]} />

          {tramite.documento ? (
            <div className="dato">
              <span className="k">Documento del trámite</span>
              <KV items={[
                { k: 'Código', v: tramite.documento.codigo },
                { k: 'Origen', v: etiquetaOrigen(tramite.documento.origen) },
                { k: 'Estado en documentos', v: tramite.documento.estado },
              ]} />
            </div>
          ) : null}

          {tramite.anexos?.length ? (
            <div className="dato">
              <span className="k">Anexos del radicado</span>
              <ListaArchivos
                consulta={{ datos: tramite.anexos }}
                mostrarProcedencia
                descargar={tomadaPorMi ? (anexoId) => descargarAnexoDeTarea(tarea.id, anexoId) : undefined}
              />
            </div>
          ) : null}

          {tramite.firmas?.length ? (
            <div className="dato">
              <span className="k">Firmas aplicadas</span>
              <ul>
                {tramite.firmas.map((firma) => (
                  <li key={firma.id}>
                    {firma.firmanteNombre} · {formatearFechaHora(firma.firmadoEn)} ·{' '}
                    <code>{String(firma.hashDocumento).slice(0, 12)}…</code>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {tomadaPorMi && acciones.length ? (
            <div className="field">
              <label htmlFor="tarea-observacion">Observación</label>
              <textarea
                id="tarea-observacion"
                rows="3"
                maxLength={2000}
                value={observacion}
                onChange={(e) => setObservacion(e.target.value)}
                placeholder="Comentario para el historial (opcional)"
              />
              <span className="hint">La observación queda en el recorrido del trámite y en la bitácora.</span>
            </div>
          ) : null}

          {!propia ? (
            <Note icono={<IconInfo size={17} />}>
              Esta tarea la tiene otra persona. Solo quien la tomó, o un administrador de flujos
              en supervisión, puede moverla.
            </Note>
          ) : null}

          {error ? (
            <div className="error-message">
              {error.message}
              {error.detalles?.length ? (
                <div className="detalles">
                  {error.detalles.map((detalleTexto) => <span key={detalleTexto}>· {detalleTexto}</span>)}
                </div>
              ) : null}
            </div>
          ) : null}

          <details>
            <summary>Recorrido del trámite</summary>
            <TablaPaginada key={tramite.id} filas={tramite.movimientos ?? []} etiqueta="movimientos">
              {(filas) => (
                <table className="data">
                  <thead>
                    <tr>
                      <th>Acción</th>
                      <th>Paso</th>
                      <th>Quién</th>
                      <th>Cuándo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filas.map((movimiento) => (
                      <tr key={movimiento.id}>
                        <td>
                          <strong>{ACCIONES[movimiento.accion] ?? movimiento.accion}</strong>
                          {movimiento.observacion ? <span className="cell-sub">{movimiento.observacion}</span> : null}
                        </td>
                        <td className="muted">
                          {movimiento.origen ? `${movimiento.origen} → ${movimiento.destino}` : movimiento.destino}
                        </td>
                        <td className="muted">{movimiento.usuarioCorreo ?? '—'}</td>
                        <td className="muted">{formatearFechaHora(movimiento.ocurridoEn)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </TablaPaginada>
              {!(tramite.movimientos ?? []).length ? <div className="empty">Todavía no hay movimientos.</div> : null}
          </details>
        </div>
      ) : null}
    </Modal>
  )
}

const ORDEN_INICIAL = 'VENCIMIENTO'
const ORDENES = { VENCIMIENTO: 'Por vencimiento', RECIENTES: 'Más recientes', ANTIGUOS: 'Más antiguas' }
const FILTROS_INICIALES = { tipoDocumentalId: '', origen: '', orden: ORDEN_INICIAL, vencidas: false, desde: '', hasta: '' }

export default function Bandeja() {
  const [filtros, setFiltros] = useState(FILTROS_INICIALES)
  const tipos = usePeticion(() => listarTiposDocumentales({ estado: 'ACTIVO', tamano: 100 }), [])
  const bandeja = usePeticion(() => listarBandeja(filtros), [filtros])
  const [atendiendo, setAtendiendo] = useState(null)
  const { puede } = useSesion()

  const tareas = bandeja.datos ?? []
  const sinTomar = tareas.filter((tarea) => tarea.estado === 'PENDIENTE').length
  const tipoElegido = (tipos.datos ?? []).find((tipo) => String(tipo.id) === String(filtros.tipoDocumentalId))
  const activos = [
    filtros.tipoDocumentalId && { clave: 'tipoDocumentalId', etiqueta: 'Tipo', valor: tipoElegido?.nombre ?? '…' },
    filtros.origen && { clave: 'origen', etiqueta: 'Origen', valor: etiquetaOrigen(filtros.origen) },
    filtros.orden !== ORDEN_INICIAL && { clave: 'orden', etiqueta: 'Orden', valor: ORDENES[filtros.orden] },
    filtros.desde && { clave: 'desde', etiqueta: 'Desde', valor: formatearFecha(filtros.desde) },
    filtros.hasta && { clave: 'hasta', etiqueta: 'Hasta', valor: formatearFecha(filtros.hasta) },
    filtros.vencidas && { clave: 'vencidas', etiqueta: 'Solo vencidas', valor: null },
  ].filter(Boolean)

  function quitar(clave) {
    setFiltros((actuales) => ({ ...actuales, [clave]: clave === 'vencidas' ? false : clave === 'orden' ? ORDEN_INICIAL : '' }))
  }

  function cambiar(campo, valor) {
    setFiltros((actuales) => ({ ...actuales, [campo]: valor }))
  }

  function limpiar() {
    setFiltros(FILTROS_INICIALES)
  }

  return (
    <>
      <PageHead
        title="Bandeja de entrada"
        sub="Tareas de los flujos que esperan una decisión tuya: aprobar, enviar al siguiente paso, devolver o cancelar."
        actions={[
          <BotonActualizar key="r" cargando={bandeja.cargando} onClick={bandeja.recargar} />,
        ]}
      />

      <Filtros
        activos={activos}
        onQuitar={quitar}
        onLimpiar={limpiar}
        resumen={(
          <>
            <span className="badge azul"><IconBandeja size={13} /> {tareas.length} {tareas.length === 1 ? 'tarea' : 'tareas'}</span>
            <span className="badge gris">{sinTomar} sin tomar</span>
            <span className="grow" />
          </>
        )}
      >
        <div className="field"><label>Tipo documental</label>
          <select value={filtros.tipoDocumentalId} onChange={(e) => cambiar('tipoDocumentalId', e.target.value)}>
            <option value="">Todos los tipos</option>
            {(tipos.datos ?? []).map((tipo) => <option key={tipo.id} value={tipo.id}>{tipo.nombre}</option>)}
          </select>
        </div>
        <div className="field"><label>Origen</label>
          <select value={filtros.origen} onChange={(e) => cambiar('origen', e.target.value)}>
            <option value="">Todos los orígenes</option>
            <option value="INTERNO">Interno</option>
            <option value="EXTERNO">Externo</option>
            <option value="RECIBIDO">Recibido</option>
          </select>
        </div>
        <div className="field"><label>Orden</label>
          <select value={filtros.orden} onChange={(e) => cambiar('orden', e.target.value)}>
            {Object.entries(ORDENES).map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}
          </select>
        </div>
        <div className="field-row">
          <div className="field"><label>Creadas desde</label>
            <input type="date" value={filtros.desde} onChange={(e) => cambiar('desde', e.target.value)} />
        </div>
          <div className="field"><label>Creadas hasta</label>
            <input type="date" value={filtros.hasta} onChange={(e) => cambiar('hasta', e.target.value)} />
        </div>
        </div>
        <label className="check">
          <input type="checkbox" checked={filtros.vencidas} onChange={(e) => cambiar('vencidas', e.target.checked)} />
          <span>Solo vencidas</span>
        </label>
      </Filtros>

      {bandeja.error ? <div className="error-message mt-16">{bandeja.error}</div> : null}

      <Card className="mt-16" tight>
        <TablaPaginada key={JSON.stringify(filtros)} filas={tareas} etiqueta="tareas">
          {(filas) => (
            <table className="data">
              <thead>
                <tr>
                  <th>Radicado</th>
                  <th>Flujo y paso</th>
                  <th>Origen</th>
                  <th>Plazo</th>
                  <th>Estado</th>
                  <th style={{ textAlign: 'right' }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((tarea) => {
                  const tonoPlazo = plazo(tarea)
                  const estado = estadoTarea(tarea)
                  return (
                    <tr key={tarea.id} onClick={() => setAtendiendo(tarea)}>
                      <td>
                        <span className="code">{tarea.radicadoCodigo}</span>
                        <span className="cell-sub">{tarea.radicadoAsunto}</span>
                      </td>
                      <td>
                        <strong>{tarea.paso.nombre}</strong>
                        <span className="cell-sub">{tarea.flujoNombre}</span>
                      </td>
                      <td className="muted">{tarea.origen ? etiquetaOrigen(tarea.origen) : '—'}</td>
                      <td><span className={`badge ${tonoPlazo.tono}`}>{tonoPlazo.texto}</span></td>
                      <td>
                        <span className={`badge ${estado.tono}`}>{estado.texto}</span>
                        {tarea.supervision ? <span className="badge violeta" style={{ marginLeft: 6 }}>Supervisión</span> : null}
                        {tarea.requiereFirma ? (
                          <span className={`badge ${tarea.firmada ? 'verde' : 'ambar'}`} style={{ marginLeft: 6 }}>
                            {tarea.firmada ? 'Firmada' : 'Requiere firma'}
                          </span>
                        ) : null}
                      </td>
                      <td>
                        <div className="td-actions" onClick={(e) => e.stopPropagation()}>
                          <button className="btn ghost sm" type="button" onClick={() => setAtendiendo(tarea)}>
                            <IconCheck size={15} /> Atender
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </TablaPaginada>

          {!tareas.length ? (
            <div className="empty">
              {bandeja.cargando
                ? 'Cargando la bandeja…'
                : 'No tienes tareas pendientes. Cuando un radicado llegue a un paso del que eres responsable, aparecerá aquí.'}
            </div>
          ) : null}
      </Card>

      <div className="mt-16">
        <Note icono={<IconInfo size={17} />}>
          Tomar una tarea la reserva para ti: nadie más puede moverla mientras la tengas. Si tu rol
          administra flujos, verás también las tareas de otros pasos marcadas como supervisión.
        </Note>
      </div>

      {atendiendo ? (
        <AtenderTarea
          tarea={atendiendo}
          puedeFirmar={puede('firma:aplicar')}
          onCerrar={() => setAtendiendo(null)}
          onTomada={bandeja.recargar}
          onHecho={() => { setAtendiendo(null); bandeja.recargar() }}
        />
      ) : null}
    </>
  )
}
