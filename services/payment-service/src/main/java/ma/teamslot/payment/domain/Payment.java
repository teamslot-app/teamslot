package ma.teamslot.payment.domain;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Paiement d'un match (SCRUM-62). Cree en PENDING a la reception de match.created ;
 * le montant et le droit au paiement sur place viennent de l'evenement, jamais du client.
 */
public record Payment(UUID id, UUID matchId, UUID payerId, long totalAmountCents, String currency,
                      boolean acceptsOnSitePayment, PaymentMode mode, PaymentStatus status,
                      UUID venueId, UUID collectedBy, Instant collectedAt) {

    private static final Pattern DEVISE = Pattern.compile("[A-Z]{3}");

    public Payment {
        Objects.requireNonNull(id, "id");
        Objects.requireNonNull(matchId, "matchId");
        Objects.requireNonNull(payerId, "payerId");
        Objects.requireNonNull(currency, "currency");
        Objects.requireNonNull(status, "status");
        if (totalAmountCents < 0) {
            throw new IllegalArgumentException("Le montant ne peut pas etre negatif.");
        }
        if (!DEVISE.matcher(currency).matches()) {
            throw new IllegalArgumentException("Devise invalide (3 lettres majuscules attendues).");
        }
    }

    /** Paiement en attente, cree a partir de match.created. */
    public static Payment enAttente(UUID matchId, UUID payerId, long totalAmountCents, String currency,
                                    boolean acceptsOnSitePayment, UUID venueId) {
        return new Payment(UUID.randomUUID(), matchId, payerId, totalAmountCents, currency,
                acceptsOnSitePayment, null, PaymentStatus.PENDING, venueId, null, null);
    }

    /** Paiement en ligne (simule) : seul le payeur, une seule fois. */
    public Payment payerEnLigne(UUID appelant) {
        verifierPayeurEtAttente(appelant);
        return avec(PaymentMode.ONLINE, PaymentStatus.COMPLETED);
    }

    /** Paiement en ligne par Stripe : avant d'ouvrir la page de paiement, seul le payeur et seulement en attente. */
    public void verifierPaiementEnLigne(UUID appelant) {
        verifierPayeurEtAttente(appelant);
    }

    /**
     * Paiement en ligne confirmé par Stripe (webhook signé) : pas d'appelant, la signature fait foi.
     * Seulement depuis PENDING ; le montant reste celui enregistré.
     */
    public Payment confirmerPaiementEnLigne() {
        if (status != PaymentStatus.PENDING) {
            throw new PaymentNotPendingException(status);
        }
        return avec(PaymentMode.ONLINE, PaymentStatus.COMPLETED);
    }

    /** Paiement sur place : seul le payeur, une seule fois, et seulement si le terrain l'accepte. */
    public Payment choisirSurPlace(UUID appelant) {
        verifierPayeurEtAttente(appelant);
        if (!acceptsOnSitePayment) {
            throw new OnSitePaymentNotAcceptedException();
        }
        return avec(PaymentMode.ON_SITE, PaymentStatus.ON_SITE_ACCEPTED);
    }

    /**
     * SCRUM-76 : remboursement après annulation du match. Seul un paiement en ligne effectué (COMPLETED)
     * est remboursé ; le montant reste celui enregistré, jamais une valeur reçue.
     */
    public boolean remboursable() {
        return status == PaymentStatus.COMPLETED;
    }

    public Payment rembourser() {
        if (!remboursable()) {
            throw new IllegalStateException("Seul un paiement en ligne effectue (COMPLETED) est rembourse : " + status);
        }
        return avec(mode, PaymentStatus.REFUNDED);
    }

    /**
     * SCRUM-75 : le gérant du terrain confirme l'encaissement sur place. Le droit (gérant de CE terrain)
     * est vérifié avant l'appel ; ici, seul un paiement ON_SITE_ACCEPTED passe à COLLECTED (sinon 409).
     * Le montant n'est jamais modifié : c'est celui enregistré à la réception de match.created.
     */
    public Payment encaisserSurPlace(UUID gerant, Instant maintenant) {
        Objects.requireNonNull(gerant, "gerant");
        if (status != PaymentStatus.ON_SITE_ACCEPTED) {
            throw new PaymentNotOnSiteAcceptedException(status);
        }
        return new Payment(id, matchId, payerId, totalAmountCents, currency, acceptsOnSitePayment,
                mode, PaymentStatus.COLLECTED, venueId, gerant, maintenant);
    }

    /** Lecture du paiement : seul le payeur. */
    public void verifierLecture(UUID appelant) {
        if (!payerId.equals(appelant)) {
            throw new NotPayerException();
        }
    }

    private void verifierPayeurEtAttente(UUID appelant) {
        verifierLecture(appelant);
        if (status != PaymentStatus.PENDING) {
            throw new PaymentNotPendingException(status);
        }
    }

    private Payment avec(PaymentMode nouveauMode, PaymentStatus nouveauStatut) {
        return new Payment(id, matchId, payerId, totalAmountCents, currency, acceptsOnSitePayment,
                nouveauMode, nouveauStatut, venueId, collectedBy, collectedAt);
    }
}
