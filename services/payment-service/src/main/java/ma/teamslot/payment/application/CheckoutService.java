package ma.teamslot.payment.application;

import java.util.UUID;
import ma.teamslot.events.Outbox;
import ma.teamslot.payment.domain.Payment;
import ma.teamslot.payment.domain.PaymentStatus;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Paiement en ligne réel par Stripe Checkout (mode test).
 * 1. Le payeur demande une page de paiement : montant et devise lus en base, jamais envoyés par le client.
 * 2. Stripe appelle le webhook signé quand la carte est débitée : le paiement passe COMPLETED et payment.completed
 *    est publié, exactement comme le paiement simulé. Un webhook rejoué ne paie qu'une fois.
 */
@Service
public class CheckoutService {

    private static final Logger LOG = LoggerFactory.getLogger(CheckoutService.class);

    private final PaymentRepository payments;
    private final StripeCheckoutRepository sessions;
    private final OnlinePaymentGateway passerelle;
    private final Outbox outbox;
    private final TransactionTemplate transaction;

    public CheckoutService(PaymentRepository payments, StripeCheckoutRepository sessions,
                           OnlinePaymentGateway passerelle, Outbox outbox, PlatformTransactionManager tm) {
        this.payments = payments;
        this.sessions = sessions;
        this.passerelle = passerelle;
        this.outbox = outbox;
        this.transaction = new TransactionTemplate(tm);
    }

    /** Ordre : 409 Stripe non configuré, 404 paiement introuvable, 403 pas le payeur, 409 déjà traité. */
    public String ouvrir(UUID appelant, UUID matchId) {
        if (!passerelle.actif()) {
            throw new CheckoutNotAvailableException();
        }
        Payment paiement = payments.trouver(matchId).orElseThrow(() -> new PaymentNotFoundException(matchId));
        paiement.verifierPaiementEnLigne(appelant);
        OnlinePaymentGateway.Checkout checkout = passerelle.ouvrir(paiement);
        sessions.enregistrerSession(matchId, checkout.sessionId());
        return checkout.url();
    }

    /**
     * Webhook checkout.session.completed (signature déjà vérifiée). Ignore une session inconnue, un paiement déjà
     * traité et un montant ou une devise qui ne correspondent pas au paiement enregistré.
     * @return true si le paiement vient d'être confirmé
     */
    public boolean confirmer(String sessionId, long montant, String devise, String paymentIntentId) {
        UUID matchId = sessions.matchDeLaSession(sessionId).orElse(null);
        if (matchId == null) {
            LOG.warn("Webhook Stripe : session {} inconnue, ignorée", sessionId);
            return false;
        }
        return Boolean.TRUE.equals(transaction.execute(status -> {
            Payment paiement = payments.trouverPourMiseAJour(matchId).orElse(null);
            if (paiement == null || paiement.status() != PaymentStatus.PENDING) {
                LOG.info("Webhook Stripe : paiement du match {} déjà traité ou absent, ignoré", matchId);
                return false;
            }
            if (paiement.totalAmountCents() != montant || !paiement.currency().equalsIgnoreCase(devise)) {
                LOG.warn("Webhook Stripe : montant {} {} différent du paiement du match {}, ignoré",
                        montant, devise, matchId);
                return false;
            }
            Payment paye = paiement.confirmerPaiementEnLigne();
            payments.mettreAJour(paye);
            if (paymentIntentId != null) {
                sessions.enregistrerPaiementStripe(matchId, paymentIntentId);
            }
            outbox.record(matchId, PayService.PAYMENT_COMPLETED, new PaymentEventData.Completed(matchId, paye.id(),
                    paye.payerId(), paye.mode().name(), paye.totalAmountCents(), paye.currency()));
            return true;
        }));
    }
}
