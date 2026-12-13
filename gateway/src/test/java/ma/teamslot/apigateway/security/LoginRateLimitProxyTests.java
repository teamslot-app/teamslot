package ma.teamslot.apigateway.security;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.reactive.server.WebTestClient;

/**
 * SCRUM-149 : passerelle derrière un proxy de confiance (Traefik en staging).
 * Ici, le test lui-même joue le proxy : toutes les requêtes viennent de la même adresse (localhost)
 * et le vrai client est la dernière entrée de X-Forwarded-For.
 */
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
                "teamslot.rate-limit.login.max-attempts=3",
                "teamslot.rate-limit.login.window-seconds=60",
                "teamslot.rate-limit.login.trusted-proxies=1"
        })
class LoginRateLimitProxyTests {

    @Value("${local.server.port}")
    int port;

    WebTestClient client;

    @BeforeEach
    void setUp() {
        client = WebTestClient.bindToServer().baseUrl("http://localhost:" + port).build();
    }

    private int login(String forwardedFor) {
        return client.post().uri("/api/v1/auth/login")
                .header("X-Forwarded-For", forwardedFor)
                .exchange()
                .returnResult(Void.class)
                .getStatus().value();
    }

    @Test
    void unClientBloqueNeBloquePasLesAutres_etUnEnTeteForgeNeContournePasLaLimite() {
        // le client A épuise ses 3 tentatives
        for (int i = 0; i < 3; i++) {
            assertThat(login("198.51.100.1")).isNotEqualTo(429);
        }
        assertThat(login("198.51.100.1")).isEqualTo(429);

        // A forge un X-Forwarded-For : le proxy ajoute quand même sa vraie adresse à la fin
        assertThat(login("203.0.113.50, 198.51.100.1")).isEqualTo(429);

        // le client B, derrière le même proxy, n'est pas bloqué
        assertThat(login("198.51.100.2")).isNotEqualTo(429);
    }
}
