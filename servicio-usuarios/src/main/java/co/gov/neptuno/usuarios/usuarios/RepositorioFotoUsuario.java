package co.gov.neptuno.usuarios.usuarios;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RepositorioFotoUsuario extends JpaRepository<FotoUsuario, UUID> {
}
