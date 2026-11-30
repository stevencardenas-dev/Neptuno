import PanelAdmin from './panel/PanelAdmin.jsx'
import PanelOperativo from './panel/PanelOperativo.jsx'
import { useSesion } from '../sesion/SesionProvider.jsx'

/**
 * Dos versiones del panel según lo que la persona hace: quien administra accesos (usuarios o
 * roles) ve el centro de control; el resto, su jornada de trabajo con documentos. La decisión
 * sale de los permisos de la sesión, no del nombre del rol, para que un rol nuevo caiga en
 * la versión que le corresponde.
 */
export default function Panel() {
  const { puede } = useSesion()
  const administra = puede('usuarios:consultar') || puede('roles:consultar')
  return administra ? <PanelAdmin /> : <PanelOperativo />
}
