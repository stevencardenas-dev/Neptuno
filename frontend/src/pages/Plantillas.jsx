import { ListaPaginada, TablaPaginada } from '../components/Paginacion.jsx'
import { useEffect, useRef, useState } from 'react'
import { Card, Modal, Note, PageHead } from '../components/ui.jsx'
import { listarTiposDocumentales } from '../api/catalogos.js'
import { usePeticion } from '../api/usePeticion.js'
import {
  editarPlantilla,
  descargarPreviaPlantilla,
  listarPlantillas,
  obtenerPlantilla,
  previsualizarPlantilla,
  reemplazarOrigenesDePlantilla,
  reemplazarVariablesDePlantilla,
  reemplazarTiposDePlantilla,
  subirPlantilla,
} from '../api/documentos.js'
import { guardarArchivo } from '../util/archivos.js'
import { formatearFecha } from '../util/formato.js'
import {
  IconAdjuntar, IconDescargar, IconEditarDocumento, IconInfo, IconOjo, IconOjoTachado, IconPapelera, IconReactivar,
} from '../components/Icons.jsx'
import { useSesion } from '../sesion/SesionProvider.jsx'

/**
 * Plantillas DOCX (HU-035…HU-038).
 *
 * Se sube el documento con marcadores `{{campo}}`; el servicio los detecta y los
 * convierte en variables. Aquí se declara qué campo del radicado precarga cada una y
 * con qué orígenes se puede usar. La generación del DOCX y del PDF se hace desde el
 * detalle del radicado, que es donde están sus datos.
 */

const ORIGENES = [
  { valor: 'INTERNO', etiqueta: 'Interno' },
  { valor: 'EXTERNO', etiqueta: 'Externo' },
]

const SIN_VALORES = {}

function VistaPrevia({ id, onCerrar }) {
  const detalle = usePeticion(() => obtenerPlantilla(id), [id])
  const [valores, setValores] = useState(SIN_VALORES)
  const [muestra, setMuestra] = useState(SIN_VALORES)
  const [pagina, setPagina] = useState(0)
  const [errorPdf, setErrorPdf] = useState('')
  const [descargando, setDescargando] = useState(false)
  async function descargar() {
    setDescargando(true)
    setErrorPdf('')
    try {
      const { blob } = await descargarPreviaPlantilla(id, valores)
      guardarArchivo(blob, `${detalle.datos.nombre} - vista previa.pdf`)
    } catch (error) { setErrorPdf(error.message) }
    finally { setDescargando(false) }
  }
  const encabezado = useRef(null)
  const previa = usePeticion(() => previsualizarPlantilla(id, muestra), [id, muestra])
  const paginas = previa.datos?.paginas ?? []
  const actual = Math.min(pagina, Math.max(0, paginas.length - 1))
  const variables = detalle.datos?.variables ?? []

  useEffect(() => {
    encabezado.current?.focus()
  }, [])

  useEffect(() => {
    const espera = setTimeout(() => setMuestra(valores), 350)
    return () => clearTimeout(espera)
  }, [valores])

  return (
    <Card className="mt-16">
      <section aria-label="Vista previa de plantilla">
        <header className="row between wrap">
          <h2 ref={encabezado} tabIndex={-1}>Vista previa {detalle.datos?.nombre ? `· ${detalle.datos.nombre}` : ''}</h2>
          <div className="row">
            <button className="btn sm" type="button" disabled={!detalle.datos || descargando} onClick={descargar}>
              <IconDescargar size={16} /> {descargando ? 'Generando…' : 'Descargar PDF'}
            </button>
            <button className="btn secondary sm" type="button" onClick={onCerrar}>Cerrar</button>
          </div>
        </header>
        {detalle.error ? <p className="error-message" role="alert">{detalle.error}</p> : null}
        {errorPdf && <p role="alert" className="error-message">{errorPdf}</p>}
        <div className="plantilla-vista">
          <aside>
            <h3>Variables</h3>
            {variables.length ? (
              <ListaPaginada filas={variables} etiqueta="variables de la vista previa">
                {(filas) => (
                  <div className="stack">
                    {filas.map(({ etiqueta, campoOrigen, obligatoria }) => (
                      <label className="field" key={etiqueta}>
                        <span className="code">{`{{${etiqueta}}}`}</span>
                        <span className="hint">{campoOrigen}{obligatoria ? ' · Obligatoria al generar' : ''}</span>
                        <input value={valores[etiqueta] ?? ''} maxLength={500}
                          placeholder="Valor de ejemplo"
                          onChange={(e) => setValores((antes) => ({ ...antes, [etiqueta]: e.target.value }))} />
                      </label>
                    ))}
                  </div>
                )}
              </ListaPaginada>
            ) : (
              <p className="muted small">{detalle.cargando ? 'Cargando variables…' : 'Esta plantilla no tiene variables.'}</p>
            )}
          </aside>
          <div aria-busy={previa.cargando}>
            <p className="hint">Contenido del PDF. Los valores de ejemplo no se guardan.</p>
            {previa.error ? <p className="error-message" role="alert">{previa.error}</p> : null}
            {!paginas.length && previa.cargando ? <p className="muted">Cargando la vista previa…</p> : null}
            {paginas.length ? (
              <>
                <nav className="paginacion row between" aria-label="Páginas del documento">
                  <button className="btn secondary sm" type="button" disabled={actual === 0} onClick={() => setPagina(actual - 1)}>Anterior</button>
                  <span className="muted small" aria-live="polite">Página {actual + 1} de {paginas.length}</span>
                  <button className="btn secondary sm" type="button" disabled={actual + 1 >= paginas.length} onClick={() => setPagina(actual + 1)}>Siguiente</button>
                </nav>
                <pre className="plantilla-hoja">{paginas[actual]}</pre>
              </>
            ) : null}
          </div>
        </div>
      </section>
    </Card>
  )
}

const SECCIONES = [
  { id: 'variables', nombre: 'Variables', guardar: 'Guardar variables' },
  { id: 'origenes', nombre: 'Orígenes', guardar: 'Guardar orígenes' },
  { id: 'tipos', nombre: 'Tipos documentales', guardar: 'Guardar tipos' },
]

function VariablesPlantilla({ variables, camposRadicado, editable, onChange }) {
  function editar(etiqueta, campo, valor) {
    onChange(variables.map((variable) => (
      variable.etiqueta === etiqueta ? { ...variable, [campo]: valor } : variable
    )))
  }

  if (!variables.length) return <p className="empty">Esta plantilla no tiene variables.</p>

  return (
    <TablaPaginada filas={variables} etiqueta="variables">
      {(filas) => (
        <table className="data">
          <thead>
            <tr><th>Marcador</th><th>Campo del radicado</th><th>Obligatoria</th></tr>
          </thead>
          <tbody>
            {filas.map((variable) => {
              const campo = camposRadicado.includes(variable.campoOrigen) ? variable.campoOrigen : ''
              return (
                <tr key={variable.etiqueta}>
                  <td><span className="code">{`{{${variable.etiqueta}}}`}</span></td>
                  <td>{editable ? (
                    <select aria-label={`Campo de ${variable.etiqueta}`} value={campo}
                      onChange={(e) => editar(variable.etiqueta, 'campoOrigen', e.target.value || 'manual')}>
                      <option value="">Digitación manual</option>
                      {camposRadicado.map((opcion) => <option key={opcion}>{opcion}</option>)}
                    </select>
                  ) : campo || 'Digitación manual'}</td>
                  <td>{editable ? (
                    <input type="checkbox" aria-label={`${variable.etiqueta} obligatoria`} checked={variable.obligatoria}
                      onChange={(e) => editar(variable.etiqueta, 'obligatoria', e.target.checked)} />
                  ) : variable.obligatoria ? 'Sí' : 'No'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </TablaPaginada>
  )
}

function ModalInformacion({ plantilla, administra, onCerrar, onGuardado }) {
  const [seccion, setSeccion] = useState('variables')
  const [cambios, setCambios] = useState({})
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [guardado, setGuardado] = useState('')
  const detalle = usePeticion(() => obtenerPlantilla(plantilla.id), [plantilla.id])
  const catalogo = usePeticion(listarTiposDocumentales, [])
  const variables = cambios.variables ?? detalle.datos?.variables ?? []
  const origenes = cambios.origenes ?? plantilla.origenes ?? []
  const tipos = cambios.tipos ?? plantilla.tipoDocumentalIds ?? []
  const tiposVisibles = (catalogo.datos ?? []).filter((tipo) => (
    tipos.includes(tipo.id) || administra && tipo.estado === 'ACTIVO'
  ))
  const opcionesOrigen = administra ? ORIGENES : ORIGENES.filter(({ valor }) => origenes.includes(valor))

  function cambiar(valores) {
    setCambios((actuales) => ({ ...actuales, [seccion]: valores }))
    setGuardado('')
  }

  function alternar(valores, id, marcado) {
    cambiar(marcado ? [...valores, id] : valores.filter((valor) => valor !== id))
  }

  async function guardar() {
    setGuardando(true)
    setError('')
    try {
      if (seccion === 'variables') {
        await reemplazarVariablesDePlantilla(plantilla.id, variables.map(
          ({ etiqueta, campoOrigen, obligatoria }) => ({ etiqueta, campoOrigen, obligatoria }),
        ))
      } else if (seccion === 'origenes') {
        await reemplazarOrigenesDePlantilla(plantilla.id, origenes)
      } else {
        await reemplazarTiposDePlantilla(plantilla.id, tipos)
      }
      setGuardado('Cambios guardados.')
      onGuardado()
    } catch (fallo) {
      setError(fallo.message)
    } finally {
      setGuardando(false)
    }
  }

  const puedeGuardar = seccion === 'variables' ? Boolean(detalle.datos)
    : seccion === 'origenes' ? origenes.length > 0 : Boolean(catalogo.datos) && !catalogo.error
  const etiquetaGuardar = SECCIONES.find(({ id }) => id === seccion).guardar

  return (
    <Modal open title="Información de la plantilla" sub={plantilla.nombre} onClose={onCerrar} ancho="680px" footer={[
      <button key="c" className="btn secondary" type="button" onClick={onCerrar}>Cerrar</button>,
      administra ? (
        <button key="g" className="btn" type="button" disabled={guardando || !puedeGuardar} onClick={guardar}>
          {guardando ? 'Guardando…' : etiquetaGuardar}
        </button>
      ) : null,
    ]}>
      <div className="stack">
        <nav className="tabs plantilla-secciones" aria-label="Secciones de información">
          {SECCIONES.map(({ id, nombre }) => (
            <button key={id} type="button" aria-pressed={seccion === id} disabled={guardando}
              onClick={() => { setSeccion(id); setError(''); setGuardado('') }}>{nombre}</button>
          ))}
        </nav>

        {seccion === 'variables' ? (
          <>
            {detalle.cargando ? <p role="status">Consultando variables…</p> : null}
            {detalle.error ? <p className="error-message" role="alert">{detalle.error}</p> : null}
            {detalle.datos ? (
              <VariablesPlantilla variables={variables} camposRadicado={detalle.datos.camposRadicado}
                editable={administra && !guardando} onChange={cambiar} />
            ) : null}
          </>
        ) : null}

        {seccion === 'origenes' ? (
          <div className="opciones" role="group" aria-label="Orígenes admitidos">
            {opcionesOrigen.map(({ valor, etiqueta }) => administra ? (
              <label key={valor} className="check">
                <input type="checkbox" checked={origenes.includes(valor)} disabled={guardando}
                  onChange={(e) => alternar(origenes, valor, e.target.checked)} />
                {etiqueta}
              </label>
            ) : <span className="badge azul" key={valor}>{etiqueta}</span>)}
            {!opcionesOrigen.length ? <p className="muted small">Sin orígenes asignados.</p> : null}
          </div>
        ) : null}

        {seccion === 'tipos' ? (
          <>
            {catalogo.cargando ? <p role="status">Consultando tipos documentales…</p> : null}
            {catalogo.error ? <p className="error-message" role="alert">{catalogo.error}</p> : null}
            {catalogo.datos && !tiposVisibles.length ? <p className="muted small">Sin tipos documentales asignados.</p> : null}
            <div className="opciones" role="group" aria-label="Tipos documentales compatibles">
              {tiposVisibles.map((tipo) => administra ? (
                <label className="check" key={tipo.id}>
                  <input type="checkbox" checked={tipos.includes(tipo.id)} disabled={guardando}
                    onChange={(e) => alternar(tipos, tipo.id, e.target.checked)} />
                  {tipo.nombre}{tipo.estado === 'ACTIVO' ? '' : ' · inactivo'}
                </label>
              ) : <span className="badge azul" key={tipo.id}>{tipo.nombre}</span>)}
            </div>
          </>
        ) : null}

        {error ? <p className="error-message" role="alert">{error}</p> : null}
        {guardado ? <p className="aviso-ok" role="status">{guardado}</p> : null}
      </div>
    </Modal>
  )
}

function ModalEditar({ plantilla, onCerrar, onGuardado }) {
  const [nombre, setNombre] = useState(plantilla.nombre)
  const [descripcion, setDescripcion] = useState(plantilla.descripcion ?? '')
  const [error, setError] = useState(null)
  const [guardando, setGuardando] = useState(false)

  async function guardar(evento) {
    evento.preventDefault()
    setGuardando(true)
    setError(null)
    try {
      await editarPlantilla(plantilla.id, { nombre: nombre.trim(), descripcion: descripcion.trim() || null })
      onGuardado()
    } catch (fallo) {
      setError(fallo)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      open
      title="Editar plantilla"
      sub={plantilla.nombre}
      onClose={onCerrar}
      footer={[
        <button key="c" className="btn secondary" type="button" onClick={onCerrar}>Cancelar</button>,
        <button key="g" className="btn" type="submit" form="form-plantilla" disabled={guardando || nombre.trim().length < 3}>
          {guardando ? 'Guardando…' : 'Guardar'}
        </button>,
      ]}
    >
      <form id="form-plantilla" className="stack" onSubmit={guardar}>
        <div className="field">
          <label htmlFor="plantilla-nombre">Nombre <span className="req">*</span></label>
          <input id="plantilla-nombre" type="text" value={nombre} maxLength={120} onChange={(e) => setNombre(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="plantilla-descripcion">Descripción</label>
          <textarea id="plantilla-descripcion" rows="3" maxLength={500} value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)} />
        </div>
        {error ? <div className="error-message">{error.message}</div> : null}
      </form>
    </Modal>
  )
}

export default function Plantillas() {
  const { puede } = useSesion()
  const administra = puede('plantillas:administrar')
  const lista = usePeticion(listarPlantillas, [])
  const [modal, setModal] = useState(null)
  const [vista, setVista] = useState(null)
  const [subiendo, setSubiendo] = useState(false)
  const [error, setError] = useState(null)

  const plantillas = lista.datos ?? []

  async function subir(evento) {
    const archivo = evento.target.files?.[0]
    if (!archivo) return
    setSubiendo(true)
    setError(null)
    try {
      await subirPlantilla(archivo)
      lista.recargar()
    } catch (fallo) {
      setError(fallo)
    } finally {
      setSubiendo(false)
      evento.target.value = ''
    }
  }

  async function alternarEstado(plantilla) {
    setError(null)
    try {
      await editarPlantilla(plantilla.id, { estado: plantilla.estado === 'ACTIVA' ? 'INACTIVA' : 'ACTIVA' })
      lista.recargar()
    } catch (fallo) {
      setError(fallo)
    }
  }

  return (
    <>
      <PageHead
        title="Plantillas"
        sub="Documentos DOCX con variables que se completan con los metadatos del radicado. Al generar se produce el DOCX y su PDF, y quedan anexos al radicado."
        actions={administra ? [
          <label key="s" className={`btn${subiendo ? ' disabled' : ''}`} style={{ cursor: subiendo ? 'wait' : 'pointer' }}>
            <IconAdjuntar size={16} /> {subiendo ? 'Subiendo…' : 'Subir plantilla'}
            <input type="file" accept=".docx" hidden disabled={subiendo} onChange={subir} />
          </label>,
        ] : []}
      />

      {error ? <div className="error-message">{error.message}</div> : null}
      {lista.error ? <div className="error-message">{lista.error}</div> : null}

      <Card className="mt-16" tight>
        <TablaPaginada filas={plantillas} etiqueta="plantillas">
          {(filas) => (
            <table className="data">
              <thead>
                <tr>
                  <th>Plantilla</th>
                  <th>Estado</th>
                  <th style={{ textAlign: 'right' }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((plantilla) => (
                  <tr key={plantilla.id}>
                    <td>
                      <strong>{plantilla.nombre}</strong>
                      <span className="cell-sub">
                        {plantilla.descripcion ?? `Versión ${plantilla.version} · ${formatearFecha(plantilla.creadoEn)}`}
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${plantilla.estado === 'ACTIVA' ? 'verde' : 'gris'}`}>
                        {plantilla.estado === 'ACTIVA' ? 'Activa' : 'Inactiva'}
                      </span>
                    </td>
                    <td>
                      <div className="td-actions plantilla-acciones">
                        <button className="btn ghost sm" type="button" onClick={() => setModal({ tipo: 'informacion', plantilla })}>
                          <IconInfo size={16} /> Ver información
                        </button>
                        <button className="icon-btn" type="button"
                          aria-label={vista === plantilla.id ? 'Ocultar vista previa' : 'Vista previa'}
                          title={vista === plantilla.id ? 'Ocultar vista previa' : 'Vista previa'}
                          aria-expanded={vista === plantilla.id}
                          onClick={() => setVista(vista === plantilla.id ? null : plantilla.id)}>
                          {vista === plantilla.id ? <IconOjoTachado size={18} /> : <IconOjo size={18} />}
                        </button>
                        {administra ? (
                          <>
                            <button className="icon-btn" type="button" aria-label="Editar plantilla" title="Editar plantilla"
                              onClick={() => setModal({ tipo: 'editar', plantilla })}>
                              <IconEditarDocumento size={18} />
                            </button>
                            <button className={`icon-btn${plantilla.estado === 'ACTIVA' ? ' plantilla-desactivar' : ''}`}
                              type="button" aria-label={plantilla.estado === 'ACTIVA' ? 'Desactivar plantilla' : 'Activar plantilla'}
                              title={plantilla.estado === 'ACTIVA' ? 'Desactivar plantilla' : 'Activar plantilla'}
                              onClick={() => alternarEstado(plantilla)}>
                              {plantilla.estado === 'ACTIVA' ? <IconPapelera size={18} /> : <IconReactivar size={18} />}
                            </button>
                          </>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </TablaPaginada>
          {!plantillas.length ? (
            <div className="empty">
              {lista.cargando
                ? 'Cargando las plantillas…'
                : administra ? 'Todavía no hay plantillas. Sube un DOCX con marcadores como {{asunto}} o {{remitente}}.' : 'Todavía no hay plantillas disponibles.'}
            </div>
          ) : null}
      </Card>

      {vista ? <VistaPrevia key={vista} id={vista} onCerrar={() => setVista(null)} /> : null}

      <div className="mt-16">
        <Note icono={<IconInfo size={17} />}>
          Al generar, las variables se completan con los metadatos del radicado y, si falta
          alguna obligatoria, se piden los valores. El PDF se produce en el servidor y también
          queda como anexo.
        </Note>
      </div>

      {modal?.tipo === 'informacion' ? (
        <ModalInformacion plantilla={modal.plantilla} administra={administra}
          onCerrar={() => setModal(null)} onGuardado={lista.recargar} />
      ) : null}

      {modal?.tipo === 'editar' ? (
        <ModalEditar
          plantilla={modal.plantilla}
          onCerrar={() => setModal(null)}
          onGuardado={() => { setModal(null); lista.recargar() }}
        />
      ) : null}
    </>
  )
}
