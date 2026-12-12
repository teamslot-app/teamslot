package ma.teamslot.venue.application;

import java.time.Instant;
import java.util.UUID;

/** SCRUM-137 : une ligne de la liste de l'administrateur (AdminVenueApplicationSummary). */
public record AdminDossierResume(
    UUID id, UUID ownerId, String status, String name, String address, Instant submittedAt) {}
