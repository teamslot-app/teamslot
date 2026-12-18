package ma.teamslot.match.adapter.in.kafka;

import java.util.UUID;
import ma.teamslot.events.Correlation;
import ma.teamslot.events.EventEnvelope;
import ma.teamslot.events.EventReader;
import ma.teamslot.events.IdempotentProcessor;
import ma.teamslot.match.application.TeamCaptainsProjection;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

/**
 * SCRUM-164 : capitaine de chaque équipe, d'après team.created (captainId) et team.captain_changed (newCaptainId) ;
 * membres d'après team.member_joined et team.member_left (userId), pour les victoires des joueurs d'un défi.
 * Une seule fois par événement ; seuls les événements produits par team-service sont lus.
 */
@Component
@ConditionalOnProperty(name = "teamslot.match.consumers.enabled", havingValue = "true", matchIfMissing = true)
public class TeamEventsListener {

    static final String EQUIPE_CREEE = "team.created";
    static final String CAPITAINE_CHANGE = "team.captain_changed";
    static final String MEMBRE_ARRIVE = "team.member_joined";
    static final String MEMBRE_PARTI = "team.member_left";
    private static final Logger LOG = LoggerFactory.getLogger(TeamEventsListener.class);

    private final EventReader lecteur;
    private final IdempotentProcessor processeur;
    private final TeamCaptainsProjection projection;

    public TeamEventsListener(EventReader lecteur, IdempotentProcessor processeur, TeamCaptainsProjection projection) {
        this.lecteur = lecteur;
        this.processeur = processeur;
        this.projection = projection;
    }

    @KafkaListener(topics = {EQUIPE_CREEE, CAPITAINE_CHANGE, MEMBRE_ARRIVE, MEMBRE_PARTI})
    public void recevoir(String message) {
        EventEnvelope<JsonNode> evenement = lecteur.lire(message);
        String champ = switch (evenement.type()) {
            case EQUIPE_CREEE -> "captainId";
            case CAPITAINE_CHANGE -> "newCaptainId";
            case MEMBRE_ARRIVE, MEMBRE_PARTI -> "userId";
            default -> null;
        };
        if (champ == null || evenement.version() != 1 || !"team-service".equals(evenement.producer())) {
            LOG.info("Evenement ignore {} ({} v{})", evenement.eventId(), evenement.type(), evenement.version());
            return;
        }
        UUID equipe = UUID.fromString(evenement.data().get("teamId").asText());
        UUID joueur = UUID.fromString(evenement.data().get(champ).asText());
        Runnable action = switch (evenement.type()) {
            case MEMBRE_ARRIVE -> () -> projection.surMembreArrive(equipe, joueur);
            case MEMBRE_PARTI -> () -> projection.surMembreParti(equipe, joueur);
            default -> () -> projection.surCapitaine(equipe, joueur);
        };
        Correlation.pendant(evenement.correlationId(), () -> processeur.traiterUneFois(evenement.eventId(), action));
    }
}
