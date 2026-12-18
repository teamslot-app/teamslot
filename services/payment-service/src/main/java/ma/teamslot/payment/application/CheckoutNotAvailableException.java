package ma.teamslot.payment.application;

/** Paiement Stripe demandé alors qu'aucune clé n'est configurée : le paiement en ligne reste simulé (409). */
public class CheckoutNotAvailableException extends RuntimeException {
}
