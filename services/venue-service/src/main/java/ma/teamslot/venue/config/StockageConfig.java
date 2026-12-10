package ma.teamslot.venue.config;

import java.net.URI;
import ma.teamslot.venue.adapter.out.stockage.S3Stockage;
import ma.teamslot.venue.adapter.out.stockage.StockageIndisponible;
import ma.teamslot.venue.application.StockageFichiers;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.checksums.RequestChecksumCalculation;
import software.amazon.awssdk.core.checksums.ResponseChecksumValidation;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3Configuration;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;

/**
 * SCRUM-144 : stockage des fichiers. Les identifiants viennent de variables d'environnement
 * (SealedSecret sur le cluster), jamais du dépôt.
 *
 * <p>Deux adresses : {@code endpoint} sert au service pour écrire (adresse interne, par exemple
 * http://minio:9000), {@code public-endpoint} sert à signer les liens que le navigateur ouvrira.
 */
@Configuration
public class StockageConfig {

  /**
   * Un seul bean (pas deux beans conditionnels) : S3Stockage si le stockage est configuré,
   * sinon StockageIndisponible (503 sur les routes de fichiers).
   */
  @Bean
  StockageFichiers stockageFichiers(
      @Value("${teamslot.stockage.endpoint:}") String endpoint,
      @Value("${teamslot.stockage.public-endpoint:}") String endpointPublic,
      @Value("${teamslot.stockage.region:us-east-1}") String region,
      @Value("${teamslot.stockage.access-key:}") String accessKey,
      @Value("${teamslot.stockage.secret-key:}") String secretKey,
      @Value("${teamslot.stockage.bucket-photos:terrains-photos}") String bucketPhotos,
      @Value("${teamslot.stockage.bucket-patentes:terrains-patentes}") String bucketPatentes) {
    if (endpoint.isBlank()) {
      return new StockageIndisponible();
    }
    // Sans adresse publique (développement local, tests), les liens sont signés pour l'adresse interne.
    String adresseDesLiens = endpointPublic.isBlank() ? endpoint : endpointPublic;
    StaticCredentialsProvider identifiants =
        StaticCredentialsProvider.create(AwsBasicCredentials.create(accessKey, secretKey));
    // MinIO : adresses de la forme http://minio:9000/bucket/cle (et non bucket.minio:9000)
    S3Configuration cheminDansLUrl = S3Configuration.builder().pathStyleAccessEnabled(true).build();
    S3Client client =
        S3Client.builder()
            .endpointOverride(URI.create(endpoint))
            .region(Region.of(region))
            .credentialsProvider(identifiants)
            // Garage refuse l'envoi signé par morceaux du SDK ("Invalid payload signature")
            .serviceConfiguration(
                S3Configuration.builder().pathStyleAccessEnabled(true).chunkedEncodingEnabled(false).build())
            .requestChecksumCalculation(RequestChecksumCalculation.WHEN_REQUIRED)
            .responseChecksumValidation(ResponseChecksumValidation.WHEN_REQUIRED)
            .build();
    S3Presigner presigner =
        S3Presigner.builder()
            .endpointOverride(URI.create(adresseDesLiens))
            .region(Region.of(region))
            .credentialsProvider(identifiants)
            .serviceConfiguration(cheminDansLUrl)
            .build();
    return new S3Stockage(client, presigner, bucketPhotos, bucketPatentes);
  }
}
