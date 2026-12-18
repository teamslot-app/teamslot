package ma.teamslot.match.application;

import java.util.Optional;
import java.util.UUID;

/**
 * SCRUM-164 : capitaine de chaque équipe, projeté depuis les événements de team-service (team.created,
 * team.captain_changed). match-service décide seul, sans appel synchrone vers team-service.
 */
public interface TeamCaptains {

    Optional<UUID> capitaine(UUID teamId);

    void definir(UUID teamId, UUID capitaine);

    /** Équipes dont ce joueur est capitaine (projection des événements de team-service). */
    java.util.List<UUID> equipesDe(UUID capitaine);

    /** Membres connus de l'équipe, capitaine compris (team.member_joined / team.member_left), pour les victoires. */
    java.util.Set<UUID> membres(UUID teamId);

    void ajouterMembre(UUID teamId, UUID joueur);

    void retirerMembre(UUID teamId, UUID joueur);
}
