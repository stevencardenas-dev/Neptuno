# Trámite de una solicitud de viáticos

**Duración sugerida: 5 minutos.** Una visita técnica a la planta de Pamplona requiere $180.000 para el desplazamiento. El mismo código permite seguir la solicitud desde el registro hasta el cierre en Tesorería.

| Momento | Cuenta | Qué mostrar y qué decir |
|---|---|---|
| 0:00 · Preparación | administrador.kevin@neptuno.demo | En **Flujos → Trámite de viáticos**, abrir la versión 5 publicada. Mostrar las asignaciones a los roles Aprobador, Gerente y Tesorero. «Cada decisión llega a la bandeja del equipo que debe tomarla». |
| 0:40 · Registro | radicador.kevin@neptuno.demo | En **Radicación → Nuevo radicado**, elegir origen **Interno**, tipo **Solicitud de viáticos**, flujo **Trámite de viáticos** y el área del solicitante. Asunto **Visita técnica a Pamplona**, remitente **Coordinación de operaciones**, destinatario **Tesorería**. Mantener marcada **Guardar en el expediente** y anotar el código. |
| 1:30 · Documento | radicador.kevin@neptuno.demo | En el detalle, elegir **Generar desde plantilla → Solicitud de viáticos · La Mejor**. Mostrar el asunto y el remitente precargados. Completar destino **Pamplona**, valor **180.000** y objeto **Visita técnica a planta**. Generar y abrir el PDF desde Anexos. Para enseñar el formato antes de emitirlo, usar **Plantillas → Vista previa → Descargar PDF**. |
| 2:15 · Revisión inicial | aprobador.kevin@neptuno.demo | En **Bandeja**, localizar el código y abrir **Solicitud radicada**. Este paso está asignado al rol **Aprobador**. Tomar la tarea y elegir **Enviar al Gerente**. |
| 2:50 · Autorización | gerente.kevin@neptuno.demo | Abrir **Visto bueno del Gerente**, asignado al rol **Gerente**. Tomar y aprobar. «Gerencia autoriza el desplazamiento. Tesorería revisa el soporte». |
| 3:25 · Cierre | tesorero.kevin@neptuno.demo | Abrir **Revisión de viáticos**, asignada al rol **Tesorero**. Revisar el anexo, tomar y aprobar. El flujo llega a **Reembolso pagado** y el radicado queda **Finalizado**. Es un cierre documental con datos ficticios. |
| 4:10 · Trazabilidad | auditor.kevin@neptuno.demo | En **Bitácora**, buscar el código. Mostrar quién tomó cada decisión. En **Expediente**, abrir el área, **Trámite de viáticos** y el código, y consultar la pestaña **Radicados**. |

### Si preguntan por devoluciones o cancelaciones

Las cuentas de **Gerente** y **Tesorero** del ensayo tienen permiso de aprobación. Para demostrar una excepción, usar una tarea pendiente en otro radicado y la cuenta **Administrador** en supervisión, con permisos de aprobación y rechazo. Si otra persona ya tomó la tarea, debe liberarla primero.

- Desde **Revisión de viáticos** se puede devolver la solicitud al **Visto bueno del Gerente**. Un motivo de ejemplo es «Falta justificar el transporte de regreso». Gerencia revisa la corrección y vuelve a aprobar.
- Desde **Visto bueno del Gerente** se puede cancelar con un motivo como «La visita fue suspendida». La transición lleva a **Solicitud negada**. Usar otro radicado para mostrar esta salida y conservar el recorrido principal.
- **Liberar** deja la tarea disponible para su grupo en el mismo paso.

**Respaldo del ensayo en AWS:** radicado **2026120110005**. El Radicador generó los anexos y las cuentas de Aprobador, Gerente y Tesorero completaron las tres decisiones. Las pantallas de descarga de la vista previa, archivo por ruta y pestañas corresponden a la nueva versión del frontend y de documentos.
