package ma.teamslot.payment.adapter.out.persistence;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import ma.teamslot.payment.application.StripeCheckoutRepository;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class JdbcStripeCheckoutRepository implements StripeCheckoutRepository {

    private final JdbcClient jdbc;

    public JdbcStripeCheckoutRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void enregistrerSession(UUID matchId, String sessionId) {
        jdbc.sql("""
                INSERT INTO stripe_checkouts (match_id, session_id) VALUES (:m, :s)
                ON CONFLICT (match_id) DO UPDATE SET session_id = EXCLUDED.session_id, created_at = now(),
                                                     last_checked_at = NULL
                """).param("m", matchId).param("s", sessionId).update();
    }

    @Override
    public Optional<UUID> matchDeLaSession(String sessionId) {
        return jdbc.sql("SELECT match_id FROM stripe_checkouts WHERE session_id = :s").param("s", sessionId)
                .query(UUID.class).optional();
    }

    @Override
    public List<String> prendreSessionsAVerifier(int limite) {
        return jdbc.sql("""
                UPDATE stripe_checkouts SET last_checked_at = now()
                WHERE match_id IN (
                    SELECT s.match_id FROM stripe_checkouts s JOIN payments p ON p.match_id = s.match_id
                    WHERE p.status = 'PENDING' AND s.created_at > now() - INTERVAL '25 hours'
                      AND (s.last_checked_at IS NULL OR s.last_checked_at < now() - (now() - s.created_at) / 20)
                    ORDER BY s.last_checked_at NULLS FIRST
                    LIMIT :limite)
                RETURNING session_id
                """).param("limite", limite).query(String.class).list();
    }

    @Override
    public void enregistrerPaiementStripe(UUID matchId, String paymentIntentId) {
        jdbc.sql("UPDATE stripe_checkouts SET payment_intent_id = :p WHERE match_id = :m")
                .param("p", paymentIntentId).param("m", matchId).update();
    }

    @Override
    public Optional<String> paiementStripe(UUID matchId) {
        return jdbc.sql("SELECT payment_intent_id FROM stripe_checkouts WHERE match_id = :m AND payment_intent_id IS NOT NULL")
                .param("m", matchId).query(String.class).optional();
    }
}
