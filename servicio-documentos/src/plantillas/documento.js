import JSZip from 'jszip';

/**
 * Render de plantillas DOCX y generación del PDF (HU-035, HU-037, HU-038).
 *
 * Un DOCX es un ZIP con XML adentro. Se reemplazan los marcadores `{{variable}}` en el
 * cuerpo, los encabezados y los pies, y se vuelve a comprimir. Word suele partir un
 * marcador en varios fragmentos (`{{`, `asunto`, `}}` en runs distintos), así que además
 * del reemplazo directo se contempla el marcador partido por etiquetas.
 *
 * Los PDF de plantillas se convierten con LibreOffice desde el DOCX renderizado.
 * La extracción de texto se usa para la consulta paginada en pantalla.
 */

const XML_ARCHIVOS = /^word\/(document|header\d*|footer\d*)\.xml$/;

const escaparXml = (texto) => String(texto)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;');

const desescaparXml = (texto) => String(texto)
  .replaceAll('&lt;', '<')
  .replaceAll('&gt;', '>')
  .replaceAll('&quot;', '"')
  .replaceAll('&apos;', "'")
  .replaceAll('&amp;', '&');

/** Marcadores del documento, sin llaves y sin etiquetas XML intercaladas. */
export function marcadoresDe(xml) {
  const encontrados = new Set();
  const patron = /\{\{([\s\S]{0,200}?)\}\}/g;
  let coincidencia;
  while ((coincidencia = patron.exec(xml)) !== null) {
    const etiqueta = coincidencia[1].replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
    if (etiqueta) encontrados.add(etiqueta);
  }
  return [...encontrados].sort((a, b) => a.localeCompare(b));
}

/** Aplica los valores a un XML. Deja el marcador intacto si no hay valor. */
export function renderizarXml(xml, valores) {
  return xml.replace(/\{\{([\s\S]{0,200}?)\}\}/g, (completo, interior) => {
    const etiqueta = interior.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
    const valor = Object.hasOwn(valores, etiqueta) ? valores[etiqueta] : null;
    if (valor === undefined || valor === null) return completo;
    return escaparXml(valor).replace(/[\r\n]+/g, ' ');
  });
}

/** Abre el DOCX, reemplaza los marcadores de todas las partes y devuelve el ZIP nuevo. */
export async function renderizarDocx(contenido, valores) {
  const zip = await JSZip.loadAsync(contenido);
  const partes = Object.keys(zip.files).filter((nombre) => XML_ARCHIVOS.test(nombre));
  await Promise.all(partes.map(async (nombre) => {
    const xml = await zip.file(nombre).async('string');
    zip.file(nombre, renderizarXml(xml, valores));
  }));
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

/** Marcadores que contiene la plantilla, leídos de su DOCX. */
export async function marcadoresDeDocx(contenido) {
  const zip = await JSZip.loadAsync(contenido);
  const partes = Object.keys(zip.files).filter((nombre) => XML_ARCHIVOS.test(nombre));
  const todos = new Set();
  for (const nombre of partes) {
    for (const marcador of marcadoresDe(await zip.file(nombre).async('string'))) todos.add(marcador);
  }
  return [...todos].sort((a, b) => a.localeCompare(b));
}

/** Texto legible del DOCX renderizado (párrafos y celdas), base del PDF. */
export async function textoDeDocx(contenido, valores = {}) {
  const zip = await JSZip.loadAsync(contenido);
  const xml = await zip.file('word/document.xml').async('string');
  const texto = renderizarXml(xml, valores)
    .replace(/<w:tab[^>]*\/>/g, '\t')
    .replace(/<w:br[^>]*\/>/g, '\n')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<\/w:tc>/g, '\t')
    .replace(/<[^>]+>/g, '');
  return desescaparXml(texto).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** Ajusta el texto a líneas de un ancho aproximado, respetando los saltos. */
function lineasDe(texto, ancho = 92) {
  const lineas = [];
  for (const parrafo of String(texto ?? '').split('\n')) {
    if (!parrafo.trim()) {
      lineas.push('');
      continue;
    }
    let restante = parrafo;
    while (restante.length > ancho) {
      let corte = restante.lastIndexOf(' ', ancho);
      if (corte <= 0) corte = ancho;
      lineas.push(restante.slice(0, corte));
      restante = restante.slice(corte).trimStart();
    }
    lineas.push(restante);
  }
  return lineas;
}

export function paginasDeTexto(texto) {
  const porPagina = 48;
  const lineas = lineasDe(texto);
  const paginas = [];
  for (let i = 0; i < Math.max(1, lineas.length); i += porPagina) {
    paginas.push(lineas.slice(i, i + porPagina));
  }
  return paginas;
}
