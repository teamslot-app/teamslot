package ma.teamslot.identity;

import static ma.teamslot.identity.AuthApiTests.PASSWORD;
import static ma.teamslot.identity.AuthApiTests.json;
import static ma.teamslot.identity.AuthApiTests.newPhone;
import static org.assertj.core.api.Assertions.assertThat;

import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.Base64;
import java.util.UUID;

import javax.imageio.ImageIO;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/**
 * Mot de passe oublié, changement de mot de passe et photo de profil. Appels HTTP réels, MySQL et Redis
 * (Testcontainers). Le code est lu dans l'outbox, comme notification-service le recevra.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class MotDePasseEtPhotoApiTests {

    private static final String NOUVEAU = "Nouveau-Secret-2027";
    private static final String PROBLEMES = "https://teamslot.app/problems/";

    @DynamicPropertySource
    static void redis(DynamicPropertyRegistry registry) {
        RedisTestContainer.register(registry);
    }

    @Value("${local.server.port}")
    int port;

    @Autowired
    JdbcClient jdbc;

    final HttpClient http = HttpClient.newHttpClient();

    // ---------- mot de passe oublié ----------

    @Test
    void oublie_leCodePermetDeChoisirUnNouveauMotDePasse_etFermeLesSessions() throws Exception {
        Compte compte = nouveauCompte();

        assertThat(oublie(compte.email()).statusCode()).isEqualTo(202);
        String code = codeEnvoye(compte.email());
        assertThat(reinitialiser(compte.email(), code, NOUVEAU).statusCode()).isEqualTo(204);

        assertThat(connexion(compte.phone(), PASSWORD).statusCode()).isEqualTo(401);
        assertThat(connexion(compte.phone(), NOUVEAU).statusCode()).isEqualTo(200);
        assertThat(renouveler(compte.refresh()).statusCode()).isEqualTo(401);
        // usage unique
        assertThat(reinitialiser(compte.email(), code, "Encore-Un-Autre-99").statusCode()).isEqualTo(400);
    }

    @Test
    void oublie_emailInconnuOuNonVerifie_memeReponse_rienNestPublie() throws Exception {
        String inconnu = "personne-" + UUID.randomUUID() + "@exemple.ma";
        Compte nonVerifie = nouveauCompte();
        jdbc.sql("UPDATE app_user SET email_verified = FALSE WHERE email = :e").param("e", nonVerifie.email()).update();

        assertThat(oublie(inconnu).statusCode()).isEqualTo(202);
        assertThat(oublie(nonVerifie.email()).statusCode()).isEqualTo(202);

        assertThat(codesEnvoyes(inconnu)).isZero();
        assertThat(codesEnvoyes(nonVerifie.email())).isZero();
        HttpResponse<String> essai = reinitialiser(inconnu, "123456", NOUVEAU);
        assertThat(essai.statusCode()).isEqualTo(400);
        assertThat(json(essai)).containsEntry("type", PROBLEMES + "invalid-code");
    }

    @Test
    void oublie_deuxDemandesDeSuite_unSeulCodeEnvoye() throws Exception {
        Compte compte = nouveauCompte();

        oublie(compte.email());
        assertThat(oublie(compte.email()).statusCode()).isEqualTo(202);

        assertThat(codesEnvoyes(compte.email())).isEqualTo(1);
    }

    @Test
    void oublie_motDePasseFaible_400_etLeCodeResteValable() throws Exception {
        Compte compte = nouveauCompte();
        oublie(compte.email());
        String code = codeEnvoye(compte.email());

        HttpResponse<String> faible = reinitialiser(compte.email(), code, "court");

        assertThat(faible.statusCode()).isEqualTo(400);
        assertThat(json(faible)).containsEntry("type", PROBLEMES + "weak-password");
        assertThat(reinitialiser(compte.email(), code, NOUVEAU).statusCode()).isEqualTo(204);
    }

    @Test
    void oublie_sixiemeEssai_429_memeAvecLeBonCode() throws Exception {
        Compte compte = nouveauCompte();
        oublie(compte.email());
        String bon = codeEnvoye(compte.email());
        String faux = bon.equals("000000") ? "111111" : "000000";

        for (int i = 0; i < 5; i++) {
            assertThat(reinitialiser(compte.email(), faux, NOUVEAU).statusCode()).isEqualTo(400);
        }

        assertThat(reinitialiser(compte.email(), bon, NOUVEAU).statusCode()).isEqualTo(429);
        assertThat(connexion(compte.phone(), PASSWORD).statusCode()).isEqualTo(200);
    }

    @Test
    void oublie_codeExpire_410() throws Exception {
        Compte compte = nouveauCompte();
        oublie(compte.email());
        jdbc.sql("UPDATE password_reset SET expires_at = UTC_TIMESTAMP(6) - INTERVAL 1 MINUTE WHERE user_id = UUID_TO_BIN(:id)")
                .param("id", compte.id()).update();

        assertThat(reinitialiser(compte.email(), codeEnvoye(compte.email()), NOUVEAU).statusCode()).isEqualTo(410);
    }

    // ---------- changer son mot de passe ----------

    @Test
    void changer_nouvelleSessionPourMoi_lesAutresFermees() throws Exception {
        Compte compte = nouveauCompte();

        HttpResponse<String> reponse = changer(compte.jeton(), PASSWORD, NOUVEAU);

        assertThat(reponse.statusCode()).isEqualTo(200);
        assertThat(renouveler(compte.refresh()).statusCode()).isEqualTo(401);
        assertThat(connexion(compte.phone(), NOUVEAU).statusCode()).isEqualTo(200);
        assertThat(connexion(compte.phone(), PASSWORD).statusCode()).isEqualTo(401);
    }

    @Test
    void changer_refus_actuelFaux_faible_identique_sansJeton() throws Exception {
        Compte compte = nouveauCompte();

        HttpResponse<String> faux = changer(compte.jeton(), "Pas-Le-Bon-Mot-1", NOUVEAU);
        assertThat(faux.statusCode()).isEqualTo(400);
        assertThat(json(faux)).containsEntry("type", PROBLEMES + "wrong-password");
        for (String refuse : new String[] {"court", PASSWORD}) {
            HttpResponse<String> reponse = changer(compte.jeton(), PASSWORD, refuse);
            assertThat(reponse.statusCode()).isEqualTo(400);
            assertThat(json(reponse)).containsEntry("type", PROBLEMES + "weak-password");
        }
        assertThat(changer(null, PASSWORD, NOUVEAU).statusCode()).isEqualTo(401);
        assertThat(connexion(compte.phone(), PASSWORD).statusCode()).isEqualTo(200);
    }

    @Test
    void changer_sixiemeEssai_429_avecRetryAfter() throws Exception {
        Compte compte = nouveauCompte();
        for (int i = 0; i < 5; i++) {
            assertThat(changer(compte.jeton(), "Pas-Le-Bon-Mot-1", NOUVEAU).statusCode()).isEqualTo(400);
        }

        HttpResponse<String> bloque = changer(compte.jeton(), PASSWORD, NOUVEAU);

        assertThat(bloque.statusCode()).isEqualTo(429);
        assertThat(Long.parseLong(bloque.headers().firstValue("Retry-After").orElse("0"))).isBetween(1L, 900L);
    }

    // ---------- photo ----------

    @Test
    void photo_recadree_visibleParLesAutres_puisSupprimee() throws Exception {
        Compte moi = nouveauCompte();
        Compte autre = nouveauCompte();
        assertThat(lirePhoto(autre.jeton(), moi.id()).statusCode()).isEqualTo(404);

        assertThat(envoyerPhoto(moi.jeton(), image("png", 640, 400)).statusCode()).isEqualTo(204);
        assertThat(envoyerPhoto(moi.jeton(), image("jpeg", 300, 900)).statusCode()).isEqualTo(204); // remplace

        HttpResponse<String> lue = lirePhoto(autre.jeton(), moi.id());
        assertThat(lue.statusCode()).isEqualTo(200);
        byte[] jpeg = Base64.getDecoder().decode((String) json(lue).get("image"));
        BufferedImage photo = ImageIO.read(new ByteArrayInputStream(jpeg));
        assertThat(photo.getWidth()).isEqualTo(256);
        assertThat(photo.getHeight()).isEqualTo(256);
        assertThat(appel("GET", "/api/v1/users/summaries?ids=" + moi.id(), autre.jeton(), null).body())
                .contains("\"hasPhoto\":true");
        assertThat(lirePhoto(null, moi.id()).statusCode()).isEqualTo(401);

        assertThat(appel("DELETE", "/api/v1/users/me/photo", moi.jeton(), null).statusCode()).isEqualTo(204);
        assertThat(lirePhoto(autre.jeton(), moi.id()).statusCode()).isEqualTo(404);
    }

    @Test
    void photo_fichierQuiNestPasUneImage_ouTropLourd_400() throws Exception {
        Compte moi = nouveauCompte();

        for (String refuse : new String[] {
            "pas du base64 !",
            Base64.getEncoder().encodeToString("<svg onload=alert(1)>".getBytes()),
            image("gif", 20, 20),
            Base64.getEncoder().encodeToString(new byte[1024 * 1024 + 1])}) {
            HttpResponse<String> reponse = envoyerPhoto(moi.jeton(), refuse);
            assertThat(reponse.statusCode()).isEqualTo(400);
            assertThat(json(reponse)).containsEntry("type", PROBLEMES + "invalid-profile");
        }
    }

    // ---------- outils ----------

    record Compte(String id, String phone, String email, String jeton, String refresh) {
    }

    Compte nouveauCompte() throws Exception {
        String phone = newPhone();
        String email = "mdp" + phone.substring(1) + "@exemple.ma";
        HttpResponse<String> inscription = appel("POST", "/api/v1/auth/register", null,
                "{\"phone\":\"" + phone + "\",\"password\":\"" + PASSWORD + "\",\"displayName\":\"Zyx " + phone.substring(1) + "\",\"email\":\""
                        + email + "\"}");
        assertThat(inscription.statusCode()).isEqualTo(201);
        jdbc.sql("UPDATE app_user SET email_verified = TRUE WHERE email = :e").param("e", email).update();
        HttpResponse<String> connexion = connexion(phone, PASSWORD);
        assertThat(connexion.statusCode()).isEqualTo(200);
        return new Compte((String) json(inscription).get("id"), phone, email,
                (String) json(connexion).get("accessToken"), (String) json(connexion).get("refreshToken"));
    }

    static String image(String format, int largeur, int hauteur) throws Exception {
        ByteArrayOutputStream sortie = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(largeur, hauteur, BufferedImage.TYPE_INT_RGB), format, sortie);
        return Base64.getEncoder().encodeToString(sortie.toByteArray());
    }

    String codeEnvoye(String email) {
        return jdbc.sql("""
                SELECT JSON_UNQUOTE(JSON_EXTRACT(payload, '$.data.code')) FROM outbox_event
                WHERE event_type = 'identity.password_reset_requested'
                  AND JSON_UNQUOTE(JSON_EXTRACT(payload, '$.data.email')) = :email
                ORDER BY position DESC LIMIT 1
                """).param("email", email).query(String.class).single();
    }

    long codesEnvoyes(String email) {
        return jdbc.sql("""
                SELECT COUNT(*) FROM outbox_event
                WHERE event_type = 'identity.password_reset_requested'
                  AND JSON_UNQUOTE(JSON_EXTRACT(payload, '$.data.email')) = :email
                """).param("email", email).query(Long.class).single();
    }

    HttpResponse<String> connexion(String phone, String motDePasse) throws Exception {
        return appel("POST", "/api/v1/auth/login", null,
                "{\"phone\":\"" + phone + "\",\"password\":\"" + motDePasse + "\"}");
    }

    HttpResponse<String> renouveler(String refresh) throws Exception {
        return appel("POST", "/api/v1/auth/refresh", null, "{\"refreshToken\":\"" + refresh + "\"}");
    }

    HttpResponse<String> oublie(String email) throws Exception {
        return appel("POST", "/api/v1/auth/password/forgot", null, "{\"email\":\"" + email + "\"}");
    }

    HttpResponse<String> reinitialiser(String email, String code, String nouveau) throws Exception {
        return appel("POST", "/api/v1/auth/password/reset", null, "{\"email\":\"" + email + "\",\"code\":\"" + code
                + "\",\"newPassword\":\"" + nouveau + "\"}");
    }

    HttpResponse<String> changer(String jeton, String actuel, String nouveau) throws Exception {
        return appel("PUT", "/api/v1/users/me/password", jeton,
                "{\"currentPassword\":\"" + actuel + "\",\"newPassword\":\"" + nouveau + "\"}");
    }

    HttpResponse<String> envoyerPhoto(String jeton, String base64) throws Exception {
        return appel("PUT", "/api/v1/users/me/photo", jeton, "{\"image\":\"" + base64 + "\"}");
    }

    HttpResponse<String> lirePhoto(String jeton, String id) throws Exception {
        return appel("GET", "/api/v1/users/" + id + "/photo", jeton, null);
    }

    HttpResponse<String> appel(String methode, String chemin, String jeton, String corps) throws Exception {
        HttpRequest.Builder requete = HttpRequest.newBuilder(URI.create("http://localhost:" + port + chemin))
                .header("Content-Type", "application/json")
                .method(methode, corps == null ? HttpRequest.BodyPublishers.noBody()
                        : HttpRequest.BodyPublishers.ofString(corps));
        if (jeton != null) {
            requete.header("Authorization", "Bearer " + jeton);
        }
        return http.send(requete.build(), HttpResponse.BodyHandlers.ofString());
    }
}
