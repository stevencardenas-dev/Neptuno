/**
 * Iconos SVG en línea. Se dibujan con currentColor para heredar el color del
 * contexto y evitar añadir una librería de iconos al proyecto.
 */
function Svg({ size = 18, children, ...rest }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  )
}

export const IconResumen = (p) => (
  <Svg {...p}><rect x="3" y="3" width="7.5" height="7.5" rx="2.2" /><rect x="13.5" y="3" width="7.5" height="7.5" rx="2.2" /><rect x="3" y="13.5" width="7.5" height="7.5" rx="2.2" /><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2.2" /></Svg>
)
export const IconRadicado = (p) => (
  <Svg {...p}>
    <path d="M9.5 13V6a2.5 2.5 0 0 1 5 0v7" />
    <path d="M7 13h10a3 3 0 0 1 3 3v2H4v-2a3 3 0 0 1 3-3Z" />
    <path d="M6 21h12" />
  </Svg>
)
export const IconPlantilla = (p) => (
  <Svg {...p}>
    <rect x="4" y="3.5" width="16" height="17" rx="2" />
    <path d="M4 9h16m-10 0v11.5M13 13h4m-4 4h4" />
  </Svg>
)
export const IconSobre = (p) => (
  <Svg {...p}>
    <rect x="2.5" y="5.5" width="19" height="13" rx="2" />
    <path d="m3.5 7 8.5 6 8.5-6" />
  </Svg>
)
// Flujo de trabajo: un paso de entrada que se abre en dos caminos.
export const IconFlujo = (p) => (
  <Svg {...p}><rect x="2.6" y="9.2" width="6.4" height="5.6" rx="1.8" /><rect x="15" y="3" width="6.4" height="5.6" rx="1.8" /><rect x="15" y="15.4" width="6.4" height="5.6" rx="1.8" /><path d="M9 12h3.2M12.2 12V5.8h2.8M12.2 12v6.2h2.8" /></Svg>
)
export const IconUsuarios = (p) => (
  <Svg {...p}><circle cx="9" cy="8.5" r="3.3" /><path d="M3.2 20a5.9 5.9 0 0 1 11.6 0" /><path d="M16.4 5.6a3 3 0 0 1 0 5.8M17.6 20a5.6 5.6 0 0 0-2-4.2" /></Svg>
)
export const IconRoles = (p) => (
  <Svg {...p}><path d="M12 3l7 2.8v5.4c0 4.3-2.9 8.1-7 9.6-4.1-1.5-7-5.3-7-9.6V5.8z" /><path d="M9.1 12.2l2 2.1 3.9-4" /></Svg>
)
export const IconConfig = (p) => (
  <Svg {...p}><circle cx="12" cy="12" r="3.1" /><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1V21a2 2 0 1 1-4 0v-.1A1.6 1.6 0 0 0 7.5 19.4a1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0-1.1-2.7H1.7a2 2 0 1 1 0-4h.1A1.6 1.6 0 0 0 3.3 7.5a1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3h.1A1.6 1.6 0 0 0 9.3 1.7V1.7a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 2.7 1.1 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8v.1a1.6 1.6 0 0 0 1.5 1h.1a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z" /></Svg>
)
export const IconMas = (p) => (<Svg {...p}><path d="M12 5v14M5 12h14" /></Svg>)
export const IconSalir = (p) => (
  <Svg {...p}><path d="M15 4h2.5A2.5 2.5 0 0 1 20 6.5v11A2.5 2.5 0 0 1 17.5 20H15" /><path d="M10 8l-4 4 4 4M6 12h9" /></Svg>
)
export const IconCandado = (p) => (
  <Svg {...p}><rect x="4.5" y="10.5" width="15" height="10" rx="2.6" /><path d="M8.2 10.5V7.8a3.8 3.8 0 0 1 7.6 0v2.7" /><path d="M12 14.6v2.2" /></Svg>
)
export const IconArchivo = (p) => (
  <Svg {...p}><path d="M13.5 3H7.5A2.5 2.5 0 0 0 5 5.5v13A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V8.5z" /><path d="M13.5 3v5.5H19" /></Svg>
)
export const IconPapelera = (p) => (
  <Svg {...p}><path d="M4 7h16" /><path d="M9 7V5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5v2" /><path d="M6 7l1 12.5A2 2 0 0 0 9 21.5h6a2 2 0 0 0 2-2L18 7" /><path d="M10 11v6M14 11v6" /></Svg>
)
export const IconReactivar = (p) => (
  <Svg {...p}><path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1" /><path d="M3.5 4.5v4h4" /></Svg>
)
export const IconEditar = (p) => (
  <Svg {...p}><path d="M4 20h4l10-10a2.4 2.4 0 0 0-3.4-3.4L4 16.5z" /><path d="M13.5 7.5l3 3" /></Svg>
)
export const IconEditarDocumento = (p) => (
  <Svg {...p}>
    <path d="M10 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l4 4v3M13 3v4h4" />
    <path d="M11 17.5 18 10.5l3 3-7 7-4 1zM16.5 12l3 3" />
  </Svg>
)
export const IconCheck = (p) => (<Svg {...p}><path d="M5 12.5l4.5 4.5L19 6.5" /></Svg>)
export const IconCerrar = (p) => (<Svg {...p}><path d="M6 6l12 12M18 6L6 18" /></Svg>)
export const IconFiltro = (p) => (<Svg {...p}><path d="M3 5h18l-7 8v5l-4 2v-7z" /></Svg>)
export const IconBuscar = (p) => (<Svg {...p}><circle cx="10.6" cy="10.6" r="6.4" /><path d="m15.4 15.4 4.6 4.6" /></Svg>)
export const IconEscudo = (p) => (
  <Svg {...p}><path d="M12 3l7 2.8v5.4c0 4.3-2.9 8.1-7 9.6-4.1-1.5-7-5.3-7-9.6V5.8z" /></Svg>
)
export const IconGlobo = (p) => (
  <Svg {...p}><circle cx="12" cy="12" r="8.6" /><path d="M3.4 12h17.2" /><path d="M12 3.4c2.3 2.4 3.5 5.4 3.5 8.6S14.3 18.2 12 20.6c-2.3-2.4-3.5-5.4-3.5-8.6S9.7 5.8 12 3.4z" /></Svg>
)
export const IconInfo = (p) => (<Svg {...p}><circle cx="12" cy="12" r="8.6" /><path d="M12 11v5.5" /><path d="M12 8h.01" /></Svg>)
export const IconTridente = (p) => (
  <Svg {...p}>
    <path d="M7 3v6.5" />
    <path d="M17 3v6.5" />
    <path d="M12 2v7.5" />
    <path d="M7 9.5h10" />
    <path d="M12 9.5V18" />
    <path d="M9.6 18l2.4 3 2.4-3" />
  </Svg>
)

/* Ojo abierto y tachado: alternan la visibilidad de la contraseña. */
export const IconOjo = (p) => (
  <Svg {...p}>
    <path d="M2.6 12S6.2 5.8 12 5.8 21.4 12 21.4 12 17.8 18.2 12 18.2 2.6 12 2.6 12Z" />
    <circle cx="12" cy="12" r="3" />
  </Svg>
)
export const IconOjoTachado = (p) => (
  <Svg {...p}>
    <path d="M10.4 6.2A9.4 9.4 0 0 1 12 6c5.8 0 9.4 6 9.4 6a17.6 17.6 0 0 1-2.7 3.4" />
    <path d="M6.6 8.1A17.3 17.3 0 0 0 2.6 12S6.2 18 12 18a9.5 9.5 0 0 0 3.2-.6" />
    <path d="M10 10a2.9 2.9 0 0 0 4 4" />
    <path d="M3.5 3.5l17 17" />
  </Svg>
)

/* Chevron: señala que una fila lleva a otra vista. */
export const IconFlecha = (p) => (<Svg {...p}><path d="M9.5 5.5l7 6.5-7 6.5" /></Svg>)

/* Bandeja de entrada: las tareas de flujo que esperan a una persona. */
export const IconBandeja = (p) => (
  <Svg {...p}>
    <path d="M3.5 13 6.3 5a2 2 0 0 1 1.9-1.4h7.6A2 2 0 0 1 17.7 5l2.8 8" />
    <path d="M3.5 13v5a2.4 2.4 0 0 0 2.4 2.4h12.2A2.4 2.4 0 0 0 20.5 18v-5" />
    <path d="M3.5 13h4.2l1.5 2.4h5.6l1.5-2.4h4.2" />
  </Svg>
)

/* Clip: adjuntar un archivo a un documento. */
export const IconAdjuntar = (p) => (
  <Svg {...p}>
    <path d="M20 11.4 12.6 19a4.6 4.6 0 0 1-6.5-6.5l7.7-7.7a3.1 3.1 0 0 1 4.4 4.4l-7.6 7.6a1.6 1.6 0 0 1-2.2-2.2l6.9-6.9" />
  </Svg>
)

/* Carpeta: el árbol del expediente y sus nodos. */
export const IconCarpeta = (p) => (
  <Svg {...p}>
    <path d="M3.5 7.5A2.5 2.5 0 0 1 6 5h3.4l2 2.4H18a2.5 2.5 0 0 1 2.5 2.5v7.6A2.5 2.5 0 0 1 18 20H6a2.5 2.5 0 0 1-2.5-2.5z" />
  </Svg>
)

/* Flecha hacia abajo sobre una línea: descargar. */
export const IconDescargar = (p) => (
  <Svg {...p}>
    <path d="M12 3.5v11" /><path d="M7.5 10.5 12 15l4.5-4.5" /><path d="M4.5 19.5h15" />
  </Svg>
)

export const IconRetraer = ({ abierto = true, ...p }) => (
  <Svg {...p}><rect x="3.5" y="4" width="17" height="16" rx="2.5" /><path d="M9 4v16" /><path d={abierto ? 'M15.5 9.5L13 12l2.5 2.5' : 'M13 9.5l2.5 2.5-2.5 2.5'} /></Svg>
)
export const IconPerfil = (p) => (
  <Svg {...p}><circle cx="12" cy="8.5" r="3.6" /><path d="M5 20c.8-3.6 3.6-5.4 7-5.4s6.2 1.8 7 5.4" /></Svg>
)

/* Sol y luna rellenos, de trazo grueso: se leen bien a 20 px y cambian con una rotación. */
export const IconSol = (p) => (
  <Svg {...p} fill="currentColor" strokeWidth="1.8">
    <circle cx="12" cy="12" r="4.2" />
    <path fill="none" d="M12 2.8v2.2M12 19v2.2M2.8 12H5M19 12h2.2M5.5 5.5l1.6 1.6M16.9 16.9l1.6 1.6M18.5 5.5l-1.6 1.6M7.1 16.9l-1.6 1.6" />
  </Svg>
)
export const IconLuna = (p) => (
  <Svg {...p} fill="currentColor" strokeWidth="1.4">
    <path d="M20.2 14.6A8.4 8.4 0 0 1 9.4 3.8a8.4 8.4 0 1 0 10.8 10.8z" />
    <path fill="none" d="M17.5 3.5v2.4M16.3 4.7h2.4" />
  </Svg>
)

/* Dos flechas en ciclo: la rueda del botón Actualizar. */
export const IconActualizar = (p) => (
  <Svg {...p} strokeWidth="2">
    <path d="M20 11.5A8 8 0 0 0 5.6 7.2L4 9" />
    <path d="M4 4.5V9h4.5" />
    <path d="M4 12.5a8 8 0 0 0 14.4 4.3L20 15" />
    <path d="M20 19.5V15h-4.5" />
  </Svg>
)
