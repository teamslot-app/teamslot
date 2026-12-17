package ma.teamslot.payment.adapter.in.web;

import java.time.Clock;
import ma.teamslot.payment.adapter.out.stripe.SignatureStripe;
import ma.teamslot.payment.adapter.out.stripe.StripeProperties;
import ma.teamslot.payment.application.CheckoutService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Webhook Stripe (public, sans jeton TeamSlot) : la signature Stripe-Signature est la seule preuve acceptée.
 * Signature absente ou fausse : 400, rien n'est lu. Seuls checkout.session.completed et
 * checkout.session.async_payment_succeeded avec payment_status = paid confirment un paiement ; tout autre
 * événement signé reçoit 200 (Stripe arrête de le renvoyer) sans effet.
 */
@RestController
public class StripeWebhookController {

    private static final Logger LOG = LoggerFactory.getLogger(StripeWebhookController.class);

    private final StripeProperties config;
    private final CheckoutService checkout;
    private final JsonMapper json;
    private final Clock horloge = Clock.systemUTC();

    public StripeWebhookController(StripeProperties config, CheckoutService checkout, JsonMapper json) {
        this.config = config;
        this.checkout = checkout;
        this.json = json;
    }

    @PostMapping("/api/v1/payments/webhooks/stripe")
    public ResponseEntity<Void> recevoir(@RequestBody String corps,
                                         @RequestHeader(value = "Stripe-Signature", required = false) String signature) {
        if (!SignatureStripe.valide(signature, corps, config.webhookSecret(), horloge.instant())) {
            LOG.warn("Webhook Stripe refusé : signature absente ou invalide");
            return ResponseEntity.badRequest().build();
        }
        JsonNode evenement = json.readTree(corps);
        String type = evenement.path("type").asString("");
        JsonNode session = evenement.path("data").path("object");
        if (("checkout.session.completed".equals(type) || "checkout.session.async_payment_succeeded".equals(type))
                && "paid".equals(session.path("payment_status").asString(""))) {
            String paymentIntent = session.path("payment_intent").isString() ? session.path("payment_intent").asString() : null;
            checkout.confirmer(session.path("id").asString(""), session.path("amount_total").asLong(-1),
                    session.path("currency").asString(""), paymentIntent);
        }
        return ResponseEntity.ok().build();
    }
}
