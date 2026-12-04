package ma.teamslot.identity.application;

import java.time.Instant;
import java.util.UUID;

import ma.teamslot.identity.adapter.out.persistence.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * SCRUM-144 : un propriétaire a envoyé son dossier de terrain à venue-service.
 * Son compte passe en managerStatus = PENDING ; il reste PLAYER jusqu'à la validation (SCRUM-137).
 */
@Service
public class DemandeGerantService {

    private static final Logger LOG = LoggerFactory.getLogger(DemandeGerantService.class);

    private final UserRepository users;

    public DemandeGerantService(UserRepository users) {
        this.users = users;
    }

    @Transactional
    public void surDossierEnvoye(UUID ownerId, Instant envoyeLe) {
        users.findById(ownerId).ifPresentOrElse(
                user -> {
                    if (!user.demanderGerance(envoyeLe)) {
                        LOG.info("Dossier de terrain envoyé : compte {} déjà en {}, inchangé",
                                ownerId, user.getManagerStatus());
                    }
                },
                // Compte inconnu : on l'écrit et on continue, sans bloquer les messages suivants.
                () -> LOG.warn("Dossier de terrain envoyé pour un compte inconnu : {}", ownerId));
    }
}
