import { Link } from 'react-router-dom'
import { usePeticion } from '../../api/usePeticion.js'
import { listarBandeja } from '../../api/workflow.js'
import { listarRadicados, bandejaDeCopias } from '../../api/documentos.js'
import { useSesion } from '../../sesion/SesionProvider.jsx'
import { useAtajosDeRuta } from '../../util/atajos.js'
import { formatearFecha } from '../../util/formato.js'
import {
  IconBandeja, IconCarpeta, IconEscudo, IconFlecha, IconPerfil, IconPlantilla, IconRadicado, IconSobre,
} from '../../components/Icons.jsx'
import { AccionConTecla, fechaDeHoy, permitidas } from './comun.jsx'

const RADIO = 52
const CIRCUNFERENCIA = 2 * Math.PI * RADIO

/** Anillo con el reparto de la bandeja: vencidas, sin tomar y en curso. */
function Anillo({ vencidas, sinTomar, enCurso }) {
  const total = vencidas + sinTomar + enCurso
  const tramos = [
    { clave: 'vencidas', valor: vencidas, color: 'var(--rojo)' },
    { clave: 'sinTomar', valor: sinTomar, color: 'var(--ambar, #e0a21b)' },
    { clave: 'enCurso', valor: enCurso, color: 'var(--azul)' },
  ]
  let acumulado = 0
  return (
    <svg viewBox="0 0 140 140" className="pn-anillo-svg" role="img" aria-label={`${total} tareas: ${vencidas} vencidas, ${sinTomar} sin tomar, ${enCurso} en curso`}>
      <circle cx="70" cy="70" r={RADIO} fill="none" stroke="var(--borde)" strokeWidth="14" />
      {total ? tramos.filter((t) => t.valor).map((t) => {
        const largo = (t.valor / total) * CIRCUNFERENCIA
        const trazo = (
          <circle key={t.clave} cx="70" cy="70" r={RADIO} fill="none" stroke={t.color} strokeWidth="14" strokeLinecap="butt"
            strokeDasharray={`${Math.max(largo - 2, 0)} ${CIRCUNFERENCIA}`} strokeDashoffset={-acumulado}
            transform="rotate(-90 70 70)" />
        )
        acumulado += largo
        return trazo
      }) : null}
      <text x="70" y="68" textAnchor="middle" className="pn-anillo-cifra">{total}</text>
      <text x="70" y="88" textAnchor="middle" className="pn-anillo-rotulo">{total === 1 ? 'tarea' : 'tareas'}</text>
    </svg>
  )
}

function plazo(tarea) {
  if (tarea.vencida) return { tono: 'rojo', texto: `Venció ${formatearFecha(tarea.venceEn)}` }
  if (tarea.venceEn) return { tono: 'gris', texto: `Vence ${formatearFecha(tarea.venceEn)}` }
  return { tono: 'gris', texto: 'Sin plazo' }
}

/** Versión del panel para quien trabaja los documentos: su bandeja, radicación y copias. */
export default function PanelOperativo() {
  const { sesion, puede } = useSesion()
  const primerNombre = sesion?.nombre?.split(' ')[0] ?? ''
  const verBandeja = puede('flujo:aprobar')
  const verRadicados = puede('radicados:consultar')

  const bandeja = usePeticion(() => (verBandeja ? listarBandeja({ orden: 'VENCIMIENTO' }) : Promise.resolve(null)), [verBandeja])
  const recientes = usePeticion(() => (verRadicados ? listarRadicados({ pagina: 0, tamanio: 6 }) : Promise.resolve(null)), [verRadicados])
  const copias = usePeticion(() => bandejaDeCopias({ noLeidas: 'true' }), [])

  const tareas = bandeja.datos ?? []
  const vencidas = tareas.filter((t) => t.vencida).length
  const sinTomar = tareas.filter((t) => !t.vencida && t.estado === 'PENDIENTE').length
  const enCurso = tareas.length - vencidas - sinTomar
  const porAtender = tareas.slice(0, 5)
  const sinLeer = (copias.datos ?? []).length

  const acciones = permitidas([
    { tecla: 'R', label: 'Radicar un documento', sub: 'Registrar entrada o salida', to: '/app/radicacion?nuevo=1', permiso: 'radicados:crear', Icono: IconRadicado },
    { tecla: 'B', label: 'Abrir mi bandeja', sub: tareas.length ? `${tareas.length} por atender` : 'Tareas de flujo', to: '/app/bandeja', permiso: 'flujo:aprobar', Icono: IconBandeja },
    { tecla: 'C', label: 'Copias recibidas', sub: copias.error ? 'Consulta no disponible' : copias.cargando ? 'Consultando…' : sinLeer ? `${sinLeer} sin leer` : 'Al día', to: '/app/copias', Icono: IconSobre },
    { tecla: 'E', label: 'Expediente', sub: 'Carpetas y documentos', to: '/app/expediente', permisos: ['expediente:ver', 'expediente:administrar'], Icono: IconCarpeta },
    { tecla: 'P', label: 'Plantillas', sub: 'Generar desde un modelo', to: '/app/plantillas', permisos: ['plantillas:usar', 'plantillas:administrar'], Icono: IconPlantilla },
    { tecla: 'G', label: 'Bitácora', sub: 'Historial de hechos', to: '/app/bitacora', permiso: 'bitacora:consultar', Icono: IconEscudo },
    { tecla: 'M', label: 'Mi perfil', sub: 'Nombre, foto y contraseña', to: '/app/perfil', Icono: IconPerfil },
  ], puede)
  useAtajosDeRuta(acciones)

  return (
    <div className="pn-jornada">
      <header className="pn-saludo">
        <span className="pn-fecha">{fechaDeHoy()}</span>
        <h1>{primerNombre ? `Buen día, ${primerNombre}` : 'Buen día'}</h1>
        <p>{sesion?.area ?? 'Sin área'}</p>
      </header>

      <aside className="pn-dock">
        {verBandeja ? (
          <section className="pn-anillo">
            <Anillo vencidas={vencidas} sinTomar={sinTomar} enCurso={enCurso} />
            <ul className="pn-leyenda">
              <li><i style={{ background: 'var(--rojo)' }} /> {vencidas} vencidas</li>
              <li><i style={{ background: 'var(--ambar, #e0a21b)' }} /> {sinTomar} sin tomar</li>
              <li><i style={{ background: 'var(--azul)' }} /> {enCurso} en curso</li>
            </ul>
          </section>
        ) : null}
        <nav className="pn-teclas" aria-label="Acciones frecuentes">
          {acciones.map((accion) => <AccionConTecla key={accion.tecla} accion={accion} variante="fila" />)}
        </nav>
      </aside>

      <div className="pn-principal">
        {verBandeja ? (
          <section className="pn-por-atender">
            <header>
              <h2>Por atender</h2>
              <Link to="/app/bandeja" className="pn-ver">Toda la bandeja <IconFlecha size={14} /></Link>
            </header>
            {porAtender.length ? (
              <ul>
                {porAtender.map((tarea) => {
                  const p = plazo(tarea)
                  return (
                    <li key={tarea.id}>
                      <Link to="/app/bandeja">
                        <span className="code">{tarea.radicadoCodigo}</span>
                        <span className="pn-tarea-texto">
                          <strong>{tarea.radicadoAsunto}</strong>
                          <small>{tarea.paso?.nombre} · {tarea.flujoNombre}</small>
                        </span>
                        <span className={`badge ${p.tono}`}>{p.texto}</span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="pn-vacio">{bandeja.cargando ? 'Cargando tu bandeja…' : bandeja.error || 'No tienes tareas pendientes.'}</p>
            )}
          </section>
        ) : null}

        {verRadicados ? (
          <section className="pn-recientes">
            <header>
              <h2>Radicados recientes</h2>
              <Link to="/app/radicacion" className="pn-ver">Ver todos <IconFlecha size={14} /></Link>
            </header>
            <div className="pn-carrusel">
              {(recientes.datos?.contenido ?? []).map((radicado) => (
                <Link key={radicado.id} to="/app/radicacion" className="pn-ficha">
                  <span className="code">{radicado.codigo}</span>
                  <strong>{radicado.asunto}</strong>
                  <small>{radicado.remitente} → {radicado.destinatario}</small>
                  <span className="muted small">{formatearFecha(radicado.radicadoEn)}</span>
                </Link>
              ))}
              {!(recientes.datos?.contenido ?? []).length ? (
                <p className="pn-vacio">{recientes.cargando ? 'Cargando radicados…' : recientes.error || 'Aún no hay radicados.'}</p>
              ) : null}
            </div>
          </section>
        ) : null}

        {!verBandeja && !verRadicados ? (
          <p className="pn-vacio">Usa los atajos de la izquierda para ir a lo que tu rol puede hacer.</p>
        ) : null}
      </div>
    </div>
  )
}
