package ma.teamslot.identity.adapter.out.persistence;

import java.nio.ByteBuffer;
import java.util.Collection;
import java.util.HashSet;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Photos de profil (table user_photo). SQL direct : l'image n'est jamais chargée avec le compte. */
@Repository
public class PhotoRepository {

    private final JdbcClient jdbc;

    public PhotoRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public void enregistrer(UUID userId, byte[] jpeg) {
        jdbc.sql("""
                INSERT INTO user_photo (user_id, content, updated_at) VALUES (:id, :content, UTC_TIMESTAMP(6)) AS nouvelle
                ON DUPLICATE KEY UPDATE content = nouvelle.content, updated_at = nouvelle.updated_at
                """).param("id", octets(userId)).param("content", jpeg).update();
    }

    public void supprimer(UUID userId) {
        jdbc.sql("DELETE FROM user_photo WHERE user_id = :id").param("id", octets(userId)).update();
    }

    public Optional<byte[]> lire(UUID userId) {
        return jdbc.sql("SELECT content FROM user_photo WHERE user_id = :id").param("id", octets(userId))
                .query((ligne, numero) -> ligne.getBytes("content")).optional();
    }

    /** Parmi ces comptes, ceux qui ont une photo : une seule requête pour toute une liste de joueurs. */
    public Set<UUID> avecPhoto(Collection<UUID> comptes) {
        if (comptes.isEmpty()) {
            return Set.of();
        }
        return new HashSet<>(jdbc.sql("SELECT user_id FROM user_photo WHERE user_id IN (:ids)")
                .param("ids", comptes.stream().map(PhotoRepository::octets).toList())
                .query((ligne, numero) -> uuid(ligne.getBytes("user_id"))).list());
    }

    /** BINARY(16), dans le même ordre que Hibernate pour app_user.id. */
    private static byte[] octets(UUID id) {
        return ByteBuffer.allocate(16).putLong(id.getMostSignificantBits()).putLong(id.getLeastSignificantBits()).array();
    }

    private static UUID uuid(byte[] octets) {
        ByteBuffer lecture = ByteBuffer.wrap(octets);
        return new UUID(lecture.getLong(), lecture.getLong());
    }
}
