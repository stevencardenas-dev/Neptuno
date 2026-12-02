import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Filtros from '../components/Filtros.jsx'
import CampoPlazo, { leerPlazo } from '../components/CampoPlazo.jsx'
import { useAbrirNuevo } from '../util/atajos.js'
import { Card, KV, Modal, Note, PageHead } from '../components/ui.jsx'
import { usePeticion } from '../api/usePeticion.js'
import { listarSubtipos, arbolExpediente, cargarArchivosDeRadicado, crearRadicado, editarRadicado, listarRadicados, obtenerRadicado } from '../api/documentos.js'
import { AnexosRadicado, TIPOS_DE_ANEXO } from '../components/AnexosRadicado.jsx'
import { CopiasYPlantillas } from '../components/CopiasYPlantillas.jsx'
import { listarAreas, listarEntidades, listarTiposDocumentales } from '../api/catalogos.js'
import { flujosDisponibles, iniciarTramite, tramiteDeRadicado } from '../api/workflow.js'
import { useSesion } from '../sesion/SesionProvider.jsx'
import { indexarCarpetas } from '../util/expediente.js'
import {
  CLASES, ESTADOS_RADICADO, ORIGENES_RADICABLES, etiquetaClase, etiquetaEstadoRadicado,
  etiquetaOrigen, formatearDia, formatearFecha, formatearPlazo, hoyLocal, soloDia,
} from '../util/formato.js'
import {
  IconArchivo, IconBandeja, IconEditar, IconEscudo, IconFiltro, IconFlujo, IconGlobo,
  IconInfo, IconMas, IconOjo, IconPlantilla, IconRadicado,
} from '../components/Icons.jsx'

const TAMANIO = 10

const ASPECTO_OPCION = {
  INTERNO: { tono: 'azul', Icono: IconRadicado },
  EXTERNO: { tono: 'verde', Icono: IconGlobo },
  RECIBIDO: { tono: 'ambar', Icono: IconBandeja },
  ORIGINAL: { tono: 'azul', Icono: IconArchivo },
  COPIA: { tono: 'ambar', Icono: IconPlantilla },
}

function OpcionesRadicado({ nombre, opciones, valor, onChange }) {
  return (
    <div className="radicacion-opciones" role="radiogroup" aria-labelledby={nombre}>
      {opciones.map((opcion) => {
        const { tono, Icono } = ASPECTO_OPCION[opcion.valor]
        return (
          <label key={opcion.valor} className="radicacion-opcion" data-tono={tono}>
            <span className="radicacion-opcion-icono"><Icono size={19} /></span>
            <span>{opcion.etiqueta}</span>
            <input type="radio" name={nombre} value={opcion.valor}
              checked={valor === opcion.valor} onChange={() => onChange(opcion.valor)} />
          </label>
        )
      })}
    </div>
  )
}

/** Color del distintivo y del punto según el estado del radicado. */
const TONO_ESTADO = {
  RADICADO: 'azul',
  EN_TRAMITE: 'ambar',
  FINALIZADO: 'verde',
  ANULADO: 'gris',
}

/** Nombre del registro de catálogo al que apunta un id (los catálogos son pequeños). */
function nombreDe(lista, id, campo = 'nombre') {
  if (!id) return '—'
  return (lista ?? []).find((registro) => registro.id === id)?.[campo] ?? '—'
}

/** Opciones de un selector: solo los activos, más el valor actual aunque se haya desactivado. */
function activos(lista, actual) {
  return (lista ?? []).filter((registro) => registro.estado === 'ACTIVO' || registro.id === actual)
}

function DistintivoEstado({ estado }) {
  const tono = TONO_ESTADO[estado] ?? 'gris'
  return (
    <span className={`badge ${tono}`}>
      <span className={`dot ${tono}`} /> {etiquetaEstadoRadicado(estado)}
    </span>
  )
}

/** Estado del trámite de un radicado y puerta para enviarlo a un flujo (HU-062). */
function TramiteRadicado({ radicadoId, estado, onEnviar }) {
  const { puede } = useSesion()
  const consulta = usePeticion(() => tramiteDeRadicado(radicadoId), [radicadoId])
  const tramite = consulta.datos
  const puedeIniciar = puede('flujo:iniciar') && estado === 'RADICADO'

  return (
    <div className="dato">
      <span className="k">Flujo de trabajo</span>
      {consulta.cargando ? <p className="muted small">Consultando el trámite…</p> : null}
      {!consulta.cargando && consulta.error ? (
        <p className="muted small">No se pudo consultar el trámite del radicado.</p>
      ) : null}
      {tramite ? (
        <div className="stack" style={{ gap: 4 }}>
          <p><strong>{tramite.flujoNombre}</strong> · {tramite.pasoActual.nombre}</p>
          <span className="muted small">
            {tramite.estado === 'EN_CURSO' ? 'En curso' : tramite.estado === 'FINALIZADO' ? 'Finalizado' : 'Cancelado'}
            {' · '}iniciado el {formatearFecha(tramite.iniciadoEn)}
          </span>
          {tramite.venceEn ? (
            <p className="small">
              {tramite.plazoDesde ? (
                <><strong>Plazo</strong> {formatearPlazo(tramite.plazoDesde)} a {formatearPlazo(tramite.venceEn)}</>
              ) : <><strong>Vencimiento</strong> {formatearPlazo(tramite.venceEn)}</>}
            </p>
          ) : null}
        </div>
      ) : (!consulta.cargando ? (
        <p className="muted small">Este radicado todavía no está en un flujo de trabajo.</p>
      ) : null)}
      {puedeIniciar && !consulta.cargando && (!tramite || tramite.estado === 'CANCELADO') ? (
        <div>
          <button className="btn secondary sm" type="button" onClick={onEnviar}>
            <IconFlujo size={15} /> {tramite ? 'Enviar otra vez a un flujo' : 'Enviar a un flujo'}
          </button>
        </div>
      ) : null}
    </div>
  )
}

/** HU-020: detalle del radicado, consultado al abrirlo para no fiarse de la fila. */
function DetalleRadicado({ id, tipos, areas, entidades, carpetas, errorAnexos, onCerrar, onEditar, onEnviarFlujo }) {
  const [revisionAnexos, setRevisionAnexos] = useState(0)
  const consulta = usePeticion(() => obtenerRadicado(id), [id])
  const r = consulta.datos
  const carpeta = carpetas.get(r?.carpetaId)
  const navegar = useNavigate()
  const { puede } = useSesion()
  // HU-046: el historial del documento lo arma ms-audit-infra con los eventos que publica
  // este servicio, así que se consulta en la bitácora y no aquí dentro.
  const puedeVerHistorial = puede('bitacora:consultar')

  return (
    <Modal
      open
      title="Detalle del radicado"
      sub={r ? `Registrado el ${formatearFecha(r.radicadoEn)}` : 'Consultando…'}
      onClose={onCerrar}
      ancho="720px"
      footer={[
        <button key="c" className="btn secondary" type="button" onClick={onCerrar}>Cerrar</button>,
        ...(puedeVerHistorial ? [
          <button
            key="h"
            className="btn secondary"
            type="button"
            onClick={() => navegar(`/app/bitacora?radicado=${id}`)}
          >
            <IconEscudo size={15} /> Ver historial
          </button>,
        ] : []),
        ...(onEditar && r ? [
          <button key="e" className="btn" type="button" onClick={() => onEditar(r)}>
            <IconEditar size={15} /> Editar metadatos
          </button>,
        ] : []),
      ]}
    >
      {consulta.cargando ? <p className="muted small">Consultando el radicado…</p> : null}
      {consulta.error ? <div className="error-message">{consulta.error}</div> : null}

      {r ? (
        <div className="stack">
          <div className="row between">
            <span className="code">{r.codigo}</span>
            <DistintivoEstado estado={r.estado} />
          </div>

          <div className="dato">
            <span className="k">Asunto</span>
            <p>{r.asunto}</p>
          </div>

          <KV items={[
            { k: 'Tipo documental', v: nombreDe(tipos, r.tipoDocumentalId) },
            { k: 'Origen', v: etiquetaOrigen(r.origen) },
            { k: 'Clase', v: etiquetaClase(r.clase) },
            { k: 'Área', v: nombreDe(areas, r.areaId) },
            { k: 'Entidad', v: nombreDe(entidades, r.entidadId, 'razonSocial') },
            { k: 'Remitente', v: r.remitente },
            { k: 'Destinatario', v: r.destinatario },
            ...Object.entries(r.metadatos ?? {}).map(([k, v]) => ({ k, v })),
            { k: 'Fecha del documento', v: formatearDia(r.fechaDocumento) },
            {
              k: 'Expediente',
              v: carpeta ? <Link to={`/app/expediente?carpeta=${carpeta.id}`}>{carpeta.ruta}</Link>
                : r.carpetaId ? 'Archivado en una carpeta' : 'Sin archivar',
            },
          ]} />

          {r.comentarios ? (
            <div className="dato">
              <span className="k">Comentarios</span>
              <p>{r.comentarios}</p>
            </div>
          ) : null}

          {errorAnexos ? <p className="error-message" role="alert">{errorAnexos}</p> : null}
          <AnexosRadicado
            radicadoId={r.id}
            puedeCargar={puede('anexos:cargar')}
            puedeEliminar={puede('anexos:eliminar')}
            revision={revisionAnexos}
          />

          <CopiasYPlantillas
            radicado={r}
            puedeCopiar={puede('radicados:consultar') || puede('expediente:ver')}
            puedeUsarPlantillas={puede('plantillas:usar') || puede('plantillas:administrar')}
            onGenerado={() => setRevisionAnexos((actual) => actual + 1)}
          />

          <TramiteRadicado radicadoId={r.id} estado={r.estado} onEnviar={() => onEnviarFlujo(r)} />
        </div>
      ) : null}
    </Modal>
  )
}

/** HU-017…HU-021, HU-024, HU-039, HU-040: metadatos del radicado. */
function FormularioRadicado({ radicado, tipos, areas, entidades, expediente, carpetas, puedeArchivar, guardando, error, onCerrar, onGuardar }) {
  const esEdicion = Boolean(radicado)
  const [guardarEnExpediente, setGuardarEnExpediente] = useState(true)
  const { puede } = useSesion()
  const puedeRecibido = puede('radicados:radicar-recibido')
  const puedeClase = puede('radicados:clase')

  const [origen, setOrigen] = useState(radicado?.origen ?? 'INTERNO')
  const [clase, setClase] = useState(radicado?.clase ?? 'ORIGINAL')
  const [tipoDocumentalId, setTipoDocumentalId] = useState(radicado?.tipoDocumentalId ?? '')
  // Flujo de trabajo con el que arranca el trámite: solo al radicar, y entre los que
  // atienden el tipo documental elegido. Es opcional.
  const [flujoId, setFlujoId] = useState('')
  const [subtipoDocumentalId, setSubtipoDocumentalId] = useState(radicado?.subtipoDocumentalId ?? '')
  const [metadatos, setMetadatos] = useState(radicado?.metadatos ?? {})
  const subtipos = usePeticion(() => tipoDocumentalId ? listarSubtipos(tipoDocumentalId) : Promise.resolve([]), [tipoDocumentalId])
  const camposSubtipo = subtipos.datos?.find((subtipo) => subtipo.id === subtipoDocumentalId)?.campos ?? []

  function cambiarTipo(valor) {
    setTipoDocumentalId(valor)
    setSubtipoDocumentalId('')
    setMetadatos({})
    setFlujoId('')
  }
  const flujos = usePeticion(
    () => (esEdicion || !tipoDocumentalId ? Promise.resolve([]) : flujosDisponibles(tipoDocumentalId)),
    [esEdicion, tipoDocumentalId],
  )
  const [areaId, setAreaId] = useState(radicado?.areaId ?? '')
  const [entidadId, setEntidadId] = useState(radicado?.entidadId ?? '')
  const [carpetaId, setCarpetaId] = useState(radicado?.carpetaId ?? '')
  // Al radicar, el documento se archiva en /área/flujo/código salvo que se desmarque.
  const [asunto, setAsunto] = useState(radicado?.asunto ?? '')
  const [remitente, setRemitente] = useState(radicado?.remitente ?? '')
  const [destinatario, setDestinatario] = useState(radicado?.destinatario ?? '')
  const [fechaDocumento, setFechaDocumento] = useState(soloDia(radicado?.fechaDocumento) || hoyLocal())
  const [comentarios, setComentarios] = useState(radicado?.comentarios ?? '')

  // HU-018: el tipo documental declara qué orígenes admite; el servicio rechaza el resto.
  const tiposDisponibles = activos(tipos, tipoDocumentalId).filter((tipo) => (tipo.origenes ?? []).includes(origen))
  // HU-024: solo quien tenga el permiso puede radicar documentos Recibido.
  const origenes = ORIGENES_RADICABLES.filter((o) => o.valor !== 'RECIBIDO' || puedeRecibido)
  const destinos = [...carpetas.values()].filter(({ nivel }) => nivel === 'CARGAR' || nivel === 'ADMINISTRAR')
  const carpetaActual = radicado?.carpetaId
  const flujoElegido = (flujos.datos ?? []).find((flujo) => flujo.id === flujoId)
  const destinoFlujo = carpetas.get(flujoElegido?.carpetaDestinoId)
  const archivoAutomatico = Boolean(flujoId || radicado?.archivoPorFlujo)

  function cambiarOrigen(valor) {
    setOrigen(valor)
    // Si el tipo elegido no admite el origen nuevo, se limpia para no enviar una
    // combinación que el servicio va a rechazar.
    const actual = (tipos ?? []).find((tipo) => tipo.id === tipoDocumentalId)
    if (actual && !(actual.origenes ?? []).includes(valor)) {
      cambiarTipo('')
      setFlujoId('')
    }
  }

  function enviar(e) {
    e.preventDefault()
    const plazo = leerPlazo(e.currentTarget)
    if (plazo === null) return
    const datos = {
      tipoDocumentalId,
      subtipoDocumentalId: subtipoDocumentalId || null,
      metadatos,
      areaId: areaId || undefined,
      entidadId: entidadId || null,
      asunto: asunto.trim(),
      remitente: remitente.trim(),
      destinatario: destinatario.trim(),
      fechaDocumento,
      comentarios: comentarios.trim() || null,
    }
    if (puedeArchivar && !archivoAutomatico && carpetaId !== (carpetaActual ?? '')) datos.carpetaId = carpetaId || null
    if (esEdicion) {
      // HU-021: el código y el origen no se editan; la clase solo con su permiso. La
      // versión viaja para que dos ediciones a la vez no se pisen.
      if (puedeClase) datos.clase = clase
      datos.version = radicado.version
    } else {
      datos.guardarEnExpediente = guardarEnExpediente
      datos.origen = origen
      if (flujoId) datos.flujoId = flujoId
      if (plazo) datos.plazo = plazo
    }
    const archivos = esEdicion ? [] : Array.from(e.currentTarget.elements.anexos?.files ?? [])
    onGuardar(datos, archivos)
  }

  return (
    <Modal
      open
      title={esEdicion ? `Editar radicado · ${radicado.codigo}` : 'Nuevo radicado'}
      sub={esEdicion
        ? 'El código y el origen no se editan: son la identidad del documento.'
        : 'El código se asigna al guardar, con la fecha de hoy y un consecutivo del día.'}
      onClose={guardando ? undefined : onCerrar}
      ancho="720px"
      footer={[
        <button key="c" className="btn secondary" type="button" disabled={guardando} onClick={onCerrar}>Cancelar</button>,
        <button key="g" className="btn" type="submit" form="form-radicado" disabled={guardando}>
          {guardando ? 'Guardando…' : (esEdicion ? 'Guardar cambios' : 'Radicar')}
        </button>,
      ]}
    >
      <form id="form-radicado" className="form-form" onSubmit={enviar}>
        <div className="field">
          <label id="radicado-origen">Origen del documento <span className="req">*</span></label>
          {esEdicion ? (
            <p className="muted small">{etiquetaOrigen(radicado.origen)}</p>
          ) : (
            <OpcionesRadicado nombre="radicado-origen" opciones={origenes} valor={origen} onChange={cambiarOrigen} />
          )}
        </div>

        {esEdicion ? (
          <div className="field">
            <label id="radicado-clase">Clase del documento</label>
            {puedeClase ? (
              <OpcionesRadicado nombre="radicado-clase" opciones={CLASES} valor={clase} onChange={setClase} />
            ) : (
              <p className="muted small">{etiquetaClase(radicado.clase)}</p>
            )}
          </div>
        ) : null}

        <div className="field-row">
          <div className="field">
            <label htmlFor="radicado-tipo">Tipo documental <span className="req">*</span></label>
            <select id="radicado-tipo" value={tipoDocumentalId} onChange={(e) => { cambiarTipo(e.target.value) }}>
              <option value="">Selecciona el tipo…</option>
              {tiposDisponibles.map((tipo) => (
                <option key={tipo.id} value={tipo.id}>{tipo.nombre}</option>
              ))}
            </select>
            {!tiposDisponibles.length ? (
              <span className="hint">Ningún tipo documental activo admite documentos de origen {etiquetaOrigen(origen).toLowerCase()}.</span>
            ) : null}
          </div>
          <div className="field">
            <label htmlFor="radicado-area">Área</label>
            <select id="radicado-area" value={areaId} onChange={(e) => setAreaId(e.target.value)}>
              <option value="">La de mi usuario</option>
              {activos(areas, areaId).map((area) => (
                <option key={area.id} value={area.id}>{area.nombre}</option>
              ))}
            </select>
          </div>
        </div>

        {tipoDocumentalId ? (
          <div className="stack">
            <div className="field">
              <label htmlFor="radicado-subtipo">Subtipo documental</label>
              <select id="radicado-subtipo" value={subtipoDocumentalId} required={!esEdicion || Boolean(radicado?.subtipoDocumentalId)}
                disabled={subtipos.cargando || Boolean(subtipos.error)} onChange={(e) => { setSubtipoDocumentalId(e.target.value); setMetadatos({}) }}>
                <option value="">Selecciona el subtipo…</option>
                {(subtipos.datos ?? []).map((subtipo) => <option value={subtipo.id} key={subtipo.id}>{subtipo.nombre}</option>)}
              </select>
              {subtipos.error ? <span role="alert" className="error-message">{subtipos.error}</span> : null}
            </div>
            <div className="grid two">
              {camposSubtipo.map((campo) => (
                <label className="field" key={campo.clave}>{campo.etiqueta}
                  <input type={campo.tipo === 'numero' ? 'number' : campo.tipo === 'fecha' ? 'date' : 'text'}
                    min={campo.tipo === 'numero' ? '0.01' : undefined} step={campo.tipo === 'numero' ? 'any' : undefined}
                    maxLength={2000} required={campo.obligatorio} value={metadatos[campo.clave] ?? ''}
                    onChange={(e) => setMetadatos((actuales) => ({ ...actuales, [campo.clave]: e.target.value }))} />
                </label>
              ))}
            </div>
          </div>
        ) : null}

        {!esEdicion && tipoDocumentalId ? (
          <div className="field">
            <label htmlFor="radicado-flujo">Flujo de trabajo</label>
            <select
              id="radicado-flujo"
              value={flujoId}
              disabled={flujos.cargando || !(flujos.datos ?? []).length}
              onChange={(e) => setFlujoId(e.target.value)}
            >
              <option value="">Elegir más tarde</option>
              {(flujos.datos ?? []).map((flujo) => (
                <option key={flujo.id} value={flujo.id} >
                  {flujo.nombre}
                </option>
              ))}
            </select>
            <span className="hint">
              {flujos.cargando
                ? 'Consultando los flujos que atienden este tipo documental…'
                : flujos.error
                  ? 'No se pudieron consultar los flujos; podrás enviarlo a uno más tarde desde el detalle del radicado.'
                  : !(flujos.datos ?? []).length
                    ? 'Ningún flujo activo atiende este tipo documental. Podrás enviarlo a uno más tarde, cuando exista.'
                    : 'Con un flujo, el documento arranca su trámite en el primer paso. Si lo dejas para más tarde, podrás enviarlo desde el detalle del radicado.'}
            </span>
          </div>
        ) : null}

        {!esEdicion && flujoElegido ? <CampoPlazo /> : null}

        <div className="field">
          <label htmlFor="radicado-asunto">Asunto <span className="req">*</span></label>
          <input
            id="radicado-asunto"
            type="text"
            maxLength={300}
            value={asunto}
            onChange={(e) => setAsunto(e.target.value)}
            placeholder="Ej. Solicitud de certificado de residencia"
          />
        </div>

        <div className="field-row">
          <div className="field">
            <label htmlFor="radicado-remitente">Remitente <span className="req">*</span></label>
            <input
              id="radicado-remitente"
              type="text"
              maxLength={160}
              value={remitente}
              onChange={(e) => setRemitente(e.target.value)}
              placeholder="Quién envía el documento"
            />
          </div>
          <div className="field">
            <label htmlFor="radicado-destinatario">Destinatario <span className="req">*</span></label>
            <input
              id="radicado-destinatario"
              type="text"
              maxLength={160}
              value={destinatario}
              onChange={(e) => setDestinatario(e.target.value)}
              placeholder="A quién va dirigido"
            />
          </div>
        </div>

        <div className="field-row">
          <div className="field">
            <label htmlFor="radicado-fecha">Fecha del documento <span className="req">*</span></label>
            <input
              id="radicado-fecha"
              type="date"
              max={hoyLocal()}
              value={fechaDocumento}
              onChange={(e) => setFechaDocumento(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="radicado-entidad">Entidad</label>
            <select id="radicado-entidad" value={entidadId} onChange={(e) => setEntidadId(e.target.value)}>
              <option value="">Sin entidad</option>
              {activos(entidades, entidadId).map((entidad) => (
                <option key={entidad.id} value={entidad.id}>{entidad.razonSocial}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="field">
          <label htmlFor="radicado-comentarios">Comentarios</label>
          <textarea
            id="radicado-comentarios"
            rows="3"
            maxLength={2000}
            value={comentarios}
            onChange={(e) => setComentarios(e.target.value)}
            placeholder="Notas internas sobre el documento (opcional)"
          />
        </div>

        {!esEdicion && puede('anexos:cargar') ? (
          <div className="field">
            <label htmlFor="radicado-anexos">Adjuntar archivos</label>
            <input id="radicado-anexos" name="anexos" type="file" accept={TIPOS_DE_ANEXO} multiple disabled={guardando} />
            <span className="hint">Opcional. PDF, PNG, JPG, DOCX o XLSX. Máximo 10 MB por archivo.</span>
          </div>
        ) : null}

        {!esEdicion ? (
          <div className="field">
            <label className="check"><input type="checkbox" checked={guardarEnExpediente} onChange={(e) => setGuardarEnExpediente(e.target.checked)} />Guardar en el expediente</label>
            {guardarEnExpediente && <small>{areas.find((a) => a.id === areaId)?.nombre ?? 'Mi área'} / {flujoElegido?.nombre ?? 'Sin flujo'} / Código del radicado</small>}
          </div>
        ) : archivoAutomatico ? (
          <div className="field">
            <span className="k">Carpeta del expediente</span>
            <p className="muted small">
              {destinoFlujo?.ruta ?? carpetas.get(carpetaActual)?.ruta ?? 'Destino configurado en el flujo'}
            </p>
          </div>
        ) : puedeArchivar ? (
          <div className="field">
            <label htmlFor="radicado-carpeta">Carpeta del expediente</label>
            <select id="radicado-carpeta" value={carpetaId}
              onChange={(e) => setCarpetaId(e.target.value)}
              disabled={expediente.cargando || Boolean(expediente.error)}>
              <option value="">Sin archivar</option>
              {carpetaActual && !destinos.some(({ id }) => id === carpetaActual) ? (
                <option value={carpetaActual}>{carpetas.get(carpetaActual)?.ruta ?? 'Carpeta actual'}</option>
              ) : null}
              {destinos.map(({ id, ruta }) => <option key={id} value={id}>{ruta}</option>)}
            </select>
            <span className="hint">{expediente.cargando ? 'Consultando carpetas…'
              : expediente.error || (destinos.length ? 'Opcional. El radicado aparecerá en la carpeta elegida.'
                : 'La sesión no tiene una carpeta disponible para archivar.')}</span>
          </div>
        ) : null}

        {error ? (
          <div className="error-message">
            {error.message}
            {error.detalles?.length ? (
              <div className="detalles">
                {error.detalles.map((detalle) => <span key={detalle}>· {detalle}</span>)}
              </div>
            ) : null}
          </div>
        ) : null}
      </form>
    </Modal>
  )
}

/**
 * HU-062: elegir el flujo al que se envía un radicado ya registrado. Solo se ofrecen los
 * flujos activos que atienden el tipo documental del radicado.
 */
function ModalEnviarFlujo({ radicado, carpetas, onCerrar, onEnviar }) {
  const [flujoId, setFlujoId] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState(null)
  const flujos = usePeticion(() => flujosDisponibles(radicado.tipoDocumentalId), [radicado.tipoDocumentalId])
  const disponibles = flujos.datos ?? []
  const flujoElegido = disponibles.find((flujo) => flujo.id === flujoId)
  const destino = carpetas.get(flujoElegido?.carpetaDestinoId)

  async function enviar(evento) {
    evento.preventDefault()
    if (!flujoElegido) return
    const plazo = leerPlazo(evento.currentTarget)
    if (plazo === null) return
    setEnviando(true)
    setError(null)
    try {
      await onEnviar(flujoId, plazo)
      onCerrar()
    } catch (fallo) {
      setError(fallo)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Modal
      open
      title="Enviar a un flujo de trabajo"
      sub={`${radicado.codigo} · ${radicado.asunto}`}
      onClose={onCerrar}
      ancho="560px"
      footer={[
        <button key="c" className="btn secondary" type="button" onClick={onCerrar}>Cancelar</button>,
        <button key="e" className="btn" type="submit" form="form-flujo-destino" disabled={!flujoElegido || enviando}>
          {enviando ? 'Enviando…' : 'Enviar al flujo'}
        </button>,
      ]}
    >
      <form id="form-flujo-destino" className="stack" onSubmit={enviar}>
        <div className="field">
          <label htmlFor="flujo-destino">Flujo publicado <span className="req">*</span></label>
          <select id="flujo-destino" value={flujoId} onChange={(e) => setFlujoId(e.target.value)}>
            <option value="">Selecciona el flujo…</option>
            {disponibles.map((flujo) => (
              <option key={flujo.id} value={flujo.id} >
                {flujo.nombre}
              </option>
            ))}
          </select>
          {flujos.cargando ? (
            <span className="hint">Consultando los flujos disponibles…</span>
          ) : flujos.error ? (
            <span className="hint">No se pudieron consultar los flujos disponibles.</span>
          ) : !disponibles.length ? (
            <span className="hint">Ningún flujo activo atiende el tipo documental de este radicado. Vincúlalo desde «Flujos».</span>
          ) : (
            <span className="hint">
              {destino ? `Carpeta del expediente: ${destino.ruta}` : 'El radicado se archivará en la carpeta configurada en el flujo.'}
            </span>
          )}
        </div>

        {flujoElegido ? <CampoPlazo /> : null}

        {error ? (
          <div className="error-message">
            {error.message}
            {error.detalles?.length ? (
              <div className="detalles">
                {error.detalles.map((detalle) => <span key={detalle}>· {detalle}</span>)}
              </div>
            ) : null}
          </div>
        ) : null}
      </form>
    </Modal>
  )
}

export default function Radicacion() {
  const { puede } = useSesion()
  const [pagina, setPagina] = useState(0)
  const [fCodigo, setFCodigo] = useState('')
  const [fTexto, setFTexto] = useState('')
  const [fOrigen, setFOrigen] = useState('')
  const [fTipo, setFTipo] = useState('')
  const [fEstado, setFEstado] = useState('')
  const [detalle, setDetalle] = useState(null)
  const [modal, setModal] = useState(null)
  const [guardando, setGuardando] = useState(false)
  const [errorAccion, setErrorAccion] = useState(null)
  const [errorAnexos, setErrorAnexos] = useState('')
  const [aviso, setAviso] = useState('')
  const [enviandoAFlujo, setEnviandoAFlujo] = useState(null)

  const radicados = usePeticion(() => listarRadicados({
    codigo: fCodigo, q: fTexto, origen: fOrigen, tipoDocumentalId: fTipo, estado: fEstado,
    pagina, tamanio: TAMANIO,
  }), [fCodigo, fTexto, fOrigen, fTipo, fEstado, pagina])

  // Los catálogos se piden completos: la lista necesita el nombre de un tipo o de un
  // área aunque después se hayan desactivado, y los selectores filtran por estado.
  const tipos = usePeticion(() => listarTiposDocumentales(), [])
  const areas = usePeticion(() => listarAreas(), [])
  const entidades = usePeticion(() => listarEntidades(), [])
  const administraExpediente = puede('expediente:administrar')
  const verExpediente = puede('expediente:ver') || administraExpediente
  const puedeArchivar = verExpediente && (puede('expediente:cargar') || administraExpediente)
  const consultarCarpetas = verExpediente && Boolean(detalle || enviandoAFlujo || (modal && (puedeArchivar || modal.modo === 'crear' || modal.radicado?.archivoPorFlujo)))
  const expediente = usePeticion(() => consultarCarpetas ? arbolExpediente() : Promise.resolve(null), [consultarCarpetas])
  const carpetas = useMemo(() => indexarCarpetas(expediente.datos ?? []), [expediente.datos])

  const lista = radicados.datos?.contenido ?? []
  const total = radicados.datos?.total ?? 0
  const totalPaginas = Math.max(1, Math.ceil(total / TAMANIO))


  const puedeCrear = puede('radicados:crear')
  useAbrirNuevo(puedeCrear && Boolean(tipos.datos && areas.datos), () => { setErrorAccion(null); setModal({ modo: 'crear' }) })
  const puedeEditar = puede('radicados:editar')

  function filtrar(accion) {
    accion()
    setPagina(0)
  }

  async function guardar(datos, archivos) {
    setGuardando(true)
    setErrorAccion(null)
    try {
      if (modal?.modo === 'editar') {
        await editarRadicado(modal.radicado.id, datos)
        if (datos.carpetaId !== undefined) setDetalle(modal.radicado.id)
      } else {
        const radicado = await crearRadicado(datos)
        setAviso(radicado.advertencia ?? '')
        if (archivos.length) {
          try {
            await cargarArchivosDeRadicado(radicado.id, archivos)
          } catch (fallo) {
            setErrorAnexos(`El radicado se guardó. Vuelve a adjuntar los archivos desde este detalle. ${fallo.message}`)
          }
        }
        if (radicado.carpetaId) expediente.recargar()
        setDetalle(radicado.id)
      }
      setModal(null)
      radicados.recargar()
    } catch (fallo) {
      setErrorAccion(fallo)
    } finally {
      setGuardando(false)
    }
  }

  /** HU-062: enviar un radicado existente al paso inicial del flujo elegido. */
  async function enviarAFlujo(radicadoId, flujoId, plazo) {
    await iniciarTramite({ radicadoId, flujoId, plazo })
    expediente.recargar()
    radicados.recargar()
    setDetalle(radicadoId)
  }

  return (
    <>
      {aviso ? <div className="error-message" role="alert">{aviso}</div> : null}
      <PageHead
        title="Radicación"
        sub="Registra los documentos que entran y salen de la entidad con su código de radicado, y consulta los ya registrados."
        actions={puedeCrear ? [
          <button
            key="n"
            className="btn"
            type="button"
            disabled={!tipos.datos || !areas.datos}
            onClick={() => { setErrorAccion(null); setModal({ modo: 'crear' }) }}
          >
            <IconMas size={16} /> Nuevo radicado
          </button>,
        ] : []}
      />

      <Filtros
        activos={[
          fCodigo && { clave: 'codigo', etiqueta: 'Código', valor: fCodigo },
          fTipo && { clave: 'tipo', etiqueta: 'Tipo', valor: (tipos.datos ?? []).find((tipo) => String(tipo.id) === String(fTipo))?.nombre ?? '…' },
          fOrigen && { clave: 'origen', etiqueta: 'Origen', valor: ORIGENES_RADICABLES.find((o) => o.valor === fOrigen)?.etiqueta ?? fOrigen },
          fEstado && { clave: 'estado', etiqueta: 'Estado', valor: ESTADOS_RADICADO.find((e) => e.valor === fEstado)?.etiqueta ?? fEstado },
        ].filter(Boolean)}
        onQuitar={(clave) => filtrar(() => ({ codigo: setFCodigo, tipo: setFTipo, origen: setFOrigen, estado: setFEstado })[clave](''))}
        onLimpiar={() => filtrar(() => { setFCodigo(''); setFTipo(''); setFOrigen(''); setFEstado('') })}
        buscador={(
          <input
            type="search"
            aria-label="Buscar por asunto, remitente o destinatario"
            placeholder="Buscar por asunto, remitente…"
            value={fTexto}
            onChange={(e) => filtrar(() => setFTexto(e.target.value))}
          />
        )}
        resumen={<span className="badge azul"><IconFiltro size={13} /> {lista.length} de {total}</span>}
      >
        <div className="field">
          <label>Código de radicado</label>
          <input type="search" placeholder="Código" value={fCodigo} onChange={(e) => filtrar(() => setFCodigo(e.target.value))} />
        </div>
        <div className="field">
          <label>Tipo documental</label>
          <select value={fTipo} onChange={(e) => filtrar(() => setFTipo(e.target.value))}>
            <option value="">Todos los tipos</option>
            {(tipos.datos ?? []).map((tipo) => <option key={tipo.id} value={tipo.id}>{tipo.nombre}</option>)}
          </select>
        </div>
        <div className="field">
          <label>Origen</label>
          <select value={fOrigen} onChange={(e) => filtrar(() => setFOrigen(e.target.value))}>
            <option value="">Todos los orígenes</option>
            {ORIGENES_RADICABLES.map((o) => <option key={o.valor} value={o.valor}>{o.etiqueta}</option>)}
          </select>
        </div>
        <div className="field">
          <label>Estado</label>
          <select value={fEstado} onChange={(e) => filtrar(() => setFEstado(e.target.value))}>
            <option value="">Todos los estados</option>
            {ESTADOS_RADICADO.map((estado) => <option key={estado.valor} value={estado.valor}>{estado.etiqueta}</option>)}
          </select>
        </div>
      </Filtros>

      {errorAccion ? <div className="error-message mt-16">{errorAccion.message}</div> : null}

      <Card className="mt-16" tight>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Radicado</th>
                <th>Asunto</th>
                <th>Tipo documental</th>
                <th>Origen</th>
                <th>Estado</th>
                <th>Radicado el</th>
                <th style={{ textAlign: 'right' }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((radicado) => (
                <tr key={radicado.id} onClick={() => setDetalle(radicado.id)}>
                  <td>
                    <span className="code">{radicado.codigo}</span>
                    <span className="cell-sub">
                      {etiquetaClase(radicado.clase)}
                    </span>
                  </td>
                  <td>
                    <strong>{radicado.asunto}</strong>
                    <span className="cell-sub">{radicado.remitente} → {radicado.destinatario}</span>
                  </td>
                  <td>{nombreDe(tipos.datos, radicado.tipoDocumentalId)}</td>
                  <td><span className="badge blanco">{etiquetaOrigen(radicado.origen)}</span></td>
                  <td><DistintivoEstado estado={radicado.estado} /></td>
                  <td className="muted">{formatearFecha(radicado.radicadoEn)}</td>
                  <td>
                    <div className="td-actions" onClick={(e) => e.stopPropagation()}>
                      <button
                        className="btn ghost sm"
                        type="button"
                        title="Ver detalle"
                        onClick={() => setDetalle(radicado.id)}
                      >
                        <IconOjo size={15} />
                      </button>
                      {puedeEditar ? (
                        <button
                          className="btn ghost sm"
                          type="button"
                          title="Editar metadatos"
                          onClick={() => { setErrorAccion(null); setModal({ modo: 'editar', radicado }) }}
                        >
                          <IconEditar size={15} />
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {!lista.length ? (
            <div className="empty">
              {radicados.cargando ? 'Cargando radicados…' : radicados.error || 'Ningún radicado coincide con los filtros.'}
            </div>
          ) : null}
        </div>
      </Card>

      <div className="row between mt-16">
        <span className="muted small">
          Página {pagina + 1} de {totalPaginas} · {total} {total === 1 ? 'radicado' : 'radicados'}
        </span>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn secondary sm" type="button" disabled={pagina === 0} onClick={() => setPagina((p) => Math.max(0, p - 1))}>Anterior</button>
          <button className="btn secondary sm" type="button" disabled={pagina + 1 >= totalPaginas} onClick={() => setPagina((p) => p + 1)}>Siguiente</button>
        </div>
      </div>

      <div className="mt-16">
        <Note icono={<IconInfo size={17} />}>
          El código de radicado se asigna al guardar y no cambia después: la fecha (AAAAMMDD),
          el dígito del origen y el consecutivo del día. El origen tampoco se edita, porque
          identifica de dónde llegó el documento.
        </Note>
      </div>

      {detalle ? (
        <DetalleRadicado
          id={detalle}
          tipos={tipos.datos}
          areas={areas.datos}
          entidades={entidades.datos}
          carpetas={carpetas}
          errorAnexos={errorAnexos}
          onCerrar={() => { setDetalle(null); setErrorAnexos('') }}
          onEditar={puedeEditar ? (radicado) => {
            setDetalle(null)
            setErrorAnexos('')
            setModal({ modo: 'editar', radicado })
          } : null}
          onEnviarFlujo={(radicado) => {
            setDetalle(null)
            setErrorAnexos('')
            setEnviandoAFlujo(radicado)
          }}
        />
      ) : null}

      {modal ? (
        <FormularioRadicado
          radicado={modal.modo === 'editar' ? modal.radicado : null}
          tipos={tipos.datos}
          areas={areas.datos}
          entidades={entidades.datos}
          expediente={expediente}
          carpetas={carpetas}
          puedeArchivar={puedeArchivar}
          guardando={guardando}
          error={errorAccion}
          onCerrar={() => { setModal(null); setErrorAccion(null) }}
          onGuardar={guardar}
        />
      ) : null}

      {enviandoAFlujo ? (
        <ModalEnviarFlujo
          radicado={enviandoAFlujo}
          carpetas={carpetas}
          onCerrar={() => setEnviandoAFlujo(null)}
          onEnviar={(flujoId, plazo) => enviarAFlujo(enviandoAFlujo.id, flujoId, plazo)}
        />
      ) : null}
    </>
  )
}
