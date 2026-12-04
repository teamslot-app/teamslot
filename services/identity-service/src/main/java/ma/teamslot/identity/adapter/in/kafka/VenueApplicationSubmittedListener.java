package ma.teamslot.identity.adapter.in.kafka;

import ma.teamslot.events.Correlation;
import ma.teamslot.events.EventEnvelope;
import ma.teamslot.events.EventReader;
import ma.teamslot.events.IdempotentProcessor;
import ma.teamslot.identity.application.DemandeGerantService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * SCRUM-144 : lit venue.application_submitted et passe le compte en managerStatus = PENDING,
 * une seule fois par événement (idempotent). Désactivable avec teamslot.identity.consumers.enabled=false
 * (tests sans Kafka).
 */
@Component
@ConditionalOnProperty(name = "teamslot.identity.consumers.enabled", havingValue = "true", matchIfMissing = true)
public class VenueApplicationSubmittedListener {

    static final String TOPIC = "venue.application_submitted";
    private static final int VERSION_LUE = 1;
    private static final Logger LOG = LoggerFactory.getLogger(VenueApplicationSubmittedListener.class);

    private final EventReader lecteur;
    private final IdempotentProcessor processeur;
    private final JsonMapper json;
    private final DemandeGerantService service;

    public VenueApplicationSubmittedListener(EventReader lecteur, IdempotentProcessor processeur,
                                             JsonMapper json, DemandeGerantService service) {
        this.lecteur = lecteur;
        this.processeur = processeur;
        this.json = json;
        this.service = service;
    }

    @KafkaListener(topics = TOPIC)
    public void recevoir(String message) {
        EventEnvelope<JsonNode> evenement = lecteur.lire(message);
        if (!TOPIC.equals(evenement.type()) || evenement.version() != VERSION_LUE) {
            LOG.info("Evenement ignore {} ({} v{})", evenement.eventId(), evenement.type(), evenement.version());
            return;
        }
        VenueApplicationSubmittedData data = json.treeToValue(evenement.data(), VenueApplicationSubmittedData.class);
        Correlation.pendant(evenement.correlationId(),
                () -> processeur.traiterUneFois(evenement.eventId(),
                        () -> service.surDossierEnvoye(data.ownerId(), data.submittedAt())));
    }
}
