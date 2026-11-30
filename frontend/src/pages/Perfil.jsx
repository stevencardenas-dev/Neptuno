import { useRef, useState } from 'react'
import RecortarFoto from '../components/RecortarFoto.jsx'
import { Card, Foto, PageHead, PanelLateral } from '../components/ui.jsx'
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

export default function Perfil() {
  const { sesion, actualizarSesion } = useSesion()

  const [nombre, setNombre] = useState(sesion?.nombre ?? '')
  const [guardandoNombre, setGuardandoNombre] = useState(false)
  const [mensajeNombre, setMensajeNombre] = useState({ tipo: '', texto: '' })

  const [clave, setClave] = useState({ actual: '', nueva: '', repetir: '' })
  const [guardandoClave, setGuardandoClave] = useState(false)
  const [mensajeClave, setMensajeClave] = useState({ tipo: '', texto: '' })
  const [panelClave, setPanelClave] = useState(false)

  function abrirClave() {
    setClave({ actual: '', nueva: '', repetir: '' })
    setMensajeClave({ tipo: '', texto: '' })
    setPanelClave(true)
  }

  const selector = useRef(null)
  const [trabajandoFoto, setTrabajandoFoto] = useState(false)
  const [archivoFoto, setArchivoFoto] = useState(null)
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
    setArchivoFoto(archivo) // se abre el encuadre; la subida ocurre al guardarlo
  }

  async function guardarFoto(blob) {
    actualizarSesion(await subirFoto(blob))
    setArchivoFoto(null)
    setMensajeFoto({ tipo: 'ok', texto: 'Tu foto se actualizó.' })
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
      setPanelClave(false)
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

          <Card title="Contraseña" sub="Cámbiala cuando creas que dejó de ser segura." icono={<IconCandado size={17} />}>
            <button className="btn secondary" type="button" onClick={abrirClave}>
              <IconCandado size={15} /> Cambiar contraseña
            </button>
            {mensajeClave.tipo === 'ok' ? <div className="aviso mt-16" role="status">{mensajeClave.texto}</div> : null}
          </Card>

          <PanelLateral
            open={panelClave}
            title="Cambiar contraseña"
            sub="Mínimo 10 caracteres."
            icono={<IconCandado size={17} />}
            onClose={() => setPanelClave(false)}
            formulario="form-clave"
            textoEnviar="Cambiar contraseña"
            enviando={guardandoClave}
            deshabilitarEnvio={!clave.actual || !clave.nueva || !clave.repetir}
          >
            <form id="form-clave" onSubmit={guardarClave} className="stack">
              <div className="field">
                <label htmlFor="perfil-clave-actual">Contraseña actual</label>
                <input id="perfil-clave-actual" autoComplete="current-password" required {...campoClave('actual')} />
              </div>
              <div className="field">
                <label htmlFor="perfil-clave-nueva">Contraseña nueva</label>
                <input id="perfil-clave-nueva" autoComplete="new-password" minLength={10} maxLength={72} required {...campoClave('nueva')} />
              </div>
              <div className="field">
                <label htmlFor="perfil-clave-repetir">Repetir contraseña nueva</label>
                <input id="perfil-clave-repetir" autoComplete="new-password" minLength={10} maxLength={72} required {...campoClave('repetir')} />
              </div>
              {mensajeClave.tipo === 'error' ? <div className="error-message" role="alert">{mensajeClave.texto}</div> : null}
            </form>
          </PanelLateral>
        </div>

        <div className="stack perfil-lateral">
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
      {archivoFoto ? <RecortarFoto archivo={archivoFoto} onCancelar={() => setArchivoFoto(null)} onGuardar={guardarFoto} /> : null}
    </>
  )
}
