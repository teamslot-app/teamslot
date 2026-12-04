package ma.teamslot.venue.application;

import java.time.Instant;
import java.util.UUID;

/**
 * Champ data de venue.application_submitted (docs/events.md 1.6) : identity-service le consomme
 * et passe le compte en managerStatus PENDING. Aucun contenu du dossier, aucun fichier.
 */
public record VenueApplicationSubmittedData(UUID applicationId, UUID ownerId, Instant submittedAt) {}
