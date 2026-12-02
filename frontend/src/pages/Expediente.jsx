import { TablaPaginada } from '../components/Paginacion.jsx'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ModalArchivos } from '../components/ArchivosDocumento.jsx'
import { Card, Modal, Note, PageHead } from '../components/ui.jsx'
import { usePeticion } from '../api/usePeticion.js'
import {
  accesosDeCarpeta,
  arbolExpediente,
  cargarAnexoDeExpediente,
  crearCarpeta,
  crearDocumentoDeExpediente,
  descargarAnexo,
  desactivarCarpeta,
  editarCarpeta,
  listarAnexosDeExpediente,
  listarAnexosDeRadicadoArchivado,
  reemplazarAccesosDeCarpeta,
} from '../api/documentos.js'
import { listarAreas } from '../api/catalogos.js'
import { listarRoles } from '../api/roles.js'
import { useSesion } from '../sesion/SesionProvider.jsx'
import { formatearFecha } from '../util/formato.js'
import { indexarCarpetas } from '../util/expediente.js'
import { IconArchivo, IconCarpeta, IconEscudo, IconInfo, IconMas, IconOjo } from '../components/Icons.jsx'

/**
 * Expediente central (HU-030…HU-034): árbol de carpetas por área, subcarpetas
 * temáticas, accesos por rol o área y documentos No radicables.
 *
 * El servicio ya devuelve solo las carpetas que la sesión puede ver; esta pantalla no
 * vuelve a decidir la visibilidad, solo dibuja el árbol y ofrece las acciones que el
 * nivel de acceso permite.
 */

const NOMBRE_NIVEL = { VER: 'Consultar', CARGAR: 'Cargar', ADMINISTRAR: 'Administrar' }

function AccesosCarpeta({ carpeta, puedeConsultar, revision, roles, areas, onEditar }) {
  const consulta = usePeticion(
    () => puedeConsultar ? accesosDeCarpeta(carpeta.id) : Promise.resolve([]),
    [carpeta.id, puedeConsultar, revision],
  )
  const accesos = consulta.datos ?? []
  const nombreDe = (acceso) => (acceso.tipoSujeto === 'ROL' ? roles : areas)
    .find((sujeto) => sujeto.id === acceso.sujetoId)?.nombre ?? 'Sujeto no disponible'

  return (
    <section className="expediente-accesos" aria-labelledby="accesos-carpeta">
      <div className="row between">
        <h4 id="accesos-carpeta"><IconEscudo size={17} /> Accesos</h4>
        {onEditar ? (
          <button className="btn ghost sm" type="button" onClick={onEditar}>Editar accesos</button>
        ) : null}
      </div>
      {!puedeConsultar ? (
        <p className="muted small">Quien administra la carpeta puede consultar sus accesos.</p>
      ) : consulta.cargando ? (
        <p className="muted small" role="status">Consultando accesos…</p>
      ) : consulta.error ? (
        <p className="error-message" role="alert">{consulta.error}</p>
      ) : accesos.length ? (
        <ul className="expediente-accesos-lista">
          {accesos.map((acceso) => (
            <li key={`${acceso.tipoSujeto}-${acceso.sujetoId}`}>
              <div>
                <strong>{nombreDe(acceso)}</strong>
                <span>{acceso.tipoSujeto === 'ROL' ? 'Rol' : 'Área'}</span>
              </div>
              <span className="badge azul">{NOMBRE_NIVEL[acceso.nivel] ?? acceso.nivel}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted small">Sin accesos adicionales en esta carpeta.</p>
      )}
    </section>
  )
}

function Rama({ nodo, nivel, seleccionada, onSeleccionar }) {
  return (
    <li>
      <button
        type="button"
        className={`arbol-nodo${seleccionada === nodo.id ? ' activo' : ''}`}
        aria-pressed={seleccionada === nodo.id}
        style={{ '--nivel': nivel }}
        onClick={() => onSeleccionar(nodo.id)}
      >
        <IconCarpeta size={15} />
        <span>{nodo.nombre}</span>
        {nodo.documentos?.length || nodo.radicados?.length ? (
          <span className="badge gris">{(nodo.documentos?.length ?? 0) + (nodo.radicados?.length ?? 0)}</span>
        ) : null}
      </button>
      {nodo.carpetas?.length ? (
        <ul>
          {nodo.carpetas.map((hija) => (
            <Rama key={hija.id} nodo={hija} nivel={nivel + 1} seleccionada={seleccionada} onSeleccionar={onSeleccionar} />
          ))}
        </ul>
      ) : null}
    </li>
  )
}

/** HU-030, HU-031: crear una carpeta raíz o una subcarpeta. */
function ModalCarpeta({ padre, areas, onCerrar, onCreada }) {
  const [nombre, setNombre] = useState('')
  const [tipoExpediente, setTipoExpediente] = useState('')
  const [areaId, setAreaId] = useState('')
  const [error, setError] = useState(null)
  const [guardando, setGuardando] = useState(false)

  async function guardar(evento) {
    evento.preventDefault()
    setGuardando(true)
    setError(null)
    try {
      await crearCarpeta({
        nombre: nombre.trim(),
        ...(tipoExpediente.trim() ? { tipoExpediente: tipoExpediente.trim() } : {}),
        ...(padre ? { padreId: padre.id } : areaId ? { areaId } : {}),
      })
      onCreada()
    } catch (fallo) {
      setError(fallo)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      open
      title={padre ? 'Nueva subcarpeta' : 'Nueva carpeta raíz'}
      sub={padre ? padre.ruta : 'Cada área tiene una sola carpeta raíz'}
      onClose={onCerrar}
      footer={[
        <button key="c" className="btn secondary" type="button" onClick={onCerrar}>Cancelar</button>,
        <button key="g" className="btn" type="submit" form="form-carpeta" disabled={guardando || nombre.trim().length < 2}>
          {guardando ? 'Guardando…' : 'Crear carpeta'}
        </button>,
      ]}
    >
      <form id="form-carpeta" className="stack" onSubmit={guardar}>
        <div className="field">
          <label htmlFor="carpeta-nombre">Nombre <span className="req">*</span></label>
          <input
            id="carpeta-nombre"
            type="text"
            value={nombre}
            maxLength={120}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Ej. Contratos 2026"
          />
        </div>
        <div className="field">
          <label htmlFor="carpeta-tipo">Tipo de expediente</label>
          <input
            id="carpeta-tipo"
            type="text"
            value={tipoExpediente}
            maxLength={80}
            onChange={(e) => setTipoExpediente(e.target.value)}
            placeholder="Ej. Contratación (opcional)"
          />
        </div>
        {!padre ? (
          <div className="field">
            <label htmlFor="carpeta-area">Área dueña</label>
            <select id="carpeta-area" value={areaId} onChange={(e) => setAreaId(e.target.value)}>
              <option value="">Mi área</option>
              {areas.map((area) => <option key={area.id} value={area.id}>{area.nombre}</option>)}
            </select>
          </div>
        ) : null}
        {error ? <div className="error-message">{error.message}</div> : null}
      </form>
    </Modal>
  )
}

/** HU-034: documento No radicable con su archivo. */
function ModalDocumento({ carpeta, onCerrar, onCreado }) {
  const [titulo, setTitulo] = useState('')
  const [descripcion, setDescripcion] = useState('')
  const [archivo, setArchivo] = useState(null)
  const [error, setError] = useState(null)
  const [guardando, setGuardando] = useState(false)

  async function guardar(evento) {
    evento.preventDefault()
    setGuardando(true)
    setError(null)
    try {
      const documento = await crearDocumentoDeExpediente(carpeta.id, {
        titulo: titulo.trim(),
        ...(descripcion.trim() ? { descripcion: descripcion.trim() } : {}),
      })
      if (archivo) await cargarAnexoDeExpediente(documento.id, archivo)
      onCreado()
    } catch (fallo) {
      setError(fallo)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      open
      title="Nuevo documento No radicable"
      sub={carpeta.ruta}
      onClose={onCerrar}
      footer={[
        <button key="c" className="btn secondary" type="button" onClick={onCerrar}>Cancelar</button>,
        <button key="g" className="btn" type="submit" form="form-documento" disabled={guardando || titulo.trim().length < 3}>
          {guardando ? 'Guardando…' : 'Cargar documento'}
        </button>,
      ]}
    >
      <form id="form-documento" className="stack" onSubmit={guardar}>
        <div className="field">
          <label htmlFor="documento-titulo">Título <span className="req">*</span></label>
          <input id="documento-titulo" type="text" value={titulo} maxLength={200}
            onChange={(e) => setTitulo(e.target.value)} placeholder="Ej. Acta de visita" />
        </div>
        <div className="field">
          <label htmlFor="documento-descripcion">Descripción</label>
          <textarea id="documento-descripcion" rows="3" maxLength={1000} value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="documento-archivo">Archivo</label>
          <input id="documento-archivo" type="file" accept=".pdf,.png,.jpg,.jpeg,.docx,.xlsx"
            onChange={(e) => setArchivo(e.target.files?.[0] ?? null)} />
          <span className="hint">Opcional: el documento se crea aunque no traiga archivo todavía.</span>
        </div>
        {error ? <div className="error-message">{error.message}</div> : null}
      </form>
    </Modal>
  )
}

/** HU-033: accesos por rol o área que se heredan a las subcarpetas. */
function ModalAccesos({ carpeta, roles, areas, onCerrar, onGuardado }) {
  const actuales = usePeticion(() => accesosDeCarpeta(carpeta.id), [carpeta.id])
  const [nuevos, setNuevos] = useState(null)
  const [error, setError] = useState(null)
  const [guardando, setGuardando] = useState(false)

  const existentes = useMemo(
    () => actuales.datos ?? [],
    [actuales.datos],
  )
  const lista = nuevos ?? existentes
  const clave = (acceso) => `${acceso.tipoSujeto}|${acceso.sujetoId}`

  function alternar(tipoSujeto, sujetoId) {
    const actual = lista.find((acceso) => acceso.tipoSujeto === tipoSujeto && acceso.sujetoId === sujetoId)
    setNuevos(actual
      ? lista.filter((acceso) => clave(acceso) !== `${tipoSujeto}|${sujetoId}`)
      : [...lista, { tipoSujeto, sujetoId, nivel: 'CARGAR' }])
  }

  function cambiarNivel(tipoSujeto, sujetoId, nivel) {
    setNuevos(lista.map((acceso) => (
      acceso.tipoSujeto === tipoSujeto && acceso.sujetoId === sujetoId ? { ...acceso, nivel } : acceso
    )))
  }

  async function guardar() {
    setGuardando(true)
    setError(null)
    try {
      await reemplazarAccesosDeCarpeta(carpeta.id, lista)
      onGuardado()
    } catch (fallo) {
      setError(fallo)
    } finally {
      setGuardando(false)
    }
  }

  const grupos = [
    { titulo: 'Roles', tipo: 'ROL', sujetos: roles },
    { titulo: 'Áreas', tipo: 'AREA', sujetos: areas },
  ]

  return (
    <Modal
      open
      title="Accesos de la carpeta"
      sub={carpeta.ruta}
      onClose={onCerrar}
      ancho="620px"
      footer={[
        <button key="c" className="btn secondary" type="button" onClick={onCerrar}>Cancelar</button>,
        <button key="g" className="btn" type="button" disabled={guardando} onClick={guardar}>
          {guardando ? 'Guardando…' : 'Guardar accesos'}
        </button>,
      ]}
    >
      <div className="stack">
        <Note icono={<IconInfo size={17} />}>
          El área dueña siempre administra. Lo que se concede aquí se hereda a las
          subcarpetas de esta carpeta.
        </Note>
        {actuales.error ? <div className="error-message">{actuales.error}</div> : null}
        {grupos.map((grupo) => (
          <div key={grupo.tipo}>
            <h4 className="k" style={{ marginBottom: 8 }}>{grupo.titulo}</h4>
            <div className="lista-checks">
              {grupo.sujetos.map((sujeto) => {
                const acceso = lista.find((item) => item.tipoSujeto === grupo.tipo && item.sujetoId === sujeto.id)
                return (
                  <div key={sujeto.id} className="row between">
                    <label className="check">
                      <input type="checkbox" checked={Boolean(acceso)} onChange={() => alternar(grupo.tipo, sujeto.id)} />
                      <span>{sujeto.nombre}</span>
                    </label>
                    {acceso ? (
                      <select
                        aria-label={`Nivel de ${sujeto.nombre}`}
                        value={acceso.nivel}
                        onChange={(e) => cambiarNivel(grupo.tipo, sujeto.id, e.target.value)}
                      >
                        <option value="VER">Consultar</option>
                        <option value="CARGAR">Cargar</option>
                        <option value="ADMINISTRAR">Administrar</option>
                      </select>
                    ) : null}
                  </div>
                )
              })}
            </div>
          </div>
        ))}
        {error ? <div className="error-message">{error.message}</div> : null}
      </div>
    </Modal>
  )
}

export default function Expediente() {
  const [parametros] = useSearchParams()
  const arbol = usePeticion(arbolExpediente, [])
  const areas = usePeticion(() => listarAreas({ estado: 'ACTIVO', tamano: 100 }), [])
  const roles = usePeticion(listarRoles, [])
  const { puede } = useSesion()
  const [seleccionada, setSeleccionada] = useState(() => parametros.get('carpeta') ?? '')
  const [modal, setModal] = useState(null)
  const [aviso, setAviso] = useState(null)

  const [revisionAccesos, setRevisionAccesos] = useState(0)
  const [vista, setVista] = useState('Árbol y resumen')
  const raices = arbol.datos ?? []
  const indice = useMemo(() => indexarCarpetas(raices), [raices])
  const carpeta = indice.get(seleccionada) ?? raices[0] ?? null
  const administra = puede('expediente:administrar')
  const puedeAnadirDocumento = (puede('expediente:cargar') || administra) && carpeta?.nivel !== 'VER'

  async function desactivar() {
    setAviso(null)
    try {
      await desactivarCarpeta(carpeta.id)
      setSeleccionada('')
      arbol.recargar()
    } catch (fallo) {
      setAviso(fallo)
    }
  }

  return (
    <>
      <PageHead
        title="Expediente"
        sub={carpeta?.ruta ?? "Archivo por área"}
        actions={[
          administra ? (
            <button key="n" className="btn" type="button" onClick={() => setModal({ tipo: 'carpeta' })}>
              <IconMas size={16} /> Nueva carpeta
            </button>
          ) : null,
        ]}
      />

      {arbol.error ? <div className="error-message">{arbol.error}</div> : null}
      {aviso ? (
        <div className="error-message">
          {aviso.message}
          {aviso.detalles?.length ? (
            <div className="detalles">{aviso.detalles.map((texto) => <span key={texto}>· {texto}</span>)}</div>
          ) : null}
        </div>
      ) : null}

      <nav className="expediente-vistas" aria-label="Vistas del expediente">
        {['Árbol y resumen', 'Radicados', 'Documentos'].map((nombre) => (
          <button key={nombre} type="button" aria-pressed={vista === nombre} onClick={() => setVista(nombre)}>
            {nombre}
          </button>
        ))}
      </nav>
      {vista === 'Árbol y resumen' ? (
        <div className="grid expediente-cabecera mt-16">
          <Card title="Árbol del expediente" icono={<IconCarpeta size={17} />} className="expediente-arbol" tight>
            {arbol.cargando ? <div className="empty">Cargando las carpetas…</div> : null}
            {!arbol.cargando && !raices.length ? (
              <div className="empty">
                No hay carpetas a la vista. {administra ? 'Crea la carpeta raíz de un área para empezar.' : 'Pide acceso al administrador del expediente.'}
              </div>
            ) : null}
            {raices.length ? (
              <ul className="arbol">
                {raices.map((nodo) => (
                  <Rama key={nodo.id} nodo={nodo} nivel={0} seleccionada={carpeta?.id} onSeleccionar={setSeleccionada} />
                ))}
              </ul>
            ) : null}
          </Card>

          {carpeta ? (
            <Card title={carpeta.nombre} sub={carpeta.ruta} className="expediente-carpeta">
                {puedeAnadirDocumento || administra ? (
                <div className="expediente-acciones">
                  {puedeAnadirDocumento ? (
                    <button className="expediente-accion expediente-accion-documento" type="button"
                      onClick={() => setModal({ tipo: 'documento' })}>
                      <span className="expediente-accion-icono"><IconArchivo size={19} /></span>
                      <strong>Añadir documento</strong>
                      <IconMas size={17} />
                    </button>
                  ) : null}
                  {administra ? (
                    <button className="expediente-accion" type="button"
                      onClick={() => setModal({ tipo: 'carpeta', padre: carpeta })}>
                      <span className="expediente-accion-icono"><IconCarpeta size={19} /></span>
                      <strong>Añadir subcarpeta</strong>
                      <IconMas size={17} />
                    </button>
                  ) : null}
                </div>
              ) : null}

              <AccesosCarpeta key={carpeta.id} carpeta={carpeta} revision={revisionAccesos}
                roles={roles.datos ?? []} areas={areas.datos ?? []}
                puedeConsultar={administra || carpeta.nivel === 'ADMINISTRAR'}
                onEditar={administra ? () => setModal({ tipo: 'accesos' }) : undefined} />

              {administra ? (
                <div className="row expediente-gestion">
                  <button className="btn ghost sm" type="button" onClick={() => setModal({ tipo: 'editar', carpeta })}>
                    Renombrar
                  </button>
                  <button className="btn ghost sm danger" type="button" onClick={desactivar}>
                    Desactivar carpeta
                  </button>
                </div>
              ) : null}
            </Card>
          ) : null}
        </div>
      ) : null}

      {carpeta && ['Radicados', 'Documentos'].includes(vista) ? (
        <div className="stack mt-16"><strong>{carpeta.ruta}</strong>
          {vista === 'Radicados' ? <Card title="Radicados archivados" tight>
            {carpeta.radicados.length ? (
              <TablaPaginada key={carpeta.id} filas={carpeta.radicados} etiqueta="radicados de la carpeta">
                {(filas) => (
                  <table className="data">
                    <thead>
                      <tr><th>Radicado</th><th>Asunto</th><th>Estado</th><th style={{ textAlign: 'right' }}>Acciones</th></tr>
                    </thead>
                    <tbody>
                      {filas.map((radicado) => (
                        <tr key={radicado.id}>
                          <td><span className="code">{radicado.codigo}</span></td>
                          <td>{radicado.asunto}</td>
                          <td className="muted">{radicado.estado}</td>
                          <td>
                            <div className="td-actions">
                              <button className="btn ghost sm" type="button" onClick={() => setModal({
                                tipo: 'archivos',
                                id: radicado.id,
                                titulo: `${radicado.codigo} · ${radicado.asunto}`,
                                listar: listarAnexosDeRadicadoArchivado,
                              })}>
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
            ) : <div className="empty">Ningún radicado se ha archivado aquí.</div>}
          </Card> : <Card title="Documentos No radicables" icono={<IconArchivo size={17} />} tight>
            {carpeta.documentos.length ? (
              <TablaPaginada key={carpeta.id} filas={carpeta.documentos} etiqueta="documentos de la carpeta">
                {(filas) => (
                  <table className="data">
                    <thead>
                      <tr><th>Consecutivo</th><th>Título</th><th>Cargado</th><th style={{ textAlign: 'right' }}>Acciones</th></tr>
                    </thead>
                    <tbody>
                      {filas.map((documento) => (
                        <tr key={documento.id}>
                          <td><span className="code">{String(documento.consecutivo).padStart(4, '0')}</span></td>
                          <td>
                            <strong>{documento.titulo}</strong>
                            {documento.descripcion ? <span className="cell-sub">{documento.descripcion}</span> : null}
                          </td>
                          <td className="muted">{formatearFecha(documento.cargadoEn)}</td>
                          <td>
                            <div className="td-actions">
                              <button className="btn ghost sm" type="button" onClick={() => setModal({
                                tipo: 'archivos',
                                id: documento.id,
                                titulo: documento.titulo,
                                listar: listarAnexosDeExpediente,
                              })}>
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
            ) : <div className="empty">Todavía no hay documentos en esta carpeta.</div>}
          </Card>}
        </div>
      ) : null}

      {modal?.tipo === 'carpeta' ? (
        <ModalCarpeta
          padre={modal.padre ?? null}
          areas={areas.datos ?? []}
          onCerrar={() => setModal(null)}
          onCreada={() => { setModal(null); arbol.recargar() }}
        />
      ) : null}

      {modal?.tipo === 'documento' ? (
        <ModalDocumento
          carpeta={carpeta}
          onCerrar={() => setModal(null)}
          onCreado={() => { setModal(null); arbol.recargar() }}
        />
      ) : null}

      {modal?.tipo === 'archivos' ? (
        <ModalArchivos
          key={modal.id}
          titulo={modal.titulo}
          listar={() => modal.listar(modal.id)}
          descargar={descargarAnexo}
          onCerrar={() => setModal(null)}
        />
      ) : null}

      {modal?.tipo === 'accesos' ? (
        <ModalAccesos
          carpeta={carpeta}
          roles={roles.datos ?? []}
          areas={areas.datos ?? []}
          onCerrar={() => setModal(null)}
          onGuardado={() => {
            setModal(null)
            arbol.recargar()
            setRevisionAccesos((revision) => revision + 1)
          }}
        />
      ) : null}

      {modal?.tipo === 'editar' ? (
        <ModalCarpetaEditar
          carpeta={carpeta}
          onCerrar={() => setModal(null)}
          onGuardada={() => { setModal(null); arbol.recargar() }}
        />
      ) : null}
    </>
  )
}

/** HU-031: renombrar o cambiar el tipo de expediente de la carpeta. */
function ModalCarpetaEditar({ carpeta, onCerrar, onGuardada }) {
  const [nombre, setNombre] = useState(carpeta.nombre)
  const [tipoExpediente, setTipoExpediente] = useState(carpeta.tipoExpediente ?? '')
  const [error, setError] = useState(null)
  const [guardando, setGuardando] = useState(false)

  async function guardar(evento) {
    evento.preventDefault()
    setGuardando(true)
    setError(null)
    try {
      await editarCarpeta(carpeta.id, {
        nombre: nombre.trim(),
        tipoExpediente: tipoExpediente.trim() || null,
      })
      onGuardada()
    } catch (fallo) {
      setError(fallo)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      open
      title="Editar carpeta"
      sub={carpeta.ruta}
      onClose={onCerrar}
      footer={[
        <button key="c" className="btn secondary" type="button" onClick={onCerrar}>Cancelar</button>,
        <button key="g" className="btn" type="submit" form="form-carpeta-editar" disabled={guardando || nombre.trim().length < 2}>
          {guardando ? 'Guardando…' : 'Guardar'}
        </button>,
      ]}
    >
      <form id="form-carpeta-editar" className="stack" onSubmit={guardar}>
        <div className="field">
          <label htmlFor="editar-nombre">Nombre <span className="req">*</span></label>
          <input id="editar-nombre" type="text" value={nombre} maxLength={120} onChange={(e) => setNombre(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="editar-tipo">Tipo de expediente</label>
          <input id="editar-tipo" type="text" value={tipoExpediente} maxLength={80} onChange={(e) => setTipoExpediente(e.target.value)} />
        </div>
        {error ? <div className="error-message">{error.message}</div> : null}
      </form>
    </Modal>
  )
}
