package ma.teamslot.payment.adapter.out.stripe;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.util.UUID;
import ma.teamslot.payment.application.OnlinePaymentGateway.Checkout;
import ma.teamslot.payment.application.OnlinePaymentGateway.Reglement;
import ma.teamslot.payment.domain.Payment;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

class StripeGatewayTest {

    private final StripeProperties config = new StripeProperties("sk_test_123", "whsec_x", "https://api.stripe.test",
            "http://localhost:3000/");

    @Test
    void ouvre_une_session_avec_le_montant_enregistre_et_une_cle_d_idempotence() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer stripe = MockRestServiceServer.bindTo(builder).build();
        Payment p = Payment.enAttente(UUID.randomUUID(), UUID.randomUUID(), 18000, "MAD", true, null);
        stripe.expect(requestTo("https://api.stripe.test/v1/checkout/sessions"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("Authorization", "Bearer sk_test_123"))
                .andExpect(header("Idempotency-Key", "checkout-" + p.id()))
                .andExpect(content().formDataContains(java.util.Map.of(
                        "line_items[0][price_data][unit_amount]", "18000",
                        "line_items[0][price_data][currency]", "mad",
                        "metadata[matchId]", p.matchId().toString(),
                        "success_url", "http://localhost:3000/matchs/" + p.matchId() + "?paiement=ok")))
                .andRespond(withSuccess("{\"id\":\"cs_test_1\",\"url\":\"https://checkout.stripe.com/c/pay/cs_test_1\"}",
                        MediaType.APPLICATION_JSON));

        Checkout c = new StripeGateway(config, builder).ouvrir(p);

        assertThat(c.sessionId()).isEqualTo("cs_test_1");
        assertThat(c.url()).startsWith("https://checkout.stripe.com/");
        stripe.verify();
    }

    @Test
    void lit_le_reglement_d_une_session_payee_et_rien_pour_une_session_ouverte() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer stripe = MockRestServiceServer.bindTo(builder).build();
        stripe.expect(requestTo("https://api.stripe.test/v1/checkout/sessions/cs_1"))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header("Authorization", "Bearer sk_test_123"))
                .andRespond(withSuccess("{\"payment_status\":\"paid\",\"amount_total\":18000,\"currency\":\"mad\","
                        + "\"payment_intent\":\"pi_1\"}", MediaType.APPLICATION_JSON));
        stripe.expect(requestTo("https://api.stripe.test/v1/checkout/sessions/cs_2"))
                .andRespond(withSuccess("{\"payment_status\":\"unpaid\",\"amount_total\":18000,\"currency\":\"mad\","
                        + "\"payment_intent\":null}", MediaType.APPLICATION_JSON));
        StripeGateway passerelle = new StripeGateway(config, builder);

        assertThat(passerelle.lireReglement("cs_1")).contains(new Reglement(18000, "mad", "pi_1"));
        assertThat(passerelle.lireReglement("cs_2")).isEmpty();
        stripe.verify();
    }

    @Test
    void rembourse_le_paiement_stripe() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer stripe = MockRestServiceServer.bindTo(builder).build();
        stripe.expect(requestTo("https://api.stripe.test/v1/refunds"))
                .andExpect(header("Idempotency-Key", "refund-pi_1"))
                .andExpect(content().formDataContains(java.util.Map.of("payment_intent", "pi_1")))
                .andRespond(withSuccess("{\"id\":\"re_1\"}", MediaType.APPLICATION_JSON));

        new StripeGateway(config, builder).rembourser("pi_1");

        stripe.verify();
    }

    @Test
    void une_cle_live_empeche_le_demarrage() {
        StripeProperties live = new StripeProperties("sk_live_123", "", null, "http://localhost:3000");
        assertThatThrownBy(() -> new StripeGateway(live, RestClient.builder())).isInstanceOf(IllegalStateException.class);
        assertThat(new StripeGateway(new StripeProperties("", "", null, "x"), RestClient.builder()).actif()).isFalse();
    }
}
