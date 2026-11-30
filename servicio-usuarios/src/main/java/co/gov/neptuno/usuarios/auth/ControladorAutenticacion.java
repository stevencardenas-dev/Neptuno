package co.gov.neptuno.usuarios.auth;

import co.gov.neptuno.usuarios.seguridad.ActorActual;
import co.gov.neptuno.usuarios.usuarios.FotoUsuario;
import co.gov.neptuno.usuarios.usuarios.ServicioFoto;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.time.Duration;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import java.util.UUID;

/** HU-001 (iniciar sesión) y HU-002 (cerrar sesión). */
@RestController
@RequestMapping("/api/usuarios/auth")
@Tag(name = "Autenticación", description = "Inicio y cierre de sesión (HU-001, HU-002)")
public class ControladorAutenticacion {

    private final ServicioAutenticacion servicio;
    private final ServicioFoto fotos;

    public ControladorAutenticacion(ServicioAutenticacion servicio, ServicioFoto fotos) {
        this.servicio = servicio;
        this.fotos = fotos;
    }

    @PostMapping("/login")
    @Operation(summary = "Iniciar sesión", description = "Valida las credenciales y entrega el token de acceso con los roles y permisos del usuario.")
    public ResponseEntity<DtoAutenticacion.RespuestaSesion> iniciarSesion(@Valid @RequestBody DtoAutenticacion.PeticionLogin peticion,
                                                                          HttpServletRequest solicitud) {
        // Con server.forward-headers-strategy=native, getRemoteAddr ya refleja la IP del
        // cliente cuando la petición llega por el proxy de confianza (nginx); leer
        // X-Forwarded-For a mano permitía que cualquiera falsificara el origen en la bitácora.
        return ResponseEntity.ok(servicio.iniciarSesion(peticion, solicitud.getRemoteAddr()));
    }

    @PostMapping("/logout")
    @Operation(summary = "Cerrar sesión", description = "Revoca el token presentado y, si se envía, el token de refresco.")
    public ResponseEntity<Void> cerrarSesion(@AuthenticationPrincipal Jwt token,
                                             @RequestBody(required = false) DtoAutenticacion.PeticionRefresco peticion) {
        servicio.cerrarSesion(token, peticion == null ? null : peticion.refresco(), ActorActual.id(token));
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/refrescar")
    @Operation(summary = "Renovar el acceso", description = "Emite un nuevo token de acceso a partir del token de refresco vigente.")
    public ResponseEntity<DtoAutenticacion.RespuestaRefresco> refrescar(@Valid @RequestBody DtoAutenticacion.PeticionRefresco peticion) {
        return ResponseEntity.ok(servicio.refrescar(peticion.refresco()));
    }

    @GetMapping("/sesion")
    @Operation(summary = "Consultar la sesión", description = "Devuelve el rol, el área y los permisos vigentes del usuario autenticado.")
    public ResponseEntity<DtoAutenticacion.Sesion> sesion(@AuthenticationPrincipal Jwt token) {
        return ResponseEntity.ok(servicio.sesionActual(ActorActual.id(token)));
    }

    @PutMapping("/perfil")
    @Operation(summary = "Editar mi información", description = "El usuario autenticado actualiza su propio nombre.")
    public ResponseEntity<DtoAutenticacion.Sesion> editarPerfil(@AuthenticationPrincipal Jwt token,
                                                                @Valid @RequestBody DtoAutenticacion.PeticionPerfil peticion) {
        return ResponseEntity.ok(servicio.editarPerfil(ActorActual.id(token), peticion));
    }

    @PutMapping("/clave")
    @Operation(summary = "Cambiar mi contraseña", description = "Exige la contraseña actual del usuario autenticado.")
    public ResponseEntity<Void> cambiarClave(@AuthenticationPrincipal Jwt token,
                                             @Valid @RequestBody DtoAutenticacion.PeticionClavePropia peticion) {
        servicio.cambiarClavePropia(ActorActual.id(token), peticion);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/foto")
    @Operation(summary = "Ver mi foto", description = "Devuelve la foto de perfil del usuario autenticado.")
    public ResponseEntity<byte[]> miFoto(@AuthenticationPrincipal Jwt token) {
        return respuestaFoto(fotos.obtener(ActorActual.id(token)));
    }

    @PutMapping(value = "/foto", consumes = {"image/jpeg", "image/png", "image/webp"})
    @Operation(summary = "Cambiar mi foto", description = "JPEG, PNG o WebP de hasta 2 MB; el cuerpo es la imagen tal cual.")
    public ResponseEntity<DtoAutenticacion.Sesion> cambiarFoto(@AuthenticationPrincipal Jwt token, @RequestBody byte[] imagen) {
        UUID id = ActorActual.id(token);
        fotos.guardar(id, imagen);
        return ResponseEntity.ok(servicio.sesionActual(id));
    }

    @DeleteMapping("/foto")
    @Operation(summary = "Quitar mi foto")
    public ResponseEntity<DtoAutenticacion.Sesion> quitarFoto(@AuthenticationPrincipal Jwt token) {
        UUID id = ActorActual.id(token);
        fotos.eliminar(id);
        return ResponseEntity.ok(servicio.sesionActual(id));
    }

    /** Respuesta de una foto: privada, cacheable un rato y sin que el navegador adivine el tipo. */
    public static ResponseEntity<byte[]> respuestaFoto(FotoUsuario foto) {
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(foto.getTipo()))
                .cacheControl(CacheControl.maxAge(Duration.ofHours(1)).cachePrivate())
                .header("X-Content-Type-Options", "nosniff")
                .body(foto.getContenido());
    }
}
