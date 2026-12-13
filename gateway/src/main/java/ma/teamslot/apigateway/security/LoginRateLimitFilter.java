package ma.teamslot.apigateway.security;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.http.server.reactive.ServerHttpResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import org.springframework.web.server.WebFilter;
import org.springframework.web.server.WebFilterChain;
import reactor.core.publisher.Mono;

/**
 * SCRUM-67 — limitation de débit sur la connexion (test de sécurité S4, force brute).
 *
 * Compte les tentatives de POST /api/v1/auth/login par adresse IP, sur une fenêtre fixe.
 * Au-delà du maximum : 429 Too Many Requests, en-tête Retry-After, erreur Problem Details.
 *
 * Compteur en mémoire : suffisant avec une seule passerelle. Avec plusieurs réplicas,
 * il faudra un compteur partagé (Redis, prévu par la conception).
 *
 * SCRUM-149 :
 * - Derrière l'Ingress, l'adresse vue est celle du proxy, la même pour tous : le client est alors lu
 *   dans X-Forwarded-For, mais seulement l'entrée ajoutée par le proxy de confiance (on compte depuis
 *   la droite : chaque proxy ajoute l'adresse qu'il voit à la fin). Ce qu'un client écrit lui-même
 *   dans l'en-tête reste à gauche et n'est jamais pris en compte.
 * - Aucune adresse IP dans les logs (donnée personnelle) : seulement une empreinte HMAC tronquée,
 *   avec une clé aléatoire tirée au démarrage (non réversible, change à chaque redémarrage).
 */
@Component
@Order(-200) // avant la chaîne Spring Security (ordre -100)
public class LoginRateLimitFilter implements WebFilter {

    private static final Logger log = LoggerFactory.getLogger(LoginRateLimitFilter.class);
    static final String LOGIN_PATH = "/api/v1/auth/login";
    /** Au-delà de ce nombre d'adresses suivies, on fait le ménage des fenêtres expirées. */
    private static final int CLEANUP_THRESHOLD = 10_000;

    private final int maxAttempts;
    private final Duration window;
    private final Clock clock;
    /** Nombre de proxys de confiance devant la passerelle (0 : on ne lit pas X-Forwarded-For). */
    private final int trustedProxies;
    private final byte[] logKey = new byte[32];
    private final Map<String, Window> windows = new ConcurrentHashMap<>();

    @Autowired
    public LoginRateLimitFilter(@Value("${teamslot.rate-limit.login.max-attempts:5}") int maxAttempts,
                                @Value("${teamslot.rate-limit.login.window-seconds:60}") long windowSeconds,
                                @Value("${teamslot.rate-limit.login.trusted-proxies:0}") int trustedProxies) {
        this(maxAttempts, Duration.ofSeconds(windowSeconds), Clock.systemUTC(), trustedProxies);
    }

    /** Constructeur utilisé par les tests, avec une horloge contrôlée. */
    LoginRateLimitFilter(int maxAttempts, Duration window, Clock clock) {
        this(maxAttempts, window, clock, 0);
    }

    LoginRateLimitFilter(int maxAttempts, Duration window, Clock clock, int trustedProxies) {
        if (trustedProxies < 0) {
            throw new IllegalArgumentException("teamslot.rate-limit.login.trusted-proxies doit être >= 0");
        }
        this.maxAttempts = maxAttempts;
        this.window = window;
        this.clock = clock;
        this.trustedProxies = trustedProxies;
        new SecureRandom().nextBytes(logKey);
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, WebFilterChain chain) {
        ServerHttpRequest request = exchange.getRequest();
        boolean isLogin = HttpMethod.POST.equals(request.getMethod())
                && LOGIN_PATH.equals(request.getPath().pathWithinApplication().value());
        if (!isLogin) {
            return chain.filter(exchange);
        }
        String client = clientKey(request.getRemoteAddress(),
                request.getHeaders().getValuesAsList("X-Forwarded-For"));
        if (tryAcquire(client)) {
            return chain.filter(exchange);
        }
        log.warn("Limite de tentatives de connexion atteinte (client {})", empreinte(client));
        return tooManyRequests(exchange);
    }

    /** Vrai si la tentative est autorisée, faux si le client a dépassé la limite. */
    boolean tryAcquire(String client) {
        Instant now = clock.instant();
        if (windows.size() > CLEANUP_THRESHOLD) {
            windows.values().removeIf(w -> w.isExpired(now, window));
        }
        Window current = windows.compute(client, (key, existing) ->
                (existing == null || existing.isExpired(now, window)) ? new Window(now) : existing);
        return current.attempts.incrementAndGet() <= maxAttempts;
    }

    /**
     * Identifie le client (SCRUM-149).
     * Sans proxy de confiance : l'adresse de la connexion. Avec N proxys de confiance : la N-ième
     * entrée de X-Forwarded-For en partant de la droite, c'est-à-dire celle qu'a écrite le proxy le
     * plus éloigné en qui on a confiance. Si l'en-tête est absent ou trop court (requête qui n'est pas
     * passée par tous les proxys), on garde l'adresse de la connexion.
     */
    String clientKey(InetSocketAddress remoteAddress, List<String> forwardedFor) {
        String direct = remoteAddress != null && remoteAddress.getAddress() != null
                ? remoteAddress.getAddress().getHostAddress()
                : "inconnu";
        if (trustedProxies == 0 || forwardedFor == null || forwardedFor.isEmpty()) {
            return direct;
        }
        List<String> entries = new ArrayList<>();
        for (String header : forwardedFor) {
            for (String part : header.split(",")) {
                String value = part.trim();
                if (!value.isEmpty()) {
                    entries.add(value);
                }
            }
        }
        if (entries.size() < trustedProxies) {
            return direct;
        }
        return entries.get(entries.size() - trustedProxies);
    }

    /** Empreinte non réversible du client pour les logs : 8 caractères d'un HMAC-SHA256. */
    String empreinte(String client) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(logKey, "HmacSHA256"));
            byte[] hash = mac.doFinal(client.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash, 0, 4);
        } catch (GeneralSecurityException e) {
            return "indisponible";
        }
    }

    private Mono<Void> tooManyRequests(ServerWebExchange exchange) {
        ServerHttpResponse response = exchange.getResponse();
        response.setStatusCode(HttpStatus.TOO_MANY_REQUESTS);
        response.getHeaders().set(HttpHeaders.RETRY_AFTER, String.valueOf(window.toSeconds()));
        response.getHeaders().setContentType(MediaType.APPLICATION_PROBLEM_JSON);
        byte[] body = ("{\"type\":\"https://teamslot.app/problems/too-many-requests\","
                + "\"title\":\"Trop de tentatives\",\"status\":429,"
                + "\"detail\":\"Trop de tentatives de connexion. Réessayez plus tard.\"}")
                .getBytes(StandardCharsets.UTF_8);
        return response.writeWith(Mono.just(response.bufferFactory().wrap(body)));
    }

    /** Fenêtre de comptage d'un client : début de la fenêtre et nombre de tentatives. */
    private static final class Window {
        private final Instant start;
        private final AtomicInteger attempts = new AtomicInteger();

        Window(Instant start) {
            this.start = start;
        }

        boolean isExpired(Instant now, Duration window) {
            return !now.isBefore(start.plus(window));
        }
    }
}
