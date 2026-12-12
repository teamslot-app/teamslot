package ma.teamslot.venue.adapter.out.persistence;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** SCRUM-144 : table venue_application (migration V4). Un seul dossier par propriétaire. */
@Entity
@Table(name = "venue_application")
public class DossierTerrainEntity {

  public static final String BROUILLON = "BROUILLON";
  public static final String EN_ATTENTE = "EN_ATTENTE";
  public static final String VALIDE = "VALIDE";
  public static final String REFUSE = "REFUSE";

  @Id private UUID id;
  private UUID ownerId;
  private String status;
  private String name;
  private String description;

  /** Liste JSON des équipements proposés (colonne jsonb). */
  @JdbcTypeCode(SqlTypes.JSON)
  private String equipment;

  private String address;
  private Double latitude;
  private Double longitude;
  private Long pricePerHourCents;
  private String currency;
  private boolean acceptsOnSitePayment;
  private String refusalReason;
  private String patenteKey;
  private String patenteContentType;
  private Long patenteSizeBytes;
  private Instant patenteUploadedAt;
  private UUID venueId;
  private Instant submittedAt;
  private Instant createdAt;
  private Instant updatedAt;

  protected DossierTerrainEntity() {}

  /** Nouveau brouillon vide ; le propriétaire est le sub du jeton vérifié. */
  public DossierTerrainEntity(UUID ownerId, Instant now) {
    this.id = UUID.randomUUID();
    this.ownerId = ownerId;
    this.status = BROUILLON;
    this.equipment = "[]";
    this.createdAt = now;
    this.updatedAt = now;
  }

  public boolean estModifiable() {
    return BROUILLON.equals(status) || REFUSE.equals(status);
  }

  /** Champs du brouillon, déjà nettoyés par DossierTerrainService. */
  public record Champs(
      String name,
      String description,
      String address,
      Double latitude,
      Double longitude,
      Long pricePerHourCents,
      String currency,
      boolean acceptsOnSitePayment,
      String equipmentJson) {}

  public void remplacerChamps(Champs champs, Instant now) {
    this.name = champs.name();
    this.description = champs.description();
    this.address = champs.address();
    this.latitude = champs.latitude();
    this.longitude = champs.longitude();
    this.pricePerHourCents = champs.pricePerHourCents();
    this.currency = champs.currency();
    this.acceptsOnSitePayment = champs.acceptsOnSitePayment();
    this.equipment = champs.equipmentJson();
    this.updatedAt = now;
  }

  public void remplacerPatente(String cle, String contentType, long taille, Instant now) {
    this.patenteKey = cle;
    this.patenteContentType = contentType;
    this.patenteSizeBytes = taille;
    this.patenteUploadedAt = now;
    this.updatedAt = now;
  }

  /** BROUILLON ou REFUSE -> EN_ATTENTE ; le motif d'un ancien refus est effacé. */
  public void envoyer(Instant now) {
    this.status = EN_ATTENTE;
    this.refusalReason = null;
    this.submittedAt = now;
    this.updatedAt = now;
  }

  public boolean estEnAttente() {
    return EN_ATTENTE.equals(status);
  }

  /** SCRUM-137 : EN_ATTENTE -> VALIDE, avec le terrain créé (contrainte ck_venue_application_venue). */
  public void valider(UUID venueCree, Instant now) {
    this.status = VALIDE;
    this.venueId = venueCree;
    this.updatedAt = now;
  }

  /** SCRUM-137 : EN_ATTENTE -> REFUSE, avec le motif lu par le propriétaire (ck_venue_application_refusal). */
  public void refuser(String motif, Instant now) {
    this.status = REFUSE;
    this.refusalReason = motif;
    this.updatedAt = now;
  }

  public void toucher(Instant now) {
    this.updatedAt = now;
  }

  public UUID getId() {
    return id;
  }

  public UUID getOwnerId() {
    return ownerId;
  }

  public String getStatus() {
    return status;
  }

  public String getName() {
    return name;
  }

  public String getDescription() {
    return description;
  }

  public String getEquipment() {
    return equipment;
  }

  public String getAddress() {
    return address;
  }

  public Double getLatitude() {
    return latitude;
  }

  public Double getLongitude() {
    return longitude;
  }

  public Long getPricePerHourCents() {
    return pricePerHourCents;
  }

  public String getCurrency() {
    return currency;
  }

  public boolean isAcceptsOnSitePayment() {
    return acceptsOnSitePayment;
  }

  public String getRefusalReason() {
    return refusalReason;
  }

  public String getPatenteKey() {
    return patenteKey;
  }

  public String getPatenteContentType() {
    return patenteContentType;
  }

  public Long getPatenteSizeBytes() {
    return patenteSizeBytes;
  }

  public Instant getPatenteUploadedAt() {
    return patenteUploadedAt;
  }

  public UUID getVenueId() {
    return venueId;
  }

  public Instant getSubmittedAt() {
    return submittedAt;
  }

  public Instant getCreatedAt() {
    return createdAt;
  }

  public Instant getUpdatedAt() {
    return updatedAt;
  }
}
