import { useState } from 'react'
import { Card, KV, PageHead } from '../components/ui.jsx'
import { useSesion } from '../sesion/SesionProvider.jsx'
import { cambiarClavePropia, editarPerfil } from '../api/autenticacion.js'
import { formatearFechaHora } from '../util/formato.js'
import { IconCandado, IconCheck, IconInfo } from '../components/Icons.jsx'

/**
 * Mi perfil: cada persona edita su propio nombre y cambia su contraseña sin pasar por el
 * administrador. El correo, el área y los roles siguen siendo del administrador: son la
 * identidad y los permisos, no una preferencia.
 */
export default function Perfil() {
  const { sesion, actualizarSesion } = useSesion()

  const [nombre, setNombre] = useState(sesion?.nombre ?? '')
  const [guardandoNombre, setGuardandoNombre] = useState(false)
  const [mensajeNombre, setMensajeNombre] = useState({ tipo: '', texto: '' })

  const [clave, setClave] = useState({ actual: '', nueva: '', repetir: '' })
  const [guardandoClave, setGuardandoClave] = useState(false)
  const [mensajeClave, setMensajeClave] = useState({ tipo: '', texto: '' })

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
          <Card title="Mi cuenta">
            <KV items={[
              { k: 'Correo', v: sesion?.correo ?? '—' },
              { k: 'Área', v: sesion?.area ?? '—' },
              { k: 'Roles', v: sesion?.roles?.join(', ') || 'Sin roles' },
              { k: 'Permisos', v: sesion?.permisos?.length ?? 0 },
              { k: 'Último acceso', v: sesion?.ultimoAcceso ? formatearFechaHora(sesion.ultimoAcceso) : '—' },
            ]} />
          </Card>
        </div>
      </div>
    </>
  )
}
