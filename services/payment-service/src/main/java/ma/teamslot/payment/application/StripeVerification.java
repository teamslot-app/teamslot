package ma.teamslot.payment.application;

import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * SCRUM-167 : demande à Stripe si les sessions ouvertes sont réglées. Le webhook suffit quand Stripe peut joindre
 * le service ; sur un staging privé (Tailscale), il ne le peut pas et le paiement resterait en attente.
 * Même confirmation que le webhook : montant et devise vérifiés, une seule fois même si les deux arrivent.
 * Sans clé Stripe, rien n'est fait.
 */
@Component
public class StripeVerification {

    private static final Logger LOG = LoggerFactory.getLogger(StripeVerification.class);
    static final int LIMITE = 5;

    private final OnlinePaymentGateway passerelle;
    private final StripeCheckoutRepository sessions;
    private final CheckoutService checkout;

    public StripeVerification(OnlinePaymentGateway passerelle, StripeCheckoutRepository sessions,
                              CheckoutService checkout) {
        this.passerelle = passerelle;
        this.sessions = sessions;
        this.checkout = checkout;
    }

    @Scheduled(initialDelayString = "${teamslot.stripe.verification-ms:4000}",
            fixedDelayString = "${teamslot.stripe.verification-ms:4000}")
    public void verifier() {
        if (!passerelle.actif()) {
            return;
        }
        List<String> aVerifier = sessions.prendreSessionsAVerifier(LIMITE);
        for (String session : aVerifier) {
            try {
                passerelle.lireReglement(session).ifPresent(r ->
                        checkout.confirmer(session, r.montant(), r.devise(), r.paymentIntentId()));
            } catch (RuntimeException e) {
                // Stripe lent ou en panne : on arrête ce passage, les sessions seront relues au suivant.
                LOG.warn("Lecture d'une session Stripe impossible ({}), nouvel essai plus tard",
                        e.getClass().getSimpleName());
                return;
            }
        }
    }
}
