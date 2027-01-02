package ma.teamslot.identity.adapter.out.persistence;

import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Entity;
import jakarta.persistence.Table;

/** SCRUM-133 — code de vérification de l'e-mail en cours (un seul par compte), stocké haché. */
@Entity
@Table(name = "email_verification")
public class EmailVerificationEntity extends CodeParEmail {

    protected EmailVerificationEntity() {
        // pour JPA
    }

    public EmailVerificationEntity(UUID userId, String codeHash, Instant expiresAt, Instant createdAt) {
        super(userId, codeHash, expiresAt, createdAt);
    }
}
