package co.gov.neptuno.usuarios.usuarios;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Foto de perfil de un usuario. Una por usuario; reemplazarla sobrescribe la anterior. */
@Entity
@Table(name = "usuario_foto")
@Getter
@Setter
@NoArgsConstructor
public class FotoUsuario {

    @Id
    @Column(name = "usuario_id")
    private UUID usuarioId;

    /** Tipo MIME verificado por la firma del archivo, no por lo que declaró el cliente. */
    @Column(nullable = false, length = 20)
    private String tipo;

    /** `longblob` como lo crea la migración; el tipo JDBC se fija para que `validate` lo reconozca. */
    @JdbcTypeCode(SqlTypes.LONGVARBINARY)
    @Column(nullable = false, columnDefinition = "longblob")
    private byte[] contenido;

    public FotoUsuario(UUID usuarioId, String tipo, byte[] contenido) {
        this.usuarioId = usuarioId;
        this.tipo = tipo;
        this.contenido = contenido;
    }
}
