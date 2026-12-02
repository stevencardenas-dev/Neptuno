import assert from 'node:assert/strict';
import { test } from 'node:test';
import JSZip from 'jszip';
import { crearServicioPlantillas } from '../src/plantillas/servicio.js';
import { marcadoresDe, marcadoresDeDocx, renderizarDocx, renderizarXml, textoDeDocx } from '../src/plantillas/documento.js';
import { validarDocx } from '../src/plantillas/modelo.js';

// HU-035…HU-038: una plantilla DOCX es un ZIP con marcadores; al generar se reemplazan
// con los datos del radicado y se producen DOCX y PDF que quedan como anexos.

const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const PLANTILLA = uuid(1);
const RADICADO = uuid(2);
const ACTOR = { id: uuid(3), correo: 'ana@neptuno.gov.co', token: 'token' };
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

async function docx(documentXml) {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
    <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  </Types>`);
  zip.file('_rels/.rels', `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
    <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  </Relationships>`);
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${documentXml}</w:body>
</w:document>`);
  return zip.generateAsync({ type: 'nodebuffer' });
}

test('los marcadores se detectan aunque Word los parta en varios runs', async () => {
  const xml = `<w:p><w:r><w:t>{{</w:t></w:r><w:r><w:t>asunto</w:t></w:r><w:r><w:t>}}</w:t></w:r>` +
    `<w:r><w:t> y {{folios}}</w:t></w:r></w:p>`;
  assert.deepEqual(marcadoresDe(xml), ['asunto', 'folios']);
  assert.deepEqual(await marcadoresDeDocx(await docx(xml)), ['asunto', 'folios']);
});

test('el render reemplaza el marcador entero y el partido, y escapa el XML', async () => {
  const xml = `<w:p><w:r><w:t>{{asunto}}</w:t></w:r><w:r><w:t>{{</w:t></w:r><w:r><w:t>folios</w:t></w:r><w:r><w:t>}}</w:t></w:r></w:p>`;
  const salida = renderizarXml(xml, { asunto: 'Acta & anexos <1>', folios: 3 });
  assert.match(salida, /Acta &amp; anexos &lt;1&gt;/);
  assert.match(salida, />3</);
  assert.doesNotMatch(salida, /\{\{/);
});

test('la vista previa del catálogo pagina, conserva marcadores y no necesita un radicado', async () => {
  const xml = '<w:p><w:r><w:t>{{asunto}} de {{remitente}}</w:t></w:r></w:p>'
    + Array.from({ length: 58 }, (_, i) => `<w:p><w:r><w:t>Línea ${i + 1}</w:t></w:r></w:p>`).join('');
  const servicio = crearServicioPlantillas({
    repo: {
      obtener: async () => ({
        objetoClave: 'plantilla.docx',
        variables: [{ etiqueta: 'asunto' }, { etiqueta: 'remitente' }],
      }),
    },
    almacen: { leer: async () => docx(xml) },
  });

  const { paginas } = await servicio.previsualizarCatalogo(PLANTILLA, { datos: { asunto: 'Acta $&' } });

  assert.equal(paginas.length, 2);
  assert.match(paginas[0], /^Acta \$& de {{remitente}}/);
  assert.match(paginas[1], /Línea 58/);
});

test('un marcador sin valor se conserva para que se note', () => {
  const salida = renderizarXml('<w:t>{{asunto}}</w:t>', {});
  assert.match(salida, /\{\{asunto\}\}/);
});

test('el DOCX renderizado sigue siendo un ZIP y conserva el texto', async () => {
  const original = await docx('<w:p><w:r><w:t>{{asunto}}</w:t></w:r></w:p>');
  const salida = await renderizarDocx(original, { asunto: 'Contrato de suministro' });
  assert.equal(salida.subarray(0, 2).toString(), 'PK');
  assert.equal(await textoDeDocx(salida), 'Contrato de suministro');
});


test('solo se aceptan DOCX con su tipo declarado', () => {
  assert.equal(validarDocx({ nombre: 'acta.docx', tipoMime: DOCX_MIME, contenido: Buffer.from('x') }).nombreOriginal, 'acta.docx');
  assert.throws(() => validarDocx({ nombre: 'acta.pdf', tipoMime: DOCX_MIME, contenido: Buffer.from('x') }), /\.docx/);
  assert.throws(() => validarDocx({ nombre: 'acta.docx', tipoMime: 'application/pdf', contenido: Buffer.from('x') }), /no corresponde/);
});

const TIPO = uuid(5);

function escenario({ fallaRegistro = false, tipoDocumentalIds = [TIPO], variables = [{ etiqueta: 'asunto', campoOrigen: 'asunto', obligatoria: true }], origenes = ['INTERNO'], datosRadicado = {} } = {}) {
  const plantilla = {
    id: PLANTILLA, nombre: 'Acta', version: 1, estado: 'ACTIVA', objetoClave: 'plantillas/acta.docx',
    variables, origenes, tipoDocumentalIds,
  };
  const radicado = {
    id: RADICADO, codigo: '20261028010001', origen: 'INTERNO', clase: 'ORIGINAL',
    tipoDocumentalId: TIPO, asunto: 'Solicitud de compra', remitente: 'Ana', destinatario: 'Compras', folios: 2,
    fechaDocumento: '2026-10-28', comentarios: null, ...datosRadicado,
  };
  const generados = [];
  const convertidos = [];
  const anexosGuardados = [];
  const repo = {
    obtener: async (id) => (id === PLANTILLA ? plantilla : null),
    radicado: async (id) => (id === RADICADO ? radicado : null),
    crearGenerado: async (datos) => {
      if (fallaRegistro) throw new Error('No se pudo registrar la generación');
      generados.push(datos);
      return { id: uuid(99), ...datos };
    },
    listarGenerados: async () => generados,
  };
  const anexos = {
    cargarGenerados: async (_actor, _radicado, archivos, completar) => {
      const anexos = archivos.map((archivo, indice) => ({ id: uuid(70 + indice), nombreOriginal: archivo.nombre }));
      const resultado = await completar(null, anexos);
      anexosGuardados.push(...archivos);
      return resultado;
    },
    descargar: async () => ({ anexo: { nombreOriginal: 'acta.pdf' }, flujo: null }),
  };
  const servicio = crearServicioPlantillas({
    repo, anexos,
    almacen: { leer: async () => docx('<w:p><w:r><w:t>{{asunto}}</w:t></w:r></w:p>') },
    convertirPdf: async (documento) => {
      convertidos.push(documento);
      return Buffer.from('%PDF-1.7');
    },
  });
  return { servicio, generados, anexosGuardados, convertidos };
}

test('generar usa los datos del radicado y produce DOCX y PDF con procedencia de plantilla', async () => {
  const { servicio, generados, anexosGuardados, convertidos } = escenario();
  const resultado = await servicio.generar(ACTOR, RADICADO, { plantillaId: PLANTILLA, datos: {} });
  assert.equal(generados.length, 1);
  assert.equal(generados[0].datos.asunto, 'Solicitud de compra');
  assert.equal(anexosGuardados.length, 2);
  assert.equal(anexosGuardados[0].tipoMime, DOCX_MIME);
  assert.deepEqual(convertidos, [anexosGuardados[0].contenido]);
  assert.equal(anexosGuardados[1].tipoMime, 'application/pdf');
  assert.match(anexosGuardados[1].nombre, /\.pdf$/);
  assert.equal(resultado.pdf.id, uuid(71));
});

test('HU-037: la vista previa renderiza sin crear anexos ni registros', async () => {
  const { servicio, generados, anexosGuardados } = escenario();
  const vista = await servicio.vistaPrevia(ACTOR, PLANTILLA, { radicadoId: RADICADO });
  assert.equal(generados.length, 0);
  assert.equal(anexosGuardados.length, 0);
  assert.equal(vista.valores.asunto, 'Solicitud de compra');
  assert.ok(vista.pdf.toString('latin1').startsWith('%PDF-'));
});

test('HU-038: el PDF final se puede exportar desde el radicado', async () => {
  const { servicio } = escenario();
  await servicio.generar(ACTOR, RADICADO, { plantillaId: PLANTILLA, datos: {} });
  const { anexo } = await servicio.pdfDe(RADICADO);
  assert.equal(anexo.nombreOriginal, 'acta.pdf');
});

test('los datos enviados mandan sobre los del radicado', async () => {
  const { servicio, generados } = escenario();
  await servicio.generar(ACTOR, RADICADO, { plantillaId: PLANTILLA, datos: { asunto: 'Otro asunto' } });
  assert.equal(generados[0].datos.asunto, 'Otro asunto');
});

test('si falta una variable obligatoria no se genera nada', async () => {
  const { servicio, generados, anexosGuardados } = escenario({ datosRadicado: { asunto: '' } });
  await assert.rejects(
    servicio.generar(ACTOR, RADICADO, { plantillaId: PLANTILLA, datos: {} }),
    (error) => error.estado === 400 && error.detalles.includes('{{asunto}}'),
  );
  assert.equal(generados.length, 0);
  assert.equal(anexosGuardados.length, 0);
});

test('una plantilla no se usa con un origen al que no está vinculada', async () => {
  const { servicio, generados } = escenario({ origenes: ['EXTERNO'] });
  await assert.rejects(
    servicio.generar(ACTOR, RADICADO, { plantillaId: PLANTILLA, datos: {} }),
    (error) => error.estado === 400 && /origen INTERNO/.test(error.message),
  );
  assert.equal(generados.length, 0);
});

test('una sustitución vacía vuelve a usar el dato guardado en el radicado', async () => {
  const { servicio, generados } = escenario();
  await servicio.generar(ACTOR, RADICADO, { plantillaId: PLANTILLA, datos: { asunto: '  ' } });
  assert.equal(generados[0].datos.asunto, 'Solicitud de compra');
});

test('el tipo documental limita la generación aunque el origen coincida', async () => {
  for (const tipoDocumentalIds of [[], [uuid(6)]]) {
    const { servicio, anexosGuardados } = escenario({ tipoDocumentalIds });
    await assert.rejects(
      servicio.generar(ACTOR, RADICADO, { plantillaId: PLANTILLA }),
      (error) => error.estado === 400 && /tipo documental/.test(error.message),
    );
    assert.equal(anexosGuardados.length, 0);
  }
});

test('si falla el registro de generación se revierte el lote de anexos', async () => {
  const { servicio, anexosGuardados } = escenario({ fallaRegistro: true });
  await assert.rejects(servicio.generar(ACTOR, RADICADO, { plantillaId: PLANTILLA }), /registrar la generación/);
  assert.equal(anexosGuardados.length, 0);
});


test('la plantilla reutiliza los datos específicos guardados al radicar', async () => {
  const { servicio, generados } = escenario({
    variables: [{ etiqueta: 'destino', campoOrigen: 'manual', obligatoria: true }],
    datosRadicado: { metadatos: { destino: 'Pamplona' } },
  });
  await servicio.generar(ACTOR, RADICADO, { plantillaId: PLANTILLA });
  assert.equal(generados[0].datos.destino, 'Pamplona');
});
