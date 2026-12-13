package ma.teamslot.identity.adapter.in.kafka;

import java.time.Instant;
import java.util.UUID;

/** Champ data de venue.application_approved (docs/events.md 1.7). */
public record VenueApplicationApprovedData(UUID applicationId, UUID ownerId, UUID venueId, Instant decidedAt) {
}
