package ma.teamslot.payment.application;

import java.util.Optional;
import java.util.UUID;

/** Sessions Stripe Checkout ouvertes par match (table stripe_checkouts). */
public interface StripeCheckoutRepository {

    /** Enregistre (ou remplace) la session ouverte pour ce match. */
    void enregistrerSession(UUID matchId, String sessionId);

    /** Match de la session, s'il s'agit bien d'une session ouverte par TeamSlot. */
    Optional<UUID> matchDeLaSession(String sessionId);

    void enregistrerPaiementStripe(UUID matchId, String paymentIntentId);

    Optional<String> paiementStripe(UUID matchId);
}
