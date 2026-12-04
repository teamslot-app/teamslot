package ma.teamslot.venue.adapter.out.persistence;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/** SCRUM-144 : table venue_application_photo (migration V4). */
@Entity
@Table(name = "venue_application_photo")
public class DossierTerrainPhotoEntity {

  @Id private UUID id;
  private UUID applicationId;
  private String objectKey;
  private String contentType;
  private long sizeBytes;
  private int position;
  private Instant createdAt;

  protected DossierTerrainPhotoEntity() {}

  public DossierTerrainPhotoEntity(
      UUID id,
      UUID applicationId,
      String objectKey,
      String contentType,
      long sizeBytes,
      int position,
      Instant now) {
    this.id = id;
    this.applicationId = applicationId;
    this.objectKey = objectKey;
    this.contentType = contentType;
    this.sizeBytes = sizeBytes;
    this.position = position;
    this.createdAt = now;
  }

  public UUID getId() {
    return id;
  }

  public UUID getApplicationId() {
    return applicationId;
  }

  public String getObjectKey() {
    return objectKey;
  }

  public String getContentType() {
    return contentType;
  }

  public long getSizeBytes() {
    return sizeBytes;
  }

  public int getPosition() {
    return position;
  }

  public Instant getCreatedAt() {
    return createdAt;
  }
}
