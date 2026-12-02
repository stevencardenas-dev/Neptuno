# Neptuno · reglas y ejercicio de demostración

## Reglas de negocio

| Función | Regla |
| --- | --- |
| Acceso | Los permisos del usuario determinan las pantallas y acciones disponibles. El Radicador registra y consulta documentos, adjunta soportes y puede iniciar un flujo. La administración del directorio completo sigue restringida. |
| Radicación | Todo documento recibe al guardarse un código único e inmutable con fecha, origen y consecutivo diario. El tipo documental debe admitir el origen elegido. El subtipo determina los campos específicos que se capturan al radicar y se reutilizan en las plantillas. Solo quien tiene el permiso de Radicador puede registrar correspondencia de origen Recibido. |
| Anexos | Un radicado activo admite PDF, PNG, JPG, DOCX y XLSX de hasta 10 MB por archivo. El archivo se guarda en el almacén y se registra su huella en la base. La eliminación exige motivo y deja constancia. |
| Copias informativas | Quien puede consultar radicados o el expediente puede enviar copias a otras personas activas. Un radicado anulado, el propio usuario y los destinatarios duplicados se rechazan. La copia aparece en la bandeja personal del destinatario y registra su lectura. |
| Plantillas | El administrador vincula la plantilla a tipos documentales y orígenes Interno o Externo, y decide qué metadato alimenta cada marcador. El Radicador ve los valores heredados y puede ajustarlos para generar los anexos. El PDF se convierte desde el mismo DOCX mediante LibreOffice, conservando su diseño. La prueba de valores se descarta al cerrar la vista previa. |
| Expediente | Cada área tiene una carpeta raíz. Los permisos de acceso se heredan hacia sus subcarpetas. Al radicar, Guardar en el expediente está marcado. Se crea la ruta área / flujo / código. Si aún no hay flujo, se usa la rama Sin flujo. Para un radicado sin destino asignado por flujo, puedes elegir una carpeta en la que tengas permiso de carga. Los documentos No radicables se cargan directamente en Expediente. |
| Flujos | Un flujo publicado define qué tipos documentales acepta, en qué carpeta se archivan los radicados, quién atiende cada paso y qué transiciones están disponibles. La persona responsable toma la tarea y ejecuta una acción permitida. |
| Auditoría y Operación | La bitácora guarda los eventos en una cadena verificable. Las capturas de rendimiento reflejan mediciones reales. Una restauración requiere solicitud y confirmación por dos personas distintas. |

## Ejercicio breve

1. Como **Radicador**, entra a **Panel → Radicar un documento**, selecciona **Interno** y un tipo compatible, completa los datos y adjunta un archivo. Tras guardar, en el detalle aparece el código y el anexo se puede descargar.
2. En el mismo detalle, abre **Enviar copia**, selecciona otro usuario activo y envíala. Con la cuenta destinataria, abre **Copias recibidas** y marca el registro como leído.
3. En **Plantillas**, abre **Vista previa** del **Informe de visita de dos páginas**, escribe un valor para `{{asunto}}`, avanza con **Siguiente** y pliega la vista. Para producir archivos definitivos, usa **Generar desde plantilla** en un radicado.
4. En el detalle del radicado, usa **Editar metadatos**, elige **Demo · Visitas técnicas** en **Carpeta del expediente** y guarda. Abre el vínculo de Expediente en el detalle para ver el documento en **Radicados archivados**. Como administrador, abre **Operación → Rendimiento** para consultar las mediciones guardadas.
5. Para ensayar el trámite, guarda una carpeta en **Destino del expediente** en el diseñador del flujo y envía un radicado con un tipo documental compatible. Entra con la cuenta responsable, abre **Bandeja**, toma la tarea y ejecuta una transición permitida. Como auditor, revisa **Bitácora** por código de radicado.

Con los servicios de un entorno de prueba ya activos, ejecuta el siguiente comando desde la raíz del proyecto. Si omites el archivo, el script pide las credenciales de Administrador y Radicador sin mostrar las claves.

```bash
python3 scripts/datos-demo.py --url http://localhost:8080 --credenciales CREDENCIALES.txt
```

El script usa las API de la aplicación. Busca los documentos, carpetas y plantillas de demo por nombre antes de crearlos. La carpeta **Demo · Visitas técnicas** contiene 12 documentos para probar la paginación.

## Por qué fallaban

- **Panel móvil.** La cuadrícula mostraba primero los atajos. En una pantalla de 390 px el saludo empezaba debajo de los primeros 900 px. El saludo ahora encabeza el panel operativo.
- **Anexos.** La selección aparecía solo al reabrir el detalle. Además, el repositorio MySQL intentaba usar `replaceAll` sobre el UUID nulo del otro tipo de dueño. Las pruebas del servicio con un repositorio simulado no ejecutaban ese camino. Ahora se conserva el nulo y la prueba de integración comprueba la escritura.
- **Copias.** Abrir el diálogo sí estaba permitido, pero el selector y el servicio consultaban rutas administrativas que respondían 403 para el Radicador. El nuevo directorio devuelve solo identificador, nombre y correo de destinatarios activos.
- **Datos y páginas.** Las plantillas, carpetas y mediciones se crean con las operaciones normales del sistema. Las tablas paginan las filas y los historiales de Operación piden cada página al servicio.
