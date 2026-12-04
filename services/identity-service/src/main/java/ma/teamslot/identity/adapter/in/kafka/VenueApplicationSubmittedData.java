package ma.teamslot.identity.adapter.in.kafka;

import java.time.Instant;
import java.util.UUID;

/** Champ data de venue.application_submitted (docs/events.md 1.6). */
public record VenueApplicationSubmittedData(UUID applicationId, UUID ownerId, Instant submittedAt) {
}
