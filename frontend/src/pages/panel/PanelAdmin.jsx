import { Link } from 'react-router-dom'
import { Card, KV } from '../../components/ui.jsx'
import { usePeticion } from '../../api/usePeticion.js'
import { listarUsuarios } from '../../api/usuarios.js'
import { listarRoles } from '../../api/roles.js'
import { listarAreas, listarEntidades, listarTiposDocumentales } from '../../api/catalogos.js'
import { listarBitacora, verificarCadena } from '../../api/auditoria.js'
import { useSesion } from '../../sesion/SesionProvider.jsx'
import { useAtajosDeRuta } from '../../util/atajos.js'
import { etiquetaAccion } from '../../util/bitacora.js'
import { formatearFechaHora } from '../../util/formato.js'
import { IconArchivo, IconConfig, IconEscudo, IconFlecha, IconFlujo, IconInfo, IconRoles, IconUsuarios } from '../../components/Icons.jsx'
import { AccionConTecla, fechaDeHoy, permitidas, usarMetrica, valorMetrica } from './comun.jsx'

const ACCIONES = [
  { tecla: 'U', label: 'Nuevo usuario', to: '/app/usuarios?nuevo=1', permiso: 'usuarios:crear', Icono: IconUsuarios },
  { tecla: 'R', label: 'Nuevo rol', to: '/app/roles?nuevo=1', permiso: 'roles:crear', Icono: IconRoles },
  { tecla: 'F', label: 'Flujos', to: '/app/flujos', permiso: 'flujos:administrar', Icono: IconFlujo },
  { tecla: 'B', label: 'Bitácora', to: '/app/bitacora', permiso: 'bitacora:consultar', Icono: IconEscudo },
  { tecla: 'O', label: 'Respaldos y rendimiento', to: '/app/operacion', permisos: ['respaldos:administrar', 'rendimiento:consultar'], Icono: IconConfig },
  { tecla: 'P', label: 'Parámetros', to: '/app/configuracion', permiso: 'catalogos:consultar', Icono: IconArchivo },
]

/**
 * Mancha roja que se mueve sola por la banda, como una lámpara de plasma: gotas que viajan
 * cada una a su ritmo, se funden al cruzarse y se separan en fragmentos. La fusión sale de un
 * filtro SVG que "pega" los bordes (desenfoque + contraste del canal alfa). Es decoración:
 * no se anuncia y se queda quieta si la persona pidió reducir el movimiento.
 */
function Plasma() {
  return (
    <>
      <svg width="0" height="0" aria-hidden="true" focusable="false" style={{ position: 'absolute' }}>
        <defs>
          <filter id="pn-goo" x="-10%" y="-30%" width="120%" height="160%" colorInterpolationFilters="sRGB">
            <feGaussianBlur in="SourceGraphic" stdDeviation="11" result="difuso" />
            <feColorMatrix in="difuso" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 24 -10" />
          </filter>
        </defs>
      </svg>
      <div className="pn-plasma" aria-hidden="true">
        <div className="pn-grupo g1">
          <i className="pn-gota" style={{ '--d': '170px' }} />
          <i className="pn-gota sat s1" style={{ '--d': '64px' }} />
          <i className="pn-gota sat s2" style={{ '--d': '44px' }} />
        </div>
        <div className="pn-grupo g2">
          <i className="pn-gota" style={{ '--d': '120px' }} />
          <i className="pn-gota sat s3" style={{ '--d': '52px' }} />
        </div>
        <div className="pn-grupo g3">
          <i className="pn-gota" style={{ '--d': '84px' }} />
          <i className="pn-gota sat s4" style={{ '--d': '38px' }} />
        </div>
      </div>
    </>
  )
}

/** Versión del panel para quien administra el sistema: control de accesos, parámetros y auditoría. */
export default function PanelAdmin() {
  const { sesion, puede } = useSesion()
  const primerNombre = sesion?.nombre?.split(' ')[0] ?? ''
  const acciones = permitidas(ACCIONES, puede)
  useAtajosDeRuta(acciones)

  const usuarios = usarMetrica(puede('usuarios:consultar'), () => listarUsuarios({ estado: 'ACTIVO', tamano: 1 }), (p) => p.total)
  const roles = usarMetrica(puede('roles:consultar'), listarRoles, (l) => l.length)
  const catalogos = puede('catalogos:consultar')
  const areas = usarMetrica(catalogos, () => listarAreas({ soloActivas: true }), (l) => l.length)
  const tipos = usarMetrica(catalogos, () => listarTiposDocumentales({ soloActivos: true }), (l) => l.length)
  const entidades = usarMetrica(catalogos, () => listarEntidades({ soloActivas: true }), (l) => l.length)

  const verBitacora = puede('bitacora:consultar')
  const actividad = usePeticion(() => (verBitacora ? listarBitacora({ pagina: 0, tamanio: 8 }) : Promise.resolve(null)), [verBitacora])
  const cadena = usePeticion(() => (verBitacora ? verificarCadena() : Promise.resolve(null)), [verBitacora])
  const eventos = actividad.datos?.contenido ?? []
  const integra = cadena.datos?.integra

  const catalogo = [
    { clave: 'roles', label: 'Roles definidos', m: roles, to: '/app/roles' },
    { clave: 'areas', label: 'Áreas activas', m: areas, to: '/app/configuracion' },
    { clave: 'tipos', label: 'Tipos documentales', m: tipos, to: '/app/configuracion' },
    { clave: 'entidades', label: 'Entidades activas', m: entidades, to: '/app/configuracion' },
  ].filter(({ m }) => m.visible)

  return (
    <>
      <section className="pn-hero">
        <Plasma />
        <div className="pn-hero-texto">
          <span className="pn-fecha">{fechaDeHoy()}</span>
          <h1>{primerNombre ? `Buen día, ${primerNombre}` : 'Buen día'}</h1>
          <p>Así está el sistema hoy.</p>
          {verBitacora && cadena.datos ? (
            <span className={`pn-sello ${integra ? 'ok' : 'alerta'}`}>
              <IconEscudo size={14} /> {integra ? 'Bitácora íntegra' : 'Bitácora con alteraciones'}
            </span>
          ) : null}
        </div>
        {usuarios.visible ? (
          <Link to="/app/usuarios" className="pn-hero-cifra">
            <strong>{valorMetrica(usuarios)}</strong>
            <span>usuarios activos</span>
          </Link>
        ) : null}
      </section>

      {acciones.length ? (
        <nav className="pn-acciones" aria-label="Acciones frecuentes">
          <span className="pn-etiqueta">Atajos</span>
          {acciones.map((accion) => <AccionConTecla key={accion.tecla} accion={accion} />)}
        </nav>
      ) : null}

      <div className="pn-dos">
        {verBitacora ? (
          <section className="pn-linea">
            <header>
              <h2>Actividad reciente</h2>
              <Link to="/app/bitacora" className="pn-ver">Ver bitácora <IconFlecha size={14} /></Link>
            </header>
            {eventos.length ? (
              <ol>
                {eventos.map((evento) => (
                  <li key={evento.secuencia}>
                    <span className="pn-punto" aria-hidden="true" />
                    <div>
                      <strong>{etiquetaAccion(evento.tipoEvento)}</strong>
                      <small>{evento.actorCorreo ?? 'El sistema'} · {formatearFechaHora(evento.ocurridoEn)}</small>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="muted small">{actividad.cargando ? 'Cargando actividad…' : 'Todavía no hay actividad registrada.'}</p>
            )}
          </section>
        ) : null}

        <div className="stack">
          {catalogo.length ? (
            <section className="pn-resumen">
              <h2>El sistema en cifras</h2>
              <ul>
                {catalogo.map(({ clave, label, m, to }) => (
                  <li key={clave}>
                    <Link to={to}><span>{label}</span><strong>{valorMetrica(m)}</strong></Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <Card title="Sesión activa" sub={sesion?.correo} icono={<IconInfo size={17} />}>
            {sesion ? (
              <KV items={[
                { k: 'Área', v: sesion.area ?? '—' },
                ...(sesion.roles?.length > 1 ? [{ k: 'Roles', v: sesion.roles.join(', ') }] : []),
                { k: 'Permisos', v: sesion.permisos?.length ?? 0 },
                { k: 'Inicio de sesión', v: formatearFechaHora(sesion.ultimoAcceso) },
              ]} />
            ) : null}
          </Card>
        </div>
      </div>
    </>
  )
}
