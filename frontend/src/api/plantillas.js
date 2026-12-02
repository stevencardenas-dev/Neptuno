import { BASE_DOCUMENTOS, descargar } from './cliente.js'

/**
 * Plantillas DOCX (HU-035…HU-038): la vista previa descargable.
 *
 * La maqueta se arma en el servidor con el nombre de cada campo como valor de muestra, así
 * se revisa el logo, el encabezado y el pie sin abrir Word ni depender de un radicado.
 * El resto de la API de plantillas y la generación desde un radicado están en documentos.js.
 */
export function descargarVistaPreviaPlantilla(id) {
  return descargar(`/plantillas/${id}/vista-previa/pdf`, {
    base: BASE_DOCUMENTOS,
    metodo: 'POST',
    cuerpo: {},
  })
}
