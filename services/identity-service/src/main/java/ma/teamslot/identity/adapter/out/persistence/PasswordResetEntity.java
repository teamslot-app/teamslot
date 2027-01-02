package ma.teamslot.identity.adapter.out.persistence;

import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Entity;
import jakarta.persistence.Table;

/** Code « mot de passe oublié » en cours (un seul par compte), stocké haché. */
@Entity
@Table(name = "password_reset")
public class PasswordResetEntity extends CodeParEmail {

    protected PasswordResetEntity() {
        // pour JPA
    }

    public PasswordResetEntity(UUID userId, String codeHash, Instant expiresAt, Instant createdAt) {
        super(userId, codeHash, expiresAt, createdAt);
    }
}
