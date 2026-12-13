package ma.teamslot.identity.adapter.in.kafka;

import java.time.Instant;
import java.util.UUID;

/** Champ data de venue.application_rejected (docs/events.md 1.7). */
public record VenueApplicationRejectedData(UUID applicationId, UUID ownerId, Instant decidedAt) {
}
