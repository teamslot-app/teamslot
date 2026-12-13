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
 * Les événements du dossier de terrain, avec un vrai Kafka, chacun traité une seule fois :
 * SCRUM-144 : venue.application_submitted passe le compte en managerStatus = PENDING ; il reste PLAYER.
 * SCRUM-137 : venue.application_approved le rend VENUE_MANAGER ; venue.application_rejected passe la
 * demande en REJECTED ; un compte déjà gérant n'est jamais rétrogradé.
 */
@SpringBootTest(properties = "teamslot.identity.consumers.enabled=true")
@ActiveProfiles("test")
class DemandeGerantConsumerTests {

    private static final String TOPIC = "venue.application_submitted";
    private static final String VALIDE = "venue.application_approved";
    private static final String REFUSE = "venue.application_rejected";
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

    @Test
    void valide_le_compte_devient_gerant_une_seule_fois() throws Exception {
        UUID compte = creerCompteEnAttente();
        UUID eventId = UUID.randomUUID();

        envoyer(VALIDE, decision(VALIDE, eventId, compte));
        attendre(() -> role(compte) == PlatformRole.VENUE_MANAGER);
        assertThat(role(compte)).isEqualTo(PlatformRole.VENUE_MANAGER);
        assertThat(statut(compte)).isEqualTo(ManagerStatus.APPROVED);

        // Le même événement relivré, puis un refus en retard, ne changent plus rien.
        envoyer(VALIDE, decision(VALIDE, eventId, compte));
        envoyer(REFUSE, decision(REFUSE, UUID.randomUUID(), compte));
        UUID temoin = creerCompteEnAttente();
        envoyer(REFUSE, decision(REFUSE, UUID.randomUUID(), temoin));
        attendre(() -> statut(temoin) == ManagerStatus.REJECTED);
        assertThat(role(compte)).isEqualTo(PlatformRole.VENUE_MANAGER);
        assertThat(statut(compte)).isEqualTo(ManagerStatus.APPROVED);
    }

    @Test
    void refuse_la_demande_passe_en_rejected_et_le_compte_reste_joueur() throws Exception {
        UUID compte = creerCompteEnAttente();

        envoyer(REFUSE, decision(REFUSE, UUID.randomUUID(), compte));

        attendre(() -> statut(compte) == ManagerStatus.REJECTED);
        assertThat(statut(compte)).isEqualTo(ManagerStatus.REJECTED);
        assertThat(role(compte)).isEqualTo(PlatformRole.PLAYER);
    }

    private UUID creerCompteEnAttente() {
        UUID id = creerCompte();
        UserEntity user = users.findById(id).orElseThrow();
        user.demanderGerance(ENVOI);
        users.saveAndFlush(user);
        return id;
    }

    private PlatformRole role(UUID compte) {
        return users.findById(compte).map(UserEntity::getPlatformRole).orElse(null);
    }

    /** venue.application_approved ou _rejected (docs/events.md 1.7 ; jamais de motif). */
    private static String decision(String type, UUID eventId, UUID ownerId) {
        return """
                {"eventId":"%s","type":"%s","version":1,"occurredAt":"2026-12-12T11:00:00Z",
                 "producer":"venue-service","data":{"applicationId":"%s","ownerId":"%s","venueId":"%s",
                 "decidedAt":"2026-12-12T11:00:00Z"}}
                """.formatted(eventId, type, UUID.randomUUID(), ownerId, UUID.randomUUID());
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
        envoyer(TOPIC, message);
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
