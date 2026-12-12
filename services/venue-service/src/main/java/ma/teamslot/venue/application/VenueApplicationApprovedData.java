package ma.teamslot.venue.application;

import java.time.Instant;
import java.util.UUID;

/**
 * Champ data de venue.application_approved (docs/events.md 1.7) : identity-service le consomme pour
 * donner au propriétaire le rôle VENUE_MANAGER. Ni le nom de l'administrateur ni le contenu du dossier.
 */
public record VenueApplicationApprovedData(
    UUID applicationId, UUID ownerId, UUID venueId, Instant decidedAt) {}
