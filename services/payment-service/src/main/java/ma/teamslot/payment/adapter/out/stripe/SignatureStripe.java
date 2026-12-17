package ma.teamslot.payment.adapter.out.stripe;

import java.nio.charset.StandardCharsets;
import java.security.InvalidKeyException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * Vérification de l'en-tête Stripe-Signature (t=horodatage, v1=HMAC-SHA256 de « t.corps » avec le secret du
 * webhook). Comparaison à temps constant ; un horodatage à plus de 5 minutes est refusé (rejeu).
 */
public final class SignatureStripe {

    static final Duration TOLERANCE = Duration.ofMinutes(5);

    private SignatureStripe() {
    }

    public static boolean valide(String entete, String corps, String secret, Instant maintenant) {
        if (entete == null || corps == null || secret == null || secret.isBlank()) {
            return false;
        }
        String horodatage = null;
        java.util.List<String> signatures = new java.util.ArrayList<>();
        for (String partie : entete.split(",")) {
            String[] cv = partie.trim().split("=", 2);
            if (cv.length != 2) {
                continue;
            }
            if ("t".equals(cv[0])) {
                horodatage = cv[1];
            } else if ("v1".equals(cv[0])) {
                signatures.add(cv[1]);
            }
        }
        if (horodatage == null || signatures.isEmpty()) {
            return false;
        }
        long t;
        try {
            t = Long.parseLong(horodatage);
        } catch (NumberFormatException e) {
            return false;
        }
        if (Duration.between(Instant.ofEpochSecond(t), maintenant).abs().compareTo(TOLERANCE) > 0) {
            return false;
        }
        byte[] attendu = hmac(secret, horodatage + "." + corps);
        for (String s : signatures) {
            byte[] recu;
            try {
                recu = HexFormat.of().parseHex(s);
            } catch (IllegalArgumentException e) {
                continue;
            }
            if (MessageDigest.isEqual(attendu, recu)) {
                return true;
            }
        }
        return false;
    }

    static byte[] hmac(String secret, String message) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return mac.doFinal(message.getBytes(StandardCharsets.UTF_8));
        } catch (NoSuchAlgorithmException | InvalidKeyException e) {
            throw new IllegalStateException(e);
        }
    }
}
