package ma.teamslot.match.application;

import java.util.UUID;

/**
 * SCRUM-164 : défi d'un match. teamId = équipe qui défie (côté A), opponentTeamId = équipe adverse (côté B) :
 * connue dès le départ pour un défi direct (PRIVATE), posée à l'acceptation pour un défi public.
 */
public record Defi(UUID teamId, UUID opponentTeamId, String visibility, String statut) {

    public static final String EN_ATTENTE = "POSTED";
    public static final String ACCEPTE = "ACCEPTED";

    public boolean enAttente() {
        return EN_ATTENTE.equals(statut);
    }
}
