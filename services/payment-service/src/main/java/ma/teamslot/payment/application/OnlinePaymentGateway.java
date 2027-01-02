package ma.teamslot.payment.application;

import java.util.Optional;
import ma.teamslot.payment.domain.Payment;

/**
 * Port vers le prestataire de paiement en ligne (Stripe Checkout, mode test). Inactif sans clé configurée :
 * le paiement en ligne reste alors simulé (POST /online), comme avant.
 */
public interface OnlinePaymentGateway {

    boolean actif();

    /** Ouvre une page de paiement pour le montant enregistré du paiement ; jamais un montant venu du client. */
    Checkout ouvrir(Payment paiement);

    /** Rembourse entièrement un paiement Stripe (match annulé). */
    void rembourser(String paymentIntentId);

    /** Lit la session chez Stripe : le règlement si la carte est débitée, vide sinon. */
    Optional<Reglement> lireReglement(String sessionId);

    record Checkout(String sessionId, String url) {
    }

    record Reglement(long montant, String devise, String paymentIntentId) {
    }
}
