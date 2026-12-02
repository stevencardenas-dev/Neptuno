import { useEffect, useMemo, useState } from 'react'
import { Modal } from './ui.jsx'
import { FILAS_POR_PAGINA, Paginacion } from './Paginacion.jsx'
import { usePeticion } from '../api/usePeticion.js'
import {
  copiasEnviadas,
  enviarCopia,
  generarDesdePlantilla,
  listarPlantillas,
  obtenerPlantilla,
} from '../api/documentos.js'
import { listarDestinatarios } from '../api/usuarios.js'
import { formatearDia, formatearFecha } from '../util/formato.js'
import { IconAdjuntar, IconInfo } from './Icons.jsx'

/**
 * Copias informativas (HU-041) y generación desde plantilla (HU-037, HU-038), dentro del
 * detalle del radicado.
 *
 * La copia no cambia el trámite: solo aparece en la bandeja secundaria del destinatario.
 * La plantilla se renderiza en el servidor con los metadatos del radicado y produce DOCX y
 * PDF, que quedan anexos al documento.
 */

/**
 * Valor del radicado que precarga una variable: el mismo metadato que usaría el servicio
 * si el campo llegara vacío. Así el asunto, el código y el remitente ya vienen escritos.
 */
function valorDelRadicado(radicado, campo) {
  const valor = radicado?.[campo]
  if (valor === undefined || valor === null || String(valor).trim() === '') return ''
  if (campo === 'fechaDocumento' || campo === 'radicadoEn') return formatearDia(valor)
  return String(valor)
}

function ModalCopia({ radicado, onCerrar, onEnviada }) {
  const [texto, setTexto] = useState('')
  const [pagina, setPagina] = useState(0)
  const usuarios = usePeticion(() => listarDestinatarios({ texto, pagina, tamano: FILAS_POR_PAGINA }), [texto, pagina])
  const [destinatarioId, setDestinatarioId] = useState('')
  const [destinatarios, setDestinatarios] = useState([])
  const [mensaje, setMensaje] = useState('')
  const [error, setError] = useState(null)
  const [guardando, setGuardando] = useState(false)
  const opciones = usuarios.datos?.contenido ?? []
  const actual = opciones.find((usuario) => usuario.id === destinatarioId)
  const seleccion = actual ? [...destinatarios, actual] : destinatarios

  function buscar(valor) {
    setTexto(valor)
    setPagina(0)
    setDestinatarioId('')
  }

  async function enviar(evento) {
    evento.preventDefault()
    setGuardando(true)
    setError(null)
    try {
      await enviarCopia(radicado.id, {
        destinatarios: seleccion.map((usuario) => usuario.id),
        ...(mensaje.trim() ? { mensaje: mensaje.trim() } : {}),
      })
      onEnviada()
    } catch (fallo) {
      setError(fallo)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      open
      title="Enviar copia"
      sub={`${radicado.codigo} · ${radicado.asunto}`}
      onClose={onCerrar}
      footer={[
        <button key="c" className="btn secondary" type="button" onClick={onCerrar}>Cancelar</button>,
        <button key="e" className="btn" type="submit" form="form-copia"
          disabled={guardando || !seleccion.length}>
          {guardando ? 'Enviando…' : seleccion.length > 1 ? `Enviar ${seleccion.length} copias` : 'Enviar copia'}
        </button>,
      ]}
    >
      <form id="form-copia" className="stack" onSubmit={enviar}>
        <div className="field">
          <label htmlFor="buscar-destinatario">Buscar por nombre o correo</label>
          <input id="buscar-destinatario" type="search" value={texto} onChange={(e) => buscar(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="copia-destinatario">Destinatario <span className="req">*</span></label>
          <select id="copia-destinatario" value={destinatarioId} disabled={usuarios.cargando || Boolean(usuarios.error) || destinatarios.length >= 20} onChange={(e) => setDestinatarioId(e.target.value)}>
            <option value="">Elige un usuario</option>
            {opciones.map((usuario) => (
              <option key={usuario.id} value={usuario.id} disabled={destinatarios.some((d) => d.id === usuario.id)}>{usuario.nombre} · {usuario.correo}</option>
            ))}
          </select>
          {usuarios.error ? <p className="error-message" role="alert">{usuarios.error}</p> : null}
          {usuarios.cargando ? <p className="hint">Buscando destinatarios…</p> : null}
          {!usuarios.cargando && !usuarios.error && !opciones.length ? <p className="hint">No hay destinatarios activos que coincidan.</p> : null}
          <Paginacion pagina={pagina} total={usuarios.datos?.total ?? 0} etiqueta="destinatarios"
            cargando={usuarios.cargando} onPagina={(nueva) => { setPagina(nueva); setDestinatarioId('') }} />
          <button className="btn ghost sm" type="button" disabled={!actual || destinatarios.length >= 20}
            onClick={() => {
              setDestinatarios(seleccion)
              setDestinatarioId('')
            }}>
            Agregar destinatario
          </button>
          {destinatarios.length ? (
            <div className="row wrap">
              {destinatarios.map((usuario) => (
                <span className="badge gris" key={usuario.id}>
                  {usuario.nombre}
                  <button className="btn-link" type="button" aria-label="Quitar destinatario"
                    onClick={() => setDestinatarios((actuales) => actuales.filter((d) => d.id !== usuario.id))}>×</button>
                </span>
              ))}
            </div>
          ) : null}
          <p className="muted small">Puedes agregar varias personas y enviarles todas las copias a la vez.</p>
        </div>
        <div className="field">
          <label htmlFor="copia-mensaje">Mensaje</label>
          <textarea id="copia-mensaje" rows="3" maxLength={500} value={mensaje}
            onChange={(e) => setMensaje(e.target.value)} placeholder="Para tu conocimiento" />
        </div>
        {error ? <div className="error-message">{error.message}</div> : null}
      </form>
    </Modal>
  )
}

function ModalGenerar({ radicado, plantillas, cargandoPlantillas, errorPlantillas, onCerrar, onGenerado }) {
  const [plantillaId, setPlantillaId] = useState('')
  const [valores, setValores] = useState({})
  const [error, setError] = useState(null)
  const [guardando, setGuardando] = useState(false)
  const [generado, setGenerado] = useState(null)

  const disponibles = useMemo(
    () => plantillas.filter((plantilla) => plantilla.estado === 'ACTIVA' && (plantilla.origenes ?? []).includes(radicado.origen)),
    [plantillas, radicado.origen],
  )
  // Las que existen pero no se pueden usar se listan en el selector con el motivo: si no
  // aparecieran, parecería que la plantilla no se cargó en el sistema.
  const noDisponibles = useMemo(
    () => plantillas.filter((plantilla) => !disponibles.includes(plantilla)),
    [plantillas, disponibles],
  )
  const detalle = usePeticion(
    () => (plantillaId ? obtenerPlantilla(plantillaId) : Promise.resolve(null)),
    [plantillaId],
  )
  const variables = detalle.datos?.variables ?? []

  // Cada variable llega escrita con el metadato del radicado: nadie tiene que volver a
  // teclear el asunto, el código ni el remitente.
  useEffect(() => {
    const lista = detalle.datos?.variables ?? []
    if (!lista.length) return
    const precargados = {}
    for (const variable of lista) {
      precargados[variable.etiqueta] = valorDelRadicado(radicado, variable.campoOrigen)
    }
    setValores(precargados)
  }, [detalle.datos, radicado])

  async function generar(evento) {
    evento.preventDefault()
    setGuardando(true)
    setError(null)
    try {
      const resultado = await generarDesdePlantilla(radicado.id, { plantillaId, datos: valores })
      setGenerado(resultado)
      onGenerado()
    } catch (fallo) {
      setError(fallo)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      open
      title="Generar desde plantilla"
      sub={`${radicado.codigo} · origen ${radicado.origen}`}
      onClose={onCerrar}
      ancho="640px"
      footer={[
        <button key="c" className="btn secondary" type="button" onClick={onCerrar}>Cerrar</button>,
        generado ? null : (
          <button key="g" className="btn" type="submit" form="form-generar" disabled={guardando || !plantillaId}>
            {guardando ? 'Generando…' : 'Generar DOCX y PDF'}
          </button>
        ),
      ]}
    >
      {generado ? (
        <div className="stack">
          <div className="aviso-ok">
            Documento generado: {generado.docx?.nombreOriginal} y {generado.pdf?.nombreOriginal}.
          </div>
          <p className="muted small">Los dos archivos quedaron como anexos del radicado.</p>
        </div>
      ) : (
        <form id="form-generar" className="stack" onSubmit={generar}>
          <div className="field">
            <label htmlFor="generar-plantilla">Plantilla <span className="req">*</span></label>
            <select id="generar-plantilla" value={plantillaId} onChange={(e) => { setPlantillaId(e.target.value); setValores({}) }}>
              <option value="">{cargandoPlantillas ? 'Cargando plantillas…' : 'Elige una plantilla'}</option>
              {disponibles.map((plantilla) => (
                <option key={plantilla.id} value={plantilla.id}>{plantilla.nombre}</option>
              ))}
              {noDisponibles.map((plantilla) => (
                <option key={plantilla.id} value={plantilla.id} disabled>
                  {plantilla.nombre} · {plantilla.estado !== 'ACTIVA'
                    ? 'inactiva'
                    : `solo para origen ${(plantilla.origenes ?? []).join(' y ') || 'sin origen'}`}
                </option>
              ))}
            </select>
            {errorPlantillas ? (
              <span className="hint">No se pudieron cargar las plantillas: {errorPlantillas}</span>
            ) : null}
            {cargandoPlantillas ? <span className="hint">Cargando plantillas…</span> : null}
            {!cargandoPlantillas && !errorPlantillas && !plantillas.length ? (
              <span className="hint">
                Todavía no hay plantillas cargadas. Un administrador puede subirlas desde Plantillas.
              </span>
            ) : null}
            {!cargandoPlantillas && plantillas.length && !disponibles.length ? (
              <span className="hint">
                Hay {plantillas.length} {plantillas.length === 1 ? 'plantilla' : 'plantillas'}, pero ninguna
                activa sirve para el origen {radicado.origen}. Las que existen aparecen desactivadas aquí
                con el motivo; un administrador puede activarlas o vincular el origen desde Plantillas.
              </span>
            ) : null}
          </div>

          {variables.length ? (
            <div className="stack">
              <span className="hint">
                Cada campo viene ya escrito con el metadato del radicado; cambia solo lo que
                quieras reemplazar.
              </span>
              {variables.map((variable) => {
                const precargado = valorDelRadicado(radicado, variable.campoOrigen)
                return (
                  <div className="field" key={variable.etiqueta}>
                    <label htmlFor={`variable-${variable.etiqueta}`}>
                      {`{{${variable.etiqueta}}}`}{variable.obligatoria ? <span className="req"> *</span> : null}
                    </label>
                    <input
                      id={`variable-${variable.etiqueta}`}
                      type="text"
                      value={valores[variable.etiqueta] ?? ''}
                      onChange={(e) => setValores((actuales) => ({ ...actuales, [variable.etiqueta]: e.target.value }))}
                      placeholder={`Metadato: ${variable.campoOrigen}`}
                    />
                    <span className="hint">
                      {precargado
                        ? `Precargado del radicado (${variable.campoOrigen}).`
                        : `El radicado no tiene ${variable.campoOrigen}: escríbelo aquí.`}
                    </span>
                  </div>
                )
              })}
            </div>
          ) : null}

          {error ? (
            <div className="error-message">
              {error.message}
              {error.detalles?.length ? (
                <div className="detalles">{error.detalles.map((texto) => <span key={texto}>· {texto}</span>)}</div>
              ) : null}
            </div>
          ) : null}
        </form>
      )}
    </Modal>
  )
}

export function CopiasYPlantillas({ radicado, puedeCopiar, puedeUsarPlantillas }) {
  const enviadas = usePeticion(() => copiasEnviadas(radicado.id), [radicado.id])
  const plantillas = usePeticion(listarPlantillas, [])
  const [modal, setModal] = useState(null)
  const [aviso, setAviso] = useState('')

  const copias = enviadas.datos ?? []

  return (
    <div className="stack">
      <div className="dato">
        <div className="row between">
          <span className="k">Copias informativas</span>
          {puedeCopiar ? (
            <button className="btn ghost sm" type="button" onClick={() => setModal('copia')}>
              <IconAdjuntar size={15} /> Enviar copia
            </button>
          ) : null}
        </div>

        {aviso ? <div className="aviso-ok">{aviso}</div> : null}
        {enviadas.error ? <div className="error-message">{enviadas.error}</div> : null}

        {copias.length ? (
          <ul className="lista-simple">
            {copias.map((copia) => (
              <li key={copia.id}>
                <span>
                  {copia.destinatario?.nombre ?? copia.destinatarioId.slice(0, 8)}
                  <small className="muted" style={{ display: 'block' }}>
                    {copia.leidaEn ? `Leída el ${formatearFecha(copia.leidaEn)}` : 'Sin leer'} · enviada el {formatearFecha(copia.enviadaEn)}
                  </small>
                </span>
                {copia.mensaje ? <span className="muted small">{copia.mensaje}</span> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted small">{enviadas.cargando ? 'Consultando las copias…' : 'No se han enviado copias de este radicado.'}</p>
        )}
      </div>

      {puedeUsarPlantillas ? (
        <div className="dato">
          <div className="row between">
            <span className="k">Documentos generados</span>
            <button className="btn ghost sm" type="button" onClick={() => setModal('plantilla')}>
              Generar desde plantilla
            </button>
          </div>
          <span className="hint">
            <IconInfo size={13} /> Se generan el DOCX y su PDF y quedan anexos al radicado.
          </span>
        </div>
      ) : null}

      {modal === 'copia' ? (
        <ModalCopia
          radicado={radicado}
          onCerrar={() => setModal(null)}
          onEnviada={() => {
            setModal(null)
            setAviso('La copia quedó en la bandeja del destinatario.')
            enviadas.recargar()
          }}
        />
      ) : null}

      {modal === 'plantilla' ? (
        <ModalGenerar
          radicado={radicado}
          plantillas={plantillas.datos ?? []}
          cargandoPlantillas={plantillas.cargando}
          errorPlantillas={plantillas.error}
          onCerrar={() => setModal(null)}
          onGenerado={() => setAviso('El documento generado quedó anexo al radicado.')}
        />
      ) : null}
    </div>
  )
}

export default CopiasYPlantillas
