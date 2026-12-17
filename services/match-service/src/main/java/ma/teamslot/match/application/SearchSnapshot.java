package ma.teamslot.match.application;

import java.time.Instant;
import java.util.UUID;

/** Public discovery fields only. Closed/private matches carry only their ID and revision. */
public record SearchSnapshot(UUID matchId, long revision, boolean available,
                             UUID venueId, Instant startsAt, int openSpots, int maxPlayers) {}
