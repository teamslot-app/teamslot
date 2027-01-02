package ma.teamslot.payment.application;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Sessions Stripe Checkout ouvertes par match (table stripe_checkouts). */
public interface StripeCheckoutRepository {

    /** Enregistre (ou remplace) la session ouverte pour ce match. */
    void enregistrerSession(UUID matchId, String sessionId);

    /** Match de la session, s'il s'agit bien d'une session ouverte par TeamSlot. */
    Optional<UUID> matchDeLaSession(String sessionId);

    /**
     * Sessions de moins de 25 h dont le paiement est encore PENDING, à relire chez Stripe ; la lecture est notée
     * aussitôt. Plus la session est vieille, plus les lectures s'espacent (un vingtième de son âge).
     */
    List<String> prendreSessionsAVerifier(int limite);

    void enregistrerPaiementStripe(UUID matchId, String paymentIntentId);

    Optional<String> paiementStripe(UUID matchId);
}
