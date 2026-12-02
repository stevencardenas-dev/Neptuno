import { reglaInvalida } from '../errores.js';

export async function validarMetadatos(repo, catalogos, actor, datos, actual = null) {
  const tipoId = datos.tipoDocumentalId ?? actual?.tipoDocumentalId;
  const subtipoId = datos.subtipoDocumentalId === undefined ? actual?.subtipoDocumentalId : datos.subtipoDocumentalId;
  const metadatos = datos.metadatos ?? actual?.metadatos ?? {};
  if (!subtipoId) {
    if (Object.keys(metadatos).length) throw reglaInvalida('Selecciona un subtipo para guardar los datos específicos.');
    return;
  }
  const tipo = await catalogos.tipoDocumental(tipoId, actor.token);
  const subtipos = await repo.subtipos(tipo.nombre, tipoId);
  const subtipo = subtipos.find((registro) => registro.id === subtipoId);
  if (!subtipo) throw reglaInvalida('El subtipo no pertenece al tipo documental seleccionado.');
  const permitidos = new Set(subtipo.campos.map((campo) => campo.clave));
  if (Object.keys(metadatos).some((clave) => !permitidos.has(clave))) {
    throw reglaInvalida('Hay metadatos que no corresponden al subtipo seleccionado.');
  }
  const errores = [];
  for (const campo of subtipo.campos) {
    const valor = metadatos[campo.clave];
    const vacio = valor == null || String(valor).trim() === '';
    if (vacio) {
      if (campo.obligatorio) errores.push(campo.etiqueta + ' es obligatorio.');
      continue;
    }
    if (campo.tipo === 'numero' && (!Number.isFinite(Number(valor)) || Number(valor) <= 0)) {
      errores.push(campo.etiqueta + ' debe ser un número mayor que cero.');
    }
    if (campo.tipo === 'fecha' && (!/^\d{4}-\d{2}-\d{2}$/.test(String(valor))
      || Number.isNaN(Date.parse(valor)) || !new Date(valor).toISOString().startsWith(valor))) {
      errores.push(campo.etiqueta + ' debe ser una fecha válida.');
    }
  }
  if (metadatos.fechaSalida && metadatos.fechaRegreso && metadatos.fechaRegreso < metadatos.fechaSalida) {
    errores.push('El regreso debe ser igual o posterior a la salida.');
  }
  if (errores.length) throw reglaInvalida('Revisa los datos del subtipo.', errores);
}
