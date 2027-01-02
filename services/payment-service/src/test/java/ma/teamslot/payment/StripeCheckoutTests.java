package ma.teamslot.payment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.util.HexFormat;
import java.util.Optional;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import ma.teamslot.payment.application.OnlinePaymentGateway;
import ma.teamslot.payment.application.OnlinePaymentGateway.Checkout;
import ma.teamslot.payment.application.OnlinePaymentGateway.Reglement;
import ma.teamslot.payment.application.RefundService;
import ma.teamslot.payment.application.StripeVerification;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.support.TransactionTemplate;

/** Paiement en ligne réel (Stripe Checkout, mode test) : la passerelle Stripe est remplacée, le webhook est signé. */
@SpringBootTest(properties = {"teamslot.stripe.webhook-secret=whsec_test", "teamslot.stripe.verification-ms=3600000"})
@AutoConfigureMockMvc
@ActiveProfiles("test")
class StripeCheckoutTests {

    private static final String SECRET = "whsec_test";

    @Autowired MockMvc mvc;
    @Autowired JdbcClient jdbc;
    @Autowired RefundService remboursement;
    @Autowired TransactionTemplate transaction;
    @Autowired StripeVerification verification;
    @MockitoBean OnlinePaymentGateway passerelle;

    private UUID payeur;
    private UUID matchId;

    @BeforeEach
    void preparer() {
        jdbc.sql("DELETE FROM stripe_checkouts").update();
        jdbc.sql("DELETE FROM payments").update();
        jdbc.sql("DELETE FROM outbox_event").update();
        payeur = UUID.randomUUID();
        matchId = UUID.randomUUID();
        jdbc.sql("""
                INSERT INTO payments (id, match_id, payer_id, total_amount_cents, currency,
                                      accepts_on_site_payment, status)
                VALUES (:id, :match, :payeur, 30000, 'MAD', false, 'PENDING')
                """)
                .param("id", UUID.randomUUID()).param("match", matchId).param("payeur", payeur).update();
        when(passerelle.actif()).thenReturn(true);
        when(passerelle.ouvrir(any())).thenReturn(new Checkout("cs_test_1", "https://checkout.stripe.com/c/pay/cs_test_1"));
    }

    @Test
    void le_payeur_obtient_l_adresse_stripe_les_autres_403() throws Exception {
        appeler(payeur).andExpect(status().isOk())
                .andExpect(jsonPath("$.checkoutUrl").value("https://checkout.stripe.com/c/pay/cs_test_1"));
        appeler(UUID.randomUUID()).andExpect(status().isForbidden());
        assertThat(statut()).isEqualTo("PENDING");
    }

    @Test
    void stripe_actif_le_paiement_simule_est_refuse_409() throws Exception {
        mvc.perform(post("/api/v1/payments/" + matchId + "/online")
                        .with(jwt().jwt(j -> j.subject(payeur.toString()))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.type").value("https://teamslot.app/problems/checkout-required"));
        assertThat(statut()).isEqualTo("PENDING");
    }

    @Test
    void stripe_inactif_checkout_409() throws Exception {
        when(passerelle.actif()).thenReturn(false);
        appeler(payeur).andExpect(status().isConflict())
                .andExpect(jsonPath("$.type").value("https://teamslot.app/problems/checkout-not-available"));
    }

    @Test
    void webhook_sans_signature_valide_400_et_rien_ne_change() throws Exception {
        appeler(payeur).andExpect(status().isOk());
        String corps = evenement("cs_test_1", 30000, "mad");
        webhook(corps, "t=" + maintenant() + ",v1=" + "00".repeat(32)).andExpect(status().isBadRequest());
        mvc.perform(post("/api/v1/payments/webhooks/stripe").contentType(MediaType.APPLICATION_JSON).content(corps))
                .andExpect(status().isBadRequest());
        assertThat(statut()).isEqualTo("PENDING");
        assertThat(nombreEvenements()).isZero();
    }

    @Test
    void webhook_signe_complete_le_paiement_une_seule_fois() throws Exception {
        appeler(payeur).andExpect(status().isOk());
        String corps = evenement("cs_test_1", 30000, "mad");

        webhook(corps, signer(corps)).andExpect(status().isOk());
        webhook(corps, signer(corps)).andExpect(status().isOk());

        assertThat(statut()).isEqualTo("COMPLETED");
        assertThat(jdbc.sql("SELECT mode FROM payments WHERE match_id = :m").param("m", matchId)
                .query(String.class).single()).isEqualTo("ONLINE");
        assertThat(nombreEvenements()).isEqualTo(1);
        assertThat(jdbc.sql("SELECT payment_intent_id FROM stripe_checkouts WHERE match_id = :m").param("m", matchId)
                .query(String.class).single()).isEqualTo("pi_test_1");
    }

    @Test
    void webhook_avec_un_autre_montant_est_ignore() throws Exception {
        appeler(payeur).andExpect(status().isOk());
        String corps = evenement("cs_test_1", 100, "mad");
        webhook(corps, signer(corps)).andExpect(status().isOk());
        assertThat(statut()).isEqualTo("PENDING");
        assertThat(nombreEvenements()).isZero();
    }

    @Test
    void annulation_apres_paiement_stripe_rembourse_chez_stripe() throws Exception {
        appeler(payeur).andExpect(status().isOk());
        String corps = evenement("cs_test_1", 30000, "mad");
        webhook(corps, signer(corps)).andExpect(status().isOk());
        assertThat(statut()).isEqualTo("COMPLETED");

        transaction.executeWithoutResult(t -> remboursement.surMatchAnnule(matchId));

        verify(passerelle).rembourser("pi_test_1");
        assertThat(statut()).isEqualTo("REFUNDED");
    }

    // Sans webhook (staging privé) : le service demande lui-même à Stripe

    @Test
    void sans_webhook_la_session_reglee_chez_stripe_complete_le_paiement_une_seule_fois() throws Exception {
        appeler(payeur).andExpect(status().isOk());
        when(passerelle.lireReglement("cs_test_1")).thenReturn(Optional.empty());
        verification.verifier();
        assertThat(statut()).isEqualTo("PENDING");

        when(passerelle.lireReglement("cs_test_1")).thenReturn(Optional.of(new Reglement(30000, "mad", "pi_test_1")));
        jdbc.sql("UPDATE stripe_checkouts SET last_checked_at = NULL").update();
        verification.verifier();
        verification.verifier();
        String corps = evenement("cs_test_1", 30000, "mad");
        webhook(corps, signer(corps)).andExpect(status().isOk());

        assertThat(statut()).isEqualTo("COMPLETED");
        assertThat(nombreEvenements()).isEqualTo(1);
        verify(passerelle, times(2)).lireReglement("cs_test_1"); // plus lue une fois payée
    }

    @Test
    void autre_montant_chez_stripe_panne_ou_stripe_inactif_rien_ne_change() throws Exception {
        appeler(payeur).andExpect(status().isOk());
        when(passerelle.lireReglement(any())).thenReturn(Optional.of(new Reglement(100, "mad", "pi_test_1")));
        verification.verifier();
        jdbc.sql("UPDATE stripe_checkouts SET last_checked_at = NULL").update();
        when(passerelle.lireReglement(any())).thenThrow(new IllegalStateException("panne"));
        verification.verifier();

        assertThat(statut()).isEqualTo("PENDING");
        assertThat(nombreEvenements()).isZero();
    }

    @Test
    void stripe_inactif_ou_session_de_plus_de_25_h_jamais_lue() throws Exception {
        appeler(payeur).andExpect(status().isOk());
        jdbc.sql("UPDATE stripe_checkouts SET created_at = now() - INTERVAL '26 hours'").update();
        verification.verifier();
        jdbc.sql("UPDATE stripe_checkouts SET created_at = now()").update();
        when(passerelle.actif()).thenReturn(false);
        verification.verifier();

        verify(passerelle, never()).lireReglement(any());
    }

    private ResultActions appeler(UUID appelant) throws Exception {
        return mvc.perform(post("/api/v1/payments/" + matchId + "/checkout")
                .with(jwt().jwt(j -> j.subject(appelant.toString()))));
    }

    private ResultActions webhook(String corps, String signature) throws Exception {
        return mvc.perform(post("/api/v1/payments/webhooks/stripe").contentType(MediaType.APPLICATION_JSON)
                .header("Stripe-Signature", signature).content(corps));
    }

    private static String evenement(String session, long montant, String devise) {
        return """
                {"id":"evt_1","type":"checkout.session.completed","data":{"object":{"id":"%s",
                "payment_status":"paid","amount_total":%d,"currency":"%s","payment_intent":"pi_test_1"}}}
                """.formatted(session, montant, devise);
    }

    private static long maintenant() {
        return System.currentTimeMillis() / 1000;
    }

    private static String signer(String corps) throws Exception {
        long t = maintenant();
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return "t=" + t + ",v1=" + HexFormat.of().formatHex(mac.doFinal((t + "." + corps).getBytes(StandardCharsets.UTF_8)));
    }

    private String statut() {
        return jdbc.sql("SELECT status FROM payments WHERE match_id = :m").param("m", matchId)
                .query(String.class).single();
    }

    private long nombreEvenements() {
        return jdbc.sql("SELECT count(*) FROM outbox_event").query(Long.class).single();
    }
}
