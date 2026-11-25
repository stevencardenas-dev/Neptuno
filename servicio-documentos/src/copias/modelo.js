import { z } from 'zod';
import { reglaInvalida } from '../errores.js';

/** HU-041, HU-042: copias informativas a otros usuarios y su bandeja secundaria. */
export const esquemaCopia = z
  .object({
    // `destinatarioId` se mantiene por compatibilidad con quienes envían una sola copia.
    destinatarioId: z.string().uuid('El destinatario no es válido.').optional(),
    destinatarios: z
      .array(z.string().uuid('El destinatario no es válido.'))
      .min(1, 'Hay que elegir al menos un destinatario.')
      .max(20, 'No se pueden enviar más de 20 copias a la vez.')
      .optional(),
    mensaje: z.string().trim().max(500, 'El mensaje no puede superar 500 caracteres.').nullish(),
  })
  .strict()
  .refine((datos) => Boolean(datos.destinatarioId || datos.destinatarios?.length), {
    message: 'El destinatario es obligatorio.',
    path: ['destinatarioId'],
  });

export function validar(esquema, datos) {
  const resultado = esquema.safeParse(datos ?? {});
  if (!resultado.success) {
    throw reglaInvalida('Hay datos inválidos en la solicitud.', resultado.error.issues.map((i) => i.message));
  }
  return resultado.data;
}
