import { validarMetadatos } from './subtipos.js';
import { noEncontrado, prohibido, reglaInvalida } from '../errores.js';
import { fechaLocal } from './codigo.js';
import { esquemaCrear, esquemaEditar, esquemaFiltros, validar } from './validacion.js';

const PERMISO_RECIBIDO = 'radicados:radicar-recibido';
const PERMISO_CLASE = 'radicados:clase';

export function crearServicioRadicados({ repo, catalogos, workflow = null, expediente = null, anexos = null, ahora = () => new Date() }) {
  // Comprueba contra servicio-usuarios que lo referenciado exista y esté activo.
  async function validarCatalogos(actor, datos, origen) {
    if (datos.tipoDocumentalId) {
      const tipo = await catalogos.tipoDocumental(datos.tipoDocumentalId, actor.token);
      if (!tipo) throw reglaInvalida('El tipo documental no existe.');
      if (tipo.estado !== 'ACTIVO') throw reglaInvalida('El tipo documental está inactivo.');
      if (origen && !tipo.origenes.includes(origen)) {
        throw reglaInvalida(`El tipo documental "${tipo.nombre}" no admite documentos de origen ${origen}.`);
      }
    }
    let nombreArea;
    if (datos.areaId) {
      const area = await catalogos.area(datos.areaId, actor.token);
      if (!area) throw reglaInvalida('El área no existe.');
      nombreArea = area.nombre;
      if (area.estado !== 'ACTIVO') throw reglaInvalida('El área está inactiva.');
    }
    if (datos.entidadId) {
      const entidad = await catalogos.entidad(datos.entidadId, actor.token);
      if (!entidad) throw reglaInvalida('La entidad no existe.');
      if (entidad.estado !== 'ACTIVO') throw reglaInvalida('La entidad está inactiva.');
    }
    return nombreArea;
  }

  const evento = (tipo, actor, detalle) => (radicado) => ({
    tipo,
    entidad: 'radicado',
    entidadId: radicado.id,
    actorId: actor.id,
    actorCorreo: actor.correo,
    detalle: detalle(radicado),
  });

  return {
    /** HU-017, HU-018, HU-019, HU-024, HU-039, HU-040 */
    async crear(actor, cuerpo) {
      const { flujoId, plazo, ...datos } = validar(esquemaCrear, cuerpo);
      // HU-024: Recibido solo lo registra quien tenga el permiso (rol Radicador).
      if (datos.origen === 'RECIBIDO' && !actor.permisos.has(PERMISO_RECIBIDO)) {
        throw prohibido('Solo el rol Radicador puede radicar documentos de origen Recibido.');
      }
      await validarMetadatos(repo, catalogos, actor, datos);
      const hoy = fechaLocal(ahora());
      if (datos.fechaDocumento > hoy) throw reglaInvalida('La fecha del documento no puede ser futura.');

      const areaId = datos.areaId ?? actor.areaId;
      const nombreArea = await validarCatalogos(actor, { ...datos, areaId }, datos.origen);
      if (datos.guardarEnExpediente === undefined && !datos.carpetaId) datos.guardarEnExpediente = true;
      if (datos.guardarEnExpediente !== undefined && datos.carpetaId) throw reglaInvalida('El archivo automático determina la carpeta.');
      let nombreFlujo = 'Sin flujo';
      // HU-032: archivar en una carpeta del expediente exige poder cargar en ella.
      if (!flujoId && datos.carpetaId) {
        if (!expediente) throw reglaInvalida('El expediente no está disponible.');
        await expediente.exigirCarpetaParaRadicar(actor, datos.carpetaId);
      }

      // El flujo se comprueba antes de radicar: si no atiende el tipo documental no se crea
      // un radicado a medias.
      if (flujoId) {
        if (!workflow) throw reglaInvalida('Los flujos de trabajo no están disponibles.');
        const disponibles = await workflow.flujosDisponibles(datos.tipoDocumentalId, actor.token);
        const flujo = disponibles.find((opcion) => opcion.id === flujoId);
        if (!flujo) {
          throw reglaInvalida('El flujo elegido no está activo o no atiende el tipo documental del documento.');
        }
        nombreFlujo = flujo.nombre;
        if (datos.carpetaId) throw reglaInvalida('La carpeta del expediente la determina el flujo elegido.');

      }

      const radicadoEn = ahora();
      if (plazo) {
        if (!flujoId) throw reglaInvalida('Selecciona un flujo de trabajo para definir un plazo.');
        if (Date.parse(plazo.hasta) <= Date.parse(plazo.desde)) {
          throw reglaInvalida('El vencimiento debe ser posterior al inicio del plazo.');
        }
        if (Date.parse(plazo.hasta) <= radicadoEn.getTime()) {
          throw reglaInvalida('El vencimiento debe ser posterior a la hora actual.');
        }
      }
      const radicado = await repo.insertar(
        { ...datos, areaId, nombreArea, nombreFlujo, estado: 'RADICADO', radicadoPor: actor.id, radicadoEn },
        { fecha: hoy },
        evento('radicado.creado', actor, (r) => `Se radicó el documento ${r.codigo} (${r.origen}): ${r.asunto}`),
      );
      if (!flujoId) return radicado;

      // El radicado ya existe y su código no se puede reutilizar: si el trámite no arranca no
      // se deshace nada, se avisa. Solo puede haber un trámite en curso por radicado, así que
      // reintentarlo es seguro.
      let tramite;
      try {
        tramite = await workflow.iniciarTramite(
          { radicadoId: radicado.id, radicadoCodigo: radicado.codigo, flujoId, tipoDocumentalId: datos.tipoDocumentalId,
            ...(plazo ? { plazo } : {}) },
          actor.token,
        );
      } catch (error) {
        return { ...radicado, tramite: null, advertencia: `El documento se radicó, pero el trámite no pudo iniciarse: ${error.message}` };
      }
      // Al abrir el trámite, servicio-workflow ya pasó el radicado a EN_TRAMITE por la API
      // interna: se relee para devolver el estado y la versión vigentes.
      const vigente = (await repo.obtener(radicado.id)) ?? radicado;
      return { ...vigente, tramite };
    },

    /** HU-020: metadatos, anexos y estado actual en una sola consulta. */
    async obtener(id) {
      const radicado = await repo.obtener(id);
      if (!radicado) throw noEncontrado('El radicado no existe.');
      if (!anexos) return radicado;
      try {
        return { ...radicado, anexos: await anexos.listar(id) };
      } catch (error) {
        // Un fallo del almacén no debe tumbar la consulta de los metadatos.
        console.warn('No se pudieron leer los anexos del radicado:', error.message);
        return { ...radicado, anexos: [], advertencia: 'No se pudieron consultar los anexos.' };
      }
    },

    async subtipos(actor, tipoId) {
      const tipo = await catalogos.tipoDocumental(tipoId, actor.token);
      if (!tipo) throw noEncontrado('El tipo documental no existe.');
      return repo.subtipos(tipo.nombre, tipoId);
    },

    /** HU-023 */
    async listar(consulta) {
      const filtros = validar(esquemaFiltros, consulta);
      if (filtros.desde && filtros.hasta && filtros.desde > filtros.hasta) {
        throw reglaInvalida('La fecha inicial no puede ser posterior a la final.');
      }
      return repo.buscar(filtros);
    },

    /** HU-021, HU-039, HU-040: edita los metadatos; el código nunca cambia. */
    async editar(actor, id, cuerpo) {
      const { version, ...cambios } = validar(esquemaEditar, cuerpo);
      const actual = await this.obtener(id);
      await validarMetadatos(repo, catalogos, actor, cambios, actual);
      if (actual.estado === 'ANULADO') throw reglaInvalida('Un radicado anulado no se puede editar.');
      if (cambios.clase !== undefined && cambios.clase !== actual.clase && !actor.permisos.has(PERMISO_CLASE)) {
        throw prohibido('No tienes permiso para cambiar la clase del documento.');
      }
      if (cambios.fechaDocumento && cambios.fechaDocumento > fechaLocal(ahora())) {
        throw reglaInvalida('La fecha del documento no puede ser futura.');
      }
      // El tipo debe seguir admitiendo el origen del radicado, cambie o no el tipo.
      await validarCatalogos(actor, cambios, actual.origen);
      if (actual.archivoPorFlujo && cambios.carpetaId !== undefined && cambios.carpetaId !== actual.carpetaId) {
        throw reglaInvalida('La carpeta del expediente la determina el flujo del radicado.');
      }
      if (cambios.carpetaId === actual.carpetaId) delete cambios.carpetaId;
      if (cambios.carpetaId && !expediente) throw reglaInvalida('El expediente no está disponible.');
      if (cambios.carpetaId) await expediente.exigirCarpetaParaRadicar(actor, cambios.carpetaId);
      return repo.actualizar(
        id,
        version,
        { ...cambios, actualizadoPor: actor.id, actualizadoEn: ahora() },
        evento('radicado.editado', actor, (r) => `Se editaron los metadatos del radicado ${r.codigo}`),
      );
    },

    /**
     * Cambio de estado pedido por servicio-workflow (API interna): al iniciar un
     * trámite el radicado pasa a EN_TRAMITE y al cerrarlo, a FINALIZADO. Si el trámite
     * se cancela vuelve a RADICADO para que se pueda enviar a otro flujo.
     */
    async cambiarEstadoSistema(id, estado, { carpetaId, version, nombreFlujo } = {}) {
      const actual = await this.obtener(id);
      const permitidos = {
        RADICADO: ['EN_TRAMITE', 'ANULADO'],
        EN_TRAMITE: ['FINALIZADO', 'RADICADO', 'ANULADO'],
        FINALIZADO: [],
        ANULADO: [],
      }[actual.estado] ?? [];
      if (!permitidos.includes(estado)) {
        throw reglaInvalida(`El radicado ${actual.codigo} no puede pasar de ${actual.estado} a ${estado}.`);
      }
      const sistema = { id: null, correo: 'servicio-workflow' };
      if (estado === 'EN_TRAMITE' && nombreFlujo && actual.guardarEnExpediente != null) {
        return repo.actualizar(id, version, {
          estado, actualizadoEn: ahora(), ...(actual.guardarEnExpediente ? { nombreFlujo } : {}),
        }, evento('radicado.estado', sistema, (r) => `Se inició el trámite de ${r.codigo}.`));
      }
      if (carpetaId) {
        if (!expediente) throw reglaInvalida('El expediente no está disponible.');
        await expediente.exigirDestinoDeFlujo(carpetaId);
        return repo.actualizar(
          id,
          version,
          { estado, carpetaId, archivoPorFlujo: true, actualizadoEn: ahora() },
          evento('radicado.estado', sistema, (r) => `El radicado ${r.codigo} pasó a ${estado} y se archivó en el destino del flujo.`),
        );
      }
      return repo.cambiarEstado(id, estado,
        evento('radicado.estado', sistema, (r) => `El radicado ${r.codigo} pasó al estado ${estado}.`),
      );
    },
  };
}
