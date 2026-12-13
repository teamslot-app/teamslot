package ma.teamslot.identity.adapter.in.kafka;

import ma.teamslot.identity.application.DemandeGerantService;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/**
 * SCRUM-137 : lit venue.application_approved et donne au propriétaire le rôle VENUE_MANAGER (managerStatus APPROVED),
 * une seule fois par événement (idempotent, voir TraitementEvenementDossier). Désactivable avec
 * teamslot.identity.consumers.enabled=false (tests sans Kafka).
 */
@Component
@ConditionalOnProperty(name = "teamslot.identity.consumers.enabled", havingValue = "true", matchIfMissing = true)
public class VenueApplicationApprovedListener {

    static final String TOPIC = "venue.application_approved";

    private final TraitementEvenementDossier traitement;
    private final DemandeGerantService service;

    public VenueApplicationApprovedListener(TraitementEvenementDossier traitement, DemandeGerantService service) {
        this.traitement = traitement;
        this.service = service;
    }

    @KafkaListener(topics = TOPIC)
    public void recevoir(String message) {
        traitement.traiter(message, TOPIC, VenueApplicationApprovedData.class,
                data -> service.surDossierValide(data.ownerId()));
    }
}
