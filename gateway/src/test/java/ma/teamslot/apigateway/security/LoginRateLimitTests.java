package ma.teamslot.apigateway.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.net.InetSocketAddress;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.reactive.server.WebTestClient;

/**
 * SCRUM-67 — test de sécurité S4 : force brute sur la connexion.
 * Limite réduite à 3 tentatives pour que le test soit rapide.
 */
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
                "teamslot.rate-limit.login.max-attempts=3",
                "teamslot.rate-limit.login.window-seconds=60"
        })
@ExtendWith(OutputCaptureExtension.class)
class LoginRateLimitTests {

    @Value("${local.server.port}")
    int port;

    WebTestClient client;

    @BeforeEach
    void setUp() {
        client = WebTestClient.bindToServer().baseUrl("http://localhost:" + port).build();
    }

    @Test
    void S4_forceBrute_bloqueeApresLaLimite(CapturedOutput output) {
        // les 3 premières tentatives passent la passerelle (identity n'est pas lancé : pas 200,
        // mais surtout pas 429)
        for (int i = 0; i < 3; i++) {
            client.post().uri("/api/v1/auth/login").exchange()
                    .expectStatus().value(status -> assertThat(status).isNotEqualTo(429));
        }
        // la 4e est bloquée par la passerelle elle-même
        client.post().uri("/api/v1/auth/login").exchange()
                .expectStatus().isEqualTo(429)
                .expectHeader().valueEquals(HttpHeaders.RETRY_AFTER, "60")
                .expectHeader().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON)
                .expectBody().jsonPath("$.status").isEqualTo(429);

        // SCRUM-149 : le blocage est journalisé, mais sans l'adresse IP du client.
        // (On regarde la ligne de la passerelle : l'erreur de connexion vers identity, absent du test,
        // contient l'adresse du service, pas celle du client.)
        List<String> lignes = output.getAll().lines()
                .filter(l -> l.contains("Limite de tentatives de connexion atteinte"))
                .toList();
        assertThat(lignes).isNotEmpty()
                .allSatisfy(l -> assertThat(l).doesNotContain("127.0.0.1").doesNotContain("0:0:0:0:0:0:0:1")
                        .containsPattern("\\(client [0-9a-f]{8}\\)"));
    }

    @Test
    void lesAutresRoutesNeSontPasLimitees() {
        for (int i = 0; i < 10; i++) {
            client.get().uri("/actuator/health").exchange().expectStatus().isOk();
        }
    }

    // ---------- tests unitaires du compteur, avec une horloge contrôlée ----------

    @Test
    void laFenetreSeReinitialiseApresLeDelai() {
        MutableClock clock = new MutableClock(Instant.parse("2026-10-03T12:00:00Z"));
        LoginRateLimitFilter filter = new LoginRateLimitFilter(2, Duration.ofSeconds(60), clock);

        assertThat(filter.tryAcquire("1.2.3.4")).isTrue();
        assertThat(filter.tryAcquire("1.2.3.4")).isTrue();
        assertThat(filter.tryAcquire("1.2.3.4")).isFalse();

        clock.advance(Duration.ofSeconds(61));
        assertThat(filter.tryAcquire("1.2.3.4")).isTrue();
    }

    @Test
    void chaqueAdresseASonPropreCompteur() {
        MutableClock clock = new MutableClock(Instant.parse("2026-10-03T12:00:00Z"));
        LoginRateLimitFilter filter = new LoginRateLimitFilter(1, Duration.ofSeconds(60), clock);

        assertThat(filter.tryAcquire("1.1.1.1")).isTrue();
        assertThat(filter.tryAcquire("1.1.1.1")).isFalse();
        assertThat(filter.tryAcquire("2.2.2.2")).isTrue();
    }

    // ---------- SCRUM-149 : client réel derrière un proxy de confiance ----------

    private static final InetSocketAddress PROXY = new InetSocketAddress("10.42.0.9", 52000);

    @Test
    void sansProxyDeConfiance_XForwardedForEstIgnore() {
        LoginRateLimitFilter filter = new LoginRateLimitFilter(5, Duration.ofSeconds(60), Clock.systemUTC(), 0);

        assertThat(filter.clientKey(PROXY, List.of("198.51.100.1"))).isEqualTo("10.42.0.9");
    }

    @Test
    void avecUnProxy_leClientEstLEntreeAjouteeParLeProxy() {
        LoginRateLimitFilter filter = new LoginRateLimitFilter(5, Duration.ofSeconds(60), Clock.systemUTC(), 1);

        assertThat(filter.clientKey(PROXY, List.of("198.51.100.1"))).isEqualTo("198.51.100.1");
        // en-tête absent (requête qui n'est pas passée par le proxy) : adresse de la connexion
        assertThat(filter.clientKey(PROXY, List.of())).isEqualTo("10.42.0.9");
    }

    @Test
    void unXForwardedForForgeParLeClientNeChangePasSaCle() {
        LoginRateLimitFilter filter = new LoginRateLimitFilter(5, Duration.ofSeconds(60), Clock.systemUTC(), 1);

        // le client envoie « 1.1.1.1 », Traefik ajoute l'adresse qu'il voit vraiment à la fin
        assertThat(filter.clientKey(PROXY, List.of("1.1.1.1, 198.51.100.1"))).isEqualTo("198.51.100.1");
        // même chose si le client envoie plusieurs en-têtes
        assertThat(filter.clientKey(PROXY, List.of("1.1.1.1", "2.2.2.2", "198.51.100.1"))).isEqualTo("198.51.100.1");
    }

    @Test
    void deuxClientsDerriereLeMemeProxyOntChacunLeurCompteur() {
        LoginRateLimitFilter filter = new LoginRateLimitFilter(1, Duration.ofSeconds(60), Clock.systemUTC(), 1);
        String a = filter.clientKey(PROXY, List.of("198.51.100.1"));
        String b = filter.clientKey(PROXY, List.of("198.51.100.2"));

        assertThat(filter.tryAcquire(a)).isTrue();
        assertThat(filter.tryAcquire(a)).isFalse();
        assertThat(filter.tryAcquire(b)).isTrue();
    }

    @Test
    void lEmpreinteNeContientPasLAdresseEtResteStable() {
        LoginRateLimitFilter filter = new LoginRateLimitFilter(5, Duration.ofSeconds(60), Clock.systemUTC(), 0);

        String empreinte = filter.empreinte("198.51.100.1");
        assertThat(empreinte).hasSize(8).matches("[0-9a-f]{8}").doesNotContain("198");
        assertThat(filter.empreinte("198.51.100.1")).isEqualTo(empreinte);
        assertThat(filter.empreinte("198.51.100.2")).isNotEqualTo(empreinte);
    }

    @Test
    void unNombreDeProxysNegatifEstRefuse() {
        assertThatThrownBy(() -> new LoginRateLimitFilter(5, Duration.ofSeconds(60), Clock.systemUTC(), -1))
                .isInstanceOf(IllegalArgumentException.class);
    }

    /** Horloge qu'on peut avancer à la main dans les tests. */
    static final class MutableClock extends Clock {
        private Instant now;

        MutableClock(Instant start) {
            this.now = start;
        }

        void advance(Duration duration) {
            now = now.plus(duration);
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }
}
