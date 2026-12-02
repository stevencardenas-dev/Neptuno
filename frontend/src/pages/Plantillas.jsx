import { ListaPaginada, TablaPaginada } from '../components/Paginacion.jsx'
import { useEffect, useRef, useState } from 'react'
import { Card, Modal, Note, PageHead } from '../components/ui.jsx'
import { listarTiposDocumentales } from '../api/catalogos.js'
import { usePeticion } from '../api/usePeticion.js'
import { descargarVistaPreviaPlantilla } from '../api/plantillas.js'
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
import { IconArchivo, IconDescargar, IconInfo, IconOjo, IconAdjuntar } from '../components/Icons.jsx'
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
          <div className="row"><button className="btn sm" disabled={!detalle.datos || descargando} onClick={descargar}>Descargar PDF</button>
            <button className="btn secondary sm" onClick={onCerrar}>Cerrar</button></div>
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

function ModalVariables({ plantillaId, onCerrar, onGuardado }) {
  const detalle = usePeticion(() => obtenerPlantilla(plantillaId), [plantillaId])
  const [cambios, setCambios] = useState(null)
  const [error, setError] = useState(null)
  const [guardando, setGuardando] = useState(false)

  const originales = detalle.datos?.variables ?? []
  const variables = cambios ?? originales

  function editar(etiqueta, campo, valor) {
    setCambios(variables.map((variable) => (
      variable.etiqueta === etiqueta ? { ...variable, [campo]: valor } : variable
    )))
  }

  async function guardar() {
    setGuardando(true)
    setError(null)
    try {
      await reemplazarVariablesDePlantilla(plantillaId, variables.map((variable) => ({
        etiqueta: variable.etiqueta,
        campoOrigen: variable.campoOrigen,
        obligatoria: variable.obligatoria,
      })))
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
      title="Variables de la plantilla"
      sub={detalle.datos?.nombre ?? 'Consultando…'}
      onClose={onCerrar}
      ancho="680px"
      footer={[
        <button key="c" className="btn secondary" type="button" onClick={onCerrar}>Cancelar</button>,
        <button key="g" className="btn" type="button" disabled={guardando || !detalle.datos} onClick={guardar}>
          {guardando ? 'Guardando…' : 'Guardar variables'}
        </button>,
      ]}
    >
      {detalle.cargando ? <p className="muted small">Consultando la plantilla…</p> : null}
      {detalle.error ? <div className="error-message">{detalle.error}</div> : null}

      {detalle.datos ? (
        <div className="stack">
          <Note icono={<IconInfo size={17} />}>
            Cada variable corresponde a un marcador del DOCX. El campo de origen es el
            metadato del radicado que la precarga al generar el documento.
          </Note>
          <TablaPaginada filas={variables} etiqueta="variables">
            {(filas) => (
              <table className="data">
                <thead>
                  <tr><th>Marcador</th><th>Campo del radicado</th><th>Obligatoria</th></tr>
                </thead>
                <tbody>
                  {filas.map((variable) => (
                    <tr key={variable.etiqueta}>
                      <td><span className="code">{`{{${variable.etiqueta}}}`}</span></td>
                      <td>
                        <select
                          aria-label={`Campo de ${variable.etiqueta}`}
                          value={detalle.datos.camposRadicado.includes(variable.campoOrigen) ? variable.campoOrigen : ''}
                          onChange={(e) => editar(variable.etiqueta, 'campoOrigen', e.target.value || 'manual')}
                        >
                          <option value="">Digitación manual</option>
                          {detalle.datos.camposRadicado.map((campo) => <option key={campo} value={campo}>{campo}</option>)}
                        </select>
                      </td>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`${variable.etiqueta} obligatoria`}
                          checked={variable.obligatoria}
                          onChange={(e) => editar(variable.etiqueta, 'obligatoria', e.target.checked)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </TablaPaginada>
            {!variables.length ? (
              <div className="empty">El DOCX no tiene marcadores: agrega `{'{{campo}}'}` y vuelve a subirlo.</div>
            ) : null}
          {error ? <div className="error-message">{error.message}</div> : null}
        </div>
      ) : null}
    </Modal>
  )
}

function ModalOrigenes({ plantilla, onCerrar, onGuardado }) {
  const [origenes, setOrigenes] = useState(plantilla.origenes ?? [])
  const [error, setError] = useState(null)
  const [guardando, setGuardando] = useState(false)

  function alternar(valor) {
    setOrigenes((actuales) => (
      actuales.includes(valor) ? actuales.filter((origen) => origen !== valor) : [...actuales, valor]
    ))
  }

  async function guardar() {
    setGuardando(true)
    setError(null)
    try {
      await reemplazarOrigenesDePlantilla(plantilla.id, origenes)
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
      title="Orígenes de la plantilla"
      sub={plantilla.nombre}
      onClose={onCerrar}
      footer={[
        <button key="c" className="btn secondary" type="button" onClick={onCerrar}>Cancelar</button>,
        <button key="g" className="btn" type="button" disabled={guardando || !origenes.length} onClick={guardar}>
          {guardando ? 'Guardando…' : 'Guardar'}
        </button>,
      ]}
    >
      <div className="stack">
        <p className="muted small">
          La plantilla solo se puede usar con radicados de los orígenes marcados. Recibido
          no se admite: una plantilla no se aplica a correspondencia que ya llegó.
        </p>
        <div className="opciones">
          {ORIGENES.map((origen) => (
            <label key={origen.valor} className="check">
              <input type="checkbox" checked={origenes.includes(origen.valor)} onChange={() => alternar(origen.valor)} />
              <span>{origen.etiqueta}</span>
            </label>
          ))}
        </div>
        {error ? <div className="error-message">{error.message}</div> : null}
      </div>
    </Modal>
  )
}

function ModalTipos({ plantilla, onCerrar, onGuardado }) {
  const tipos = usePeticion(() => listarTiposDocumentales(), [])
  const [seleccion, setSeleccion] = useState(plantilla.tipoDocumentalIds)
  const [error, setError] = useState(null)
  const [guardando, setGuardando] = useState(false)
  const lista = (tipos.datos ?? []).filter((tipo) => tipo.estado === 'ACTIVO' || seleccion.includes(tipo.id))

  async function guardar() {
    setGuardando(true)
    setError(null)
    try {
      await reemplazarTiposDePlantilla(plantilla.id, seleccion)
      onGuardado()
    } catch (fallo) {
      setError(fallo)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal open title="Tipos documentales de la plantilla" sub={plantilla.nombre} onClose={onCerrar} footer={[
      <button key="c" className="btn secondary" type="button" onClick={onCerrar}>Cancelar</button>,
      <button key="g" className="btn" type="button" disabled={guardando || !tipos.datos || Boolean(tipos.error)} onClick={guardar}>
        {guardando ? 'Guardando…' : 'Guardar tipos'}
      </button>,
    ]}>
      <p className="hint">Vincula los tipos con los que se podrá generar un documento. Una plantilla sin tipos asignados queda fuera del selector.</p>
      {tipos.cargando ? <p className="hint">Consultando tipos documentales…</p> : null}
      {tipos.error || error ? <p className="error-message">{tipos.error || error.message}</p> : null}
      <div className="opciones" role="group" aria-label="Tipos documentales de la plantilla">
        {lista.map((tipo) => (
          <label className="check" key={tipo.id}>
            <input type="checkbox" checked={seleccion.includes(tipo.id)} onChange={(e) => {
              setSeleccion(e.target.checked ? [...seleccion, tipo.id] : seleccion.filter((id) => id !== tipo.id))
            }} />
            {tipo.nombre}{tipo.estado === 'ACTIVO' ? '' : ' · inactivo'}
          </label>
        ))}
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
  const [descargando, setDescargando] = useState('')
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

  /** La maqueta con los campos de muestra, para revisarla sin abrir Word. */
  async function descargarPdf(plantilla) {
    setDescargando(plantilla.id)
    setError(null)
    try {
      const { blob } = await descargarVistaPreviaPlantilla(plantilla.id)
      const url = URL.createObjectURL(blob)
      const enlace = document.createElement('a')
      enlace.href = url
      enlace.download = `${plantilla.nombre}.pdf`
      document.body.append(enlace)
      enlace.click()
      enlace.remove()
      URL.revokeObjectURL(url)
    } catch (fallo) {
      setError(fallo)
    } finally {
      setDescargando('')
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
                  <th>Variables</th>
                  <th>Orígenes</th>
                  <th>Tipos</th>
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
                    <td className="muted">{plantilla.variables ?? 0}</td>
                    <td className="muted">{(plantilla.origenes ?? []).join(' · ') || '—'}</td>
                    <td className="muted">{plantilla.tipoDocumentalIds.length || 'Sin configurar'}</td>
                    <td>
                      <span className={`badge ${plantilla.estado === 'ACTIVA' ? 'verde' : 'gris'}`}>
                        {plantilla.estado === 'ACTIVA' ? 'Activa' : 'Inactiva'}
                      </span>
                    </td>
                    <td>
                      <div className="td-actions">
                        <button className="btn ghost sm" type="button" aria-expanded={vista === plantilla.id}
                          onClick={() => setVista(vista === plantilla.id ? null : plantilla.id)}>
                          <IconOjo size={15} /> {vista === plantilla.id ? 'Ocultar vista previa' : 'Vista previa'}
                        </button>
                        <button className="btn ghost sm" type="button" disabled={descargando === plantilla.id}
                          title="Descargar la maqueta en PDF con los campos de muestra"
                          onClick={() => descargarPdf(plantilla)}>
                          <IconDescargar size={15} /> {descargando === plantilla.id ? 'Generando…' : 'PDF'}
                        </button>
                        {administra ? <>
                        <button className="btn ghost sm" type="button" onClick={() => setModal({ tipo: 'variables', id: plantilla.id })}>
                          Variables
                        </button>
                        <button className="btn ghost sm" type="button" onClick={() => setModal({ tipo: 'origenes', plantilla })}>
                          Orígenes
                        </button>
                        <button className="btn ghost sm" type="button" onClick={() => setModal({ tipo: 'tipos', plantilla })}>
                          Tipos
                        </button>
                        <button className="btn ghost sm" type="button" onClick={() => setModal({ tipo: 'editar', plantilla })}>
                          Editar
                        </button>
                        <button className="btn ghost sm" type="button" onClick={() => alternarEstado(plantilla)}>
                          {plantilla.estado === 'ACTIVA' ? 'Desactivar' : 'Activar'}
                        </button>
                        </> : null}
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

      {modal?.tipo === 'variables' ? (
        <ModalVariables
          plantillaId={modal.id}
          onCerrar={() => setModal(null)}
          onGuardado={() => { setModal(null); lista.recargar() }}
        />
      ) : null}

      {modal?.tipo === 'origenes' ? (
        <ModalOrigenes
          plantilla={modal.plantilla}
          onCerrar={() => setModal(null)}
          onGuardado={() => { setModal(null); lista.recargar() }}
        />
      ) : null}

      {modal?.tipo === 'tipos' ? (
        <ModalTipos
          plantilla={modal.plantilla}
          onCerrar={() => setModal(null)}
          onGuardado={() => { setModal(null); lista.recargar() }}
        />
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
