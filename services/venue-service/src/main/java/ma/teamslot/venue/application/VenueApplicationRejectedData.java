package ma.teamslot.venue.application;

import java.time.Instant;
import java.util.UUID;

/**
 * Champ data de venue.application_rejected (docs/events.md 1.7). Sans le motif : texte libre écrit par
 * une personne, lu par le propriétaire dans son dossier, qu'on ne fait pas circuler dans Kafka.
 */
public record VenueApplicationRejectedData(UUID applicationId, UUID ownerId, Instant decidedAt) {}
