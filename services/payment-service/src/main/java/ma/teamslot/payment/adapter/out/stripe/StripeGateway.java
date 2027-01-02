package ma.teamslot.payment.adapter.out.stripe;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import ma.teamslot.payment.application.OnlinePaymentGateway;
import ma.teamslot.payment.domain.Payment;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;

/**
 * Stripe Checkout par l'API REST (sans SDK) : une page de paiement hébergée par Stripe, aucune donnée de carte chez
 * TeamSlot. Clé de test seulement : une clé live (sk_live_) empêche le service de démarrer.
 * Clé d'idempotence = identifiant du paiement : deux clics ouvrent la même session, un remboursement rejoué
 * ne rembourse qu'une fois.
 */
@Component
public class StripeGateway implements OnlinePaymentGateway {

    private final StripeProperties config;
    private final RestClient stripe;

    @Autowired
    public StripeGateway(StripeProperties config) {
        this(config, RestClient.builder().requestFactory(avecDelais()));
    }

    /** Stripe lent ou injoignable : on abandonne vite, la lecture des sessions partage le fil du relais outbox. */
    private static JdkClientHttpRequestFactory avecDelais() {
        HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build();
        JdkClientHttpRequestFactory fabrique = new JdkClientHttpRequestFactory(http);
        fabrique.setReadTimeout(Duration.ofSeconds(10));
        return fabrique;
    }

    StripeGateway(StripeProperties config, RestClient.Builder builder) {
        if (config.actif() && !config.secretKey().startsWith("sk_test_") && !config.secretKey().startsWith("rk_test_")) {
            throw new IllegalStateException("Seule une clé Stripe de test (sk_test_…) est acceptée.");
        }
        this.config = config;
        String base = config.apiUrl() == null || config.apiUrl().isBlank() ? "https://api.stripe.com" : config.apiUrl();
        this.stripe = builder.baseUrl(base)
                .defaultHeaders(h -> {
                    if (config.actif()) {
                        h.setBearerAuth(config.secretKey());
                    }
                })
                .build();
    }

    @Override
    public boolean actif() {
        return config.actif();
    }

    @Override
    public Checkout ouvrir(Payment p) {
        String fiche = config.frontUrl().replaceAll("/+$", "") + "/matchs/" + p.matchId();
        MultiValueMap<String, String> f = new LinkedMultiValueMap<>();
        f.add("mode", "payment");
        f.add("success_url", fiche + "?paiement=ok");
        f.add("cancel_url", fiche + "?paiement=annule");
        f.add("client_reference_id", p.matchId().toString());
        f.add("line_items[0][quantity]", "1");
        f.add("line_items[0][price_data][currency]", p.currency().toLowerCase(Locale.ROOT));
        f.add("line_items[0][price_data][unit_amount]", Long.toString(p.totalAmountCents()));
        f.add("line_items[0][price_data][product_data][name]", "Réservation TeamSlot");
        f.add("metadata[matchId]", p.matchId().toString());
        f.add("payment_intent_data[metadata][matchId]", p.matchId().toString());
        Map<?, ?> session = stripe.post().uri("/v1/checkout/sessions")
                .header("Idempotency-Key", "checkout-" + p.id())
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .body(f)
                .retrieve()
                .body(Map.class);
        if (session == null || session.get("id") == null || session.get("url") == null) {
            throw new IllegalStateException("Réponse Stripe sans session.");
        }
        return new Checkout(session.get("id").toString(), session.get("url").toString());
    }

    @Override
    public Optional<Reglement> lireReglement(String sessionId) {
        Map<?, ?> session = stripe.get().uri("/v1/checkout/sessions/{id}", sessionId).retrieve().body(Map.class);
        if (session == null || !"paid".equals(session.get("payment_status"))
                || !(session.get("amount_total") instanceof Number montant)) {
            return Optional.empty();
        }
        return Optional.of(new Reglement(montant.longValue(), String.valueOf(session.get("currency")),
                session.get("payment_intent") instanceof String intent ? intent : null));
    }

    @Override
    public void rembourser(String paymentIntentId) {
        MultiValueMap<String, String> f = new LinkedMultiValueMap<>();
        f.add("payment_intent", paymentIntentId);
        stripe.post().uri("/v1/refunds")
                .header("Idempotency-Key", "refund-" + paymentIntentId)
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .body(f)
                .retrieve()
                .toBodilessEntity();
    }
}
