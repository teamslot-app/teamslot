package ma.teamslot.venue.adapter.out.stockage;

import java.net.URI;
import java.time.Duration;
import java.time.Instant;
import ma.teamslot.venue.application.StockageFichiers;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;
import software.amazon.awssdk.services.s3.presigner.model.PresignedGetObjectRequest;

/**
 * SCRUM-144 : adaptateur S3 du port StockageFichiers (MinIO parle l'API S3).
 * Créé par StockageConfig seulement si le stockage est configuré.
 */
public class S3Stockage implements StockageFichiers {

  private final S3Client client;
  private final S3Presigner presigner;
  private final String bucketPhotos;
  private final String bucketPatentes;

  public S3Stockage(
      S3Client client, S3Presigner presigner, String bucketPhotos, String bucketPatentes) {
    this.client = client;
    this.presigner = presigner;
    this.bucketPhotos = bucketPhotos;
    this.bucketPatentes = bucketPatentes;
  }

  @Override
  public void deposer(Espace espace, String cle, byte[] contenu, String contentType) {
    client.putObject(
        PutObjectRequest.builder()
            .bucket(bucket(espace))
            .key(cle)
            .contentType(contentType)
            .contentLength((long) contenu.length)
            .build(),
        RequestBody.fromBytes(contenu));
  }

  @Override
  public void supprimer(Espace espace, String cle) {
    client.deleteObject(DeleteObjectRequest.builder().bucket(bucket(espace)).key(cle).build());
  }

  @Override
  public LienTemporaire lienTelechargement(Espace espace, String cle, Duration duree) {
    GetObjectRequest lecture =
        GetObjectRequest.builder()
            .bucket(bucket(espace))
            .key(cle)
            // Force le téléchargement : un PDF piégé n'est jamais affiché dans une page.
            .responseContentDisposition("attachment")
            .build();
    PresignedGetObjectRequest signe =
        presigner.presignGetObject(
            GetObjectPresignRequest.builder()
                .signatureDuration(duree)
                .getObjectRequest(lecture)
                .build());
    Instant expiration = signe.expiration();
    return new LienTemporaire(URI.create(signe.url().toString()), expiration);
  }

  private String bucket(Espace espace) {
    return switch (espace) {
      case PHOTOS -> bucketPhotos;
      case PATENTES -> bucketPatentes;
    };
  }
}
