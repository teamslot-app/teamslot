package ma.teamslot.match.application;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * SCRUM-164 et SCRUM-165 : ce qu'il faut savoir d'un match pour un défi, un score ou un vote.
 * defi et resultat sont null tant qu'ils n'existent pas ; votes : votant -> participant élu ;
 * absents : participants signalés absents par l'organisateur (vide si aucun signalement).
 */
public record MatchCompetition(UUID id, UUID organisateur, String statut, String kind, Instant debut,
                               List<ParticipantAvecCote> participants, Defi defi, Resultat resultat,
                               Map<UUID, UUID> votes, boolean mvpElu, List<UUID> absents) {

    static final String ANNULE = "CANCELLED";
    static final String ENTRE_EQUIPES = "TEAM_VS_TEAM";

    boolean annule() {
        return ANNULE.equals(statut);
    }

    boolean entreEquipes() {
        return ENTRE_EQUIPES.equals(kind) && defi != null && !defi.enAttente();
    }
}
