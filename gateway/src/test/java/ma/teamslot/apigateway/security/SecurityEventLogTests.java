package ma.teamslot.apigateway.security;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.test.web.reactive.server.WebTestClient;

/** SCRUM-159 : chaque refus d'accès laisse une ligne JSON exploitable par le SIEM, sans IP ni jeton. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ExtendWith(OutputCaptureExtension.class)
class SecurityEventLogTests {

    @Value("${local.server.port}")
    int port;

    @Test
    void refus401_journaliseEnJsonSansDonneesPersonnelles(CapturedOutput output) {
        WebTestClient client = WebTestClient.bindToServer().baseUrl("http://localhost:" + port).build();
        client.get().uri("/api/v1/matches/identifiant-prive?secret=ne-pas-journaliser")
                .header("Authorization", "Bearer jeton-invalide")
                .exchange().expectStatus().isUnauthorized();

        String ligne = output.getOut().lines()
                .filter(l -> l.contains("\"evenement\":\"acces_refuse\""))
                .findFirst().orElseThrow();
        assertThat(ligne)
                .contains("\"statut\":401")
                .contains("\"chemin\":\"other\"")
                .contains("\"client\":\"")
                .contains("\"service\":\"api-gateway\"")
                .doesNotContain("127.0.0.1")
                .doesNotContain("jeton-invalide")
                .doesNotContain("ne-pas-journaliser")
                .doesNotContain("identifiant-prive");
    }

    @Test
    void routePublique_nonJournalisee(CapturedOutput output) {
        WebTestClient client = WebTestClient.bindToServer().baseUrl("http://localhost:" + port).build();
        client.get().uri("/actuator/health").exchange();
        assertThat(output.getOut()).doesNotContain("\"evenement\":\"acces_refuse\"");
    }
}
