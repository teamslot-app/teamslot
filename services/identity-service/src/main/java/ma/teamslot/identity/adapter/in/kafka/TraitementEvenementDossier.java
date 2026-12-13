package ma.teamslot.identity.adapter.in.kafka;

import java.util.function.Consumer;

import ma.teamslot.events.Correlation;
import ma.teamslot.events.EventEnvelope;
import ma.teamslot.events.EventReader;
import ma.teamslot.events.IdempotentProcessor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Partie commune des consommateurs des événements du dossier de terrain (SCRUM-144, SCRUM-137) :
 * lire l'enveloppe, ignorer un autre type ou une autre version, puis traiter une seule fois par eventId.
 */
@Component
public class TraitementEvenementDossier {

    private static final int VERSION_LUE = 1;
    private static final Logger LOG = LoggerFactory.getLogger(TraitementEvenementDossier.class);

    private final EventReader lecteur;
    private final IdempotentProcessor processeur;
    private final JsonMapper json;

    public TraitementEvenementDossier(EventReader lecteur, IdempotentProcessor processeur, JsonMapper json) {
        this.lecteur = lecteur;
        this.processeur = processeur;
        this.json = json;
    }

    public <T> void traiter(String message, String typeAttendu, Class<T> classeData, Consumer<T> action) {
        EventEnvelope<JsonNode> evenement = lecteur.lire(message);
        if (!typeAttendu.equals(evenement.type()) || evenement.version() != VERSION_LUE) {
            LOG.info("Evenement ignore {} ({} v{})", evenement.eventId(), evenement.type(), evenement.version());
            return;
        }
        T data = json.treeToValue(evenement.data(), classeData);
        Correlation.pendant(evenement.correlationId(),
                () -> processeur.traiterUneFois(evenement.eventId(), () -> action.accept(data)));
    }
}
