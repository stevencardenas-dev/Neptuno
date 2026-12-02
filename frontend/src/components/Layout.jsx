import { useEffect, useMemo, useRef, useState } from 'react'
import { alternarTema, temaActual } from '../util/tema.js'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useSesion } from '../sesion/SesionProvider.jsx'
import { Foto } from './ui.jsx'
import {
  IconBandeja, IconBuscar, IconCarpeta, IconConfig, IconEscudo, IconFlujo, IconLuna, IconPerfil,
  IconPlantilla, IconRadicado, IconResumen, IconRetraer, IconRoles, IconSalir, IconSobre, IconSol, IconTridente, IconUsuarios,
} from './Icons.jsx'

// Cada vista con `permiso` solo se ofrece si la sesión trae ese permiso (HU-013).
const grupos = [
  {
    titulo: 'Inicio',
    enlaces: [
      { to: '/app', end: true, label: 'Panel', Icono: IconResumen },
    ],
  },
  {
    titulo: 'Radicación',
    enlaces: [
      { to: '/app/radicacion', label: 'Radicados', Icono: IconRadicado, permiso: 'radicados:consultar' },
      { to: '/app/expediente', label: 'Expediente', Icono: IconCarpeta, permisos: ['expediente:ver', 'expediente:administrar'] },
      { to: '/app/plantillas', label: 'Plantillas', Icono: IconPlantilla, permisos: ['plantillas:usar', 'plantillas:administrar'] },
      { to: '/app/copias', label: 'Copias recibidas', Icono: IconSobre },
    ],
  },
  {
    titulo: 'Flujo de trabajo',
    enlaces: [
      { to: '/app/bandeja', label: 'Bandeja', Icono: IconBandeja, permiso: 'flujo:aprobar' },
      { to: '/app/flujos', label: 'Flujos', Icono: IconFlujo, permiso: 'flujos:administrar' },
      { to: '/app/grupos', label: 'Grupos', Icono: IconUsuarios, permisos: ['flujo:aprobar', 'flujos:administrar'] },
    ],
  },
  {
    titulo: 'Auditoría',
    enlaces: [
      { to: '/app/bitacora', label: 'Bitácora', Icono: IconEscudo, permiso: 'bitacora:consultar' },
      { to: '/app/operacion', label: 'Operación', Icono: IconConfig, permisos: ['respaldos:administrar', 'rendimiento:consultar'] },
    ],
  },
  {
    titulo: 'Administración',
    enlaces: [
      { to: '/app/usuarios', label: 'Usuarios', Icono: IconUsuarios, permiso: 'usuarios:consultar' },
      { to: '/app/roles', label: 'Roles y permisos', Icono: IconRoles, permiso: 'roles:consultar' },
      { to: '/app/configuracion', label: 'Parámetros', Icono: IconConfig, permiso: 'catalogos:consultar' },
    ],
  },
]

// Sección a la que pertenece cada ruta. La barra superior solo ubica al usuario y
// coincide con los grupos del menú; el título de la página lo pone el cuerpo de la
// vista, para no decir lo mismo dos veces en 60 px de alto.
const secciones = {
  '/app': 'Inicio',
  '/app/radicacion': 'Radicación',
  '/app/expediente': 'Radicación',
  '/app/plantillas': 'Radicación',
  '/app/copias': 'Radicación',
  '/app/flujos': 'Flujo de trabajo',
  '/app/bandeja': 'Flujo de trabajo',
  '/app/grupos': 'Flujo de trabajo',
  '/app/bitacora': 'Auditoría',
  '/app/operacion': 'Auditoría',
  '/app/perfil': 'Mi perfil',
  '/app/usuarios': 'Administración',
  '/app/roles': 'Administración',
  '/app/configuracion': 'Administración',
}

function IconoDe({ destino }) {
  const Icono = destino.Icono
  return <Icono size={18} />
}

function Layout() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { sesion, cerrar, puede } = useSesion()
  const [tema, setTema] = useState(temaActual)
  const [retraido, setRetraido] = useState(() => {
    try { return window.localStorage.getItem('neptuno.menu-retraido') === '1' } catch { return false }
  })
  const alternarMenu = () => setRetraido((actual) => {
    try { window.localStorage.setItem('neptuno.menu-retraido', actual ? '0' : '1') } catch { /* sin almacenamiento */ }
    return !actual
  })
  const seccion = Object.entries(secciones)
    .filter(([ruta]) => pathname === ruta || pathname.startsWith(`${ruta}/`))
    .sort(([uno], [otro]) => otro.length - uno.length)[0]?.[1] ?? 'Gestión documental'

  const permitido = (enlace) => (enlace.permisos ?? (enlace.permiso ? [enlace.permiso] : [])).some((codigo) => puede(codigo)) || (!enlace.permiso && !enlace.permisos)
  const visibles = grupos
    .map((grupo) => ({ ...grupo, enlaces: grupo.enlaces.filter(permitido) }))
    .filter((grupo) => grupo.enlaces.length)

  // Un solo tope de Tab en el menú: la opción activa. Entre opciones se mueve con las
  // flechas (Inicio y Fin saltan a los extremos), así Tab lleva directo al contenido.
  const menu = useRef(null)
  const rutas = [...visibles.flatMap((g) => g.enlaces), { to: '/app/perfil' }]
  const rutaActiva = rutas
    .filter((r) => (r.end ? pathname === r.to : pathname === r.to || pathname.startsWith(`${r.to}/`)))
    .sort((a, b) => b.to.length - a.to.length)[0]?.to ?? rutas[0].to
  const alTeclearMenu = (evento) => {
    const teclas = ['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'Home', 'End']
    if (!teclas.includes(evento.key)) return
    const items = [...menu.current.querySelectorAll('[data-nav]')]
    const i = items.indexOf(document.activeElement)
    if (i === -1) return
    evento.preventDefault()
    const siguiente = evento.key === 'Home' ? 0
      : evento.key === 'End' ? items.length - 1
        : evento.key === 'ArrowDown' || evento.key === 'ArrowRight' ? (i + 1) % items.length
          : (i - 1 + items.length) % items.length
    items[siguiente].focus()
  }
  const propsNav = (to) => ({ 'data-nav': true, tabIndex: to === rutaActiva ? 0 : -1 })

  // Paleta de órdenes: encontrar una vista sin recorrer el menú. Es especialmente útil
  // en un sistema con más de una decena de pantallas y en pantallas pequeñas.
  const [paletaAbierta, setPaletaAbierta] = useState(false)
  const [consulta, setConsulta] = useState('')
  const [indice, setIndice] = useState(0)
  const entrada = useRef(null)
  const destinos = useMemo(
    () => visibles.flatMap((g) => g.enlaces.map((enlace) => ({ ...enlace, seccion: g.titulo }))),
    [visibles],
  )
  const filtrados = destinos.filter((destino) =>
    `${destino.seccion} ${destino.label}`.toLocaleLowerCase('es').includes(consulta.toLocaleLowerCase('es')))

  // Ctrl + B retrae o expande el menú lateral.
  useEffect(() => {
    const alPresionar = (evento) => {
      if ((evento.ctrlKey || evento.metaKey) && !evento.altKey && evento.key.toLowerCase() === 'b') {
        evento.preventDefault()
        alternarMenu()
      }
    }
    window.addEventListener('keydown', alPresionar)
    return () => window.removeEventListener('keydown', alPresionar)
  }, [])

  useEffect(() => {
    const alPresionar = (evento) => {
      if ((evento.ctrlKey || evento.metaKey || evento.altKey) && evento.key.toLowerCase() === 'k') {
        evento.preventDefault()
        setConsulta('')
        setIndice(0)
        setPaletaAbierta((abierta) => !abierta)
      }
    }
    window.addEventListener('keydown', alPresionar)
    return () => window.removeEventListener('keydown', alPresionar)
  }, [])

  useEffect(() => {
    if (paletaAbierta) requestAnimationFrame(() => entrada.current?.focus())
  }, [paletaAbierta])

  useEffect(() => setIndice(0), [consulta])

  function irA(destino) {
    setPaletaAbierta(false)
    navigate(destino.to)
  }

  async function salir() {
    await cerrar()
    navigate('/login', { replace: true })
  }

  return (
    <div className={`app${retraido ? ' menu-retraido' : ''}`}>
      <a className="skip-link" href="#contenido-principal">Saltar al contenido principal</a>
      <aside className="sidebar" aria-label="Navegación principal" ref={menu} onKeyDown={alTeclearMenu}>
        <Link className="sidebar-brand" to="/app" tabIndex={-1}>
          <span className="brand-mark" aria-hidden="true">
            <IconTridente size={20} />
          </span>
          <span className="brand-text">
            <strong>Neptuno</strong>
            <small>Gestión Documental</small>
          </span>
        </Link>

        {visibles.map((g) => (
          <div key={g.titulo}>
            <div className="sidebar-section">{g.titulo}</div>
            <nav className="sidebar-nav">
              {g.enlaces.map(({ to, end, label, Icono }) => (
                <NavLink key={to} to={to} end={end} title={retraido ? label : undefined} {...propsNav(to)}>
                  <Icono size={18} />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
          </div>
        ))}

        <div className="sidebar-pie">
          <NavLink to="/app/perfil" className="sidebar-enlace-pie" title={retraido ? 'Mi perfil' : undefined} {...propsNav('/app/perfil')}>
            {sesion?.fotoActualizadaEn
              ? <Foto nombre={sesion.nombre} ruta="/auth/foto" version={sesion.fotoActualizadaEn} tamano={22} />
              : <IconPerfil size={18} />}
            <span className="sidebar-etiqueta">Mi perfil</span>
          </NavLink>
          <button className="sidebar-salir" type="button" onClick={salir} title={retraido ? 'Cerrar sesión' : undefined} data-nav tabIndex={-1}>
            <IconSalir size={18} />
            <span>Cerrar sesión</span>
          </button>
          <button className="sidebar-retraer" type="button" onClick={alternarMenu} tabIndex={-1} aria-keyshortcuts="Control+B"
            title={retraido ? 'Expandir menú (Ctrl+B)' : 'Retraer menú (Ctrl+B)'}
            aria-label={retraido ? 'Expandir menú' : 'Retraer menú'}>
            <IconRetraer size={18} abierto={!retraido} />
            <span>Retraer</span>
            <kbd>Ctrl B</kbd>
          </button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="crumb">{seccion}</div>
          <div className="topbar-actions">
            <button type="button" className="paleta-disparador" onClick={() => { setConsulta(''); setIndice(0); setPaletaAbierta(true) }}
              aria-label="Buscar una sección" title="Buscar una sección (Ctrl+K)">
              <IconBuscar size={16} />
              <span>Buscar</span>
              <kbd>Ctrl K</kbd>
            </button>
            <button type="button" className="tema-toggle" onClick={(e) => setTema(alternarTema(e.currentTarget))}
              title={tema === 'oscuro' ? 'Cambiar a modo día' : 'Cambiar a modo noche'}
              aria-label={tema === 'oscuro' ? 'Cambiar a modo día' : 'Cambiar a modo noche'}>
              <span className="tema-icono sol"><IconSol size={19} /></span>
              <span className="tema-icono luna"><IconLuna size={19} /></span>
            </button>
            <span className="badge gris" title={`Permisos vigentes: ${sesion?.permisos?.length ?? 0}`}>
              <IconEscudo size={13} /> {sesion?.rolPrincipal ?? 'Sin rol'}
            </span>
            <img className="logo-cliente" src="/logo-la-mejor.png" alt="La Mejor" />
          </div>
        </header>

        <main className="content" id="contenido-principal">
          <Outlet />
        </main>
      </div>

      {paletaAbierta ? (
        <div className="paleta-backdrop" role="dialog" aria-modal="true" aria-label="Ir a una sección"
          onClick={() => setPaletaAbierta(false)}>
          <div className="paleta" onClick={(evento) => evento.stopPropagation()}>
            <div className="paleta-campo">
              <IconBuscar size={19} />
              <input ref={entrada} type="search" value={consulta} placeholder="Ir a radicación, bandeja, bitácora…"
                aria-label="Buscar una sección"
                onChange={(evento) => setConsulta(evento.target.value)}
                onKeyDown={(evento) => {
                  if (evento.key === 'ArrowDown') {
                    evento.preventDefault()
                    setIndice((actual) => Math.min(actual + 1, filtrados.length - 1))
                  } else if (evento.key === 'ArrowUp') {
                    evento.preventDefault()
                    setIndice((actual) => Math.max(actual - 1, 0))
                  } else if (evento.key === 'Enter' && filtrados[indice]) {
                    evento.preventDefault()
                    irA(filtrados[indice])
                  } else if (evento.key === 'Escape') {
                    setPaletaAbierta(false)
                  }
                }} />
              <kbd>Esc</kbd>
            </div>
            <div className="paleta-resultados" role="listbox" aria-label="Secciones disponibles">
              {filtrados.length ? filtrados.map((destino, posicion) => (
                <button key={destino.to} type="button" role="option" aria-selected={posicion === indice}
                  className={`paleta-opcion${posicion === indice ? ' activa' : ''}`}
                  onMouseEnter={() => setIndice(posicion)} onClick={() => irA(destino)}>
                  <IconoDe destino={destino} />
                  <span><strong>{destino.label}</strong><small>{destino.seccion}</small></span>
                </button>
              )) : (
                <p className="paleta-vacia">No hay secciones que coincidan con «{consulta}».</p>
              )}
            </div>
            <div className="paleta-pie">
              <span><kbd>↑</kbd><kbd>↓</kbd> para elegir</span>
              <span><kbd>↵</kbd> para abrir</span>
              <span>{filtrados.length} secciones</span>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

export default Layout
