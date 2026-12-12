package ma.teamslot.identity;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.TimeUnit;
import java.util.function.BooleanSupplier;

import ma.teamslot.identity.adapter.out.persistence.UserEntity;
import ma.teamslot.identity.adapter.out.persistence.UserRepository;
import ma.teamslot.identity.domain.ManagerStatus;
import ma.teamslot.identity.domain.PlatformRole;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.testcontainers.kafka.KafkaContainer;

/**
 * SCRUM-137 : venue.application_approved donne le rôle VENUE_MANAGER, venue.application_rejected passe la
 * demande en REJECTED ; une seule fois par événement, avec un vrai Kafka.
 */
@SpringBootTest(properties = "teamslot.identity.consumers.enabled=true")
@ActiveProfiles("test")
class DecisionGerantConsumerTests {

    private static final String VALIDE = "venue.application_approved";
    private static final String REFUSE = "venue.application_rejected";

    @TestConfiguration(proxyBeanMethods = false)
    static class KafkaDeTest {
        @Bean
        @ServiceConnection
        KafkaContainer kafka() {
            return new KafkaContainer("apache/kafka:4.1.0");
        }
    }

    @Autowired
    private KafkaTemplate<String, String> kafkaTemplate;

    @Autowired
    private UserRepository users;

    @Test
    void valide_le_compte_devient_gerant_une_seule_fois() throws Exception {
        UUID compte = creerCompteEnAttente();
        UUID eventId = UUID.randomUUID();

        envoyer(VALIDE, validation(eventId, compte));
        attendre(() -> role(compte) == PlatformRole.VENUE_MANAGER);
        UserEntity user = users.findById(compte).orElseThrow();
        assertThat(user.getPlatformRole()).isEqualTo(PlatformRole.VENUE_MANAGER);
        assertThat(user.getManagerStatus()).isEqualTo(ManagerStatus.APPROVED);

        // Le même événement relivré (ou un refus en retard) ne change plus rien.
        envoyer(VALIDE, validation(eventId, compte));
        UUID temoin = creerCompteEnAttente();
        envoyer(REFUSE, refus(UUID.randomUUID(), compte));
        envoyer(REFUSE, refus(UUID.randomUUID(), temoin));
        attendre(() -> statut(temoin) == ManagerStatus.REJECTED);
        assertThat(role(compte)).isEqualTo(PlatformRole.VENUE_MANAGER);
        assertThat(statut(compte)).isEqualTo(ManagerStatus.APPROVED);
    }

    @Test
    void refuse_la_demande_passe_en_rejected_et_le_compte_reste_joueur() throws Exception {
        UUID compte = creerCompteEnAttente();

        envoyer(REFUSE, refus(UUID.randomUUID(), compte));

        attendre(() -> statut(compte) == ManagerStatus.REJECTED);
        assertThat(statut(compte)).isEqualTo(ManagerStatus.REJECTED);
        assertThat(role(compte)).isEqualTo(PlatformRole.PLAYER);
    }

    @Test
    void compte_inconnu_ignore_sans_bloquer_les_suivants() throws Exception {
        envoyer(VALIDE, validation(UUID.randomUUID(), UUID.randomUUID()));
        UUID compte = creerCompteEnAttente();
        envoyer(VALIDE, validation(UUID.randomUUID(), compte));

        attendre(() -> role(compte) == PlatformRole.VENUE_MANAGER);
        assertThat(role(compte)).isEqualTo(PlatformRole.VENUE_MANAGER);
    }

    private UUID creerCompteEnAttente() {
        UUID id = UUID.randomUUID();
        String telephone = "+2126" + String.format("%08d", ThreadLocalRandom.current().nextInt(100_000_000));
        UserEntity user = new UserEntity(id, telephone, "$2a$10$hachefictifpourlestests",
                "Gerant" + id.toString().substring(0, 8), PlatformRole.PLAYER, Instant.parse("2026-11-01T00:00:00Z"));
        user.demanderGerance(Instant.parse("2026-12-12T10:00:00Z"));
        users.saveAndFlush(user);
        return id;
    }

    private ManagerStatus statut(UUID compte) {
        return users.findById(compte).map(UserEntity::getManagerStatus).orElse(null);
    }

    private PlatformRole role(UUID compte) {
        return users.findById(compte).map(UserEntity::getPlatformRole).orElse(null);
    }

    /** venue.application_approved (docs/events.md 1.7 : applicationId, ownerId, venueId, decidedAt). */
    private static String validation(UUID eventId, UUID ownerId) {
        return """
                {"eventId":"%s","type":"venue.application_approved","version":1,"occurredAt":"2026-12-12T11:00:00Z",
                 "producer":"venue-service","data":{"applicationId":"%s","ownerId":"%s","venueId":"%s",
                 "decidedAt":"2026-12-12T11:00:00Z"}}
                """.formatted(eventId, UUID.randomUUID(), ownerId, UUID.randomUUID());
    }

    /** venue.application_rejected (docs/events.md 1.7 : applicationId, ownerId, decidedAt ; sans le motif). */
    private static String refus(UUID eventId, UUID ownerId) {
        return """
                {"eventId":"%s","type":"venue.application_rejected","version":1,"occurredAt":"2026-12-12T11:00:00Z",
                 "producer":"venue-service","data":{"applicationId":"%s","ownerId":"%s","decidedAt":"2026-12-12T11:00:00Z"}}
                """.formatted(eventId, UUID.randomUUID(), ownerId);
    }

    private void envoyer(String topic, String message) throws Exception {
        kafkaTemplate.send(topic, "cle", message).get(10, TimeUnit.SECONDS);
    }

    /** Attend qu'une condition soit vraie, 30 secondes au maximum. */
    private static void attendre(BooleanSupplier condition) throws InterruptedException {
        long fin = System.currentTimeMillis() + 30_000;
        while (!condition.getAsBoolean() && System.currentTimeMillis() < fin) {
            Thread.sleep(200);
        }
    }
}
