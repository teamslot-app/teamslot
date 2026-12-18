package ma.teamslot.payment.adapter.out.stripe;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Paiement en ligne par Stripe (mode test seulement). secretKey vide : Stripe inactif, paiement simulé.
 * Les clés viennent de variables d'environnement (STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET), jamais du dépôt.
 * frontUrl : adresse de la plateforme joueur, pour revenir sur la fiche du match après la page Stripe.
 */
@ConfigurationProperties("teamslot.stripe")
public record StripeProperties(String secretKey, String webhookSecret, String apiUrl, String frontUrl) {

    public boolean actif() {
        return secretKey != null && !secretKey.isBlank();
    }
}
