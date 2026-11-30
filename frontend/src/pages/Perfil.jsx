import { useRef, useState } from 'react'
import { Card, Foto, PageHead } from '../components/ui.jsx'
import { useSesion } from '../sesion/SesionProvider.jsx'
import { cambiarClavePropia, editarPerfil, quitarFoto, subirFoto } from '../api/autenticacion.js'
import { formatearFechaHora } from '../util/formato.js'
import { IconCandado, IconCheck, IconEscudo, IconInfo, IconPapelera, IconUsuarios } from '../components/Icons.jsx'

/**
 * Mi perfil: cada persona edita su propio nombre y cambia su contraseña sin pasar por el
 * administrador. El correo, el área y los roles siguen siendo del administrador: son la
 * identidad y los permisos, no una preferencia.
 */
const TIPOS_FOTO = ['image/jpeg', 'image/png', 'image/webp']
const TAMANO_MAXIMO_FOTO = 2 * 1024 * 1024
const LADO_FOTO = 512

/** Recorta al centro en cuadrado y reduce a 512 px: la foto pesa decenas de KB, no megas. */
async function prepararFoto(archivo) {
  try {
    const imagen = await createImageBitmap(archivo)
    const lado = Math.min(imagen.width, imagen.height)
    const salida = Math.min(lado, LADO_FOTO)
    const lienzo = document.createElement('canvas')
    lienzo.width = salida
    lienzo.height = salida
    const contexto = lienzo.getContext('2d')
    contexto.fillStyle = '#fff' // los PNG con transparencia quedan sobre blanco
    contexto.fillRect(0, 0, salida, salida)
    contexto.drawImage(imagen, (imagen.width - lado) / 2, (imagen.height - lado) / 2, lado, lado, 0, 0, salida, salida)
    const blob = await new Promise((resolver) => lienzo.toBlob(resolver, 'image/jpeg', 0.9))
    return blob ?? archivo
  } catch {
    return archivo // si el navegador no puede decodificarla, el servicio decide
  }
}

export default function Perfil() {
  const { sesion, actualizarSesion } = useSesion()

  const [nombre, setNombre] = useState(sesion?.nombre ?? '')
  const [guardandoNombre, setGuardandoNombre] = useState(false)
  const [mensajeNombre, setMensajeNombre] = useState({ tipo: '', texto: '' })

  const [clave, setClave] = useState({ actual: '', nueva: '', repetir: '' })
  const [guardandoClave, setGuardandoClave] = useState(false)
  const [mensajeClave, setMensajeClave] = useState({ tipo: '', texto: '' })

  const selector = useRef(null)
  const [trabajandoFoto, setTrabajandoFoto] = useState(false)
  const [mensajeFoto, setMensajeFoto] = useState({ tipo: '', texto: '' })

  async function elegirFoto(e) {
    const archivo = e.target.files?.[0]
    e.target.value = '' // permite volver a elegir el mismo archivo
    if (!archivo) return
    setMensajeFoto({ tipo: '', texto: '' })
    if (!TIPOS_FOTO.includes(archivo.type)) {
      setMensajeFoto({ tipo: 'error', texto: 'La foto debe ser una imagen JPEG, PNG o WebP.' })
      return
    }
    if (archivo.size > TAMANO_MAXIMO_FOTO) {
      setMensajeFoto({ tipo: 'error', texto: 'La foto no puede superar los 2 MB.' })
      return
    }
    setTrabajandoFoto(true)
    try {
      actualizarSesion(await subirFoto(await prepararFoto(archivo)))
      setMensajeFoto({ tipo: 'ok', texto: 'Tu foto se actualizó.' })
    } catch (error) {
      setMensajeFoto({ tipo: 'error', texto: error.message })
    } finally {
      setTrabajandoFoto(false)
    }
  }

  async function borrarFoto() {
    setTrabajandoFoto(true)
    setMensajeFoto({ tipo: '', texto: '' })
    try {
      actualizarSesion(await quitarFoto())
      setMensajeFoto({ tipo: 'ok', texto: 'Quitaste tu foto.' })
    } catch (error) {
      setMensajeFoto({ tipo: 'error', texto: error.message })
    } finally {
      setTrabajandoFoto(false)
    }
  }

  const nombreLimpio = nombre.trim()
  const nombreCambio = nombreLimpio !== '' && nombreLimpio !== sesion?.nombre

  async function guardarNombre(e) {
    e.preventDefault()
    if (!nombreCambio) return
    setGuardandoNombre(true)
    setMensajeNombre({ tipo: '', texto: '' })
    try {
      actualizarSesion(await editarPerfil(nombreLimpio))
      setMensajeNombre({ tipo: 'ok', texto: 'Tu nombre se actualizó.' })
    } catch (error) {
      setMensajeNombre({ tipo: 'error', texto: error.message })
    } finally {
      setGuardandoNombre(false)
    }
  }

  async function guardarClave(e) {
    e.preventDefault()
    setMensajeClave({ tipo: '', texto: '' })
    if (clave.nueva !== clave.repetir) {
      setMensajeClave({ tipo: 'error', texto: 'La contraseña nueva y su confirmación no coinciden.' })
      return
    }
    setGuardandoClave(true)
    try {
      await cambiarClavePropia(clave.actual, clave.nueva)
      setClave({ actual: '', nueva: '', repetir: '' })
      setMensajeClave({ tipo: 'ok', texto: 'Contraseña actualizada. Úsala en tu próximo ingreso.' })
    } catch (error) {
      setMensajeClave({ tipo: 'error', texto: error.message })
    } finally {
      setGuardandoClave(false)
    }
  }

  const campoClave = (campo) => ({
    type: 'password',
    value: clave[campo],
    onChange: (e) => setClave((actual) => ({ ...actual, [campo]: e.target.value })),
  })

  return (
    <>
      <PageHead title="Mi perfil" sub="Edita tu nombre y cambia tu contraseña. El correo, el área y los roles los administra el administrador." />

      <div className="grid grid-side">
        <div className="stack">
          <Card title="Mi foto" sub="JPEG, PNG o WebP de hasta 2 MB." icono={<IconUsuarios size={17} />}>
            <div className="perfil-foto">
              <Foto nombre={sesion?.nombre} ruta="/auth/foto" version={sesion?.fotoActualizadaEn} tamano={96} />
              <div className="acciones">
                <input ref={selector} type="file" accept={TIPOS_FOTO.join(',')} hidden onChange={elegirFoto} aria-label="Elegir foto" />
                <button className="btn" type="button" disabled={trabajandoFoto} onClick={() => selector.current?.click()}>
                  {trabajandoFoto ? 'Guardando…' : sesion?.fotoActualizadaEn ? 'Cambiar foto' : 'Subir foto'}
                </button>
                {sesion?.fotoActualizadaEn ? (
                  <button className="btn secondary" type="button" disabled={trabajandoFoto} onClick={borrarFoto}>
                    <IconPapelera size={15} /> Quitar foto
                  </button>
                ) : null}
              </div>
            </div>
            {mensajeFoto.texto ? (
              <div className={`${mensajeFoto.tipo === 'error' ? 'error-message' : 'aviso'} mt-16`} role="status">{mensajeFoto.texto}</div>
            ) : null}
          </Card>

          <Card title="Mi información" icono={<IconInfo size={17} />}>
            <form onSubmit={guardarNombre} className="stack">
              <div className="field">
                <label htmlFor="perfil-nombre">Nombre completo</label>
                <input id="perfil-nombre" type="text" maxLength={120} value={nombre} onChange={(e) => setNombre(e.target.value)} />
              </div>
              {mensajeNombre.texto ? (
                <div className={mensajeNombre.tipo === 'error' ? 'error-message' : 'aviso'} role="status">{mensajeNombre.texto}</div>
              ) : null}
              <div>
                <button className="btn" type="submit" disabled={!nombreCambio || guardandoNombre}>
                  <IconCheck size={16} /> {guardandoNombre ? 'Guardando…' : 'Guardar nombre'}
                </button>
              </div>
            </form>
          </Card>

          <Card title="Cambiar contraseña" sub="Mínimo 10 caracteres." icono={<IconCandado size={17} />}>
            <form onSubmit={guardarClave} className="stack">
              <div className="field">
                <label htmlFor="perfil-clave-actual">Contraseña actual</label>
                <input id="perfil-clave-actual" autoComplete="current-password" required {...campoClave('actual')} />
              </div>
              <div className="field-row">
                <div className="field">
                  <label htmlFor="perfil-clave-nueva">Contraseña nueva</label>
                  <input id="perfil-clave-nueva" autoComplete="new-password" minLength={10} maxLength={72} required {...campoClave('nueva')} />
                </div>
                <div className="field">
                  <label htmlFor="perfil-clave-repetir">Repetir contraseña nueva</label>
                  <input id="perfil-clave-repetir" autoComplete="new-password" minLength={10} maxLength={72} required {...campoClave('repetir')} />
                </div>
              </div>
              {mensajeClave.texto ? (
                <div className={mensajeClave.tipo === 'error' ? 'error-message' : 'aviso'} role="status">{mensajeClave.texto}</div>
              ) : null}
              <div>
                <button className="btn" type="submit" disabled={guardandoClave || !clave.actual || !clave.nueva}>
                  <IconCandado size={16} /> {guardandoClave ? 'Guardando…' : 'Cambiar contraseña'}
                </button>
              </div>
            </form>
          </Card>
        </div>

        <div className="stack">
          <section className="pf-identidad" aria-label="Mi cuenta">
            <div className="pf-cabecera" aria-hidden="true" />
            <div className="pf-foto">
              <Foto nombre={sesion?.nombre} ruta="/auth/foto" version={sesion?.fotoActualizadaEn} tamano={104} />
            </div>
            <h2>{sesion?.nombre}</h2>
            <p className="pf-correo">{sesion?.correo}</p>
            <div className="pf-roles">
              {(sesion?.roles?.length ? sesion.roles : ['Sin rol']).map((rol) => (
                <span key={rol} className="badge azul"><IconEscudo size={12} /> {rol}</span>
              ))}
            </div>
            <dl className="pf-datos">
              <div>
                <dt>Área</dt>
                <dd>{sesion?.area ?? '—'}</dd>
              </div>
              <div>
                <dt>Permisos</dt>
                <dd>{sesion?.permisos?.length ?? 0}</dd>
              </div>
              <div className="ancho">
                <dt>Último acceso</dt>
                <dd>{sesion?.ultimoAcceso ? formatearFechaHora(sesion.ultimoAcceso) : '—'}</dd>
              </div>
            </dl>
          </section>
        </div>
      </div>
    </>
  )
}
