package ma.teamslot.venue;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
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
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3Configuration;

/**
 * SCRUM-137 : routes de l'administrateur, avec un vrai PostgreSQL et un vrai MinIO (Testcontainers).
 * Les refus (401, 403, 404, 400, 409) sont testés autant que les cas qui marchent.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AdministrationDossiersTests {

  private static final String ME = "/api/v1/venue-applications/me";
  private static final String ADMIN = "/api/v1/admin/venue-applications";
  private static final String PHOTOS = "admin-photos";
  private static final String PATENTES = "admin-patentes";

  private static final byte[] PDF =
      "%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n"
          .getBytes(StandardCharsets.US_ASCII);

  /** Même image que DossierTerrainTests (Chainguard, sans root, épinglée par empreinte). */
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
    mockMvc.perform(get(ADMIN)).andExpect(status().isUnauthorized());
    mockMvc.perform(post(ADMIN + "/" + UUID.randomUUID() + "/approve")).andExpect(status().isUnauthorized());
  }

  @Test
  void joueur_et_gerant_403_sur_toutes_les_routes() throws Exception {
    UUID dossier = dossierEnvoye(UUID.randomUUID());
    for (String role : new String[] {"PLAYER", "VENUE_MANAGER"}) {
      RequestPostProcessor jeton = jeton(UUID.randomUUID(), role);
      mockMvc.perform(get(ADMIN).with(jeton)).andExpect(status().isForbidden());
      mockMvc.perform(get(ADMIN + "/" + dossier).with(jeton)).andExpect(status().isForbidden());
      mockMvc.perform(post(ADMIN + "/" + dossier + "/approve").with(jeton)).andExpect(status().isForbidden());
      mockMvc
          .perform(post(ADMIN + "/" + dossier + "/reject").with(jeton).contentType(MediaType.APPLICATION_JSON).content(motif("Patente illisible, merci.")))
          .andExpect(status().isForbidden());
    }
    assertThat(statut(dossier)).isEqualTo("EN_ATTENTE");
  }

  // ---------- Liste ----------

  @Test
  void liste_les_dossiers_en_attente_sans_les_brouillons() throws Exception {
    UUID envoye = dossierEnvoye(UUID.randomUUID());
    dossierBrouillon(UUID.randomUUID());
    mockMvc
        .perform(get(ADMIN).with(admin()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalElements").value(1))
        .andExpect(jsonPath("$.content[0].id").value(envoye.toString()))
        .andExpect(jsonPath("$.content[0].status").value("EN_ATTENTE"))
        .andExpect(jsonPath("$.content[0].name").value("Terrain Guéliz"))
        .andExpect(jsonPath("$.content[0].email").doesNotExist());
    mockMvc.perform(get(ADMIN).param("status", "BROUILLON").with(admin())).andExpect(status().isBadRequest());
    mockMvc.perform(get(ADMIN).param("size", "500").with(admin())).andExpect(status().isBadRequest());
  }

  // ---------- Consultation ----------

  @Test
  void consulte_un_dossier_avec_des_liens_temporaires() throws Exception {
    UUID proprietaire = UUID.randomUUID();
    UUID dossier = dossierEnvoye(proprietaire);
    mockMvc
        .perform(get(ADMIN + "/" + dossier).with(admin()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.ownerId").value(proprietaire.toString()))
        .andExpect(jsonPath("$.application.status").value("EN_ATTENTE"))
        .andExpect(jsonPath("$.photoLinks[0].url").value(org.hamcrest.Matchers.containsString("inline")))
        .andExpect(jsonPath("$.patenteLink.url").value(org.hamcrest.Matchers.containsString("attachment")))
        .andExpect(jsonPath("$.patenteLink.expiresAt").exists());
  }

  @Test
  void un_brouillon_est_introuvable_comme_un_dossier_inconnu_404() throws Exception {
    UUID brouillon = dossierBrouillon(UUID.randomUUID());
    mockMvc.perform(get(ADMIN + "/" + brouillon).with(admin())).andExpect(status().isNotFound());
    mockMvc.perform(get(ADMIN + "/" + UUID.randomUUID()).with(admin())).andExpect(status().isNotFound());
    mockMvc.perform(post(ADMIN + "/" + brouillon + "/approve").with(admin())).andExpect(status().isNotFound());
  }

  // ---------- Validation ----------

  @Test
  void valider_cree_le_terrain_et_les_evenements_une_seule_fois() throws Exception {
    UUID proprietaire = UUID.randomUUID();
    UUID dossier = dossierEnvoye(proprietaire);
    long terrainsAvant = compter("venue");

    mockMvc
        .perform(post(ADMIN + "/" + dossier + "/approve").with(admin()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("VALIDE"))
        .andExpect(jsonPath("$.venueId").exists());

    assertThat(compter("venue")).isEqualTo(terrainsAvant + 1);
    UUID terrain = jdbc.queryForObject("select venue_id from venue_application where id = ?", UUID.class, dossier);
    assertThat(jdbc.queryForObject("select owner_id from venue where id = ?", UUID.class, terrain)).isEqualTo(proprietaire);
    assertThat(jdbc.queryForObject("select count(*) from equipment where venue_id = ?", Long.class, terrain)).isEqualTo(1L);
    assertThat(evenements("venue.created")).isEqualTo(1L);
    assertThat(evenements("venue.application_approved")).isEqualTo(1L);

    // Second clic : 409, et toujours un seul terrain et un seul événement.
    mockMvc
        .perform(post(ADMIN + "/" + dossier + "/approve").with(admin()))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.type").value("https://teamslot.app/problems/application-not-pending"));
    assertThat(compter("venue")).isEqualTo(terrainsAvant + 1);
    assertThat(evenements("venue.application_approved")).isEqualTo(1L);

    // Le propriétaire voit son dossier validé et son terrain.
    mockMvc
        .perform(get(ME).with(jeton(proprietaire, "PLAYER")))
        .andExpect(jsonPath("$.status").value("VALIDE"))
        .andExpect(jsonPath("$.venueId").value(terrain.toString()));
  }

  @Test
  void personne_ne_valide_son_propre_dossier_403() throws Exception {
    UUID adminProprietaire = UUID.randomUUID();
    UUID dossier = dossierEnvoye(adminProprietaire);
    mockMvc.perform(post(ADMIN + "/" + dossier + "/approve").with(jeton(adminProprietaire, "ADMIN"))).andExpect(status().isForbidden());
    mockMvc
        .perform(post(ADMIN + "/" + dossier + "/reject").with(jeton(adminProprietaire, "ADMIN")).contentType(MediaType.APPLICATION_JSON).content(motif("Je me refuse moi-même.")))
        .andExpect(status().isForbidden());
    assertThat(statut(dossier)).isEqualTo("EN_ATTENTE");
    assertThat(evenements("venue.created")).isZero();
  }

  // ---------- Refus ----------

  @Test
  void refuser_avec_un_motif_que_le_proprietaire_lit_puis_corrige() throws Exception {
    UUID proprietaire = UUID.randomUUID();
    UUID dossier = dossierEnvoye(proprietaire);

    mockMvc
        .perform(post(ADMIN + "/" + dossier + "/reject").with(admin()).contentType(MediaType.APPLICATION_JSON).content(motif("trop court")))
        .andExpect(status().isOk());
    // « trop court » fait 10 caractères : accepté. Un motif de 9 caractères est refusé :
    UUID autre = dossierEnvoye(UUID.randomUUID());
    mockMvc
        .perform(post(ADMIN + "/" + autre + "/reject").with(admin()).contentType(MediaType.APPLICATION_JSON).content(motif("9 lettres")))
        .andExpect(status().isBadRequest());
    mockMvc
        .perform(post(ADMIN + "/" + autre + "/reject").with(admin()).contentType(MediaType.APPLICATION_JSON).content(motif("x".repeat(501))))
        .andExpect(status().isBadRequest());
    assertThat(statut(autre)).isEqualTo("EN_ATTENTE");

    assertThat(evenements("venue.application_rejected")).isEqualTo(1L);
    assertThat(jdbc.queryForObject("select count(*) from outbox_event where payload::text like '%trop court%'", Long.class))
        .as("le motif ne part jamais dans Kafka")
        .isZero();

    mockMvc
        .perform(get(ME).with(jeton(proprietaire, "PLAYER")))
        .andExpect(jsonPath("$.status").value("REFUSE"))
        .andExpect(jsonPath("$.refusalReason").value("trop court"));
    // Un dossier refusé redevient modifiable par son propriétaire.
    mockMvc
        .perform(put(ME).with(jeton(proprietaire, "PLAYER")).contentType(MediaType.APPLICATION_JSON).content(brouillon()))
        .andExpect(status().isOk());

    // Déjà refusé : on ne le refuse ni ne le valide une seconde fois.
    mockMvc.perform(post(ADMIN + "/" + dossier + "/approve").with(admin())).andExpect(status().isConflict());
  }

  // ---------- Outils ----------

  private UUID dossierBrouillon(UUID proprietaire) throws Exception {
    mockMvc
        .perform(put(ME).with(jeton(proprietaire, "PLAYER")).contentType(MediaType.APPLICATION_JSON).content(brouillon()))
        .andExpect(status().isOk());
    return jdbc.queryForObject("select id from venue_application where owner_id = ?", UUID.class, proprietaire);
  }

  private UUID dossierEnvoye(UUID proprietaire) throws Exception {
    UUID dossier = dossierBrouillon(proprietaire);
    mockMvc.perform(fichier(HttpMethod.POST, "/photos", "photo.jpg", jpeg()).with(jeton(proprietaire, "PLAYER")))
        .andExpect(status().isCreated());
    mockMvc.perform(fichier(HttpMethod.PUT, "/patente", "patente.pdf", PDF).with(jeton(proprietaire, "PLAYER")))
        .andExpect(status().isOk());
    mockMvc.perform(post(ME + "/submit").with(jeton(proprietaire, "PLAYER"))).andExpect(status().isOk());
    return dossier;
  }

  private String statut(UUID dossier) {
    return jdbc.queryForObject("select status from venue_application where id = ?", String.class, dossier);
  }

  private long compter(String table) {
    return jdbc.queryForObject("select count(*) from " + table, Long.class);
  }

  private long evenements(String type) {
    return jdbc.queryForObject("select count(*) from outbox_event where event_type = ?", Long.class, type);
  }

  private static RequestPostProcessor admin() {
    return jeton(UUID.randomUUID(), "ADMIN");
  }

  private static RequestPostProcessor jeton(UUID sub, String role) {
    return jwt().jwt(j -> j.subject(sub.toString()).claim("role", role));
  }

  private static String motif(String texte) {
    return "{\"motif\":\"" + texte + "\"}";
  }

  private static MockMultipartHttpServletRequestBuilder fichier(
      HttpMethod methode, String chemin, String nom, byte[] contenu) {
    MockMultipartHttpServletRequestBuilder requete = multipart(methode, URI.create(ME + chemin));
    requete.file(new MockMultipartFile("file", nom, "image/jpeg", contenu));
    return requete;
  }

  private static String brouillon() {
    return "{\"name\":\"Terrain Guéliz\",\"description\":\"Five synthétique éclairé\","
        + "\"address\":\"Rue de Yougoslavie, Marrakech\",\"latitude\":31.63,\"longitude\":-8.01,"
        + "\"pricePerHour\":{\"amount\":15000,\"currency\":\"MAD\"},\"acceptsOnSitePayment\":true,"
        + "\"equipment\":[{\"name\":\"Chasubles\",\"extraPrice\":{\"amount\":2000,\"currency\":\"MAD\"}}]}";
  }

  private static byte[] jpeg() throws Exception {
    BufferedImage image = new BufferedImage(40, 30, BufferedImage.TYPE_INT_RGB);
    ByteArrayOutputStream out = new ByteArrayOutputStream();
    ImageIO.write(image, "jpeg", out);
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
