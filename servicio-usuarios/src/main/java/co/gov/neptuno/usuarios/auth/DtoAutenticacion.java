package co.gov.neptuno.usuarios.auth;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Contratos del inicio y cierre de sesión (HU-001, HU-002). */
public final class DtoAutenticacion {

    private DtoAutenticacion() {
    }

    public record PeticionLogin(
            @NotBlank(message = "El correo institucional es obligatorio")
            @Email(message = "El correo no tiene un formato válido")
            String correo,

            @NotBlank(message = "La contraseña es obligatoria")
            @Size(max = 72, message = "La contraseña no puede superar 72 caracteres")
            String clave) {
    }

    public record PeticionRefresco(
            @NotBlank(message = "El token de refresco es obligatorio")
            String refresco) {
    }

    public record TokenDto(String token, Instant expiraEn) {
    }

    /** Datos de la sesión que el frontend muestra en el encabezado (HU-001). */
    public record Sesion(
            UUID id,
            String nombre,
            String correo,
            String area,
            String areaCodigo,
            String rolPrincipal,
            List<String> roles,
            List<String> permisos,
            String iniciales,
            Instant ultimoAcceso,
            Instant fotoActualizadaEn) {
    }

    /** Un usuario edita su propio nombre; el correo, el área y los roles los administra el administrador. */
    public record PeticionPerfil(
            @NotBlank(message = "El nombre completo es obligatorio")
            @Size(max = 120, message = "El nombre no puede superar 120 caracteres")
            String nombre) {
    }

    /** Cambio de la propia contraseña: exige la actual para que una sesión abierta no baste. */
    public record PeticionClavePropia(
            @NotBlank(message = "La contraseña actual es obligatoria")
            @Size(max = 72, message = "La contraseña no puede superar 72 caracteres")
            String claveActual,

            @NotBlank(message = "La contraseña nueva es obligatoria")
            @Size(min = 10, max = 72, message = "La contraseña nueva debe tener entre 10 y 72 caracteres")
            String claveNueva) {
    }

    public record RespuestaSesion(TokenDto acceso, TokenDto refresco, Sesion sesion) {
    }

    public record RespuestaRefresco(TokenDto acceso, TokenDto refresco) {
    }
}
