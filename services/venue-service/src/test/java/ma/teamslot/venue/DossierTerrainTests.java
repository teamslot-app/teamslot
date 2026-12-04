package ma.teamslot.venue;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Map;
import java.util.UUID;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.testcontainers.containers.MinIOContainer;
import org.testcontainers.utility.DockerImageName;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.sync.ResponseTransformer;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3Configuration;

/**
 * SCRUM-144 : dossier de terrain, avec un vrai PostgreSQL et un vrai MinIO (Testcontainers).
 * Les cas viennent des critères du ticket : refus (401, 404, 400, 409) autant que cas qui marchent.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class DossierTerrainTests {

  private static final String ME = "/api/v1/venue-applications/me";
  private static final String PHOTOS = "terrains-photos";
  private static final String PATENTES = "terrains-patentes";

  /**
   * Photo de test générée pour TeamSlot (aplat vert, 64 x 48), avec un EXIF qui contient
   * Make = « CanonTest » et une position GPS (31°37' N, 8° W). Aucune licence en jeu.
   */
  private static final byte[] PHOTO_AVEC_GPS =
      Base64.getDecoder()
          .decode(
              "/9j/4AAQSkZJRgABAQAAAQABAAD/4QCeRXhpZgAATU0AKgAAAAgAAgEPAAIAAAAKAAAAJoglAAQAAAABAAAAMAAAAABDYW5vblRlc3QAAAQAAQACAAAAAk4AAAAAAgAFAAAAAwAAAGYAAwACAAAAAlcAAAAABAAFAAAAAwAAAH4AAAAAAAAAHwAAAAEAAAAlAAAAAQAAAAAAAAABAAAACAAAAAEAAAAAAAAAAQAAAAAAAAAB/9sAQwAIBgYHBgUIBwcHCQkICgwUDQwLCwwZEhMPFB0aHx4dGhwcICQuJyAiLCMcHCg3KSwwMTQ0NB8nOT04MjwuMzQy/9sAQwEJCQkMCwwYDQ0YMiEcITIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIy/8AAEQgAMABAAwEiAAIRAQMRAf/EAB8AAAEFAQEBAQEBAAAAAAAAAAABAgMEBQYHCAkKC//EALUQAAIBAwMCBAMFBQQEAAABfQECAwAEEQUSITFBBhNRYQcicRQygZGhCCNCscEVUtHwJDNicoIJChYXGBkaJSYnKCkqNDU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6g4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2drh4uPk5ebn6Onq8fLz9PX29/j5+v/EAB8BAAMBAQEBAQEBAQEAAAAAAAABAgMEBQYHCAkKC//EALURAAIBAgQEAwQHBQQEAAECdwABAgMRBAUhMQYSQVEHYXETIjKBCBRCkaGxwQkjM1LwFWJy0QoWJDThJfEXGBkaJicoKSo1Njc4OTpDREVGR0hJSlNUVVZXWFlaY2RlZmdoaWpzdHV2d3h5eoKDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uLj5OXm5+jp6vLz9PX29/j5+v/aAAwDAQACEQMRAD8A5CiiivLPmQooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKAP//Z");

  private static final byte[] PDF =
      "%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n"
          .getBytes(StandardCharsets.US_ASCII);

  /** Un exécutable Windows (en-tête « MZ ») renommé en photo. */
  private static final byte[] EXECUTABLE = {'M', 'Z', (byte) 0x90, 0, 3, 0, 0, 0, 4, 0, 0, 0};

  /**
   * minio/minio n'existe plus sur Docker Hub (retiré par MinIO en septembre 2026) : image Chainguard,
   * maintenue, sans root (utilisateur 65532), épinglée par empreinte. Le dossier /data est un tmpfs
   * ouvert en écriture, pour que l'utilisateur non root puisse y écrire.
   */
  static final MinIOContainer MINIO =
      new MinIOContainer(
              DockerImageName.parse(
                      "cgr.dev/chainguard/minio@sha256:33c0bd052ced5ed23feb802e08c43dc241129ceeccec4182be87fdfb7cccfcf7")
                  .asCompatibleSubstituteFor("minio/minio"))
          .withTmpFs(Map.of("/data", "rw,mode=1777"));

  static {
    MINIO.start();
  }

  @DynamicPropertySource
  static void stockage(DynamicPropertyRegistry registry) {
    registry.add("teamslot.stockage.endpoint", MINIO::getS3URL);
    registry.add("teamslot.stockage.access-key", MINIO::getUserName);
    registry.add("teamslot.stockage.secret-key", MINIO::getPassword);
    registry.add("teamslot.stockage.bucket-photos", () -> PHOTOS);
    registry.add("teamslot.stockage.bucket-patentes", () -> PATENTES);
  }

  @Autowired MockMvc mockMvc;
  @Autowired JdbcTemplate jdbc;

  @BeforeAll
  static void creerLesBuckets() {
    try (S3Client s3 = clientS3()) {
      s3.createBucket(b -> b.bucket(PHOTOS));
      s3.createBucket(b -> b.bucket(PATENTES));
    }
  }

  @BeforeEach
  void viderLesDossiers() {
    jdbc.update("delete from venue_application_photo");
    jdbc.update("delete from venue_application");
    jdbc.update("delete from outbox_event");
  }

  // ---------- Accès ----------

  @Test
  void sans_jeton_401() throws Exception {
    mockMvc.perform(get(ME)).andExpect(status().isUnauthorized());
    mockMvc.perform(fichier(HttpMethod.POST, "/photos", "photo.jpg", jpeg())).andExpect(status().isUnauthorized());
  }

  @Test
  void proprietaire_lit_son_dossier_200() throws Exception {
    UUID proprietaire = UUID.randomUUID();
    mockMvc.perform(put(ME).with(jeton(proprietaire)).contentType(MediaType.APPLICATION_JSON).content(brouillon()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("BROUILLON"));
    mockMvc.perform(get(ME).with(jeton(proprietaire)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.name").value("Terrain Guéliz"))
        .andExpect(jsonPath("$.pricePerHour.amount").value(15000))
        .andExpect(jsonPath("$.equipment[0].name").value("Chasubles"));
  }

  @Test
  void un_autre_compte_ne_voit_pas_le_dossier_404() throws Exception {
    UUID proprietaire = UUID.randomUUID();
    UUID intrus = UUID.randomUUID();
    mockMvc.perform(put(ME).with(jeton(proprietaire)).contentType(MediaType.APPLICATION_JSON).content(brouillon()))
        .andExpect(status().isOk());
    String photoId = idDe(ajouterPhoto(proprietaire, jpeg()));

    // Pour l'intrus, « /me » est son propre dossier, qui n'existe pas : il n'apprend rien.
    mockMvc.perform(get(ME).with(jeton(intrus))).andExpect(status().isNotFound());
    mockMvc.perform(get(ME + "/patente").with(jeton(intrus))).andExpect(status().isNotFound());
    mockMvc.perform(delete(ME + "/photos/" + photoId).with(jeton(intrus))).andExpect(status().isNotFound());
    assertThat(compter("venue_application_photo")).isEqualTo(1);
  }

  // ---------- Fichiers ----------

  @Test
  void executable_renomme_en_jpg_400() throws Exception {
    UUID proprietaire = dossierCree();
    mockMvc.perform(fichier(HttpMethod.POST, "/photos", "photo.jpg", EXECUTABLE).with(jeton(proprietaire)))
        .andExpect(status().isBadRequest());
    mockMvc.perform(fichier(HttpMethod.PUT, "/patente", "patente.pdf", EXECUTABLE).with(jeton(proprietaire)))
        .andExpect(status().isBadRequest());
    assertThat(compter("venue_application_photo")).isZero();
  }

  @Test
  void fichier_de_6_mo_400() throws Exception {
    UUID proprietaire = dossierCree();
    byte[] six = new byte[6 * 1024 * 1024];
    System.arraycopy(PDF, 0, six, 0, PDF.length);
    mockMvc.perform(fichier(HttpMethod.PUT, "/patente", "patente.pdf", six).with(jeton(proprietaire)))
        .andExpect(status().isBadRequest());
  }

  @Test
  void septieme_photo_400() throws Exception {
    UUID proprietaire = dossierCree();
    for (int i = 0; i < 6; i++) {
      ajouterPhoto(proprietaire, jpeg());
    }
    mockMvc.perform(fichier(HttpMethod.POST, "/photos", "photo.jpg", jpeg()).with(jeton(proprietaire)))
        .andExpect(status().isBadRequest());
    assertThat(compter("venue_application_photo")).isEqualTo(6);
  }

  @Test
  void photo_avec_gps_stockee_sans_exif() throws Exception {
    assertThat(new String(PHOTO_AVEC_GPS, StandardCharsets.ISO_8859_1)).contains("Exif", "CanonTest");
    UUID proprietaire = dossierCree();
    ajouterPhoto(proprietaire, PHOTO_AVEC_GPS);

    String cle = jdbc.queryForObject("select object_key from venue_application_photo", String.class);
    byte[] stocke;
    try (S3Client s3 = clientS3()) {
      stocke = s3.getObject(b -> b.bucket(PHOTOS).key(cle), ResponseTransformer.toBytes()).asByteArray();
    }
    String brut = new String(stocke, StandardCharsets.ISO_8859_1);
    assertThat(brut).doesNotContain("Exif").doesNotContain("CanonTest");
    assertThat(ImageIO.read(new java.io.ByteArrayInputStream(stocke)).getWidth()).isEqualTo(64);
  }

  @Test
  void supprimer_une_photo_204_et_lobjet_disparait() throws Exception {
    UUID proprietaire = dossierCree();
    String photoId = idDe(ajouterPhoto(proprietaire, png()));
    String cle = jdbc.queryForObject("select object_key from venue_application_photo", String.class);

    mockMvc.perform(delete(ME + "/photos/" + photoId).with(jeton(proprietaire))).andExpect(status().isNoContent());
    assertThat(compter("venue_application_photo")).isZero();
    try (S3Client s3 = clientS3()) {
      assertThat(s3.listObjectsV2(b -> b.bucket(PHOTOS)).contents()).noneMatch(o -> o.key().equals(cle));
    }
  }

  @Test
  void lien_de_patente_temporaire_et_force_le_telechargement() throws Exception {
    UUID proprietaire = dossierCree();
    mockMvc.perform(fichier(HttpMethod.PUT, "/patente", "patente.pdf", PDF).with(jeton(proprietaire)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.contentType").value("application/pdf"));

    String reponse =
        mockMvc.perform(get(ME + "/patente").with(jeton(proprietaire)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.expiresAt").exists())
            .andReturn().getResponse().getContentAsString();
    assertThat(reponse)
        .contains("X-Amz-Signature")
        .contains("response-content-disposition=attachment");

    // Sans signature, l'objet n'est pas lisible : la patente n'est jamais publique.
    String cle = jdbc.queryForObject("select patente_key from venue_application", String.class);
    var connexion = (java.net.HttpURLConnection)
        URI.create(MINIO.getS3URL() + "/" + PATENTES + "/" + cle).toURL().openConnection();
    assertThat(connexion.getResponseCode()).isEqualTo(403);
  }

  // ---------- Envoi ----------

  @Test
  void envoi_sans_patente_409() throws Exception {
    UUID proprietaire = dossierCree();
    ajouterPhoto(proprietaire, jpeg());
    mockMvc.perform(post(ME + "/submit").with(jeton(proprietaire)))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.type").value("https://teamslot.app/problems/application-incomplete"))
        .andExpect(jsonPath("$.missing[0]").value("patente"));
  }

  @Test
  void envoi_passe_en_attente_et_ecrit_levenement_dans_loutbox() throws Exception {
    UUID proprietaire = dossierComplet();
    mockMvc.perform(post(ME + "/submit").with(jeton(proprietaire)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("EN_ATTENTE"))
        .andExpect(jsonPath("$.submittedAt").exists());

    assertThat(
            jdbc.queryForObject(
                "select count(*) from outbox_event where event_type = 'venue.application_submitted'"
                    + " and payload::text like ?",
                Long.class,
                "%" + proprietaire + "%"))
        .isEqualTo(1L);
    // Le dossier ne crée aucun terrain : c'est la validation par l'admin (SCRUM-137) qui le fera.
    assertThat(compter("venue")).isEqualTo(compterAvant);
  }

  @Test
  void dossier_envoye_non_modifiable_409() throws Exception {
    UUID proprietaire = dossierComplet();
    mockMvc.perform(post(ME + "/submit").with(jeton(proprietaire))).andExpect(status().isOk());

    mockMvc.perform(put(ME).with(jeton(proprietaire)).contentType(MediaType.APPLICATION_JSON).content(brouillon()))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.type").value("https://teamslot.app/problems/application-not-editable"));
    mockMvc.perform(fichier(HttpMethod.POST, "/photos", "photo.jpg", jpeg()).with(jeton(proprietaire)))
        .andExpect(status().isConflict());
    mockMvc.perform(post(ME + "/submit").with(jeton(proprietaire))).andExpect(status().isConflict());
  }

  // ---------- Outils ----------

  private long compterAvant;

  private UUID dossierCree() throws Exception {
    UUID proprietaire = UUID.randomUUID();
    mockMvc.perform(put(ME).with(jeton(proprietaire)).contentType(MediaType.APPLICATION_JSON).content(brouillon()))
        .andExpect(status().isOk());
    return proprietaire;
  }

  private UUID dossierComplet() throws Exception {
    compterAvant = compter("venue");
    UUID proprietaire = dossierCree();
    ajouterPhoto(proprietaire, jpeg());
    mockMvc.perform(fichier(HttpMethod.PUT, "/patente", "patente.pdf", PDF).with(jeton(proprietaire)))
        .andExpect(status().isOk());
    return proprietaire;
  }

  private String ajouterPhoto(UUID proprietaire, byte[] contenu) throws Exception {
    return mockMvc.perform(fichier(HttpMethod.POST, "/photos", "photo.jpg", contenu).with(jeton(proprietaire)))
        .andExpect(status().isCreated())
        .andReturn().getResponse().getContentAsString();
  }

  private static String idDe(String json) {
    int debut = json.indexOf("\"id\":\"") + 6;
    return json.substring(debut, json.indexOf('"', debut));
  }

  private long compter(String table) {
    return jdbc.queryForObject("select count(*) from " + table, Long.class);
  }

  /** Le Content-Type annoncé est volontairement faux : le service ne doit pas s'y fier. */
  private static MockMultipartHttpServletRequestBuilder fichier(
      HttpMethod methode, String chemin, String nom, byte[] contenu) {
    MockMultipartHttpServletRequestBuilder requete = multipart(methode, URI.create(ME + chemin));
    requete.file(new MockMultipartFile("file", nom, "image/jpeg", contenu));
    return requete;
  }

  private static RequestPostProcessor jeton(UUID sub) {
    return jwt().jwt(j -> j.subject(sub.toString()).claim("role", "PLAYER"));
  }

  private static String brouillon() {
    return "{\"name\":\"Terrain Guéliz\",\"description\":\"Five synthétique éclairé\","
        + "\"address\":\"Rue de Yougoslavie, Marrakech\",\"latitude\":31.63,\"longitude\":-8.01,"
        + "\"pricePerHour\":{\"amount\":15000,\"currency\":\"MAD\"},\"acceptsOnSitePayment\":true,"
        + "\"equipment\":[{\"name\":\"Chasubles\",\"extraPrice\":{\"amount\":2000,\"currency\":\"MAD\"}}]}";
  }

  private static byte[] jpeg() throws Exception {
    return image("jpeg");
  }

  private static byte[] png() throws Exception {
    return image("png");
  }

  private static byte[] image(String format) throws Exception {
    BufferedImage image = new BufferedImage(40, 30, BufferedImage.TYPE_INT_RGB);
    ByteArrayOutputStream out = new ByteArrayOutputStream();
    ImageIO.write(image, format, out);
    return out.toByteArray();
  }

  private static S3Client clientS3() {
    return S3Client.builder()
        .endpointOverride(URI.create(MINIO.getS3URL()))
        .region(Region.US_EAST_1)
        .credentialsProvider(
            StaticCredentialsProvider.create(
                AwsBasicCredentials.create(MINIO.getUserName(), MINIO.getPassword())))
        .serviceConfiguration(S3Configuration.builder().pathStyleAccessEnabled(true).build())
        .build();
  }
}
