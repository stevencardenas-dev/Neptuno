package co.gov.neptuno.usuarios.usuarios;

import co.gov.neptuno.usuarios.auditoria.PublicadorEventos;
import co.gov.neptuno.usuarios.comun.ErroresApi;
import java.time.Instant;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Foto de perfil. Solo la persona dueña de la cuenta la cambia. Se aceptan JPEG, PNG y WebP
 * de hasta 2 MB, y el formato se decide por la firma de los primeros bytes: un archivo que
 * se haga pasar por imagen con otra extensión o cabecera no entra.
 */
@Service
public class ServicioFoto {

    public static final int TAMANO_MAXIMO = 2 * 1024 * 1024;

    private final RepositorioFotoUsuario fotos;
    private final ServicioUsuario servicioUsuario;
    private final RepositorioUsuario usuarios;
    private final PublicadorEventos eventos;

    public ServicioFoto(RepositorioFotoUsuario fotos, ServicioUsuario servicioUsuario,
                        RepositorioUsuario usuarios, PublicadorEventos eventos) {
        this.fotos = fotos;
        this.servicioUsuario = servicioUsuario;
        this.usuarios = usuarios;
        this.eventos = eventos;
    }

    /** Tipo MIME según la firma del archivo, o null si no es JPEG, PNG ni WebP. */
    static String detectarTipo(byte[] b) {
        if (b.length >= 3 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF) {
            return "image/jpeg";
        }
        if (b.length >= 8 && (b[0] & 0xFF) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G'
                && b[4] == 0x0D && b[5] == 0x0A && b[6] == 0x1A && b[7] == 0x0A) {
            return "image/png";
        }
        if (b.length >= 12 && b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F'
                && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') {
            return "image/webp";
        }
        return null;
    }

    @Transactional
    public void guardar(UUID usuarioId, byte[] contenido) {
        if (contenido == null || contenido.length == 0) {
            throw new ErroresApi.ReglaInvalida("No se recibió ninguna imagen.");
        }
        if (contenido.length > TAMANO_MAXIMO) {
            throw new ErroresApi.ReglaInvalida("La foto no puede superar los 2 MB.");
        }
        String tipo = detectarTipo(contenido);
        if (tipo == null) {
            throw new ErroresApi.ReglaInvalida("La foto debe ser una imagen JPEG, PNG o WebP.");
        }
        Usuario usuario = servicioUsuario.requerir(usuarioId);
        fotos.save(new FotoUsuario(usuarioId, tipo, contenido));
        usuario.setFotoActualizadaEn(Instant.now());
        usuarios.save(usuario);
        eventos.publicar("usuario.editado", "usuario", usuarioId.toString(), usuarioId, usuario.getCorreo(),
                "El usuario " + usuario.getNombre() + " cambió su foto de perfil.");
    }

    @Transactional
    public void eliminar(UUID usuarioId) {
        Usuario usuario = servicioUsuario.requerir(usuarioId);
        fotos.deleteById(usuarioId);
        usuario.setFotoActualizadaEn(null);
        usuarios.save(usuario);
        eventos.publicar("usuario.editado", "usuario", usuarioId.toString(), usuarioId, usuario.getCorreo(),
                "El usuario " + usuario.getNombre() + " quitó su foto de perfil.");
    }

    @Transactional(readOnly = true)
    public FotoUsuario obtener(UUID usuarioId) {
        return fotos.findById(usuarioId)
                .orElseThrow(() -> new ErroresApi.NoEncontrado("El usuario no tiene foto."));
    }
}
