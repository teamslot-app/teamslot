package ma.teamslot.match.application;

import java.time.Instant;
import java.util.UUID;

/** Défi en attente qu'un capitaine peut relever : public, ou direct adressé à l'une de ses équipes. */
public record DefiOuvert(UUID matchId, UUID teamId, UUID opponentTeamId, String visibility, Instant startsAt,
                         UUID venueId) {
}
