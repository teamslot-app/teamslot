package ma.teamslot.identity.adapter.in.kafka;

import ma.teamslot.identity.application.DemandeGerantService;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/**
 * SCRUM-144 : lit venue.application_submitted et passe le compte en managerStatus = PENDING,
 * une seule fois par événement (idempotent, voir TraitementEvenementDossier). Désactivable avec
 * teamslot.identity.consumers.enabled=false (tests sans Kafka).
 */
@Component
@ConditionalOnProperty(name = "teamslot.identity.consumers.enabled", havingValue = "true", matchIfMissing = true)
public class VenueApplicationSubmittedListener {

    static final String TOPIC = "venue.application_submitted";

    private final TraitementEvenementDossier traitement;
    private final DemandeGerantService service;

    public VenueApplicationSubmittedListener(TraitementEvenementDossier traitement, DemandeGerantService service) {
        this.traitement = traitement;
        this.service = service;
    }

    @KafkaListener(topics = TOPIC)
    public void recevoir(String message) {
        traitement.traiter(message, TOPIC, VenueApplicationSubmittedData.class,
                data -> service.surDossierEnvoye(data.ownerId(), data.submittedAt()));
    }
}
