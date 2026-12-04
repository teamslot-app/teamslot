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
 * SCRUM-144 : venue.application_submitted passe le compte en managerStatus = PENDING, une seule fois
 * par événement, avec un vrai Kafka. Le compte reste PLAYER ; un compte déjà gérant n'est pas touché.
 */
@SpringBootTest(properties = "teamslot.identity.consumers.enabled=true")
@ActiveProfiles("test")
class DemandeGerantConsumerTests {

    private static final String TOPIC = "venue.application_submitted";
    private static final Instant ENVOI = Instant.parse("2026-12-04T10:00:00Z");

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
    void le_compte_passe_en_attente_et_reste_joueur() throws Exception {
        UUID compte = creerCompte();

        envoyer(dossierEnvoye(UUID.randomUUID(), compte));

        attendre(() -> statut(compte) == ManagerStatus.PENDING);
        UserEntity user = users.findById(compte).orElseThrow();
        assertThat(user.getManagerStatus()).isEqualTo(ManagerStatus.PENDING);
        assertThat(user.getManagerRequestedAt()).isEqualTo(ENVOI);
        assertThat(user.getPlatformRole()).isEqualTo(PlatformRole.PLAYER);
    }

    @Test
    void compte_inconnu_ignore_sans_bloquer_les_suivants() throws Exception {
        envoyer(dossierEnvoye(UUID.randomUUID(), UUID.randomUUID()));
        UUID compte = creerCompte();
        envoyer(dossierEnvoye(UUID.randomUUID(), compte));

        attendre(() -> statut(compte) == ManagerStatus.PENDING);
        assertThat(statut(compte)).isEqualTo(ManagerStatus.PENDING);
    }

    @Test
    void un_autre_type_d_evenement_ne_change_rien() throws Exception {
        UUID compte = creerCompte();
        envoyer(dossierEnvoye(UUID.randomUUID(), compte).replace("\"version\":1", "\"version\":2"));
        UUID temoin = creerCompte();
        envoyer(dossierEnvoye(UUID.randomUUID(), temoin));

        // Une seule partition : quand le témoin est traité, le message précédent l'a été aussi.
        attendre(() -> statut(temoin) == ManagerStatus.PENDING);
        assertThat(statut(compte)).isEqualTo(ManagerStatus.NONE);
    }

    private UUID creerCompte() {
        UUID id = UUID.randomUUID();
        String telephone = "+2126" + String.format("%08d", ThreadLocalRandom.current().nextInt(100_000_000));
        users.saveAndFlush(new UserEntity(id, telephone, "$2a$10$hachefictifpourlestests", "Gerant" + id.toString().substring(0, 8),
                PlatformRole.PLAYER, Instant.parse("2026-11-01T00:00:00Z")));
        return id;
    }

    private ManagerStatus statut(UUID compte) {
        return users.findById(compte).map(UserEntity::getManagerStatus).orElse(null);
    }

    /** venue.application_submitted (docs/events.md : applicationId, ownerId, submittedAt). */
    private static String dossierEnvoye(UUID eventId, UUID ownerId) {
        return """
                {"eventId":"%s","type":"venue.application_submitted","version":1,"occurredAt":"2026-12-04T10:00:00Z",
                 "producer":"venue-service","data":{"applicationId":"%s","ownerId":"%s","submittedAt":"2026-12-04T10:00:00Z"}}
                """.formatted(eventId, UUID.randomUUID(), ownerId);
    }

    private void envoyer(String message) throws Exception {
        kafkaTemplate.send(TOPIC, "cle", message).get(10, TimeUnit.SECONDS);
    }

    /** Attend qu'une condition soit vraie, 30 secondes au maximum. */
    private static void attendre(BooleanSupplier condition) throws InterruptedException {
        long fin = System.currentTimeMillis() + 30_000;
        while (!condition.getAsBoolean() && System.currentTimeMillis() < fin) {
            Thread.sleep(200);
        }
    }
}
