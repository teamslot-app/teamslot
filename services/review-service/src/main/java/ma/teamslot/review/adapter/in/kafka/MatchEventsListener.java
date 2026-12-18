package ma.teamslot.review.adapter.in.kafka;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import ma.teamslot.events.Correlation;
import ma.teamslot.events.EventEnvelope;
import ma.teamslot.events.EventReader;
import ma.teamslot.events.IdempotentProcessor;
import ma.teamslot.review.application.ReviewService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

/**
 * SCRUM-166 : match.result_confirmed (userIds : match joué ; sideA, sideB et score : victoires ; SCRUM-169 : teamA,
 * teamB et score : bilan des équipes), match.mvp_elected (userIds : MVP) et match.no_show
 * (absentUserIds), produits par match-service. Une seule fois par événement, puis une seule fois par match.
 */
@Component
@ConditionalOnProperty(name = "teamslot.review.consumers.enabled", havingValue = "true", matchIfMissing = true)
public class MatchEventsListener {

    static final String RESULTAT = "match.result_confirmed";
    static final String MVP = "match.mvp_elected";
    static final String ABSENCES = "match.no_show";
    private static final Logger LOG = LoggerFactory.getLogger(MatchEventsListener.class);

    private final EventReader lecteur;
    private final IdempotentProcessor processeur;
    private final ReviewService service;

    public MatchEventsListener(EventReader lecteur, IdempotentProcessor processeur, ReviewService service) {
        this.lecteur = lecteur;
        this.processeur = processeur;
        this.service = service;
    }

    @KafkaListener(topics = {RESULTAT, MVP, ABSENCES})
    public void recevoir(String message) {
        EventEnvelope<JsonNode> e = lecteur.lire(message);
        if (e.version() != 1 || !"match-service".equals(e.producer())) {
            LOG.info("Evenement ignore {} ({} v{})", e.eventId(), e.type(), e.version());
            return;
        }
        JsonNode data = e.data();
        UUID match = UUID.fromString(data.get("matchId").asText());
        Runnable traitement = switch (e.type()) {
            case RESULTAT -> () -> service.surMatchJoue(match, ids(data, "userIds"), gagnants(data), equipes(data));
            case MVP -> () -> service.surMvp(match, ids(data, "userIds"));
            case ABSENCES -> () -> service.surAbsences(match, ids(data, "absentUserIds"), e.occurredAt());
            default -> null;
        };
        if (traitement == null) {
            LOG.info("Evenement ignore {} ({})", e.eventId(), e.type());
            return;
        }
        Correlation.pendant(e.correlationId(), () -> processeur.traiterUneFois(e.eventId(), traitement));
    }

    /** Côté qui a le plus de buts ; match nul ou côtés absents : personne. */
    static List<UUID> gagnants(JsonNode data) {
        int a = data.path("scoreA").asInt(0);
        int b = data.path("scoreB").asInt(0);
        if (a == b) {
            return List.of();
        }
        return ids(data, a > b ? "sideA" : "sideB");
    }

    /** SCRUM-169 : teamA et teamB d'un match entre équipes ; null si l'un manque (match entre amis, ancien événement). */
    static ReviewService.ScoreEquipes equipes(JsonNode data) {
        JsonNode a = data.get("teamA");
        JsonNode b = data.get("teamB");
        if (a == null || b == null || !a.isString() || !b.isString()) {
            return null;
        }
        return new ReviewService.ScoreEquipes(UUID.fromString(a.asText()), UUID.fromString(b.asText()),
                data.path("scoreA").asInt(0), data.path("scoreB").asInt(0));
    }

    /** Champ absent (événement écrit avant SCRUM-165) : liste vide, rien n'est compté. */
    static List<UUID> ids(JsonNode data, String champ) {
        List<UUID> ids = new ArrayList<>();
        JsonNode liste = data.get(champ);
        if (liste != null && liste.isArray()) {
            liste.forEach(n -> ids.add(UUID.fromString(n.asText())));
        }
        return ids;
    }
}
