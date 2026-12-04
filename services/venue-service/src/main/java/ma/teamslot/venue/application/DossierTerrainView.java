package ma.teamslot.venue.application;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import ma.teamslot.venue.domain.Money;

/**
 * SCRUM-144 : le dossier tel que le contrat venue.yaml le décrit (schéma VenueApplication).
 * Ne contient jamais l'emplacement des fichiers dans le stockage (clés des objets).
 */
public record DossierTerrainView(
    UUID id,
    String status,
    String name,
    String description,
    String address,
    Double latitude,
    Double longitude,
    Money pricePerHour,
    boolean acceptsOnSitePayment,
    List<Equipement> equipment,
    List<Photo> photos,
    Patente patente,
    String refusalReason,
    UUID venueId,
    Instant submittedAt,
    Instant createdAt,
    Instant updatedAt) {

  /** Schéma EquipmentInput : un équipement proposé dans le dossier, avec son supplément. */
  public record Equipement(String name, Money extraPrice) {}

  /** Schéma VenueApplicationPhoto. */
  public record Photo(UUID id, String contentType, long sizeBytes, int position) {}

  /** Schéma PatenteInfo. */
  public record Patente(String contentType, long sizeBytes, Instant uploadedAt) {}
}
