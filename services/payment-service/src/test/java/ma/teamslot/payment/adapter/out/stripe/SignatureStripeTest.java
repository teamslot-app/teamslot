package ma.teamslot.payment.adapter.out.stripe;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.HexFormat;
import org.junit.jupiter.api.Test;

class SignatureStripeTest {

    private static final String SECRET = "whsec_test";
    private static final String CORPS = "{\"type\":\"checkout.session.completed\"}";

    static String signer(String secret, String corps, long t) {
        return "t=" + t + ",v1=" + HexFormat.of().formatHex(SignatureStripe.hmac(secret, t + "." + corps));
    }

    @Test
    void signature_valide_acceptee_meme_avec_plusieurs_v1() {
        Instant maintenant = Instant.now();
        long t = maintenant.getEpochSecond();
        assertThat(SignatureStripe.valide(signer(SECRET, CORPS, t), CORPS, SECRET, maintenant)).isTrue();
        assertThat(SignatureStripe.valide("t=" + t + ",v1=00ff," + signer(SECRET, CORPS, t).substring(("t=" + t + ",").length()),
                CORPS, SECRET, maintenant)).isTrue();
    }

    @Test
    void mauvais_secret_corps_modifie_trop_ancien_ou_en_tete_absent_refuses() {
        Instant maintenant = Instant.now();
        long t = maintenant.getEpochSecond();
        assertThat(SignatureStripe.valide(signer("whsec_autre", CORPS, t), CORPS, SECRET, maintenant)).isFalse();
        assertThat(SignatureStripe.valide(signer(SECRET, CORPS, t), CORPS + " ", SECRET, maintenant)).isFalse();
        assertThat(SignatureStripe.valide(signer(SECRET, CORPS, t - 600), CORPS, SECRET, maintenant)).isFalse();
        assertThat(SignatureStripe.valide(null, CORPS, SECRET, maintenant)).isFalse();
        assertThat(SignatureStripe.valide("t=abc,v1=zz", CORPS, SECRET, maintenant)).isFalse();
        assertThat(SignatureStripe.valide(signer(SECRET, CORPS, t), CORPS, "", maintenant)).isFalse();
    }
}
