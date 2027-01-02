package ma.teamslot.identity.adapter.out.redis;

import java.time.Duration;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

import ma.teamslot.identity.application.LimiteMotDePasse;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

/**
 * 5 essais du mot de passe actuel par 15 minutes et par compte.
 * password-try:{id du compte} -> compteur, effacé après un essai réussi ou au bout de 15 minutes.
 */
@Component
public class RedisLimiteMotDePasse implements LimiteMotDePasse {

    static final int ESSAIS = 5;
    private static final Duration FENETRE = Duration.ofMinutes(15);
    private static final String CLE = "password-try:";

    private final StringRedisTemplate redis;

    public RedisLimiteMotDePasse(StringRedisTemplate redis) {
        this.redis = redis;
    }

    @Override
    public long attendreAvantEssai(UUID compte) {
        String cle = CLE + compte;
        // Créé avec sa durée de vie en une seule commande : le compteur ne peut pas rester bloqué sans expiration.
        redis.opsForValue().setIfAbsent(cle, "0", FENETRE);
        Long essais = redis.opsForValue().increment(cle);
        if (essais == null || essais <= ESSAIS) {
            return 0;
        }
        Long reste = redis.getExpire(cle, TimeUnit.SECONDS);
        return reste == null || reste < 1 ? 1 : reste;
    }

    @Override
    public void effacer(UUID compte) {
        redis.delete(CLE + compte);
    }
}
