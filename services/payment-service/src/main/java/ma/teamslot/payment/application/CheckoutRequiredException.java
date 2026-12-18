package ma.teamslot.payment.application;

/** Stripe est configuré : le paiement simulé (POST /online) est refusé, on passe par la page Stripe (409). */
public class CheckoutRequiredException extends RuntimeException {
}
